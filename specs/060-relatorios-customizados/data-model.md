# Data Model — Relatórios Customizados em Documentos

**Feature**: `060-relatorios-customizados` | **Data**: 2026-12-28

## 1. Visão geral

- **Persistido**: preferências de relatório por escola (`relatorios_preferencias`).
- **Derivado (views somente leitura)**: sete projeções `relatorios_vw_*` usadas para filtros, colunas, ordenação, agrupamento, contagem e exportação.
- **Em memória (cliente/servidor)**: catálogo de entidades/campos, configuração em edição, opções de filtro, resultado da pré-visualização e linhas para o PDF. Nada disso é persistido além da preferência.

## 2. Tabela `relatorios_preferencias`

Migration: `supabase-migrations/relatorios_customizados.sql`

| Coluna | Tipo | Regras |
|---|---|---|
| `id` | UUID | PK, `gen_random_uuid()` |
| `school_id` | UUID | NOT NULL, FK `schools(id)` ON DELETE CASCADE |
| `nome` | VARCHAR(120) | NOT NULL, `btrim(nome) <> ''` |
| `entidade` | TEXT | NOT NULL (id do catálogo, validado na aplicação) |
| `filtros` | JSONB | NOT NULL DEFAULT `'[]'` — lista de `FiltroRelatorio` |
| `colunas` | JSONB | NOT NULL DEFAULT `'[]'` — lista ordenada de ids de campo |
| `ordenacao` | JSONB | NULL — `{ "campo": string, "direcao": "asc" \| "desc" }` |
| `agrupamento` | TEXT | NULL — id de campo ou NULL (Nenhum) |
| `criado_por` | UUID | NULL, FK `people(id)` ON DELETE SET NULL |
| `atualizado_por` | UUID | NULL, FK `people(id)` ON DELETE SET NULL |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT NOW() |
| `updated_at` | TIMESTAMPTZ | NOT NULL DEFAULT NOW() (trigger `update_updated_at_column`) |

- **Unicidade**: índice único `relatorios_preferencias_school_nome_uniq` em `(school_id, lower(btrim(nome)))` — nome único por escola, sem diferenciar caixa/espaços; outra escola pode repetir o nome.
- **Índice**: `relatorios_preferencias_school_idx` em `(school_id, lower(btrim(nome)))` já coberto pelo único; adicional em `(school_id, updated_at DESC)` para ordenação da listagem.
- **RLS**: habilitada; sem policies para `anon`/`authenticated`; acesso apenas via Server Actions com service role. `REVOKE ALL` de `anon`/`authenticated` e `GRANT ALL` para `service_role` (padrão do projeto).
- **Auditoria**: `registrarAuditoria` com `modulo: 'Documentos — Relatórios'`, `entidade: 'relatorios_preferencias'`, `entidade_id: id`, `registro_nome: nome`, ações `criar`/`editar`/`excluir`; escola e autor da operação.

### 2.1 Forma JSON de `filtros`

```json
[
  { "campo": "ano_letivo", "operador": "diferente", "valor": "2025-uuid" },
  { "campo": "matricula_situacao", "operador": "dentro", "valor": ["Ativo", "Transferido"] },
  { "campo": "matricula_data", "operador": "entre", "valor": "2026-01-01", "valorAte": "2026-03-31" },
  { "campo": "aluno_email", "operador": "esta_vazio" }
]
```

- `valor`: `string | string[] | null`; `valorAte`: `string | null` (somente `entre`).
- Referências guardam o **UUID**; enums guardam o **valor bruto** do banco; datas `YYYY-MM-DD`; números como string decimal; booleanos `'true'`/`'false'`. Rótulos não são persistidos — são resolvidos ao carregar.

### 2.2 Forma JSON de `ordenacao` / `agrupamento`

```json
{ "campo": "aluno_nome", "direcao": "asc" }
```

