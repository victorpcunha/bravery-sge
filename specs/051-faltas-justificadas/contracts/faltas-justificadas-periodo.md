# Contract: Faltas Justificadas por Período

**Módulo**: `src/lib/actions/faltas-justificadas.ts`
**Recurso**: `gestao-academica.faltas-justificadas`
**Tela**: `/gestao-academica/faltas-justificadas`

## Tipos

```ts
export type TurmaFaltas = {
  id: string
  nome: string
  etapa_nome: string
  criterio_frequencia: 'por_dia' | 'por_aula'
  turno: string | null
}

export type AlunoFaltas = {
  aluno_id: string
  matricula_id: string
  nome_completo: string
  numero_chamada: number | null
  data_matricula: string | null
  data_saida: string | null
}

export type PeriodoJustificativa = {
  id: string
  aluno_id: string
  justificativa_id: string
  justificativa_descricao: string
  justificativa_inativa: boolean
  observacao: string | null
  data_inicial: string
  data_final: string
  abonada: boolean
  origem: 'coordenacao' | 'secretaria'
  created_at: string
}

export type LinhaImpactoAula = {
  horario_id: string
  disciplina_nome: string
  data_aula: string
  numero_aula: number | null
  status_atual: 'P' | 'F' | 'FJ' | null
  justificada_atual: boolean
}

export type LinhaImpactoDia = {
  dia_letivo: string
  status_atual: 'P' | 'F' | 'FJ' | null
  justificada_atual: boolean
}

export type ImpactoPeriodo = {
  aulas: LinhaImpactoAula[]
  dias: LinhaImpactoDia[]
  restauracao: {
    aulas: { disciplina_nome: string; data_aula: string }[]
    dias: string[]
  }
  resumo: {
    totalAulas: number
    totalDias: number
    aulasComRegistro: number
    diasComRegistro: number
    restaurados: number          // edição/redução
    incluidos: number            // edição/ampliação
  }
}
```

## `listarTurmasFaltas(schoolId, anoLetivoId, pessoaId?)`

- **Permissão**: `visualizar`.
- **Escopo**: turmas `ativo = true` da escola/ano; se o usuário usa vínculo de turma (`pessoaUsaVinculoTurma`), restringe às turmas vinculadas.
- **Retorno**: `TurmaFaltas[]` com o critério resolvido (matriz → método, fallback `por_dia`) e o primeiro turno formatado.
- **Ordenação**: `nome`.

## `listarAlunosFaltas(turmaId, pessoaId?)`

- **Permissão**: `visualizar`.
- **Escopo**: `academico_matriculas` da turma com `situacao = 'Ativo'` (clarificação: somente matrícula ativa).
- **Retorno**: `AlunoFaltas[]` ordenado por `numero_chamada` (nulos ao fim) e nome.
- **Erros**: `Turma não encontrada`.

## `listarPeriodosJustificativa(turmaId, anoLetivoId, alunoIds?, pessoaId?)`

- **Permissão**: `visualizar`.
- **Escopo**: períodos da turma/ano, opcionalmente filtrados por `alunoIds`.
- **Retorno**: `PeriodoJustificativa[]` com descrição do catálogo e flag `justificativa_inativa` (catálogo `ativo=false`).
- **Ordenação**: aluno, `data_inicial` desc.
- **Consulta**: uma chamada para todos os alunos da turma (sem N+1).

## `simularPeriodoJustificativa(input, pessoaId?)`

```ts
input: {
  id?: string            // presente na edição
  schoolId: string
  turmaId: string
  anoLetivoId: string
  alunoId: string
  justificativaId: string
  observacao?: string | null
  dataInicial: string    // YYYY-MM-DD
  dataFinal: string
}
```

- **Permissão**: `visualizar` (operação somente leitura).
- **Validações**: datas obrigatórias e `dataFinal >= dataInicial`; justificativa ativa da escola (exceto quando é a justificativa já vinculada ao período em edição); aluno com matrícula ativa na turma; turma acessível.
- **Cálculo**:
  - `aluno.data_matricula/data_saida` recortam o intervalo (clarificação).
  - `por_dia`: dias letivos do calendário ∩ funcionamento, dentro do intervalo.
  - `por_aula`: dias letivos ∩ quadro vigente ∩ horários ativos; sábado só quando letivo; aulas extras ativas incluídas.
  - Busca os registros atuais das linhas elegíveis para preencher `status_atual`/`justificada_atual`.
