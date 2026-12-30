# Contract: Módulo neutro e Server Actions — Composição da Turma

**Feature**: `specs/068-turma-multietapa-subetapas`  
**Refs**: [spec.md](../spec.md) → [data-model.md](../data-model.md) → [plan.md](../plan.md)

## 1. Módulo neutro `src/lib/turma-composicao.ts`

Sem `'use server'`, sem Supabase, sem APIs de navegador/servidor e **sem imports com alias** (`@/...`), para ser importável por client components, Server Actions e smoke Node. Pode conter apenas tipos/constantes/funções puras (sem enums TS que impeçam type stripping, se possível).

### 1.1 Constantes e mapa

```ts
export const CODIGOS_ETAPA_MULTIETAPA = [3, 22, 56, 72] as const
export type CodigoEtapaMultietapa = (typeof CODIGOS_ETAPA_MULTIETAPA)[number]

export const ETAPAS_COMPONENTES_POR_MULTIETAPA: Record<number, readonly number[]> = {
  3: [1, 2],
  22: [14, 15, 16, 17, 18, 19, 20, 21, 41],
  56: [1, 2, 14, 15, 16, 17, 18, 19, 20, 21, 41],
  72: [69, 70],
}

export const CODIGOS_INFANTIL = [1, 2, 3] as const
export const CODIGOS_AGREGADA_INFANTIL = [1, 2, 3] as const // usados para isInfantil
```

### 1.2 Tipos principais

```ts
export type SubetapaOpcao = {
  id: string
  etapaEnsinoId: string
  nome: string
}

export type DisciplinaOpcao = {
  id: string // matriz_disciplina_id
  nome: string // nome da disciplina ou do campo de experiência
  disciplinaId?: string | null
  campoExperienciaId?: string | null
}

export type EstruturaEtapaTurma = {
  etapaId: string
  codigo: number
  nome: string
  subetapas: SubetapaOpcao[]
  disciplinas: DisciplinaOpcao[]
  temMatrizAtiva: boolean
}

export type SelecaoComposicaoTurma = {
  multietapa: boolean
  etapaPrincipalId: string | null
  componentesIds: string[]
  subetapasPorEtapa: Record<string, string[]>
  disciplinasPorEtapa: Record<string, string[]>
}

export type ContextoValidacaoComposicao = {
  estruturaPorEtapa: Record<string, EstruturaEtapaTurma>
  exigirDisciplinas: boolean
}

export type ErroComposicaoTurma = {
  codigo:
    | 'etapa_principal_obrigatoria'
    | 'etapa_principal_invalida'
    | 'etapa_multietapa_invalida'
    | 'etapa_componente_obrigatoria'
    | 'etapa_componente_invalida'
    | 'subetapa_obrigatoria'
    | 'subetapa_invalida'
    | 'disciplina_obrigatoria'
    | 'disciplina_invalida'
    | 'disciplina_sem_matriz'
    | 'selecao_orfa'
  campo: 'etapa_principal' | 'componentes' | 'subetapas' | 'disciplinas'
  etapaId?: string
  etapaNome?: string
  mensagem: string
}
```

### 1.3 Funções exportadas

