# Contracts — Matrículas AEE/Complementares

**Feature**: 044-matriculas-aee-complementares | **Date**: 2026-10-24

Todos os contratos são Server Actions (`'use server'`, exportam apenas funções async). Erros são lançados com mensagem em português, seguindo o padrão do repo.

## 1. Tipos compartilhados

```ts
export type CategoriaTurma = 'curricular' | 'aee' | 'complementar' | 'outra'

export type VinculoAtivoAluno = {
  matriculaId: string
  turmaId: string
  turmaNome: string
  categoria: CategoriaTurma
  tipoCodigo: string
  turnos: string[]
  dias: string[]
  etapaNome: string | null
  dataMatricula: string | null
  situacao: string
}

export type PlanoCobrancaInput = {
  configurar: boolean
  valor_mensalidade: number
  dia_vencimento: number
  mes_inicial: number
  mes_final: number
  responsavel_id: string
}
```

## 2. `salvarMatriculaComPlano`

**Arquivo**: `src/lib/actions/matriculas-plano.ts`

```ts
export type SalvarMatriculaComPlanoInput = {
  modo: 'criar' | 'editar'
  matriculaId?: string
  matricula: {
    school_id?: string | null
    aluno_id: string
    ano_letivo_id: string
    turma_id: string
    etapa_ensino_id?: string | null
    subetapa_id?: string | null
    data_matricula: string
    forma_ingresso: string
    escolarizacao_externa: string
    observacoes?: string | null
    transporte_responsavel?: string
    transporte_veiculos?: unknown
    turma_multi?: string | null
    carga_horaria_iftp?: string | number | null
    aee_funcao_cognitiva?: boolean
    aee_vida_autonoma?: boolean
    aee_enriquecimento?: boolean
    aee_informatica?: boolean
    aee_libras?: boolean
    aee_portugues_sl?: boolean
    aee_soroban?: boolean
    aee_braille?: boolean
    aee_orientacao?: boolean
    aee_caa?: boolean
    aee_recursos?: boolean
    veiculo_bicicleta?: boolean
    veiculo_microonibus?: boolean
    veiculo_onibus?: boolean
    veiculo_tracao?: boolean
    veiculo_vans?: boolean
    veiculo_outro?: boolean
    veiculo_aqua_5?: boolean
    veiculo_aqua_15?: boolean
    veiculo_aqua_35?: boolean
    veiculo_aqua_mais?: boolean
  }
  plano?: PlanoCobrancaInput
}

export type SalvarMatriculaComPlanoResult = {
  matriculaId: string
  plano: PlanoDetalhado | null
  aviso?: string
}

export async function salvarMatriculaComPlano(
  input: SalvarMatriculaComPlanoInput,
  pessoaId?: string | null
): Promise<SalvarMatriculaComPlanoResult>
```

### Pré-condições

- `modo='criar'` exige permissão `gestao-academica.matriculas` `criar`.
- `modo='editar'` exige `gestao-academica.matriculas` `editar` e `matriculaId` válido.
- Se `plano` presente:
  - `plano.configurar=true` → `faturamento.cobrancas` `criar` (novo) ou `editar` (existente);
  - `plano.configurar=false` e já existe plano → `faturamento.cobrancas` `excluir`.
- O tipo da turma precisa permitir plano individual (`aee`/`complementar`) quando `plano.configurar=true`.
- `plano.responsavel_id` obrigatório quando configurar.
- `plano.valor_mensalidade > 0`.
- `1 <= dia_vencimento <= 31`.
- `1 <= mes_inicial <= mes_final <= 12`.
- Competências dentro de `data_inicio`/`data_termino` do ano letivo.

### Pós-condições

- Matrícula criada/atualizada com etapa coerente com o tipo.
- Plano criado/atualizado/removido conforme `plano`.
- Auditoria de matrícula e de plano registradas.
- `plano` ausente: nenhum plano é criado, alterado ou removido.

### Falhas

