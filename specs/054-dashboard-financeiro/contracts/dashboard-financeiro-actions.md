# Contracts: Server Actions e Funções Puras — Aba Financeiro do Dashboard

**Feature**: `specs/054-dashboard-financeiro/spec.md`

**Date**: 2026-12-15

**Tipo de contrato**: Server Actions (`'use server'`) e funções puras neutras. Não há API pública HTTP nova.

---

## 1. `getDashboardFinanceiro` (nova action)

**Arquivo**: `src/lib/actions/dashboard-financeiro.ts` (`'use server'`)

```ts
export async function getDashboardFinanceiro(
  schoolId: string | null,
  pessoaId: string | null,
  filtros?: DashboardFinanceiroFiltros
): Promise<DashboardFinanceiroData>
```

### Entrada

| Campo | Tipo | Regra |
|-------|------|-------|
| `schoolId` | `string \| null` | Obrigatório; se nulo, lança `'Selecione uma unidade escolar'` (o cliente já exibe estado "Selecione uma escola" antes de chamar) |
| `pessoaId` | `string \| null` | Obrigatório; se nulo lança `'Usuário não identificado'` |
| `filtros.anoLetivoId` | `string \| null \| undefined` | Se informado e pertencer à escola, é usado; senão cai para o ano ativo (`status = 'ativo'`); se não houver ano ativo, `anoLetivoSelecionado = null` e estado vazio/orientação (sem seleção fictícia) |
| `filtros.mesReferencia` | `number \| null \| undefined` | Inteiro 1..12; inválido/ausente → mês atual (`getMonth() + 1`) |
| `filtros.tipo` | `'todas' \| 'curricular' \| 'aee_complementar' \| null \| undefined` | Inválido/ausente → `'todas'` |

### Segurança (obrigatória, antes de qualquer leitura)

1. Exigir `pessoaId` e `schoolId`.
2. `await validarEscolaDaPessoa(pessoaId, schoolId)`.
3. Resolver:
   - `podeVisaoGeral = await validarPermissao(pessoaId, 'faturamento.visao-geral', 'visualizar')`
   - `podeCobrancas = await validarPermissao(pessoaId, 'faturamento.cobrancas', 'visualizar')`
   - Superadmin/setup recebem `true` conforme `validarPermissao`.
4. Se `!podeVisaoGeral && !podeCobrancas`, lançar `'Acesso negado: permissão insuficiente'`.

### Comportamento

1. Listar anos letivos da escola (`academico_anos_letivos`: `id, descricao, status`, ordenado por `descricao desc`) — retornados em `anosLetivos`.
2. Resolver `anoLetivoSelecionado` conforme regra de entrada. Sem ano: retornar `anoLetivoSelecionado: null`, `filtrosAplicados.anoLetivoId: null` e blocos permitidos zerados/arrays vazios (`serieMensal: []`); a UI exibe estado "Sem ano letivo".
3. Carregar dados do ano/escola somente se `anoLetivoSelecionado` existir:
   - `faturamento_planos` do `school_id` + `ano_letivo_id` (`id, matricula_id`), em páginas/chunks se necessário.
   - `academico_matriculas` dos `matricula_id` (`id, aluno_id, turma_id` + `aluno:aluno_id(nome_completo)`, `turma:turma_id(nome, tipos_turma)`), em chunks de até 200 ids.
   - `faturamento_mensalidades` dos `plano_id` (`id, plano_id, competencia, numero_parcela, valor, vencimento, situacao, pago_em`), com paginação em blocos de 1.000 via `.range()` (helper interno).
   - Montar `ParcelaFinanceira[]` (inclui `tipo_cobranca = classificarTipoCobranca(turma.tipos_turma)`, nomes de aluno/turma) apenas no servidor.
4. Calcular com funções puras compartilhadas:
   - `resultado = calcularResumoFinanceiro(parcelas, { hoje: hojeISO(), ano: anoDoAnoLetivo, mesReferencia, tipo })`.
   - `ano` derivado de `anoLetivo.descricao` (4 dígitos) ou `data_inicio`/`data_termino`; contrato: usar `descricao` quando contiver ano `YYYY`, senão ano de `data_inicio`; `DashboardFinanceiroData` pode expor `anoLetivoSelecionado` com `ano` numérico se necessário.
5. Montar resposta respeitando permissões:
   - `permitido: { visaoGeral: podeVisaoGeral, cobrancas: podeCobrancas }`.
   - Se `podeVisaoGeral`: incluir `kpis`, `serieMensal`, `visaoGlobal`.
   - Se `podeCobrancas`: incluir `vencidas`, `proximosVencimentos`.
   - Nunca incluir blocos sem permissão (omitir propriedades).
6. Erros de banco são propagados com mensagem amigável (`'Não foi possível carregar os dados financeiros'`), sem expor detalhes técnicos.

### Saída

Ver `DashboardFinanceiroData` em [data-model.md](../data-model.md) §4.3. Campos obrigatórios sempre presentes:
`permitido`, `anosLetivos`, `anoLetivoSelecionado`, `filtrosAplicados`.

