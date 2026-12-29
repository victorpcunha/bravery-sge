# Data Model — Painel do Aluno: Financeiro, Padronização Visual e Ajustes das Abas

**Feature**: 059-painel-aluno-financeiro
**Date**: 2026-12-28

> **Sem migrations nesta entrega.** O modelo abaixo descreve as tabelas existentes consumidas em modo somente leitura e os DTOs derivados usados pelas actions/componentes do Painel do Aluno.

## 1. Entidades existentes consumidas

### 1.1 Aluno (`people`)

Campos usados: `id`, `nome_completo`, `cpf`, dados cadastrais de endereço/contato/filiação, flags de saúde. Sem alteração.

### 1.2 Matrícula (`academico_matriculas`)

| Campo | Uso no painel |
|---|---|
| `id` | Identificador da matrícula; chave da leitura financeira e da seleção de contexto |
| `aluno_id` | Aluno vinculado |
| `school_id` | Escola da matrícula; base para validação de escopo |
| `turma_id` | Turma da matrícula |
| `ano_letivo_id` | Ano letivo da matrícula |
| `ativo` / `situacao` | Filtro de matrículas ativas (`ativo = true`) e situação exibida |

Regras:
- `getTurmasDaPessoa` passa a retornar `matricula_id`, `ano_letivo_id` e `ano_letivo_descricao` junto com `id` (turma), `nome` e `etapa_nome`.
- Pode haver mais de uma matrícula ativa do mesmo aluno no mesmo ano letivo (curricular, AEE, atividade complementar); a seleção de turma no topo define qual matrícula alimenta Desempenho/Financeiro, e a Identificação lista todas as turmas.

### 1.3 Turma (`turmas`) e Método de Avaliação (`academico_matrizes_curriculares`, `academico_metodos_avaliacao`, `academico_metodos_parecer`)

Campos usados:
- `turmas`: `id`, `school_id`, `ano_letivo_id`, `etapa_ensino_id`, `nome`, `tipos_avaliacao` (quando aplicável).
- `academico_matrizes_curriculares`: `metodo_avaliacao_id` por `(school_id, ano_letivo_id, etapa_ensino_id)`.
- `academico_metodos_avaliacao`: `tipos_avaliacao` (flags `numerico`, `parecer`, `nivel`, `conceito`), `quantidade_periodos_numerico`, `quantidade_periodos_parecer`, `quantidade_periodos_nivel`, `criterio_frequencia`, `frecuencia_minima`.
- `academico_metodos_parecer`: `registro_geral`.

Regras:
- `temParecer = tipos_avaliacao.parecer === true || === 'true'` (mesma regra do Diário de Classe).
- `temIndicador = tipos_avaliacao.nivel === true || === 'true'`.
- Turmas sem etapa/matriz (AEE/complementares) não têm método; cards pedagógicos condicionais não aparecem.
- Para parecer em registro geral (`registro_geral = true`): pareceres têm `disciplina_id = NULL` e o filtro de Disciplina não é oferecido.
- Períodos de parecer: `1..quantidade_periodos_parecer` (fallback 4); períodos de indicadores: `1..quantidade_periodos_nivel` (fallback 4).

### 1.4 Disciplinas da turma (`turmas_disciplinas`, `academico_matriz_disciplinas`, `academico_disciplinas`)

| Campo | Uso |
|---|---|
| `turmas_disciplinas.id` | Vínculo turma-disciplina |
| `turmas_disciplinas.matriz_disciplina_id` | Chave usada no parecer (`academico_matriz_disciplinas.id`) |
| `academico_matriz_disciplinas.disciplina_id` | Chave usada nos indicadores (`academico_disciplinas.id`) e nome da disciplina |
| `academico_disciplinas.nome` | Rótulo do filtro de Disciplina |
| `academico_matriz_disciplinas.campo_experiencia_catalogo_id` / `campo_experiencia` em indicadores | Agrupamento por Campo de Experiência na Educação Infantil |

Regras:
- No filtro do card Parecer Descritivo, o valor enviado é o `matriz_disciplina_id` (a tabela de parecer referencia `academico_matriz_disciplinas.id`).
- No card Avaliação por Indicadores, os grupos são os já normalizados por `getIndicadoresAvaliados` (por `disciplina_id` ou `campo_experiencia`); o filtro usa a chave do grupo.

### 1.5 Plano de Cobrança (`faturamento_planos`)

Leitura somente.