| Condição | Mensagem |
|---|---|
| Etapa ausente em turma que exige etapa (curricular ou tipo desconhecido) | `Selecione a etapa de ensino` |
| Turma sem turno | `A turma {nome} está sem turno cadastrado. Corrija o turno da turma antes de matricular.` |
| Segunda curricular | `Este aluno já possui uma matrícula ativa em turma Curricular ({turma})` |
| Mesma turma | `Este aluno já possui uma matrícula ativa nesta turma ({turma} — matrícula {codigo})` |
| Conflito turno/dia | `Conflito com a turma {turma} ({turnos} · {dias}). Escolha outra turma ou ajuste turno/dias.` |
| Plano em tipo não elegível | `Plano de cobrança individual disponível apenas para AEE ou Atividade Complementar` |
| Plano com valor zero | `Informe um valor maior que zero` |
| Plano fora do ano letivo | `As competências do plano devem estar dentro do ano letivo` |
| Matrícula criada, plano falhou | `Matrícula criada, mas o plano não pôde ser salvo. Abra o card e tente novamente.` (a matrícula é compensada quando possível) |
| Matrícula editada, plano falhou | `Matrícula atualizada, mas o plano não pôde ser salvo. Corrija no card e salve novamente.` |

## 3. `getVinculosAtivosAluno`

```ts
export async function getVinculosAtivosAluno(
  alunoId: string,
  anoLetivoId: string,
  ignoreMatriculaId?: string | null
): Promise<VinculoAtivoAluno[]>
```

- Filtra `ativo=true`, `situacao='Ativo'`, `ano_letivo_id`, `aluno_id`.
- Exclui `ignoreMatriculaId`.
- Ordena curricular primeiro, depois nome da turma.
- Usado pelo resumo e pela checagem antecipada; não substitui a validação do servidor.

## 4. `deleteMatricula`

**Arquivo**: `src/lib/actions/matriculas.ts` (existente, ajustada)

```ts
export async function deleteMatricula(id: string, pessoaId: string): Promise<void>
```

**Nova pré-condição**: se houver plano com qualquer mensalidade `pago`, lançar:

> `Não é possível excluir: este vínculo possui mensalidades pagas. Cancele ou ajuste o plano no Faturamento antes de excluir.`

Sem parcela paga: exclusão normal; plano e mensalidades caem por cascade; auditoria registra a matrícula e o plano em `dados_anteriores`.

## 5. `getPlanoPorMatricula`

**Arquivo**: `src/lib/actions/faturamento.ts` (existente)

```ts
export async function getPlanoPorMatricula(
  matriculaId: string
): Promise<PlanoDetalhado | null>
```

- Mantém o contrato atual.
- `PlanoDetalhado.mensalidades` inclui `situacao` para o card decidir sobre remoção.
- `turma_nome` continua vindo da matrícula.

## 6. `criarPlanoIndividual`

**Arquivo**: `src/lib/actions/faturamento.ts` (existente)

```ts
export type PlanoIndividualInput = {
  matricula_id: string
  valor_mensalidade: number
  dia_vencimento: number
  mes_inicial: number
  mes_final: number
  responsavel_id?: string | null
  config_origem_id?: string | null
}

export async function criarPlanoIndividual(
  schoolId: string,
  input: PlanoIndividualInput,
  pessoaId?: string | null
): Promise<PlanoDetalhado | null>
```

**Mudanças**:

- `validarPlanoInput` passa a exigir `valor_mensalidade > 0`.
- Continua aceitando qualquer matrícula (inclusive curricular, para exceções via `PlanoDialog`).
- Continua `config_origem_id` opcional.
- `qtd_mensalidades` e competências inalteradas.

## 7. `atualizarPlano`

```ts
export async function atualizarPlano(
  planoId: string,
  patch: Partial<Omit<PlanoIndividualInput, 'matricula_id' | 'config_origem_id'>>,
  pessoaId?: string | null
): Promise<PlanoDetalhado | null>
```

**Invariantes**:

- Nenhuma linha `pago` é atualizada (valor, vencimento, número, situação).
- `isento` e `cancelado` são preservados.
- `pendente` dentro do novo intervalo: atualiza valor/vencimento.
- `pendente` fora: passa a `cancelado` (não delete).
- Competência ausente: insere `pendente`.
- `cancelado` existente na competência desejada: não reativa.
- `numero_parcela` de novas linhas = `max(numero_parcela) + 1`.
- `qtd_mensalidades = mes_final - mes_inicial + 1`.
- `config_origem_id = null` se valor/dia/meses mudaram; senão preserva.
- Auditoria antes/depois.

## 8. `excluirPlano`

```ts
export async function excluirPlano(
  planoId: string,
  pessoaId?: string | null
): Promise<void>
```

**Pré-condições**:

- `faturamento.cobrancas` `excluir`.
- Nenhuma mensalidade `pago`.

**Pós-condições**:

- Plano removido; mensalidades em cascade.
- Auditoria `excluir` com plano e mensalidades em `dados_anteriores`.

**Falha com paga**:

> `Não é possível remover: o plano possui mensalidades pagas.`

## 9. `getResponsaveisDoAluno`