- `agrupamento`: id de campo selecionado em `colunas` ou `NULL`.
- Invariantes: `ordenacao.campo` e `agrupamento` (quando não nulos) pertencem a `colunas`; `colunas` sem duplicatas; `colunas.length >= 1`.

## 3. Views `relatorios_vw_*`

Todas as views:

- têm `school_id UUID` (escopo obrigatório) como primeira coluna lógica e são filtradas por `eq('school_id', schoolId)` no servidor;
- executam com `security_invoker = true`; `REVOKE ALL ... FROM anon, authenticated`; `GRANT SELECT ... TO service_role`;
- retornam uma linha por registro da entidade raiz (sem fan-out; agregações multi-valor via subquery escalar);
- usam `LEFT JOIN` para relacionamentos opcionais (AEE/complementar sem etapa, aluno sem matrícula de referência etc.);
- nomes de colunas seguem `<grupo>_<campo>`.

### 3.1 `relatorios_vw_matriculas` — Alunos Matriculados (linha = matrícula)

Raiz: `academico_matriculas m` (`school_id = m.school_id`). Joins: `people aluno` (`m.aluno_id`), `turmas t` (`m.turma_id`), `academico_anos_letivos al` (`m.ano_letivo_id`), `academico_etapas_ensino e` (`e.id = COALESCE(m.etapa_ensino_id, t.etapa_ensino_id)`), `schools s` (`m.school_id`).

| Grupo | Colunas |
|---|---|
| Identificadores | `matricula_id`, `aluno_id`, `turma_id`, `ano_letivo_id`, `etapa_id` |
| Aluno | `aluno_nome`, `aluno_cpf`, `aluno_data_nascimento`, `aluno_sexo`, `aluno_cor_raca`, `aluno_nacionalidade`, `aluno_inep_id`, `aluno_filiacao_1`, `aluno_filiacao_2`, `aluno_email`, `aluno_whatsapp`, `aluno_telefone_celular`, `aluno_logradouro`, `aluno_numero`, `aluno_bairro`, `aluno_complemento` |
| Matrícula | `matricula_situacao`, `matricula_data`, `matricula_data_saida`, `matricula_forma_ingresso`, `matricula_codigo_inep`, `matricula_codigo`, `matricula_numero_chamada`, `matricula_ativa` |
| Turma | `turma_nome`, `turma_codigo_inep`, `turma_turnos` (JSONB), `turma_ativa` |
| Ano Letivo | `ano_letivo_descricao`, `ano_letivo_status`, `ano_letivo_data_inicio`, `ano_letivo_data_fim` |
| Etapa | `etapa_nome` |
| Escola | `escola_nome`, `escola_cnpj`, `escola_telefone`, `escola_email` |

### 3.2 `relatorios_vw_turmas` — Turmas (linha = turma)

Raiz: `turmas t`. Joins: ano letivo, etapa (`COALESCE(t.etapa_ensino_id, ...)` via `t.etapa_ensino_id`), escola; `profissionais_nomes` por subquery agregando `people.nome_completo` de `turmas_profissionais` ativos (`tp.ativo = true`).

| Grupo | Colunas |
|---|---|
| Identificadores | `turma_id`, `ano_letivo_id`, `etapa_id` |
| Turma | `turma_nome`, `turma_codigo_inep`, `turma_ativa`, `turma_capacidade`, `turma_turnos`, `turma_dias_funcionamento`, `turma_tipos` (JSONB), `turma_criada_em`, `turma_fechada` |
| Ano Letivo | `ano_letivo_descricao`, `ano_letivo_status`, `ano_letivo_data_inicio`, `ano_letivo_data_fim` |
| Etapa | `etapa_nome` |
| Escola | `escola_nome` |
| Profissionais | `profissionais_nomes` (texto, nomes separados por vírgula) |

### 3.3 `relatorios_vw_profissionais` — Profissionais (linha = vínculo profissional)

