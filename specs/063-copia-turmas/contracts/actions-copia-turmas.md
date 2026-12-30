# Contract: Actions e Módulo Neutro da Cópia de Turmas

**Módulo de actions**: `src/lib/actions/turmas-copia.ts` (`'use server'`)
**Módulo neutro**: `src/lib/turmas-copia.ts` (sem `'use server'`)
**Recurso de permissão**: `gestao-turmas.turmas` (ação `criar`)
**Tela**: `/gestao-turmas/turmas` (botão "Copiar Turmas")
**Migration**: `supabase-migrations/turmas_copia.sql`

Todas as actions recebem `pessoaId` obrigatório, validam permissão e escopo de escola no servidor e lançam `Error` com mensagem de domínio quando a validação global falha. Falhas por turma **não** lançam: são retornadas em `ResultadoCopiaTurmas.naoCopiadas`. Leituras não geram auditoria; a action de cópia gera os registros descritos em [data-model.md §5](../data-model.md).

## 1. Módulo neutro `src/lib/turmas-copia.ts`

Exporta tipos, constantes e funções puras (sem acesso a banco). Também usável pelo cliente (UI) — não importa nada de `'use server'` nem Supabase.

```ts
export const RECURSO_TURMAS = 'gestao-turmas.turmas'
export const MODULO_AUDITORIA_TURMAS = 'Turmas'

export const MENSAGEM_INFORMATIVO_MATRICULAS =
  'As matrículas dos alunos não são copiadas. Para rematricular os alunos no novo ano letivo, utilize a tela de Rematrículas.'

export const MENSAGEM_PREREQUISITO_COPIA =
  'Para copiar turmas, é necessário haver um ano letivo encerrado e outro ativo na escola.'

export const MENSAGEM_SELECIONAR_UNIDADE =
  'Selecione uma Unidade Escolar específica para copiar turmas.'

export function montarPerguntaConfirmacao(quantidade: number, anoLetivoAtivo: string): string
// => `Deseja continuar com a cópia de ${quantidade} turmas para o ano letivo ${anoLetivoAtivo}?`

export function normalizarNomeTurma(nome: string): string
// => nome.trim().toLocaleLowerCase('pt-BR')  (sem colapsar espaços internos)

export function vincularAtivoNaData(
  link: { data_inicio: string; data_encerramento: string | null },
  dataEncerramentoAnoOrigem: string
): boolean
// => data_inicio <= D && (data_encerramento == null || data_encerramento >= D)

export function rotuloMotivoNaoCopia(motivo: MotivoNaoCopiaTurma): string
export function rotuloMotivoDisciplina(motivo: MotivoDisciplinaNaoCopiada): string
```

### Tipos exportados

```ts
export type AnoLetivoCopia = {
  id: string
  descricao: string
  dataInicio: string
  dataTermino: string
}

export type PreRequisitosCopiaTurmas = {
  podeCopiar: boolean
  anosEncerrados: AnoLetivoCopia[]
  anoAtivo: AnoLetivoCopia | null
}

export type TurmaCopiaLista = {
  id: string
  nome: string
  etapaNome: string | null
  turnos: string[]
  tiposTurma: string[]
  ativo: boolean
  fechada: boolean
}

export type CopiarTurmasInput = {
  schoolId: string
  anoLetivoOrigemId: string
  anoLetivoDestinoId: string
  turmaIds: string[]
  copiarDisciplinas: boolean
  copiarProfissionais: boolean
  pessoaId: string
}

export type MotivoNaoCopiaTurma =
  | 'turma_invalida'
  | 'ja_copiada'
  | 'etapa_indisponivel'
  | 'nome_duplicado'
  | 'erro'

export type MotivoDisciplinaNaoCopiada = 'sem_matriz_ativa' | 'item_ausente_matriz'

export type TurmaCopiada = { origemId: string; novaTurmaId: string; nome: string }
export type TurmaNaoCopiada = { origemId: string; nome: string; motivo: MotivoNaoCopiaTurma; detalhe?: string }
export type DisciplinaNaoCopiada = {
  turmaOrigemId: string
  turmaNome: string
  itemNome: string
  motivo: MotivoDisciplinaNaoCopiada
}

export type ResultadoCopiaTurmas = {
  anoLetivoOrigem: { id: string; descricao: string }
  anoLetivoDestino: { id: string; descricao: string }
  opcoes: { copiarDisciplinas: boolean; copiarProfissionais: boolean }
  totalSelecionadas: number
  copiadas: TurmaCopiada[]
  naoCopiadas: TurmaNaoCopiada[]
  disciplinasNaoCopiadas: DisciplinaNaoCopiada[]
  totalCopiadas: number
  totalNaoCopiadas: number
}
```

