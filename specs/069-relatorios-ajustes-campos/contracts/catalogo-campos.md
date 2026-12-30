# Contract — Catálogo de Campos e Formatação

**Feature**: `069-relatorios-ajustes-campos`  
**Arquivos**: `src/lib/relatorios/catalogo.ts`, `src/lib/relatorios/formato.ts`, `src/lib/relatorios/tipos.ts`, views em `supabase-migrations/patch_relatorios_ajustes.sql`

## 1. Campos por entidade (delta em relação à spec 060)

### Alunos Matriculados (`alunos_matriculados`)

| Ação | ID do campo | Rótulo | Coluna da view (`relatorios_vw_matriculas`) | Observações |
|---|---|---|---|---|
| Remover | `aluno_telefone_celular` | Telefone Celular | — (coluna legada permanece na view) | não exposto no catálogo |
| Adicionar | `aluno_telefone_secundario` | Telefone Secundário | `aluno_telefone_secundario` (`a.telefone_secundario`) | grupo `aluno`, tipo texto |
| Manter | `aluno_whatsapp` | WhatsApp | `aluno_whatsapp` (`a.whatsapp`) | grupo `aluno` |
| Remover | `matricula_ativa` | Matrícula Ativa | — | redundante com `matricula_situacao` |
| Remover | `turma_ativa` | Turma Ativa | — | substituído por `turma_situacao` |
| Adicionar | `turma_situacao` | Situação da Turma | `turma_situacao` (`ativa`/`fechada`) | grupo `turma`, tipo enum, opções Ativa/Fechada |
| Adicionar | `subetapa` | Subetapa | exibição `subetapa_nome`, filtro `subetapa_id` | grupo `etapa`, tipo referencia, fonte `subetapas`, `dependeDe: ['ano_letivo','etapa']` |

### Turmas (`turmas`)

| Ação | ID do campo | Rótulo | Coluna da view (`relatorios_vw_turmas`) | Observações |
|---|---|---|---|---|
| Remover | `turma_ativa` | Turma Ativa | — | — |
| Remover | `turma_fechada` | Turma Fechada | — | — |
| Adicionar | `turma_situacao` | Situação da Turma | `turma_situacao` (`ativa`/`fechada`) | grupo `turma`, enum Ativa/Fechada |
| Adicionar | `subetapas_nomes` | Subetapas | `subetapas_nomes` (string agregada) | grupo `etapa`, texto; filtro `contem` |
| Alterar formato | `turma_dias_funcionamento` | Dias de Funcionamento | `turma_dias_funcionamento` | formato `dias_funcionamento` |

### Profissionais (`profissionais`)

| Ação | ID do campo | Rótulo | Coluna da view (`relatorios_vw_profissionais`) | Observações |
|---|---|---|---|---|
| Remover | `pessoa_telefone_celular` | Telefone Celular | — (coluna legada permanece) | — |
| Remover | `pessoa_telefone_fixo` | Telefone Fixo | — (coluna legada permanece) | — |
| Adicionar | `pessoa_telefone_secundario` | Telefone Secundário | `pessoa_telefone_secundario` (`p.telefone_secundario`) | grupo `pessoa` |
| Manter | `pessoa_whatsapp` | WhatsApp | `pessoa_whatsapp` | grupo `pessoa` |

### Responsáveis (`responsaveis`)

| Ação | ID do campo | Rótulo | Coluna da view (`relatorios_vw_responsaveis`) | Observações |
|---|---|---|---|---|
| Adicionar | `subetapa` | Subetapa | exibição `subetapa_nome`, filtro `subetapa_id` | grupo `etapa`, referencia, fonte `subetapas`, `dependeDe: ['ano_letivo','etapa']` |
| Manter | `responsavel_whatsapp`, `responsavel_telefone_celular`, `responsavel_telefone_fixo` | WhatsApp, Telefone Celular, Telefone Fixo do Responsável | — | sem alteração |