Raiz: `vinculos_profissionais v`. Joins: `people p` (`v.person_id`), `funcoes_profissionais f` (`v.funcao_id`), `schools s` (`v.school_id`).

| Grupo | Colunas |
|---|---|
| Identificadores | `vinculo_id`, `pessoa_id`, `funcao_id` |
| Pessoa | `pessoa_nome`, `pessoa_cpf`, `pessoa_data_nascimento`, `pessoa_sexo`, `pessoa_email`, `pessoa_telefone_celular`, `pessoa_telefone_fixo`, `pessoa_whatsapp` |
| Vínculo | `funcao_nome`, `vinculo_regime`, `vinculo_situacao`, `vinculo_data_inicio`, `vinculo_data_termino`, `vinculo_carga_horaria`, `vinculo_observacoes` |
| Escola | `escola_nome` |

- `vinculo_regime` (1–4) e `vinculo_situacao` (1–3) são formatados com mapas de rótulo no catálogo.

### 3.4 `relatorios_vw_responsaveis` — Responsáveis (linha = vínculo responsável × aluno)

Raiz: `responsavel_alunos ra`. Joins: responsável `people r` (`ra.responsavel_id`), aluno `people a` (`ra.aluno_id`), escola `s` (`a.school_id`), e **matrícula de referência** via `LATERAL` (uma única): matrícula do aluno na mesma escola, priorizando categoria curricular (códigos 6/9), depois AEE (5), depois complementar (4), depois outra; entre iguais, ativa/`Ativo` primeiro, depois `data_matricula DESC`, depois `created_at DESC` — mesma lógica de `matricula-referencia.ts`. Dessa matrícula vêm turma, etapa e ano letivo.

| Grupo | Colunas |
|---|---|
| Identificadores | `vinculo_id`, `responsavel_id`, `aluno_id`, `turma_id`, `ano_letivo_id` |
| Responsável | `responsavel_nome`, `responsavel_cpf`, `responsavel_email`, `responsavel_whatsapp`, `responsavel_telefone_celular`, `responsavel_telefone_fixo`, `responsavel_financeiro`, `vinculo_tipo`, `vinculo_principal`, `autorizado_retirar`, `autorizado_boleto` |
| Aluno | `aluno_nome`, `aluno_cpf`, `aluno_data_nascimento` |
| Turma | `turma_nome` |
| Ano Letivo | `ano_letivo_descricao` |
| Etapa | `etapa_nome` |
| Escola | `escola_nome` |

### 3.5 `relatorios_vw_ocorrencias` — Ocorrências (linha = ocorrência × aluno)

Raiz: `ocorrencias_alunos oa` + `ocorrencias o` (`oa.ocorrencia_id = o.id`). Joins: aluno `people a`, turma `t` (`o.turma_id`), escola `s` (`o.school_id`), profissional `p` (`o.created_by`); `profissionais_nomes` por subquery de `ocorrencias_profissionais` + `people`.

| Grupo | Colunas |
|---|---|
| Identificadores | `ocorrencia_id`, `aluno_id`, `turma_id` |
| Ocorrência | `ocorrencia_titulo`, `ocorrencia_tipo` (`positiva`/`negativa`), `ocorrencia_data`, `ocorrencia_detalhes`, `ocorrencia_apresentar_portal` |
| Aluno | `aluno_nome`, `aluno_cpf` |
| Profissional | `profissionais_nomes`, `registrado_por_nome` |
| Turma | `turma_nome` |
| Escola | `escola_nome` |

### 3.6 `relatorios_vw_uniformes` — Entregas de Uniformes (linha = entrega)

Raiz: `academico_uniformes_entregas u`. Joins: aluno `people a`, escola `s`, ano letivo `al`; matrícula de referência do aluno **naquele ano letivo** via `LATERAL` (mesma ordenação de categoria/atividade) para obter `turma_nome`; `registrado_por` (pessoa) opcional.