**Regras dos helpers**:
- `normalizarNomeTurma`: `trim` + minúsculas `pt-BR`, sem alterar espaços internos (FR-028).
- `vincularAtivoNaData`: comparação lexicográfica de datas ISO `YYYY-MM-DD`; `data_encerramento` nula = sem término; término igual a `D` = ativo em `D` (FR-025).
- Rótulos:
  - `ja_copiada` → "Turma já copiada anteriormente para este ano letivo."
  - `etapa_indisponivel` → "Etapa inativa ou não cadastrada no novo ano letivo."
  - `nome_duplicado` → "Já existe uma turma com este nome no novo ano letivo."
  - `turma_invalida` → "Turma não encontrada ou não pertence a esta escola/ano letivo de origem."
  - `erro` → "Não foi possível copiar a turma."
  - `sem_matriz_ativa` → "Não há matriz curricular ativa para a etapa no novo ano letivo."
  - `item_ausente_matriz` → "Disciplina não existe na matriz curricular do novo ano letivo."

## 2. Validação comum às três actions

Ordem executada no servidor antes de qualquer leitura/escrita:

1. `if (!pessoaId) throw new Error('Acesso negado: permissão insuficiente')`.
2. `await validarPermissaoServer(pessoaId, 'gestao-turmas.turmas', 'criar')` (superadmin passa; usuário sem permissão recebe `'Acesso negado: permissão insuficiente'`).
3. `if (!schoolId) throw new Error('Selecione uma Unidade Escolar específica para copiar turmas.')`.
4. `await validarEscolaDaPessoa(pessoaId, schoolId)` (usuário de escola só acessa a própria; superadmin livre).

A permissão e o vínculo com a escola são validados em todas as actions (inclusive nas leituras do fluxo de cópia), pois o usuário sem permissão de criar turmas não pode executar o fluxo.

---

## 3. `verificarPreRequisitosCopiaTurmas`

```ts
export async function verificarPreRequisitosCopiaTurmas(
  schoolId: string,
  pessoaId: string
): Promise<PreRequisitosCopiaTurmas>
```

**Comportamento**:
- Validação comum (§2).
- Consulta `academico_anos_letivos` da escola com `status IN ('encerrado','ativo')`, ordenado por `descricao DESC`.
- `anosEncerrados` = todas as linhas `status = 'encerrado'` (ordem `descricao DESC`).
- `anoAtivo` = primeira linha `status = 'ativo'` na ordenação (mais recente), ou `null`.
- `podeCopiar = anosEncerrados.length > 0 && anoAtivo !== null`.
- **Não** lança erro por ausência de anos — ausência vira `podeCopiar = false` (a UI mostra o alerta de pré-requisito e não abre o modal).
- Retorno em ordem estável (`anosEncerrados[0]` é o mais recente, pré-selecionado pela UI).

**Erros**: apenas validação comum (permissão, escola, sessão).

**Auditoria**: nenhuma.

---

## 4. `listarTurmasCopia`

```ts
export async function listarTurmasCopia(
  schoolId: string,
  anoLetivoOrigemId: string,
  pessoaId: string
): Promise<TurmaCopiaLista[]>
```

**Comportamento**:
- Validação comum (§2).
- Valida o ano de origem:
  - não encontrado/escola diferente → `throw new Error('Ano letivo de origem inválido para esta escola.')`;
  - `status !== 'encerrado'` → `throw new Error('Selecione um ano letivo encerrado para copiar as turmas.')`.
- Consulta `turmas` da escola + `ano_letivo_id = anoLetivoOrigemId`, com a etapa principal (`academico_etapas_ensino(etapa_nome)`), ordenado por `nome` (crescente; critério estável). Inclui turmas ativas, inativas e fechadas (`fechada = true`).
- Normaliza no retorno:
  - `etapaNome = etapa?.etapa_nome ?? null`;
  - `turnos = (turnos ?? []).map(t => t.turno).filter(Boolean)` (o JSONB guarda `{ turno, horario_inicial, horario_final }`);
  - `tiposTurma = tipos_turma ?? []`;
  - `ativo = !!t.ativo`; `fechada = !!t.fechada`.
- Paginação com `.range()` em blocos de 1.000 se necessário; deduplicar por `id` preservando a ordem.
- Leitura não altera nenhum dado.