```ts
export async function getResponsaveisDoAluno(
  alunoId: string
): Promise<Array<{ id: string; nome_completo: string; principal: boolean }>>
```

- Usado no card antes de existir matrícula (criação).
- `getResponsaveisDaMatricula(matriculaId)` passa a delegar para esta função após buscar `aluno_id`.

## 10. `buscarMatriculaReferencia`

**Arquivo**: `src/lib/actions/matricula-referencia.ts`

```ts
export type BuscarReferenciaInput = {
  alunoId: string
  anoLetivoId?: string
  schoolId?: string
  apenasAtivas?: boolean
}

export type MatriculaReferencia = {
  id: string
  school_id: string
  aluno_id: string
  ano_letivo_id: string
  turma_id: string
  turma_nome: string
  tipo_codigo: string
  categoria: CategoriaTurma
  etapa_nome: string | null
  turnos: string[]
  data_matricula: string | null
  data_saida: string | null
  ativo: boolean
  situacao: string
}

export async function buscarMatriculaReferencia(
  input: BuscarReferenciaInput
): Promise<MatriculaReferencia | null>

export async function buscarMatriculasReferencia(
  alunoIds: string[],
  anoLetivoId: string,
  schoolId: string,
  apenasAtivas?: boolean
): Promise<Map<string, MatriculaReferencia>>
```

**Regras**:

- Seleciona todas as candidatas (sem `.limit(1)` antes de classificar).
- Curricular (6/9) antes de AEE/complementar/outra.
- Ativa (`ativo && situacao='Ativo'`) antes de inativa quando `apenasAtivas=true`.
- `data_matricula` DESC, `created_at` DESC.
- `schoolId` filtra antes da escolha (corrige Portal).
- `etapa_nome: null` para AEE/complementar.

## 11. Consumidores de referência

| Consumidor | Referência | Etapa nula |
|---|---|---|
| `getPeriodosBoletim` | curricular ativa | bloqueio existente se sem método numérico |
| `getDadosBoletim` | curricular ativa | “Não Aplicável” |
| `getDadosDeclaracaoMatricula` | curricular ativa | “Não Aplicável” |
| `getDadosFichaIndividual` | curricular ativa | “Não Aplicável” |
| `buscarAlunosPorAnoLetivo` | curricular ativa | usa `turma_nome` da referência |
| `getDadosHistoricoEscolar` | curricular por ano, inclusive inativa/fechada | “Não Aplicável” |
| `validarVinculoPortal` | curricular ativa na escola do slug | “Não Aplicável” |
| `buscarMatriculaVigente` | curricular ativa na escola do slug | “Não Aplicável” |

## 12. Componentes

### `PlanoCobrancaCard`

```ts
type PlanoCobrancaCardProps = {
  alunoId: string
  matriculaId?: string | null
  anoLetivoId: string
  tipoTurma: string[] | string | null
  readOnly?: boolean
  value: PlanoCobrancaInput
  onChange: (value: PlanoCobrancaInput) => void
  planoExistente?: PlanoDetalhado | null
  onRemover?: () => void
  errors?: Partial<Record<keyof PlanoCobrancaInput, string>>
}
```

- Só renderiza se `permitePlanoIndividual(tipoTurma)`. Plano existente em turma curricular é exceção e é gerenciado pelo Faturamento/`PlanoDialog`.
- Sem `faturamento.cobrancas.visualizar`, o pai não o renderiza.
- Pill Sim/Não; Sim abre campos; Não limpa e, se houver plano, exige confirmação.
- Com parcela paga, Não fica bloqueado.

### `ResumoVinculosAluno`

```ts
type ResumoVinculosAlunoProps = {
  vinculos: VinculoAtivoAluno[]
  conflito?: string | null
}
```

- Agrupa “Escolarização regular” (curricular) e “Atendimento complementar” (AEE/complementar).
- Mostra turma, turno e dias.
- `conflito` em `role="alert"`.

## 13. Permissões

| Operação | Recurso | Ação |
|---|---|---|
| Criar/editar matrícula | `gestao-academica.matriculas` | `criar`/`editar` |
| Excluir matrícula | `gestao-academica.matriculas` | `excluir` |
| Ver card/plano | `faturamento.cobrancas` | `visualizar` |
| Criar plano | `faturamento.cobrancas` | `criar` |
| Editar plano | `faturamento.cobrancas` | `editar` |
| Remover plano | `faturamento.cobrancas` | `excluir` |

Sem permissão de faturamento, a matrícula é salva normalmente e o card não aparece.