### Invariantes

- Nenhum dado de outra escola/ano é retornado.
- Nenhum campo restrito (CPF, saúde, contato, responsável) é retornado.
- `vencidas.length <= 5`; `proximosVencimentos` respeita janela `hoje..hoje+6`.
- `visaoGlobal.total` é a soma exata das linhas `curricular` e `aee_complementar`.
- Valores monetários retornados como number; `inadimplencia` como number (1 casa) ou `null`.

### Mensagens de erro

| Situação | Mensagem |
|----------|----------|
| Sem escola | `Selecione uma unidade escolar` |
| Sem pessoa | `Usuário não identificado` |
| Sem permissão financeira | `Acesso negado: permissão insuficiente` |
| Escola fora do escopo | `Acesso negado: escola não permitida` (vindo de `validarEscolaDaPessoa`) |
| Falha de banco | `Não foi possível carregar os dados financeiros` |

---

## 2. Funções puras compartilhadas

**Arquivo**: `src/lib/faturamento-calculo.ts` (módulo neutro, sem `'use server'`)

### 2.1 Tipos e classificação

```ts
export type TipoCobranca = 'curricular' | 'aee_complementar'
export type FiltroTipoCobranca = 'todas' | TipoCobranca

export function classificarTipoCobranca(tiposTurma: unknown): TipoCobranca
export function rotuloTipoCobranca(tipo: TipoCobranca): 'Curricular' | 'AEE e Complementares'
```

- `classificarTipoCobranca`: `classificarTurma(tiposTurma)` (`src/lib/matriculas-regras.ts`) em `('aee', 'complementar')` → `'aee_complementar'`; caso contrário `'curricular'`.
- `rotuloTipoCobranca`: `'curricular' → 'Curricular'`; `'aee_complementar' → 'AEE e Complementares'`.

### 2.2 Datas locais

```ts
export function somarDiasISO(dataISO: string, dias: number): string
export function diferencaDiasISO(deISO: string, ateISO: string): number
export function partesDataISO(dataISO: string): { ano: number; mes: number; dia: number }
```

- `somarDiasISO`: usa `Date(ano, mes - 1, dia + dias)` local e formata `YYYY-MM-DD`.
- `diferencaDiasISO`: diferença inteira em dias (`ate - de`) usando componentes UTC para evitar DST.
- Reutilizar `hojeISO()` existente (data local).

### 2.3 Resumo financeiro da aba

```ts
export interface ParcelasResumoInput {
  valor: number
  vencimento: string
  situacao: 'pendente' | 'pago' | 'cancelado' | 'isento'
  pago_em: string | null
  tipo_cobranca: TipoCobranca
  aluno_nome: string
  turma_nome: string
  id: string
  vencimento: string
}

export interface ResumoFinanceiroOpcoes {
  hoje: string                 // YYYY-MM-DD
  ano: number                  // ano letivo selecionado (4 dígitos)
  mesReferencia: number        // 1..12
  tipo: FiltroTipoCobranca
}

export function calcularResumoFinanceiro(
  parcelas: ParcelaFinanceira[],
  opcoes: ResumoFinanceiroOpcoes
): {
  kpis: DashboardFinanceiroKpis
  serieMensal: DashboardFinanceiroSerieItem[]
  visaoGlobal: DashboardFinanceiroVisaoGlobal
  vencidas: DashboardFinanceiroVencidaItem[]
  proximosVencimentos: DashboardFinanceiroProximoItem[]
}
```

Regras exatas em [data-model.md](../data-model.md) §5. Observações contratuais:
- `kpis`, `serieMensal` e cards `vencidas`/`proximosVencimentos` respeitam `tipo`.
- `visaoGlobal` ignora `tipo`.
- `serieMensal` sempre tem 12 itens quando o ano existe; `previsto`/`recebido` são `null` quando não há valor/movimento naquele mês.
- Arredondamento monetário: `Math.round(v * 100) / 100` (padrão já usado em `getVisaoGeral`).
- `inadimplencia`: `null` se `previstoMes === 0`; senão `Math.round((vencidoMes / previstoMes) * 1000) / 10` (1 casa).
- `dias_atraso` = `diferencaDiasISO(vencimento, hoje)`.
- Ordenações e limites conforme data-model (§5.4/§5.5).

### 2.4 Filtro de Cobranças (compartilhado com a action de Faturamento)

```ts
export function filtrarParcelasCobrancas(
  parcelas: ParcelaFinanceira[],
  filtros: {
    situacao: FiltroSituacaoCobranca
    tipo?: FiltroTipoCobranca
    busca?: string
    competenciaDe?: string
    competenciaAte?: string
    hoje: string
  }
): ParcelaFinanceira[]
```

