# Contratos — Painel do Aluno

**Feature**: 059-painel-aluno-financeiro
**Date**: 2026-12-28

## 1. Permissões e escopo (todas as actions)

- Ator derivado da sessão interna (`exigirSessaoInterna` / `validarPermissao`); `pessoaLogadaId` do cliente só é aceito se coincidir com o ator da sessão.
- Toda action do painel exige `gestao-usuarios.painel-aluno` (`visualizar`).
- Ações financeiras exigem adicionalmente `faturamento.visao-geral` **ou** `faturamento.cobrancas` (`visualizar`) e validam a escola da matrícula/turma via `validarEscolaDaPessoa`.
- Sem permissão: erro genérico `Acesso negado: permissão insuficiente` (ou `SessaoError('ESCOLA_NAO_PERMITIDA')` para escola divergente).
- Superadmin permanece liberado.

## 2. `getTurmasDaPessoa(pessoaId, schoolId, pessoaLogadaId?)`

Contrato estendido (retrocompatível para os campos atuais):

```ts
type TurmaResumida = {
  id: string                    // turma_id
  matricula_id: string          // novo
  ano_letivo_id: string         // novo
  ano_letivo_descricao: string  // novo
  nome: string
  etapa_nome: string
}
```

- Continua retornando apenas matrículas ativas do ano letivo vigente (ou último ano letivo quando não há ano ativo), filtradas por escola quando informada.
- Sem matrículas ativas → `[]`.

## 3. `getFinanceiroMatriculaPainel(matriculaId, pessoaLogadaId?)`

**Input**: `matriculaId: string`, `pessoaLogadaId?: string | null`.
**Output**: `FinanceiroMatriculaPainel` (ver `data-model.md §2.2`).
**Erros**:
- matrícula inexistente → `Matrícula não encontrada`.
- sem permissão/escopo → erro de permissão.
- matrícula sem plano → retorno normal com `plano: null`, `resumo: null`, `mensalidades: []`.

**Regras de leitura**:
- Busca matrícula + nomes de turma/ano/etapa.
- Busca plano por `matricula_id` (um plano por matrícula).
- Busca mensalidades do plano ordenadas por `vencimento` (e `competencia` como desempate).
- `responsavel_nome`: nome de `faturamento_planos.responsavel_id` quando preenchido; senão, responsável financeiro ativo do aluno.
- Mensalidades mapeadas sem dados de edição/sincronização Asaas.
- Resumo calculado com helper puro `calcularResumoMensalidades` (novo em `faturamento-calculo.ts`), usando `derivarSituacaoMensalidade` e data local de hoje.

**Não faz**: escrita, baixa, desconto, cancelamento, envio de cobrança ou chamadas ao Asaas.

## 4. `getContextoPedagogicoTurma(turmaId, pessoaLogadaId?)`

**Input**: `turmaId`, `pessoaLogadaId?`.
**Output**: `ContextoPedagogicoTurma` (ver `data-model.md §2.3`); `null` quando turma sem método (AEE/complementar/sem matriz).

**Regras**:
- Mesma resolução de método do Diário de Classe (`academico_matrizes_curriculares` + `academico_metodos_avaliacao` + `academico_metodos_parecer`).
- `temParecer` / `temIndicador` a partir de `tipos_avaliacao` (`true` ou `'true'`).
- Disciplinas da turma com `matriz_disciplina_id` (parecer) e `disciplina_id` (indicadores) e `nome`.
- Valida escola da turma (`validarEscolaDaPessoa`).

## 5. `getPareceresPainelAluno(alunoId, turmaId, pessoaLogadaId?)`

**Input**: `alunoId`, `turmaId`, `pessoaLogadaId?`.
**Output**:

```ts
type ParecerPainel = {
  id: string
  disciplina_id: string | null   // academico_matriz_disciplinas.id ou null (geral)
  periodo: number
  texto_parecer: string | null   // sanitizado no servidor
  updated_at: string | null
}
```

**Regras**:
- Valida permissão do painel e escola da turma.
- Consulta `academico_pareceres_descritivos` por `aluno_id` e `school_id` da turma, ordenado por `periodo`.
- Sanitiza `texto_parecer` com allowlist equivalente à do salvamento (`p`, `br`, `strong`, `b`, `em`, `i`, `u`, `s`, `strike`, `ul`, `ol`, `li`, `blockquote`, `pre`, `code`, `hr`, `h1`–`h6`, sem atributos).
- Texto vazio após sanitização é retornado como `null`.

## 6. `getIndicadoresAvaliados(pessoaId, turmaId, pessoaLogadaId?)`

Contrato existente mantido (`IndicadoresAvaliados`, ver `data-model.md §1.8`). Sem alteração de assinatura; o card filtra localmente por grupo e período.

## 7. `getQuadroAulas(turmaId, pessoaLogadaId?)`

Contrato alterado (único consumidor é `card-quadro-aulas.tsx`):

