# Contrato — Financeiro do Dashboard

**Feature**: 058-sessao-segura-financeiro-portal
**Escopo**: filtros, dependências, regras dos indicadores, DTO e RPC agregada.

## Filtros

```text
FiltrosFinanceiro = {
  anoLetivoId: string | null     // null = ano ativo resolvido pelo servidor
  periodo: 1 | 2 | ... | 12 | 'ano'  // padrão: mês atual
  tipo: 'todas' | 'curricular' | 'aee_complementar'  // padrão: todas
}
```

- O select “Período de referência” oferece Janeiro..Dezembro + “O ano inteiro”.
- O estado do cliente para ano é `null` até o usuário escolher; o valor efetivo exibido vem de `filtrosAplicados.anoLetivoId`. Não realimentar o estado com o valor resolvido para evitar segunda consulta.
- `ano` do ano letivo = ano civil extraído de `academico_anos_letivos.descricao`/`data_inicio` (regra atual), usado para delimitar o período e a série.

## Matriz de dependências

| Bloco | Afetado por `anoLetivoId` | Afetado por `periodo` | Afetado por `tipo` | Grupo de skeleton |
|---|---|---|---|---|
| 5 KPIs (Previsto, Recebido, Em aberto, Vencido, Inadimplência) | sim | sim | sim | `periodo` e `tipo` (ano: todos) |
| Gráfico Previsto x Recebido (12 meses) | sim | **não** (só destaque visual do mês) | sim | `tipo` |
| Vencidas em destaque | sim | sim | sim | `periodo` e `tipo` |
| Visão global e por tipo | sim | sim (todas as colunas) | **não** (sempre global) | `periodo` |
| Próximos vencimentos (hoje..hoje+6) | sim | **não** | sim | `tipo` |
| Pendência de responsável financeiro | sim | **não** | **não** | apenas `ano` |

Regra de aplicação:

- Mudança de ano → skeleton em todos os blocos.
- Mudança de período (mês ↔ mês ou mês ↔ ano) → skeleton apenas nos grupos `periodo`: KPIs, Vencidas e Visão global; gráfico apenas move o destaque; Próximos e Pendência estáveis.
- Mudança de tipo → skeleton em KPIs, gráfico, Vencidas e Próximos; Visão global e Pendência estáveis.
- Em troca rápida de filtros, somente a resposta da maior sequência é aplicada.

## Definições dos indicadores (todas em BRL, arredondadas a 2 casas)

Seja `P` o período selecionado (mês dentro do ano civil do ano letivo, ou `ano-01-01`..`ano-12-31`), `H` = data de “hoje”, `T` = tipo de cobrança selecionado (ou todas). Base sempre exclui `cancelado` e `isento`; `valor` = valor final (com desconto).

| Indicador | Filtro de linhas | Filtro de data | Observação |
|---|---|---|---|
| Previsto no período | `situacao IN ('pendente','pago')` | `vencimento ∈ P` | aplica `T` |
| Recebido no período | `situacao = 'pago'` | `pago_em ∈ P` | aplica `T`; inclui baixa de vencimento em outro mês |
| Em aberto | `situacao = 'pendente'` | `vencimento ∈ P` e `vencimento >= H` | aplica `T` |
| Vencido | `situacao = 'pendente'` | `vencimento ∈ P` e `vencimento < H` | aplica `T` |
| Inadimplência | — | — | `round(100 * Vencido / Previsto, 1)`; limitado a `[0,100]`; `null` se Previsto = 0 |

Rótulos dinâmicos: “Previsto no mês”/“Previsto no ano”, “Recebido no mês”/“Recebido no ano”, “Inadimplência do mês”/“Inadimplência do ano”; Em aberto e Vencido mantêm o nome e recebem tooltip com o período ativo.

## Blocos

### Visão global e por tipo

- Sempre global (independente de `T`): linhas `curricular`, `aee_complementar`, `total`.
- Colunas Previsto, Recebido, Vencido calculadas no período `P` com as mesmas regras acima.
- `total[campo] = linha[0][campo] + linha[1][campo]`.
- O card exibe aviso visível de que não muda com o filtro de Tipo.

### Série mensal (12 meses)

