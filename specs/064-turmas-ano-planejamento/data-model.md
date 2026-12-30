# Data Model: Bloqueio de Criação e Cópia de Turmas em Ano Letivo Não Ativo

**Feature**: `specs/064-turmas-ano-planejamento`
**Date**: 2026-12-30
**Refs**: [spec.md](./spec.md) · [research.md](./research.md) · [contracts/](./contracts/)

## 1. Visão geral

Nenhuma alteração estrutural de dados (0 migrations). A feature apenas lê e valida dados já existentes:

- `academico_anos_letivos` (`id`, `school_id`, `descricao`, `status`): situação do ano letivo já armazenada como `'ativo' | 'planejamento' | 'encerrado'`.
- `turmas` (`id`, `school_id`, `ano_letivo_id`, ...): a criação passa a exigir que o ano letivo referenciado por `ano_letivo_id` pertença à mesma `school_id` e tenha `status = 'ativo'`.

```text
academico_anos_letivos (school_id, descricao, status)
        │ 1:N
        ▼
turmas (school_id, ano_letivo_id)
        ▲
        └── criação manual (createTurma): permitida somente se ano.status = 'ativo'
        └── cópia (copiarTurmas, spec 063): origem encerrado → destino ativo (regra existente)
```

## 2. Entidades e campos

### 2.1 Ano Letivo (existente — sem alteração)

Fonte: `academico_anos_letivos`.

| Campo | Uso na feature |
|-------|----------------|
| `id` | Resolve o ano em contexto (`anoEfetivo`) e a chave consultada em `createTurma`. |
| `school_id` | Escopo multi-escola: valida que o ano de destino pertence à escola da turma; filtro da tela já é por escola. |
| `descricao` | Exibida no filtro e nas mensagens de bloqueio ("O ano letivo 2027 está em planejamento..."). |
| `status` | `ativo` \| `planejamento` \| `encerrado`. Único critério de bloqueio/liberação das ações. |
| `data_inicio` / `data_termino` | Não usados por esta feature (continuam usados pela Cópia de Turmas, spec 063). |

Regras:

- Valores válidos de `status`: `'ativo'`, `'planejamento'`, `'encerrado'`. Qualquer outro valor é tratado defensivamente como não ativo (bloqueado), sem quebrar a tela.
- Rótulos de exibição: `ativo` → **Ativo**; `planejamento` → **Em planejamento**; `encerrado` → **Encerrado**.
- A tela não altera o status de anos letivos; encerrar/ativar continua sendo feito em Gestão Acadêmica > Estrutura Acadêmica > Calendários/Anos Letivos.

### 2.2 Turma (existente — sem alteração estrutural)

Fonte: `turmas` e tabelas filhas (`turmas_disciplinas`, `turmas_profissionais`, `turmas_multietapa`).

Regra nova de criação (`createTurma`):

1. Validação de permissão existente (`validarPermWrite('gestao-turmas.turmas', 'criar', pessoaId)`).
2. Validações existentes de matriz/tipo/etapa e atividades.
3. **Nova validação**: buscar `academico_anos_letivos` por `id = data.ano_letivo_id`.
   - Não encontrado → erro `MENSAGEM_CRIACAO_APENAS_ANO_ATIVO`.
   - `school_id` diferente de `data.school_id` → mesmo erro (ou mensagem de ano inválido; adotado o texto canônico de ano ativo para não expor detalhes de outra escola).
   - `status !== 'ativo'` → erro `MENSAGEM_CRIACAO_APENAS_ANO_ATIVO`.
4. Só então realiza o insert da turma, filhos e auditoria (fluxo atual inalterado).

Invariantes:

- Nenhuma linha em `turmas` é criada/alterada/excluída por exibição de bloqueio, troca de filtro ou tentativa recusada.
- A criação no ano ativo mantém exatamente o comportamento atual (inclusive `turma_origem_id` nulo e auditoria).
- A Cópia de Turmas não muda: `copiarTurmas` continua exigindo origem `encerrado` e destino `ativo` e recusando o restante.

### 2.3 Contexto da Tela de Turmas (value objects)

```ts
export type SituacaoAnoLetivo = 'ativo' | 'planejamento' | 'encerrado'

export type AnoLetivoContexto = {
  id: string
  descricao: string
  status: SituacaoAnoLetivo
}

export type BloqueioAnoLetivo = {
  situacao: 'planejamento' | 'encerrado'
  titulo: string
  descricao: string
}

export type EntradaBloqueioAno = {
  ano: AnoLetivoContexto | null
  anoAtivoDescricao: string | null
}
```

Derivação na página:

- `anoEfetivo = anoLetivoFiltro || anoLetivo?.id || ''` (mantido).
- `anoEmContexto` = registro de `anosLetivos` com `id === anoEfetivo`; se não encontrar e `anoLetivo?.id === anoEfetivo`, usar `anoLetivo` (que também tem `status`); caso contrário `null`.
- `bloqueioAno = !visaoAgregada ? montarBloqueioAnoLetivo({ ano: anoEmContexto, anoAtivoDescricao: anoLetivo?.descricao ?? null }) : null`.
- `acoesAnoLiberadas = bloqueioAno === null`.