### Ocorrências / Entregas de Uniformes / Mensalidades

- **Sem alteração** no catálogo.
- Ocorrências: `ocorrencia_tipo` mantém opções/labels `positiva` → "Positiva", `negativa` → "Negativa". Nenhuma opção/label `disciplinar` ou `pedagogica`.

## 2. Valores de `turma_situacao`

| Valor na view | Rótulo no relatório | Derivação |
|---|---|---|
| `ativa` | Ativa | `COALESCE(t.fechada, false) = false` |
| `fechada` | Fechada | `COALESCE(t.fechada, false) = true` |

- `turmas.ativo` **não** participa da derivação.
- Filtros/agrupamentos/ordenação usam os valores `ativa`/`fechada` com rótulos "Ativa"/"Fechada".
- Prioridade: `fechada` vence qualquer marcação legada de `ativo = false`.

## 3. Formatação

### `formato === 'turnos'`

- Entrada aceita: array JSONB de objetos `{ turno, horario_inicial?, horario_final? }`, array de strings, ou string JSON equivalente.
- Regra: extrair o nome do turno de cada item (objeto → `item.turno`; string → própria string), remover vazios, capitalizar primeira letra, juntar com `, `.
- Nunca produzir `[object Object]`.
- Vazio → `—`.

### `formato === 'dias_funcionamento'` (novo em `FormatoCampo`)

- Entrada aceita: array JSONB/string JSON de rótulos (`"Segunda-feira"`), chaves (`"segunda"`), ou formatos legados reconhecidos por `normalizarDiaHorario` (`@/lib/turma-horarios`).
- Saída: rótulos canônicos de `DIAS_HORARIO` (Domingo, Segunda-feira, Terça-feira, Quarta-feira, Quinta-feira, Sexta-feira, Sábado), na ordem de `DIAS_HORARIO`, separados por `, `.
- Itens não reconhecidos: exibidos como texto original (sem descartar).
- Vazio → `—`.

## 4. Metadados de campos afetados

- Campos que saem do catálogo passam a ser tratados como inválidos em preferências antigas via contrato de `preferencias-compatibilidade.md`.
- Novos campos `subetapa` e `turma_situacao` suportam filtro, ordenação e agrupamento conforme defaults de `campoReferencia`/`campoEnum` (`filtrar`, `ordenar`, `agrupar` verdadeiros).
- `subetapas_nomes` (texto) suporta filtro `contem`, ordenação e agrupamento.
- `turma_dias_funcionamento` continua tipo `lista` (`filtrar: false`, `ordenar: true`, `agrupar: true`) com o novo formato de exibição.

## 5. Fonte dinâmica de opções `subetapas`

**Entrada** (`consultarOpcoesFiltro`): `{ schoolId, entidadeId, campoId: 'subetapa', filtros, termo? }`

**Regras**:

1. Considerar somente etapas de `academico_etapas_ensino` com `school_id = schoolId`.
2. Aplicar filtros de dependência já presentes em `filtros`:
   - `ano_letivo` (`igual`/`diferente`/`dentro`) restringe `ano_letivo_id` da etapa;
   - `etapa` (`igual`/`diferente`/`dentro`) restringe o `id` da etapa.
3. Retornar subetapas (`id`, `nome`) cuja `etapa_ensino_id` esteja entre as etapas permitidas.
4. Ordenação/busca/limite: mesmo comportamento de `ordenarEfiltrarOpcoes` (busca sem acento, selecionados primeiro, limite 100).
5. Sem etapas permitidas → `[]`.
6. `buscarOpcoesPorIds`: valida que cada subetapa pertence a uma etapa da escola; retorna `{ valor: id, rotulo: nome }`.
7. Erros seguem o tratamento atual de `consultarOpcoesFiltro` (mensagem amigável "Não foi possível carregar as opções do filtro. Tente novamente.").