- Sempre os 12 meses do ano civil do ano letivo, filtrada por `T`.
- `previsto[m]`: mesma regra de Previsto com vencimento no mês `m`.
- `recebido[m]`: mesma regra de Recebido com `pago_em` no mês `m`.
- Valores zero viram `null` + flags `temPrevisto`/`temRecebido` false.
- O período não altera os dados; apenas o mês selecionado recebe destaque visual (nenhum no ano inteiro).

### Vencidas em destaque

- `situacao = 'pendente'`, `vencimento ∈ P`, `vencimento < H`, filtrado por `T`.
- Ordenado por `vencimento` asc, aluno, id; limite 5.
- Item: `{ id, aluno_nome, turma_nome, tipo_cobranca, tipo_label, valor, vencimento, dias_atraso }`.

### Próximos vencimentos

- `situacao = 'pendente'`, `vencimento` entre `H` e `H + 6 dias` inclusive, filtrado por `T`, escopo de planos do ano letivo.
- Ordenado por vencimento, aluno, id.
- Item: `{ id, aluno_nome, turma_nome, tipo_cobranca, tipo_label, valor, vencimento }`.
- Não muda com o período.

### Pendência de responsável financeiro

- Alunos distintos com matrícula `ativo = true`/`situacao = 'Ativo'` no ano letivo e sem vínculo `responsavel_alunos.responsavel_financeiro = true` com responsável ativo.
- Independe de período e tipo.
- Retorna quantidade + href `?pendencia=sem-responsavel&escola=...&ano=...`.

## DTO de resposta da action `getDashboardFinanceiro`

```ts
type DashboardFinanceiroData = {
  permitido: { visaoGeral: boolean; cobrancas: boolean }
  anosLetivos: { id: string; descricao: string; status: string }[]
  anoLetivoSelecionado: { id: string; descricao: string } | null
  filtrosAplicados: {
    anoLetivoId: string | null
    periodo: number | 'ano'   // substitui o atual mesReferencia
    tipo: FiltroTipoCobranca
  }
  kpis?: {
    previstoPeriodo: number
    recebidoPeriodo: number
    emAberto: number
    vencido: number
    inadimplencia: number | null
  }
  serieMensal?: { mes: number; label: string; previsto: number | null; recebido: number | null; temPrevisto: boolean; temRecebido: boolean }[]
  visaoGlobal?: {
    linhas: { tipo: 'curricular' | 'aee_complementar'; label: string; previstoPeriodo: number; recebidoPeriodo: number; vencido: number }[]
    total: { previstoPeriodo: number; recebidoPeriodo: number; vencido: number }
  }
  vencidas?: DashboardFinanceiroVencidaItem[]
  proximosVencimentos?: DashboardFinanceiroProximoItem[]
  pendenciaResponsavelFinanceiro?: { quantidade: number; href: string }
}
```

- Se o usuário não tem permissão de visão geral, os blocos correspondentes são omitidos; se não tem cobranças, `vencidas`/`proximosVencimentos` são omitidos.
- A action valida sessão, escola e permissões uma única vez e retorna apenas blocos permitidos.
- Entrada inválida (`periodo` fora de 1..12/`ano`, `tipo` fora do enum, ano letivo de outra escola) → normaliza para padrão ou rejeita; nunca acessa dados de outra escola.

## Contrato da RPC

```text
dashboard_financeiro_agregado(
  p_school_id UUID,
  p_ano_letivo_id UUID,
  p_mes_ref INT NULL,
  p_tipo TEXT,
  p_hoje DATE
) RETURNS JSONB
```

- `p_mes_ref NULL` = ano inteiro; caso contrário 1..12.
- Deve retornar os blocos `kpis`, `serieMensal`, `visaoGlobal`, `vencidas`, `proximosVencimentos`, `pendenciaResponsavelFinanceiro` (nomes de campos conforme `data-model.md`).
- `STABLE`, sem efeitos colaterais; execução restrita ao `service_role`; `search_path` fixo.
- Erro de parâmetro ou escola/ano inexistente retorna erro tratado; a action traduz para “Não foi possível carregar os dados financeiros”, preservando o erro real nos logs do servidor.

## Verificação de paridade

Para cada caso da massa de teste, o JSON da RPC deve ser igual ao resultado de `calcularResumoFinanceiro` adaptado ao período (regra TS de referência), salvo arredondamento de ponto flutuante normalizado para centavos. Casos mínimos em `quickstart.md` §3.
