# Contract: Actions de Acompanhamento de Frequências

**Módulo**: `src/lib/actions/acompanhamento-frequencias.ts`
**Helper neutro**: `src/lib/acompanhamento-frequencia.ts`
**Recurso**: `gestao-academica.acompanhamento-frequencias`
**Tela**: `/gestao-academica/acompanhamento-frequencias`

Todas as actions são **somente leitura**, exigem `pessoaId` e validam permissão + escola no servidor. Nenhuma gera auditoria.

## Tipos

```ts
export type MesRef = {
  chave: string   // 'YYYY-MM'
  mes: number     // 1..12
  ano: number
  label: string   // 'Março' ou 'Março/2026'
}

export type TurmaAcompanhamento = {
  id: string
  nome: string
  etapaNome: string
  turno: string | null
}

export type AlunoAcompanhamento = {
  alunoId: string
  matriculaId: string
  nomeCompleto: string
  cpf: string | null
  numeroChamada: number | null
  dataMatricula: string | null
  dataSaida: string | null
  situacao: string | null
}

export type TotaisFrequencia = {
  lancamentos: number
  presencas: number
  faltas: number
  faltasJustificadas: number
  percentual: number | null   // null = Sem registros
}

export type LinhaDisciplina = {
  disciplinaId: string | null // null = 'Sem disciplina'
  nome: string
  totais: TotaisFrequencia
}

export type LinhaMes = {
  chave: string
  label: string
  totais: TotaisFrequencia
}

export type LinhaTurma = {
  alunoId: string
  nome: string
  percentual: number | null
  faltas: number | null
  faltasJustificadas: number | null
  lancamentos: number
}

export type AcompanhamentoTurma = {
  criterio: 'por_dia' | 'por_aula'
  frequenciaMinima: number
  linhas: LinhaTurma[]
  semRegistrosNoAno: boolean
}

export type AcompanhamentoAluno = {
  criterio: 'por_dia' | 'por_aula'
  frequenciaMinima: number
  meses: MesRef[]
  resumo: TotaisFrequencia
  porDisciplina: LinhaDisciplina[]
  totalDisciplinas: TotaisFrequencia | null
  porMes: LinhaMes[]
  turmaSemRegistrosNoAno: boolean
}
```

## `listarTurmasAcompanhamento(schoolId, anoLetivoId, pessoaId)`

- **Permissão**: `visualizar` em `gestao-academica.acompanhamento-frequencias`.
- **Escopo**: `school_id = schoolId` e `ano_letivo_id = anoLetivoId`; `ativo = true`.
- **Vínculo de turma**: se `pessoaUsaVinculoTurma(pessoaId)`, limita às turmas de `turmas_profissionais` (mesma regra de `listarTurmasFaltas`).
- **Retorno**: `TurmaAcompanhamento[]` ordenado por `nome`; `turno` extraído de `turnos` (JSONB de objetos).
- **Erros**: `Escola não informada`; `Acesso negado: permissão insuficiente`.

## `listarAlunosAcompanhamento(turmaId, schoolId, pessoaId)`

- **Permissão**: `visualizar`.
- **Pré-condições**: turma existe, pertence à `schoolId`.
- **Consulta**: todas as matrículas da turma (qualquer situação), com `aluno_id`, `id`, `numero_chamada`, `data_matricula`, `data_saida`, `situacao`; nomes/CPF em `people`.
- **Dedupe**: por `aluno_id`; prefere `situacao = 'Ativo'`; empate → maior `data_matricula`.
- **Retorno**: `AlunoAcompanhamento[]` ordenado por `nomeCompleto` (localeCompare pt-BR).
- **Erros**: `Turma não encontrada`; `Acesso negado: escola não permitida`; `Acesso negado: permissão insuficiente`.
- **Uso**: preencher o filtro Aluno (busca local por nome/CPF) e validar o aluno selecionado.

## `getAcompanhamentoTurma(input)`

```ts
input: {
  schoolId: string
  anoLetivoId: string
  turmaId: string
  mes: string | null   // 'YYYY-MM' ou null = Ano inteiro
  pessoaId: string
}
```

- **Permissão**: `visualizar`.
- **Pré-condições**: `schoolId`, `anoLetivoId` e `turmaId` informados; turma pertence à escola e ao ano.
- **Critério**: `getMetodoAvaliacaoDaTurma(turmaId)`; fallback `por_dia`.
- **Carga**:
  - matrículas da turma (com janela e situação), deduplicadas;
  - registros do ano na tabela do critério (paginados);
  - horários ativos (somente `por_aula`);
  - nomes dos alunos.
- **Cálculo**:
  - por aluno, aplicar janela do ano ∩ matrícula e, se `mes` informado, o recorte do mês;
  - `percentual`, `faltas` e `faltasJustificadas` nulos quando `lancamentos = 0`;
  - `semRegistrosNoAno` = nenhum registro válido no ano para nenhum aluno.
- **Retorno**: `AcompanhamentoTurma` com `linhas` ordenadas por `nome` e `criterio`.
- **Erros**: `Selecione o ano letivo e a turma`; `Turma não encontrada`; `Acesso negado: escola não permitida`; `Não foi possível carregar o acompanhamento. Tente novamente.`

## `getAcompanhamentoAluno(input)`

```ts
input: {
  schoolId: string
  anoLetivoId: string
  turmaId: string
  alunoId: string
  mes: string | null   // 'YYYY-MM' ou null = Ano inteiro
  pessoaId: string
}
```

- **Permissão**: `visualizar`.
- **Pré-condições**: turma e matrícula do aluno válidas na escola/ano.
- **Critério**: o mesmo da turma.
- **Carga**: registros do aluno no ano (paginados), matrícula (janela), horários ativos (somente `por_aula`), disciplinas da turma.
- **Cálculo**:
  - `resumo`: ano letivo (janela do aluno), independente de `mes`;
  - `porMes`: uma linha por mês do ano letivo, somando disciplinas, no ano letivo;
  - `porDisciplina`: todas as disciplinas da turma; com `mes`, somente o mês; sem `mes`, o ano;
  - `totalDisciplinas`: soma das disciplinas na mesma janela do bloco; com `mes`, reflete o mês (não o Resumo);
  - `turmaSemRegistrosNoAno`: nenhum registro válido da turma no ano (a tela decide entre a mensagem da turma e "Sem registros" do aluno, comparando com `resumo.lancamentos`).
- **Retorno**: `AcompanhamentoAluno`.
- **Erros**: `Selecione o aluno`; `Aluno não encontrado nesta turma`; `Acesso negado: escola não permitida`; `Não foi possível carregar o acompanhamento. Tente novamente.`

## Regras transversais

- `pessoaId` vazio → `Acesso negado: permissão insuficiente`.
- `mes` inválido (fora de `YYYY-MM` ou fora do ano letivo) → tratar como `null` (Ano inteiro) na leitura; a UI só oferece meses válidos.
- Toda consulta filtra por `school_id` (defesa em profundidade) e valida a turma.
- Nenhuma action escreve, logo nenhuma chama `registrarAuditoria*`.
- Datas são comparadas como strings `YYYY-MM-DD` (sem `Date` no cálculo), evitando deslocamento de fuso.