- Mantém a ordem de entrada (a action ordena por `vencimento` crescente antes de chamar).
- Exclui nada por situação `cancelado`/`isento` a menos que o filtro peça `canceladas`/`isentas`; `todas` inclui todos (comportamento atual).
- `a_vencer` mantém `derivada === 'pendente'` (vencimento >= hoje).
- `em_aberto` mantém `derivada === 'pendente' || derivada === 'vencida'` (comportamento atual).
- `busca` compara `aluno_nome + responsavel_nome` em minúsculas; o caller deve passar `responsavel_nome` (incluir no tipo de input ou parâmetro separado).
- Tipo `todas`/ausente não restringe.

---

## 3. Extensão de `listarCobrancas`

**Arquivo**: `src/lib/actions/faturamento.ts`

```ts
export async function listarCobrancas(
  schoolId: string | null,
  filtros: FiltrosCobrancas,
  pessoaId?: string | null
): Promise<{ total: number; itens: CobrancaItem[] }>
```

Mudanças contratuais:
- `FiltrosCobrancas.situacao` aceita `'a_vencer'`.
- `FiltrosCobrancas.tipo?: 'todas' | 'curricular' | 'aee_complementar'` (default `'todas'`).
- `pessoaId`: **obrigatório na prática** — a action chama `validarPermissaoServer(pessoaId || '', 'faturamento.cobrancas', 'visualizar')` (que exige pessoa; vazio/negado lança `Acesso negado: permissão insuficiente`) e `validarEscolaDaPessoa(pessoaId, schoolId)`. O componente `CobrancasClient` atualizado passa `pessoaId || null`; se `pessoaId` nulo, a action lança erro de acesso.
- Carregamento: planos do ano/escola → matrículas com `aluno(nome_completo)` e `turma(nome, tipos_turma)` → mensalidades do plano → montar `ParcelaFinanceira[]` com `tipo_cobranca` classificado → ordenar por `vencimento` ascendente → `filtrarParcelasCobrancas` (situação/tipo/busca/competência) → mapear para `CobrancaItem[]` (inclui `tipo_cobranca`) → paginar 10.
- Retorno, paginação e `total` preservam o comportamento atual; `total` passa a refletir o filtro de tipo.
- Sem plano/matrícula → `{ total: 0, itens: [] }`.
- Erros: mesmas mensagens atuais; falha de permissão/escopo propaga `Acesso negado: ...`.

---

## 4. Registry do Dashboard (`src/lib/dashboard-config.ts`)

Adicionar `financeiro` em `DashboardTabId` e as visualizações:

| id | label | type | permissão | tooltip (texto exato) |
|----|-------|------|-----------|-----------------------|
| `financeiro.previsto-mes` | Previsto no mês | kpi | `faturamento.visao-geral` | "Total que deveria ser recebido com vencimento neste mês, sem contar parcelas canceladas ou isentas." |
| `financeiro.recebido-mes` | Recebido no mês | kpi | `faturamento.visao-geral` | "Total efetivamente pago neste mês, pela data em que o pagamento ocorreu. Baixas retroativas entram no mês do pagamento real." |
| `financeiro.em-aberto` | Em aberto | kpi | `faturamento.visao-geral` | "Total pendente, com vencimento ainda por vir." |
| `financeiro.vencido` | Vencido | kpi | `faturamento.visao-geral` | "Total pendente com vencimento já passado." |
| `financeiro.inadimplencia` | Inadimplência | kpi | `faturamento.visao-geral` | "Percentual do previsto do mês que está vencido e não foi pago." |
| `financeiro.grafico-mensal` | Previsto x Recebido por mês | chart | `faturamento.visao-geral` | "Compara, mês a mês do ano letivo, o valor previsto por vencimento e o valor recebido pela data efetiva de pagamento. Parcelas canceladas ou isentas não entram." |
| `financeiro.visao-global` | Visão global e por tipo | card | `faturamento.visao-geral` | "Composição da cobrança da escola por tipo (Curricular e AEE e Complementares) e Total, sempre considerando todos os tipos, independentemente do filtro. Parcelas canceladas ou isentas não entram." |
| `financeiro.vencidas` | Vencidas em destaque | card | `faturamento.cobrancas` | "Até 5 parcelas vencidas com vencimento no mês de referência, ordenadas pelo maior tempo de atraso. Use \"Ver todas\" para abrir Cobranças filtradas." |
| `financeiro.proximos-vencimentos` | Próximos vencimentos | card | `faturamento.cobrancas` | "Parcelas pendentes com vencimento entre hoje e os próximos 6 dias (7 datas, incluindo hoje), ordenadas pela data de vencimento." |

- `defaultActive: true` para todas.
- Aba: `{ id: 'financeiro', label: 'Financeiro', order: 4, visualizations: FINANCEIRO }` (preserva Visão Geral, Acadêmico e Alertas como estão).
- Permissões usam labels de domínio:
  - `faturamento.visao-geral` → `label: 'Faturamento — Visão Geral'`
  - `faturamento.cobrancas` → `label: 'Faturamento — Cobranças'`
- `salvarDashboardPreferencias` continua sem alteração de assinatura; validação aceita os novos ids via `DASHBOARD_VISUALIZATION_IDS` (automático).