| Campo | Uso no DTO |
|---|---|
| `id` | Identificador do plano |
| `school_id` | Escopo |
| `matricula_id` | Vínculo com a matrícula (1 plano por matrícula) |
| `ano_letivo_id` | Ano do plano |
| `responsavel_id` | Responsável financeiro exibido no cabeçalho (fallback: responsável financeiro ativo do aluno) |
| `valor_mensalidade` | Valor de referência da mensalidade |
| `dia_vencimento`, `mes_inicial`, `mes_final`, `qtd_mensalidades` | Metadados do plano (não obrigatórios na UI) |
| `config_origem_id` | `NULL` = plano individual; preenchido = plano padrão |
| `situacao` | `ativo` / `encerrado` |

Regras:
- Ausência de plano para a matrícula → DTO com `plano: null` (estado vazio, sem totais zerados).
- Origem exibida: `padrao` quando `config_origem_id` preenchido, senão `individual`.

### 1.6 Mensalidade (`faturamento_mensalidades`)

Leitura somente.

| Campo | Uso no DTO |
|---|---|
| `id`, `plano_id` | Identificação |
| `competencia` | Competência (`YYYY-MM-DD`, primeiro dia) |
| `numero_parcela` | Número da parcela |
| `vencimento` | Data de vencimento |
| `valor` | Valor final em R$ |
| `valor_original` | Valor antes de desconto, quando houver |
| `desconto_valor`, `desconto_percentual` | Complemento de desconto |
| `cobranca_antecipada_id` | Indica vínculo com cobrança antecipada (não é ação no painel) |
| `situacao` | `pendente`, `pago`, `cancelado`, `isento` |
| `pago_em` | Data de pagamento |
| `forma_baixa` | Forma de pagamento/baixa |

Regras de derivação (`derivarSituacaoMensalidade`):
- `pendente` + `vencimento < hoje` → `vencida`.
- Demais situações permanecem como estão.
- `cancelado` e `isento` são exibidos se o usuário escolher o filtro correspondente, mas ficam fora de todos os totais.
- Filtro de situação na aba: `todas`, `pagas`, `em_aberto` (pendente a vencer + vencida), `vencidas`, `isentas_canceladas` (ou opções separadas `isentas` + `canceladas` — ver contrato).

### 1.7 Parecer Descritivo (`academico_pareceres_descritivos`)

| Campo | Uso |
|---|---|
| `id`, `aluno_id`, `school_id` | Identificação/escopo |
| `disciplina_id` | `academico_matriz_disciplinas.id` ou `NULL` (registro geral) |
| `periodo` | Número do período avaliativo |
| `texto_parecer` | Texto (HTML restrito) sanitizado na leitura |
| `updated_at` | Última atualização (opcional para exibição) |

Regras:
- Consulta filtra `aluno_id` e `school_id` da turma.
- O parecer exibido corresponde ao período + disciplina selecionados (ou apenas período no registro geral).
- Sem registro → estado vazio; texto vazio/whitespace é tratado como não preenchido.

### 1.8 Avaliação por Indicadores (`academico_avaliacoes_indicadores`, `indicadores_avaliacao`, `indicadores_niveis`)

DTO já existente `IndicadoresAvaliados`:
- `disciplinas[]`: grupo (`disciplina_id` normalizado ou Campo de Experiência), `disciplina_nome`, `indicadores[]`.
- `indicadores[]`: `indicador_id`, `descricao`, `periodos[]` com `periodo`, `nivel_id`, `nivel_descricao`, `nivel_sigla`, `observacao`.

Regras:
- Card exibe, para o grupo e período selecionados, as linhas com avaliação: Indicador, Nível (sigla ou descrição) e Observação; indicadores sem nível no período mostram `—`.
- Filtro de grupo usa lista distinta dos grupos presentes no retorno; filtro de período usa `1..quantidade_periodos_nivel` (fallback 4).

### 1.9 Quadro de Aulas (`quadro_aulas`, `quadro_aulas_horarios`, `people`)

| Campo | Uso |
|---|---|
| `quadro_aulas.id`, `turma_id`, `ativo` | Quadro ativo da turma |
| `quadro_aulas.intervalos` | JSONB `Array<{ hora_inicial, hora_final }>` (até 3) |
| `quadro_aulas_horarios.dia_semana`, `horario_inicial`, `horario_final` | Grade semanal |
| `quadro_aulas_horarios.disciplina_id` | Disciplina (via `academico_matriz_disciplinas` → `academico_disciplinas.nome`) |
| `quadro_aulas_horarios.professor_id` | Professor (via `people.nome_completo`) |
| `quadro_aulas_horarios.ativo` | Somente ativos |

Regras:
- Linhas de intervalo são derivadas de `quadro_aulas.intervalos` (não são linhas de horário persistidas).
- A grade final ordena aulas e intervalos por `horario_inicial`; cada intervalo é uma linha visual própria com `hora_inicial - hora_final`.
- Professor ausente → célula exibe apenas a disciplina.