| Grupo | Colunas |
|---|---|
| Identificadores | `entrega_id`, `aluno_id`, `turma_id`, `ano_letivo_id` |
| Entrega | `entrega_camisa_tamanho`, `entrega_camisa_quantidade`, `entrega_calca_tamanho`, `entrega_calca_quantidade`, `entrega_data` (`created_at`), `entrega_registrado_por` |
| Aluno | `aluno_nome`, `aluno_cpf` |
| Turma | `turma_nome` |
| Ano Letivo | `ano_letivo_descricao` |
| Escola | `escola_nome` |

### 3.7 `relatorios_vw_mensalidades` — Mensalidades (linha = mensalidade)

Raiz: `faturamento_mensalidades m`. Joins: `faturamento_planos p` (`m.plano_id`), `academico_matriculas mat` (`p.matricula_id`), `turmas t` (`mat.turma_id`), `people aluno` (`mat.aluno_id`), `people resp` (`p.responsavel_id`), `academico_anos_letivos al` (`p.ano_letivo_id`), `schools s` (`p.school_id`).

| Grupo | Colunas |
|---|---|
| Identificadores | `mensalidade_id`, `plano_id`, `matricula_id`, `aluno_id`, `turma_id`, `ano_letivo_id`, `responsavel_id` |
| Mensalidade | `mensalidade_competencia`, `mensalidade_numero_parcela`, `mensalidade_valor`, `mensalidade_valor_original`, `mensalidade_desconto_valor`, `mensalidade_desconto_percentual`, `mensalidade_vencimento`, `mensalidade_situacao`, `mensalidade_pago_em`, `mensalidade_forma_baixa`, `mensalidade_vencida` (boolean: `situacao = 'pendente' AND vencimento < CURRENT_DATE`) |
| Plano | `plano_valor_mensalidade`, `plano_dia_vencimento`, `plano_situacao`, `plano_mes_inicial`, `plano_mes_final` |
| Aluno | `aluno_nome`, `aluno_cpf` |
| Turma | `turma_nome` |
| Ano Letivo | `ano_letivo_descricao` |
| Responsável | `responsavel_nome`, `responsavel_cpf` |
| Escola | `escola_nome` |

### 3.8 Índices de apoio (todos `IF NOT EXISTS`)

- `academico_matriculas (school_id, ano_letivo_id, turma_id)` e `(aluno_id, ano_letivo_id)`.
- `turmas (school_id, ano_letivo_id)`.
- `vinculos_profissionais (school_id, funcao_id)`.
- `responsavel_alunos (aluno_id)` e `(responsavel_id)`.
- `academico_uniformes_entregas` já possui `(school_id, ano_letivo_id, aluno_id, created_at DESC)`.
- `faturamento_planos (school_id)` e `(matricula_id)` existem; `faturamento_mensalidades (plano_id)` existe.
- `ocorrencias (school_id, data_ocorrencia DESC)` e `ocorrencias_alunos (aluno_id)` existem.

## 4. Modelo do catálogo (em código, não persistido)

- **EntidadeRelatorio**: `id`, `nome`, `descricaoLeiga`, `exemplos: string[]`, `view`, `grupos: string[]`, `campos: CampoRelatorio[]`, `recursosExigidos?: string[]` (OR — ex.: `['faturamento.visao-geral', 'faturamento.cobrancas']`).
- **CampoRelatorio**: `id` (estável, ex.: `turma_nome`, `ano_letivo_id`), `grupo`, `rotulo`, `tipo` (`texto | numero | data | booleano | enum | referencia | lista`), `colunaExibicao`, `colunaFiltro` (quando referência), `colunaOrdenacao` (default = exibição), `formatar` (`data | data_hora | cpf | moeda | numero | sim_nao | enum | turnos | texto_titulo` + mapa), `filtrar`, `ordenar`, `agrupar`, `opcoes`: `{ tipo: 'estatica' | 'dinamica', fonte?, dependeDe?: string[] }`.
- **Operadores por tipo**:
  - texto: `igual`, `diferente`, `contem`, `esta_vazio`, `nao_esta_vazio`;
  - numero/data: `igual`, `diferente`, `maior`, `maior_ou_igual`, `menor`, `menor_ou_igual`, `entre`, `esta_vazio`, `nao_esta_vazio`;
  - enum/booleano: `igual`, `diferente`, `dentro`, `esta_vazio`, `nao_esta_vazio` (booleano sem `dentro`);
  - referencia: `igual`, `diferente`, `dentro`, `esta_vazio`, `nao_esta_vazio`;
  - lista (ex.: turnos): apenas exibição/ordenação (sem filtro nesta versão).