```ts
type QuadroAulasPainel = {
  aulas: Array<{
    dia_semana: number
    horario_inicial: string
    horario_final: string
    disciplina_nome: string
    professor_nome: string | null
  }>
  intervalos: Array<{ hora_inicial: string; hora_final: string }>
}
```

**Regras**:
- Quadro ativo da turma; sem quadro → `{ aulas: [], intervalos: [] }`.
- Horários ativos com disciplina e professor (join `people.nome_completo`).
- `intervalos` normalizados para `HH:MM` a partir de `quadro_aulas.intervalos`; ignorar itens inválidos.
- Valida permissão do painel (e escola da turma).

## 8. Componentes / UI

### 8.1 `PainelTabs`
- Ordem: `visao-geral`, `desempenho`, `academico`, `financeiro`, `historico`.
- `financeiro` indisponível sem turma selecionada (como Desempenho e Acadêmico).
- `hiddenTabs?: PainelTabValue[]`: tab oculta não é renderizada; se a URL apontar para uma aba oculta, fallback para `visao-geral`.
- Sincroniza `activeTab` com o parâmetro `tab` da URL em mudanças (F5, atalho do card, histórico). Ao clicar, preserva os demais parâmetros da URL (comportamento atual).

### 8.2 Visão Geral
- `CardIdentificacao`: props `pessoaId`, `pessoaLogadaId`, `situacao`, `turmas: { nome: string }[]` (remove `turmaNome`). Exibe `Turma: {nome}` ou `Turmas: {nomes unidos por " · "}`; sem avatar/iniciais; ícones em `text-primary` sem fundo.
- `CardSaude`: ícones `text-primary` sem fundo; badges todas `status="primary"`; seção final "Outras informações de saúde".
- `CardKpis`: `StatCard` com `plainIcon` (ícone `text-primary` sem caixa) e `tooltip` em cada KPI.
- `CardFinanceiroResumo`: props `matriculaId`, `turmaNome`, `anoLetivoDescricao`, `onVerDetalhes`. Estados: loading (skeleton), erro (mensagem), sem plano (EmptyState), sucesso (cabeçalho da matrícula + valores + botão "Ver detalhes na aba Financeiro").

### 8.3 Desempenho
- `CardDesempenhoDisciplina` / `CardEvolucao`: sem `Card` interno; conteúdo direto no `PageSection`; filtros com `Label` visível ("Período"; "Disciplina" e "Comparação").
- `CardParecerDescritivo`: props `alunoId`, `turmaId`, `pessoaLogadaId`, `contexto`, `pareceres` (ou busca própria). Filtros rotulados: Disciplina (oculto se `registroGeralParecer`) e Período. Renderiza HTML sanitizado; estado vazio.
- `CardAvaliacaoIndicadores`: props `dados` (`IndicadoresAvaliados`), `quantidadePeriodos`, `pessoaLogadaId`. Filtros rotulados: Disciplina/Campo de Experiência e Período. Tabela Indicador · Nível · Observação; estado vazio.
- Cards condicionais renderizados pela página apenas quando `contexto.temParecer` / `contexto.temIndicador`.

### 8.4 Acadêmico
- `CardQuadroAulas`: grade dia × horário com disciplina + professor; linha(s) de intervalo inseridas na ordem cronológica, com texto "Intervalo" e faixa `HH:MM - HH:MM`.

### 8.5 Histórico
- `CardOcorrencias`: sem `Card` interno; badges com rótulo capitalizado via mapa + fallback; estado vazio e loading sem subcard.

### 8.6 Aba Financeiro
- Componente `AbaFinanceiro` (ou `FinanceiroPainel`): cabeçalho da matrícula; resumo (mensalidade, previsto, pago, em aberto, vencido); tabela de mensalidades; filtro de situação com rótulo; paginação/scroll vertical se necessário; estados de carregamento/erro/sem plano/sem mensalidades/filtro sem resultado; 0 ações de escrita.
- Requisição com guarda de corrida (ignorar resposta de matrícula anterior quando o usuário troca a turma rapidamente).

### 8.7 `StatCard`
- API atual preservada. Novas props opcionais: `plainIcon?: boolean`, `tooltip?: string`.
- `plainIcon`: renderiza o ícone diretamente em `text-primary` (sem caixa/fundo).
- `tooltip`: envolve o rótulo em `Tooltip` com trigger focável (`tabIndex=0`) e sublinhado pontilhado; conteúdo em `TooltipContent`.

## 9. Contratos de conteúdo dos tooltips dos KPIs

| KPI | Texto do tooltip |
|---|---|
| Frequência | "Percentual de presenças registradas na turma selecionada, considerando o período ativo da matrícula. Faltas justificadas abonadas contam como presença." |
| Desempenho | "Média das notas numéricas do aluno na turma selecionada." |
| Disciplinas na turma | "Quantidade de disciplinas vinculadas à turma selecionada." |
| Ocorrências registradas | "Total de ocorrências registradas para o aluno." |