| Função | Contrato |
|--------|----------|
| `etapasComponentesElegiveis(codigoPrincipal: number \| null \| undefined): number[]` | Retorna cópia ordenada do mapa para o código; `[]` se ausente/não multietapa. |
| `ehEtapaMultietapa(codigo: number \| null \| undefined): boolean` | `true` se código ∈ `{3,22,56,72}`. |
| `ordenarEtapasPorCodigo<T extends { codigo: number }>(etapas: T[]): T[]` | Ordem crescente de `codigo`. |
| `calcularExigirDisciplinas(tiposTurma: string[] \| null \| undefined, codigoPrincipal: number \| null \| undefined): boolean` | Regra atual: `isCurricular && !isInfantil` (`isInfantil` = código 1, 2 ou 3). |
| `formasOrganizacaoCompativeis(codigosComponentes: number[], formasDisponiveis: string[], formasPorEtapa: Record<string, Set<number>>): string[]` | Em multietapa, retorna apenas as formas presentes em **todas** as Etapas componentes selecionadas (interseção), preservando a ordem de `formasDisponiveis`; sem componentes, `[]`. |
| `agruparSubetapasPorEtapa(subetapas: SubetapaOpcao[], selecionadasIds: string[]): Record<string, string[]>` | Agrupa IDs selecionados pela `etapaEnsinoId` da Subetapa; ignora IDs não encontrados. |
| `subetapasOrfas(subetapas: SubetapaOpcao[], selecionadasIds: string[], etapasPermitidasIds: string[]): string[]` | IDs selecionados cuja Subetapa não pertence às Etapas permitidas (ou não encontrados), preservando a ordem de `selecionadasIds`. |
| `validarComposicaoTurma(selecao: SelecaoComposicaoTurma, contexto: ContextoValidacaoComposicao): ErroComposicaoTurma[]` | Aplica todas as regras da seção 4 do [data-model.md](../data-model.md#4-regras-de-validação-e-mensagens-canônicas) e retorna lista vazia se válido, na ordem: principal → componentes → Subetapas por Etapa → Disciplinas por Etapa → órfãs. |
| `mensagemComposicaoTurma(erro: ErroComposicaoTurma): string` | Retorna `erro.mensagem` (helper para toast/UI). |
| `achatarSubetapasPorEtapa(mapa: Record<string, string[]>): string[]` | União deduplicada (ordem de inserção) para o payload `multietapa_subetapas_ids`. |
| `achatarDisciplinasPorEtapa(mapa: Record<string, string[]>): string[]` | União deduplicada (ordem de inserção) para o payload `disciplinas`. |

### 1.4 Invariantes do módulo

- Funções determinísticas, sem I/O, sem mutar as entradas.
- `validarComposicaoTurma` é a **única** fonte das regras de composição; cliente e servidor devem chamá-la.
- Ordenação de mensagens estável para testabilidade.
- Nenhuma dependência de React/Next/Supabase.

---

## 2. Nova Server Action `getEstruturaEtapasTurma`

Arquivo: `src/lib/actions/turmas.ts`.

```ts
export type GetEstruturaEtapasTurmaInput = {
  schoolId: string | null
  anoLetivoId: string
  etapaIds: string[]
  pessoaId?: string | null
}

export async function getEstruturaEtapasTurma(
  input: GetEstruturaEtapasTurmaInput
): Promise<Record<string, EstruturaEtapaTurma>>
```

### Comportamento

1. Exige `schoolId` não vazio e `anoLetivoId` válido; se `pessoaId` for informado, chama `validarEscolaDaPessoa(pessoaId, schoolId)`; caso contrário, chama `exigirSessaoInterna({ tocarPresenca: false })` (consistente com `etapas-ensino.ts`). Valida que `anoLetivoId` pertence a `schoolId` em `academico_anos_letivos` (rejeitando ano de outra escola). Nunca aceita escola/ano de outra origem no retorno.
2. `etapaIds`: normaliza, deduplica, ignora strings vazias; se vazio, retorna `{}` (sem consultas).
3. Carrega `academico_etapas_ensino` com `.eq('school_id', schoolId)`, `.eq('ano_letivo_id', anoLetivoId)`, `.eq('ativa', true)`, `.in('id', lote)` (lotes ≤ 100), select `id, etapa_codigo, etapa_nome, ativa`. Etapas não encontradas/inativas são omitidas do retorno (o cliente as trata como inválidas/pendentes).
4. Carrega `academico_subetapas` por `etapa_ensino_id` das Etapas encontradas, ordenado por `nome`, e agrupa em `SubetapaOpcao[]` por Etapa.
5. Carrega `academico_matrizes_curriculares` ativas: `.eq('school_id', schoolId)`, `.eq('ano_letivo_id', anoLetivoId)`, `.eq('ativa', true)`, `.in('etapa_ensino_id', lotes)`, `order('created_at', asc).order('id', asc)`. Para cada Etapa, escolhe a **primeira** matriz ativa (determinístico).
6. Para as matrizes escolhidas, carrega `academico_matriz_periodos` por `matriz_id` e depois `academico_matriz_disciplinas` por `periodo_id` (lotes; paginação em blocos de 1.000 quando necessário) com:
   - `id, disciplina_id, campo_experiencia_catalogo_id, periodo_id, academico_disciplinas(nome), catalogo:academico_campos_experiencia_catalogo(campo_experiencia_id, campo:bncc_campos_experiencia(nome))`
   - Deduplica por Etapa pela chave `d:<disciplina_id>` ou `c:<campo_experiencia_catalogo_id>`, mantendo o primeiro `id` (matriz_disciplina_id) e o nome resolvido (`academico_disciplinas.nome` ou nome do campo; fallback `'Item curricular'`).
7. Retorna `Record<etapaId, EstruturaEtapaTurma>` com `codigo` numérico, `nome`, `subetapas`, `disciplinas`, `temMatrizAtiva` (`true` se ao menos uma matriz ativa encontrada; `disciplinas` pode ser `[]` se matriz sem itens).
8. Leitura best-effort? **Não**: erros de consulta devem lançar/falhar para a UI exibir `erroEstrutura` e bloquear o salvamento; nunca retornar estrutura parcial silenciosamente.

### Garantias

- Nenhuma chamada por item/Etapa no cliente além desta única action em lote.
- Nenhum dado de outra escola/ano é retornado.
- Mesma noção de matriz ativa/dedup usada na validação do servidor (seção 3.3).

---

## 3. Alterações em `getTurma`, `createTurma` e `updateTurma`

### 3.1 `getTurma(id, schoolId?)`

Contrato de retorno estendido (retrocompatível; campos novos):

```ts
type TurmaDetalhe = {
  turma: TurmaRow // select('*') já inclui multietapa_subetapas_ids etc.
  disciplinas: Array<{
    id: string
    turma_id: string
    matriz_disciplina_id: string
    etapa_ensino_id: string | null // NOVO: derivado da matriz do item
    nome: string | null // disciplina ou campo de experiência
  }>
  profissionais: ...
  multietapa: Array<{
    id: string
    turma_id: string
    etapa_ensino_id: string
    etapa_codigo: number | null // NOVO
    etapa_nome: string | null
    ativa: boolean | null // NOVO
  }>
  subetapas: Array<{ // NOVO
    id: string
    etapa_ensino_id: string
    nome: string
  }>
}
```

- `subetapas`: consulta `academico_subetapas` pelos IDs em `turma.multietapa_subetapas_ids` (select `id, etapa_ensino_id, nome`), retornando `[]` se vazio/ausente.
- `multietapa`: linhas de `turmas_multietapa` com join `academico_etapas_ensino(etapa_codigo, etapa_nome, ativa)`. **Fallback legado**: se a tabela retornar vazio, `turma.multietapa === true` e `turma.etapas_ensino_ids` contiver IDs além de `turma.etapa_ensino_id`, resolve esses IDs em `academico_etapas_ensino` e os devolve no array `multietapa` (com `id: ''` ou id sintético? Preferir consultar e usar o `id` real da Etapa; `turma_id` = turma.id; se a Etapa não existir, ignorar). Ordenar por `etapa_codigo` asc.
- `disciplinas`: manter `turma_id`, `matriz_disciplina_id`, `id`; adicionar `etapa_ensino_id` derivado da matriz (`matriz_disciplina → período → matriz`) e `nome` resolvido (mesmo critério de `getEstruturaEtapasTurma`). Se o item não tiver mais matriz/período acessível, `etapa_ensino_id: null` e nome `null` (o form tratará como pendência).
- `profissionais` e demais campos permanecem iguais.

### 3.2 Payload de `createTurma`/`updateTurma`

Campos já existentes, agora com semântica explícita:

```ts
type ComposicaoPayload = {
  etapa_ensino_id: string | null // principal
  multietapa: boolean
  etapa_agregada: string | null
  etapa_codigo: string | null
  tipos_turma: string[]
  disciplinas: string[] // matriz_disciplina_id achatados (todos os grupos)
  multietapa_etapas: string[] // IDs das Etapas componentes; [] em etapa única
  multietapa_subetapas_ids: string[] // IDs de TODAS as Subetapas da turma; [] se nenhuma
}
```

Regras de normalização no servidor (antes da validação):
- `multietapa = Boolean(data.multietapa)`.
- `componentes = multietapa ? dedup(data.multietapa_etapas) : []`.
- `subetapasSelecionadas = dedup(data.multietapa_subetapas_ids)`.
- `disciplinasSelecionadas = dedup(data.disciplinas)`.
- `etapas_ensino_ids` = `multietapa ? dedup([principal, ...componentes]) : [principal].filter(Boolean)`.
- Se `etapa_ensino_id` for nulo (AEE/Atividade Complementar sem etapa), composição deve ser vazia (`componentes=[]`, `subetapas=[]`, `disciplinas=[]`); `multietapa` não pode ser true sem etapa principal.

### 3.3 Validação autoritativa (`validarComposicaoTurmaNoServidor`)

Chamada interna (não exportada ou exportada apenas async na mesma action) executada em `createTurma` e `updateTurma` **após** as validações atuais (`validarPermWrite`, `validarMatrizTipoEtapa`, `validarAtividadesTurma`, ano letivo ativo/`garantirTurmaAberta`) e **antes de qualquer insert/update/auditoria**.

Algoritmo:
1. Determinar `schoolId` e `anoLetivoId`:
   - create: `data.school_id`, `data.ano_letivo_id`;
   - update: `anterior.school_id`, `anterior.ano_letivo_id` (não confiar em school/ano do payload).
2. Se `etapa_ensino_id` nulo: exigir que não haja `componentes`, `subetapas` nem `disciplinas`; retornar ok (tipos sem etapa).
3. Carregar do banco:
   - Etapas ativas da escola/ano por IDs presentes em `[principal, ...componentes]` (e, em etapa única, para verificar Subetapas da principal); verificar que principal está entre elas.
   - Subetapas de todas as Etapas permitidas (principal em única; componentes em multi) — e, para rejeitar subetapa de outra Etapa, também consultar as selecionadas por ID com `academico_subetapas` + `etapa_ensino_id` (em lote).
   - Matrizes ativas + itens das Etapas permitidas usando a **mesma** estratégia de `getEstruturaEtapasTurma` (primeira matriz ativa por Etapa, ordem determinística, rótulos/dedup). Montar `estruturaPorEtapa` (inclui também `temMatrizAtiva`).
4. Calcular `exigirDisciplinas = calcularExigirDisciplinas(tiposTurma, codigoPrincipal)` (regra atual).
5. Chamar `validarComposicaoTurma(selecao, { estruturaPorEtapa, exigirDisciplinas })`.
   - Para detecção de Subetapas de outra Etapa, `estruturaPorEtapa` deve conter também as Etapas donas das Subetapas selecionadas (se encontradas no banco) ou a validação pura deve receber o mapa de donos; ver `validarComposicaoTurma`: Subetapa selecionada cujo ID não está em `estruturaPorEtapa[permitida].subetapas` é `subetapa_invalida` — para isso, basta que o servidor carregue as Subetapas das Etapas permitidas e compare IDs; qualquer ID fora delas é inválido. (Para o cliente, `subetapasOrfas` cobre o mesmo caso.)
6. Se houver erros, lançar `new Error(erros[0].mensagem)` antes de qualquer escrita.

Observações:
- O servidor **não** aceita `estruturaPorEtapa` do payload; sempre consulta o banco.
- `componentes` devem ser Etapas ativas elegíveis pelo mapa (principal código no mapa). Em etapa única, componentes já foram normalizadas para `[]`.
- Em `updateTurma`, a validação usa `updateData` + `anterior` para campos atuais; se o payload não enviar algum dos campos de composição, usar `anterior` como fallback (comportamento atual de update parcial), mas o formulário sempre envia todos. Normalizar o estado final antes de validar.
- Erros devem ser jogados como `Error` com a mensagem canônica; o `TurmaForm` já captura e exibe `toast.error('Erro: ' + err.message)`.

### 3.4 `createTurma` / `updateTurma` — gravação

- `createTurma`:
  - mantém ordem atual: valida permissão, matriz, atividades, ano letivo ativo; adiciona validação de composição;
  - insere `turmas` incluindo `multietapa_subetapas_ids` normalizado e `etapas_ensino_ids` sincronizado;
  - insere `turmas_disciplinas` apenas com `disciplinas` normalizadas (vazio quando não aplicável);
  - insere `turmas_multietapa` somente com componentes (nenhuma linha em etapa única);
  - auditoria existente (`registrarTurma('criar', 'turmas', ...)`).
- `updateTurma`:
  - mantém `validarPermWrite`, `garantirTurmaAberta`, `validarMatrizTipoEtapa`, `validarAtividadesTurma` sobre estado final;
  - adiciona validação de composição;
  - atualiza `turmas` com `multietapa_subetapas_ids` normalizado, `multietapa`, `etapa_ensino_id`, `etapa_agregada`, `etapa_codigo`, `etapas_ensino_ids` sincronizado e demais campos;
  - sincroniza `turmas_disciplinas`: delete + insert das `disciplinas` normalizadas (como hoje);
  - sincroniza `turmas_multietapa`: delete + insert de `componentes` (como hoje; `[]` em etapa única limpa);
  - auditoria existente (`anterior`/`final`).
- Sem migration/RPC/trigger; nenhuma alteração de assinatura de retorno de `createTurma` (retorna a turma) e `updateTurma` (void).

### 3.5 Garantias de segurança e integridade

- Toda escrita continua validando permissão (`gestao-turmas.turmas` criar/editar) e escopo por escola; nenhum novo recurso de permissão.
- Nenhum insert/update/auditoria ocorre se a validação de composição falhar.
- `etapa_ensino_id` principal nunca é substituída por componente; `etapas_ensino_ids` mantém principal + componentes para leitores existentes.
- Se `schoolId`/`anoLetivoId` não puderem ser resolvidos (turma inexistente etc.), manter mensagens atuais de erro.

---

## 4. Compatibilidade com cópia de turmas e Censo

- **Cópia de Turmas (`src/lib/actions/turmas-copia.ts`)**: sem alteração de código prevista. Verificado:
  - `extrasDaTurma` lê `turmas_multietapa` (fallback `etapas_ensino_ids` extras) e copia componentes;
  - `subetapasOrigemIds` usa `turma.multietapa_subetapas_ids` para todas as turmas (inclui etapa única agora); o loop remapeia cada Subetapa pela Etapa de origem e nome no destino;
  - disciplinas de `turmas_disciplinas` já são remapeadas por `chaveDoItemMatriz` e `origemEtapaId` derivado da matriz; o checkbox existente de copiar disciplinas continua valendo.
  - QA 3.12 deve cobrir: etapa única com Subetapas; multietapa EI com Subetapas; multietapa EF com Disciplinas por Etapa.
- **Censo (`censo.ts`, `censo-regras.ts`)**: sem alteração. A Etapa principal (`etapa_ensino_id`) e `etapa_agregada`/`etapa_codigo` permanecem a referência; componentes/Subetapas não alteram exportação/validação.
- **Outros consumidores de `etapas_ensino_ids`**: continuam recebendo `[principal, ...componentes]` em multietapa e `[principal]` em etapa única; nenhuma mudança de formato.

---

## 5. Auditoria e permissões

- `createTurma`/`updateTurma` mantêm `registrarTurma` no módulo `Turmas`, entidade `turmas`, com snapshot `anterior`/`final`; alterações em `multietapa_subetapas_ids`, `etapas_ensino_ids`, `multietapa` e `etapa_ensino_id` aparecem no diff automático do `registrarAuditoria`.
- `getEstruturaEtapasTurma` é leitura autenticada/escopada, não gera auditoria.
- Nenhuma nova rota, recurso ou ação de permissão.

---

## 6. Erros e mensagens

- Erros de validação de composição: mensagens canônicas do módulo neutro (seção 1), em português simples, identificando a Etapa quando aplicável.
- Erros de leitura da estrutura: `getEstruturaEtapasTurma` deve propagar a exceção; o `TurmaForm` mostra `erroEstrutura` no card correspondente e bloqueia o salvamento com toast ("Não foi possível carregar as etapas/subetapas da estrutura acadêmica. Tente novamente.").
- Erros de gravação: manter `catch` atual do `TurmaForm` (`Erro: ...`).

---

## 7. Invariantes verificáveis

1. Chamadas a `getEstruturaEtapasTurma` retornam apenas Etapas ativas da escola/ano informados; nenhuma Subetapa/Matriz de outra escola/ano.
2. `validarComposicaoTurma` rejeita 100% dos casos inválidos listados no data-model; servidor recusa antes de qualquer escrita.
3. `createTurma`/`updateTurma` persistem `etapas_ensino_ids` exatamente como `[principal, ...componentes]` (dedup) ou `[principal]`.
4. `multietapa_subetapas_ids` contém apenas Subetapas de Etapas permitidas (principal em única; componentes em multi).
5. `turmas_disciplinas` contém apenas itens de matriz ativa de Etapas permitidas; ≥ 1 por componente quando `exigirDisciplinas=true`.
6. Em etapa única, `turmas_multietapa` não tem linhas da turma.
7. A validação do servidor e a validação do cliente produzem os mesmos erros para o mesmo estado normalizado.