- **Regra de coerência**: todo campo público possui `colunaExibicao` existente na view; validado por smoke/teste de contrato no build (script TS/Node) e em runtime na validação da configuração.

## 5. DTOs

### 5.1 Configuração e filtros

```ts
type OperadorFiltro =
  | 'igual' | 'diferente' | 'maior' | 'maior_ou_igual' | 'menor' | 'menor_ou_igual'
  | 'entre' | 'dentro' | 'esta_vazio' | 'nao_esta_vazio' | 'contem'

type FiltroRelatorio = {
  campo: string
  operador: OperadorFiltro
  valor?: string | string[] | null
  valorAte?: string | null
}

type OrdenacaoRelatorio = { campo: string; direcao: 'asc' | 'desc' } | null

type ConfigRelatorio = {
  entidade: string
  filtros: FiltroRelatorio[]
  colunas: string[]
  ordenacao: OrdenacaoRelatorio
  agrupamento: string | null
}
```

### 5.2 Retornos das actions

- `CatalogoPublico`: entidades visíveis com descrição/exemplos e campos públicos (grupo, rótulo, tipo, formatação, operadores, opções estáticas); sem `view`/colunas SQL.
- `OpcaoFiltro { valor: string; rotulo: string }`; `OpcoesFiltroResposta { campo, opcoes, dependenciasInvalidas?: string[] }`.
- `PrevisualizacaoRelatorio`: `{ total, pagina, tamanhoPagina, colunas: ColunaResolvida[], linhas: Record<string, string|number|boolean|null>[], contagensGrupo: { valor: string; rotulo: string; quantidade: number }[] | null, cortadoEm?: number }` — valores já formatados como texto para exibição (e brutos não são necessários no cliente).
- `PaginaExportacaoRelatorio`: `{ linhas: Record<string, string>[], total, cortado: boolean, limite: number }`.
- `PreferenciaRelatorioDTO`: `{ id, nome, entidade, entidadeNome, config: ConfigRelatorio, criadoPorNome, atualizadoPorNome, createdAt, updatedAt }`.
- `PermissoesRelatorios`: `{ podeCriar, podeEditar, podeExcluir }` (visualizar já é premissa de acesso à aba).

## 6. Regras de validação

1. `entidade` existe no catálogo e é permitida ao ator (permissão de módulo).
2. `colunas`: ≥1, sem duplicatas, todas da entidade; mantém a ordem enviada.
3. `ordenacao`: se presente, campo pertence a `colunas`; direção `asc|desc`.
4. `agrupamento`: se presente, campo pertence a `colunas`.
5. `filtros`: cada filtro tem campo filtrável da entidade e operador permitido para o tipo; valor validado/normalizado (UUID, data real, número finito, booleano, opção válida do enum, lista não vazia em `dentro`, dois valores em `entre` com `valor <= valorAte` para números/datas); filtros incompletos não são executados (descartados e sinalizados no cliente; no servidor, configuração de preferência salva só aceita filtros completos).
6. Preferência: `nome` obrigatório (1–120, trim), único por escola (case-insensitive) — conflito retorna erro de domínio; entidade/config válidos.
7. Escopo: `schoolId` obrigatório; preferência sempre filtrada/atualizada por `(id, school_id)`.