**Erros**: validação comum + ano inválido/não encerrado.

**Auditoria**: nenhuma.

---

## 5. `copiarTurmas`

```ts
export async function copiarTurmas(input: CopiarTurmasInput): Promise<ResultadoCopiaTurmas>
```

### 5.1 Entrada

| Campo | Tipo | Regra |
|-------|------|-------|
| `schoolId` | `string` | Obrigatório; escola selecionada. |
| `anoLetivoOrigemId` | `string` | Obrigatório; ano `encerrado` da escola. |
| `anoLetivoDestinoId` | `string` | Obrigatório; ano `ativo` da escola; diferente da origem. |
| `turmaIds` | `string[]` | Obrigatório, não vazio; IDs das turmas do ano de origem (ordem de processamento preservada; duplicatas removidas mantendo a primeira ocorrência). |
| `copiarDisciplinas` | `boolean` | `input.copiarDisciplinas === true`; default `false` se ausente. |
| `copiarProfissionais` | `boolean` | `input.copiarProfissionais === true`; default `false` se ausente. |
| `pessoaId` | `string` | Obrigatório; operador (perfil com `gestao-turmas.turmas` → `criar`, ou Superadmin). |

### 5.2 Validações globais (lançam `Error` antes de qualquer escrita)

Ordem:
1. Validação comum (§2) — `pessoaId` presente, permissão `criar`, `schoolId` presente, `validarEscolaDaPessoa`.
2. `turmaIds` deve ser array de strings não vazio após dedupe → senão `throw new Error('Selecione ao menos uma turma para copiar.')`.
3. Carregar anos de origem/destino (da escola):
   - origem inexistente ou de outra escola → `'Ano letivo de origem inválido para esta escola.'`;
   - origem com `status !== 'encerrado'` → `'O ano letivo de origem precisa estar encerrado para copiar as turmas.'`;
   - destino inexistente ou de outra escola → `'Ano letivo de destino inválido para esta escola.'`;
   - destino com `status !== 'ativo'` → `'O ano letivo de destino precisa estar ativo para receber as turmas.'`;
   - origem e destino iguais → `'O ano letivo de origem e o de destino devem ser diferentes.'`.

### 5.3 Execução

1. **Pré-carga em lote** (escopo escola + anos):
   - turmas de origem (`id`, `nome`, `etapa_ensino_id`, `etapas_ensino_ids`, `multietapa`, colunas de configuração, `*`) para os `turmaIds` que pertencem à escola/ano de origem;
   - turmas já existentes no destino: `id`, `nome`, `turma_origem_id` (todas da escola/ano de destino) → conjunto de nomes normalizados e mapa `origemId → destinoId`;
   - etapas da escola no ano de destino (todas) e etapas das turmas de origem (código/nome); montar mapa de etapas ativas do destino por `etapa_codigo`;
   - `turmas_multietapa` das turmas de origem; subetapas das etapas de destino (se houver `multietapa_subetapas_ids`);
   - se `copiarDisciplinas`: itens de `turmas_disciplinas` das turmas de origem + seus `academico_matriz_disciplinas` + matriz/etapa e nomes; itens das matrizes ativas de destino para as etapas mapeadas (mapa chave → item de destino id);
   - se `copiarProfissionais`: vínculos `turmas_profissionais` das turmas de origem.
   - Leituras em blocos (`.in` ≤ 200 IDs; `.range()` de 1.000 quando necessário).
2. **Loop** sobre `turmaIds` na ordem recebida, aplicando a ordem de checagem do data-model §4:
   - ID inexistente/não pertence à escola/ano → `naoCopiadas.push({ origemId, nome: nome encontrado ?? 'Turma não encontrada', motivo: 'turma_invalida' })` (quando não há nome, usar `'Turma não encontrada'`);
   - já copiada (mapa `origemId → destinoId` ou `23505`) → `ja_copiada`;
   - etapa indisponível (principal ou multietapa) → `etapa_indisponivel` com `detalhe: 'Etapa(s): {nomes}'`;
   - nome duplicado (conjunto normalizado) → `nome_duplicado`;
   - inserir turma nova (colunas de data-model §3.3, `turma_origem_id = origem.id`, `ano_letivo_id = destino`, `ativo = true`, `fechada = false`, `chamada_bloqueada = false`, `codigo_inep = null`);
   - inserir `turmas_multietapa` remapeadas (quando houver etapas extras);
   - se `copiarDisciplinas`: montar as disciplinas de destino (interseção dos itens de origem mapeados para itens existentes nas matrizes ativas da etapa de destino), inserir em `turmas_disciplinas` (sem duplicatas) e acumular `naoCopiadas` de disciplinas (`sem_matriz_ativa` / `item_ausente_matriz`) **somente** se a turma for copiada com sucesso;
   - se `copiarProfissionais`: filtrar vínculos por `vincularAtivoNaData(link, anoOrigem.data_termino)`, deduplicar por `(person_id, vinculo_profissional_id ?? '')`, mapear `disciplinas_ids` para os IDs de itens de destino que foram copiados para a turma, copiar `atividades_ids`, inserir com `data_inicio = anoDestino.data_inicio`, `data_encerramento = null`, `ativo = true`;
   - em falha após o insert da turma: excluir a turma criada (cascata nos filhos), registrar `naoCopiadas` com motivo `erro` e `detalhe: mensagem resumida`, não interromper o lote;
   - em sucesso: adicionar nome normalizado ao conjunto do destino; registrar auditoria individual da turma; adicionar a `copiadas`.