- **Retorno**: `ImpactoPeriodo` com listas completas, ordenadas por data e nº da aula.
- **Erros**: `Informe a data inicial`, `A data final deve ser igual ou posterior à data inicial`, `Selecione uma justificativa ativa`, `O período informado não possui aulas ou dias a justificar` (retorna listas vazias + código), `PERIODO_SOBREPOSTO: <inicio> a <fim>`.
- **Observação**: a simulação **não** grava nada.

## `salvarPeriodoJustificativa(input, pessoaId?)`

- **Permissão**: `criar` (sem `id`) ou `editar` (com `id`).
- **Pré-condições**: recalcula o impacto no servidor (mesma função da simulação); verifica turma aberta; valida justificativa ativa (ou a já vinculada ao período em edição); valida sobreposição.
- **Persistência**: chama `aplicar_justificativa_periodo(...)` com as listas de aulas/dias e `abonada` copiada do catálogo.
- **Retorno**: `{ success: true; periodoId: string; aulas: number; dias: number; restaurados: number }`.
- **Erros**: os mesmos da simulação + `A turma está fechada. Não é possível registrar frequência.` + `Não foi possível aplicar o período. Tente novamente.`
- **Auditoria**: agregada, módulo `Faltas Justificadas`, entidade `academico_justificativas_periodo`, resumo com turma, aluno, intervalo, justificativa, `quantidade` e contagem de substituições.

## `simularExclusaoPeriodo(id, pessoaId?)`

- **Permissão**: `visualizar`.
- **Retorno**: `{ aulas: number; dias: number; registrosRestaurados: number }` para a confirmação.
- **Escopo**: período da escola do operador.

## `excluirPeriodoJustificativa(id, pessoaId?)`

- **Permissão**: `excluir`.
- **Ação**: chama `remover_justificativa_periodo(id, pessoaId)`; restaura as linhas e remove o período.
- **Retorno**: `{ success: true; aulas: number; dias: number }`.
- **Auditoria**: agregada, ação `excluir`, resumo com intervalo e contagens.
- **Erros**: `Justificativa de período não encontrada`, `Acesso negado: permissão insuficiente`.

## Regras de interface

- Filtros: Unidade Escolar (superadmin), Ano letivo (default = status `ativo`), Turma (obrigatória), Aluno (opcional, “Todos os alunos”).
- A listagem só aparece com turma preenchida; o card informa o critério da turma (“Aula Dada — todas as disciplinas” ou “Dia Letivo — dias letivos”).
- Cada aluno é um card/linha com nome, número de chamada e:
  - botão “Justificar faltas” (visível com `criar`);
  - lista de períodos com intervalo, justificativa (com “(inativa)” quando aplicável), observação, tipo (`StatusBadge` Abonada/Não abonada), Editar/Excluir conforme permissão.
- Modal “Justificar Faltas”: Justificativa (somente ativas; na edição, a justificativa atual inativa permanece selecionável e rotulada “(inativa)”), Observação, Data inicial/final (`DatePicker`), Cancelar/Salvar.
- Ao salvar com substituições: abrir `ImpactoSubstituicaoDialog` com contadores e listas completas (aulas: disciplina, data, nº da aula, valor atual; dias: data + valor atual), com rolagem interna e “Confirmar”/“Cancelar”. A confirmação reexecuta `salvarPeriodoJustificativa`.
- Excluir e reduzir intervalo usam confirmação com contagens de restauração.
- Vazios: sem turma → orientação; turma sem alunos → “Esta turma não possui alunos com matrícula ativa”; aluno sem períodos → “Nenhuma falta justificada registrada”.
- Mobile: cards em uma coluna, sem rolagem horizontal; listas de impacto rolam dentro do diálogo.