### 1.10 Ocorrências (`ocorrencias`, `ocorrencias_alunos`)

Campo `tipo` pode conter `positiva`, `negativa` e legados `disciplinar`, `pedagogica`. Regra de rótulo:
- `positiva` → `Positiva`; `negativa` → `Negativa`; `pedagogica` → `Pedagógica`; `disciplinar` → `Disciplinar`; qualquer outro valor → primeira letra maiúscula + restante preservado.

## 2. DTOs derivados (novos/estendidos)

### 2.1 `TurmaResumida` (estendido)

```ts
type TurmaResumida = {
  id: string                 // turma_id
  matricula_id: string
  ano_letivo_id: string
  ano_letivo_descricao: string
  nome: string
  etapa_nome: string
}
```

### 2.2 `FinanceiroMatriculaPainel` (novo)

```ts
type FinanceiroMatriculaPainel = {
  matricula: {
    id: string
    aluno_id: string
    turma_id: string
    turma_nome: string
    ano_letivo_id: string
    ano_letivo_descricao: string
    etapa_nome: string | null
  }
  plano: {
    id: string
    origem: 'padrao' | 'individual'
    situacao: 'ativo' | 'encerrado'
    valor_mensalidade: number
    responsavel_nome: string | null
  } | null
  resumo: {
    previsto: number
    pago: number
    emAberto: number
    vencido: number
  } | null
  mensalidades: Array<{
    id: string
    competencia: string
    numero_parcela: number
    vencimento: string
    valor: number
    valor_original: number | null
    desconto_valor: number
    desconto_percentual: number | null
    situacao: 'pendente' | 'pago' | 'cancelado' | 'isento'
    situacao_derivada: 'pendente' | 'pago' | 'vencida' | 'cancelado' | 'isento'
    pago_em: string | null
    forma_baixa: string | null
    cobranca_antecipada: boolean
  }>
}
```

Invariantes:
- `plano === null` ⇒ `resumo === null` e `mensalidades === []`.
- `resumo.previsto = resumo.pago + resumo.emAberto + resumo.vencido` (arredondado a 2 casas).
- `situacao_derivada` só transforma `pendente` em `vencida`.

### 2.3 `ContextoPedagogicoTurma` (novo)

```ts
type ContextoPedagogicoTurma = {
  temParecer: boolean
  temIndicador: boolean
  registroGeralParecer: boolean
  quantidadePeriodosParecer: number
  quantidadePeriodosNivel: number
  disciplinas: Array<{
    matriz_disciplina_id: string
    disciplina_id: string
    nome: string
  }>
}
```

### 2.4 Quadro de Aulas (retorno do painel)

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

## 3. Matriz de permissões

| Conteúdo | Permissão necessária (OR/AND) |
|---|---|
| Painel do Aluno (todas as abas atuais) | `gestao-usuarios.painel-aluno` (`visualizar`) |
| Card financeiro na Visão Geral e aba Financeiro | `gestao-usuarios.painel-aluno` **E** (`faturamento.visao-geral` **OU** `faturamento.cobrancas`) (`visualizar`) |
| Parecer Descritivo / Avaliação por Indicadores | `gestao-usuarios.painel-aluno` (`visualizar`) |
| Quadro de Aulas / Ocorrências / KPIs | `gestao-usuarios.painel-aluno` (`visualizar`) |

Escopo:
- Toda leitura financeira valida `validarEscolaDaPessoa(ator, matricula.school_id)`.
- O ator vem da sessão interna (`exigirSessaoInterna`/`validarPermissao`), não de confiança no `pessoaId` do cliente.
- Superadmin: `validarPermissao` retorna verdadeiro e `validarEscolaDaPessoa` libera.

## 4. Tokens de design (documentação)

| Token | Light | Dark | Papel |
|---|---|---|---|
| `--primary` | `#4F46E5` | `#1F88EB` | Marca/destaque único; ícones e badges de destaque |
| `--accent` | `#EEF2FF` | `#334155` | Superfície suave de hover/foco/seleção |
| `--accent-foreground` | `#1E1B4B` | `#F1F5F9` | Texto sobre `accent` |
| `--info` | `#3B82F6` | `#1F88EB` | Badges informativas |
| `--warning` | `#F59E0B` | `#FBBF24` | Avisos; único uso decorativo remanescente do âmbar |
| `--calendar-recesso` | `#F59E0B` | `#EF4444` | Recessos no calendário |
| `--chart-5` | `#7C3AED` | `#22C55E` | Série de gráfico (sem âmbar no light) |