3. **Auditoria da operação** (§ data-model §5.1) após o loop, independentemente de `totalCopiadas` ser 0.
4. Retornar `ResultadoCopiaTurmas` com totais e listas na ordem de processamento (disciplinas na ordem da turma e da origem).

### 5.4 Garantias

- Nenhuma escrita em registros do ano de origem (turmas, disciplinas, profissionais, matrículas etc.).
- Nenhuma escrita fora de `turmas`, `turmas_disciplinas`, `turmas_profissionais`, `turmas_multietapa` (novas turmas) e `auditoria`.
- `copiarDisciplinas = false` → zero inserts em `turmas_disciplinas` e `disciplinasNaoCopiadas = []`.
- `copiarProfissionais = false` → zero inserts em `turmas_profissionais`.
- Sem `copiarDisciplinas`, profissionais copiados ficam com `disciplinas_ids = []`.
- Resultado sempre com arrays (nunca `undefined`) e totais coerentes.
- Erros globais (permissão, validação, falha de leitura inicial) lançam `Error` e não deixam registros criados.

### 5.5 Erros lançados (resumo)

| Situação | Mensagem |
|----------|----------|
| Sem `pessoaId` / sem permissão `criar` | `Acesso negado: permissão insuficiente` |
| Escola ausente | `Selecione uma Unidade Escolar específica para copiar turmas.` |
| Pessoa de outra escola | Erro de sessão/escopo do helper `validarEscolaDaPessoa` (`SessaoError`) |
| Sem turmas selecionadas | `Selecione ao menos uma turma para copiar.` |
| Origem inválida (inexistente/outra escola) | `Ano letivo de origem inválido para esta escola.` |
| Origem não encerrada | `O ano letivo de origem precisa estar encerrado para copiar as turmas.` |
| Destino inválido (inexistente/outra escola) | `Ano letivo de destino inválido para esta escola.` |
| Destino não ativo | `O ano letivo de destino precisa estar ativo para receber as turmas.` |
| Origem igual a destino | `O ano letivo de origem e o de destino devem ser diferentes.` |

### 5.6 Exemplo de retorno

```ts
{
  anoLetivoOrigem: { id: '...', descricao: '2025' },
  anoLetivoDestino: { id: '...', descricao: '2026' },
  opcoes: { copiarDisciplinas: true, copiarProfissionais: true },
  totalSelecionadas: 3,
  copiadas: [
    { origemId: 't1', novaTurmaId: 'n1', nome: '1º Ano A' },
    { origemId: 't2', novaTurmaId: 'n2', nome: '2º Ano A' },
  ],
  naoCopiadas: [
    { origemId: 't3', nome: '3º Ano A', motivo: 'etapa_indisponivel', detalhe: 'Etapa(s): 3ª Série' },
  ],
  disciplinasNaoCopiadas: [
    { turmaOrigemId: 't1', turmaNome: '1º Ano A', itemNome: 'Língua Inglesa', motivo: 'item_ausente_matriz' },
  ],
  totalCopiadas: 2,
  totalNaoCopiadas: 1,
}
```

## 6. Fora do escopo / sem alterações

- `createTurma`, `updateTurma`, `deleteTurma`, `toggleTurmaAtiva` e demais actions de `src/lib/actions/turmas.ts` não mudam de contrato.
- Não há novos recursos de permissão, rotas, módulos de aba, nem alterações no Censo ou em `require`/middleware.
- Nenhuma nova dependência npm.