## 3. Matriz de comportamento por situação do ano em contexto

| Situação do ano em contexto | Filtro (rótulo) | "Nova Turma" | "Copiar Turmas" | Estado vazio | Listagem com turmas |
|-----------------------------|-----------------|--------------|-----------------|--------------|---------------------|
| `ativo` (ou sem filtro com ano ativo) | `2026 — Ativo` | Visível (comportamento atual) | Visível se `podeCopiar` (spec 063) | Estado vazio atual ("Nenhuma turma cadastrada" → "Clique em Nova Turma...") | Listagem atual com ações |
| `planejamento` | `2027 — Em planejamento` | Oculto | Oculto | `EmptyState` com título "Ano letivo em planejamento" + motivo (ano + orientação com ano ativo, se houver); sem ação; prevalece sobre busca | Aviso (`role="status"`) com o motivo + listagem sem "Nova Turma"/"Copiar Turmas" |
| `encerrado` | `2025 — Encerrado` | Oculto | Oculto | `EmptyState` com título "Ano letivo encerrado" + motivo (orienta selecionar/ativar ano ativo); sem ação; prevalece sobre busca | Aviso (`role="status"`) com o motivo + listagem sem "Nova Turma"/"Copiar Turmas" |
| Sem ano em contexto (escola sem anos / sem filtro e sem ano ativo) | — | Comportamento atual | Comportamento atual (alerta de pré-requisito da spec 063) | Estado vazio atual | Listagem atual |
| Visão agregada "Todas as escolas" (Superadmin) | — (sem lista de anos) | Comportamento atual | Comportamento atual (alerta "Selecione uma Unidade Escolar") | Estado vazio atual | Listagem atual |

Precedência de estados da lista (ordem):

1. Carregando (`!hasLoadedOnce`) → skeleton atual.
2. Erro sem turmas → `EmptyState` de erro atual.
3. `bloqueioAno` ativo e `turmas.length === 0` → `EmptyState` bloqueado (mesmo com `search` preenchido).
4. `turmas.length === 0` com busca → "Nenhuma turma encontrada para a busca".
5. `turmas.length === 0` sem busca → "Nenhuma turma cadastrada".
6. `turmas.length > 0` → `PageSection` com listagem; se `bloqueioAno` ativo, aviso de motivo antes/junto à listagem.

## 4. Textos canônicos

### 4.1 Títulos e rótulos

| Item | Texto |
|------|-------|
| Rótulo `ativo` | `Ativo` |
| Rótulo `planejamento` | `Em planejamento` |
| Rótulo `encerrado` | `Encerrado` |
| Opção do filtro | `${descricao} — ${rotuloSituacaoAno(status)}` (ex.: `2027 — Em planejamento`) |
| Título bloqueio planejamento | `Ano letivo em planejamento` |
| Título bloqueio encerrado | `Ano letivo encerrado` |

### 4.2 Mensagens de bloqueio

| Cenário | Texto da descrição |
|---------|--------------------|
| Planejamento com ano ativo | `O ano letivo {ano} está em planejamento. Novas turmas só podem ser criadas ou copiadas depois que o ano letivo ativo ({ativo}) for encerrado e o ano letivo {ano} for ativado.` |
| Planejamento sem ano ativo | `O ano letivo {ano} está em planejamento. Novas turmas só podem ser criadas ou copiadas depois que este ano letivo for ativado.` |
| Encerrado com ano ativo | `O ano letivo {ano} está encerrado. Selecione o ano letivo ativo ({ativo}) para criar ou copiar turmas.` |
| Encerrado sem ano ativo | `O ano letivo {ano} está encerrado. Ative um ano letivo para criar ou copiar turmas.` |

### 4.3 Erro de criação no sistema

| Chave | Texto |
|-------|-------|
| `MENSAGEM_CRIACAO_APENAS_ANO_ATIVO` | `Turmas só podem ser criadas em um ano letivo ativo.` |

O `TurmaForm` já exibe erros da action via `toast.error('Erro: ' + err.message)`; nenhuma alteração é necessária no formulário.

## 5. Validações e invariantes

- `montarBloqueioAnoLetivo` retorna `null` quando `ano === null` ou `ano.status === 'ativo'` (ou valor desconhecido? Valores desconhecidos são normalizados como `'encerrado'`/bloqueio defensivo: ver contrato).
- Em `status === 'planejamento' | 'encerrado'`, retorna `titulo`/`descricao` preenchidos com o `descricao` do ano.
- `formatarOpcaoAnoLetivo` sempre inclui a descrição e o rótulo da situação.
- `podeCriarTurmasNoAno(status)` é `true` apenas para `'ativo'`.
- `createTurma` falha antes de qualquer escrita quando o ano não existe, é de outra escola ou não está ativo.
- Nenhuma leitura/escrita adicional é gerada por troca de filtro (o contexto vem da lista de anos carregada).
- Ao mudar a escola selecionada, `anoLetivoFiltro` é zerado e o contexto é recarregado; filtro cujo ID não exista na lista da escola é descartado.
- Ao reativar a aba (`useTabActive`), o contexto de anos é recarregado em segundo plano; se o ano ativo mudou, etapas e listagem são atualizadas.
