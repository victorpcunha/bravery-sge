# Data Model â€” CorreÃ§Ã£o Integral da BNCC e das Etapas de Ensino

**Feature**: `062-correcao-bncc-etapas` | **Date**: 2026-12-29

## VisÃ£o geral

A base BNCC Ã© composta por dados de referÃªncia globais (nÃ£o multi-escola), organizados em trÃªs modelos distintos conforme a etapa:

| Etapa | Entidade | Contagem oficial | Complemento ComputaÃ§Ã£o | Total |
|---|---|---:|---:|---:|
| EducaÃ§Ã£o Infantil | Objetivo de aprendizagem | 93 | 11 (`EI03CO`) | 104 |
| Ensino Fundamental | Habilidade | 1.304 | 104 (`EF..CO`) | 1.408 |
| Ensino MÃ©dio | Habilidade | 183 | 26 (`EM13CO`) | 209 |

**Fonte canÃ´nica**: snapshot `bncc-dev/bncc-dados`, commit `9c268978efa2aa250834c6a9edb6074432752838`, dataset `dados-2026.08` / schema `schema-v1.1.0`.

## Entidades existentes e alteraÃ§Ãµes

### 1. `bncc_objetivos` â€” Objetivos de Aprendizagem (EducaÃ§Ã£o Infantil)

Campos existentes: `id`, `tipo_ensino`, `etapa`, `faixa_etaria`, `campo_experiencia`, `codigo_bncc`, `descricao`, `created_at`.

Regras/mapeamento:
- `codigo_bncc` Ã© a chave natural; upsert preservando `id`.
- `tipo_ensino`: sempre `'infantil'`.
- EI BNCC 2018 (`educacao-infantil.json â†’ objetivos`):
  - `ei-grupo-01` â†’ `etapa='creche'`, `faixa_etaria='BebÃªs (zero a 1 ano e 6 meses)'`
  - `ei-grupo-02` â†’ `etapa='creche'`, `faixa_etaria='CrianÃ§as bem pequenas (1 ano e 7 meses a 3 anos e 11 meses)'`
  - `ei-grupo-03` â†’ `etapa='pre-escola'`, `faixa_etaria='CrianÃ§as pequenas (4 anos a 5 anos e 11 meses)'`
  - `campo_experiencias` (`ei-campo-*`) â†’ nomes de exibiÃ§Ã£o atuais: `O eu, o outro e o nÃ³s`, `Corpo, Gestos e Movimento`, `TraÃ§os, Sons, Cores e Formas`, `Escuta, Fala, Pensamento e ImaginaÃ§Ã£o`, `EspaÃ§os, tempos, quantidades, relaÃ§Ãµes e transformaÃ§Ãµes`.
- ComputaÃ§Ã£o EI (`computacao.json â†’ objetivos_ei`): `campo_experiencia='ComputaÃ§Ã£o'`, `etapa='pre-escola'`, faixa `CrianÃ§as pequenas...`.
- `descricao` deve ser o texto exato do snapshot (`texto`).
- ValidaÃ§Ã£o: 104 registros Ãºnicos; 0 duplicidade de `codigo_bncc`.
- Novo constraint: `UNIQUE (tipo_ensino, codigo_bncc)`.

### 2. `bncc_unidades_tematicas` â€” Contextos/unidades do Ensino Fundamental

Campos existentes: `id`, `disciplina`, `unidade_tematica`, `etapa_ensino`, `created_at`, `campo_atuacao`.

Regras/mapeamento:
- `disciplina` usa os nomes do sistema: `PortuguÃªs`, `Arte`, `EducaÃ§Ã£o FÃ­sica`, `InglÃªs`, `MatemÃ¡tica`, `CiÃªncias`, `Geografia`, `HistÃ³ria`, `Ensino Religioso`, `ComputaÃ§Ã£o`.
- `etapa_ensino`: `'anos_iniciais'` ou `'anos_finais'`, derivada do cÃ³digo/anos oficiais (`EF01..EF05`, `EF15` â†’ anos iniciais; `EF06..EF09`, `EF69` â†’ anos finais).
- ConteÃºdo conforme o tipo de organizaÃ§Ã£o de origem:
  - `ut` (unidade temÃ¡tica) â†’ `unidade_tematica`.
  - LP `prÃ¡tica_linguagem` (`prat`) â†’ `unidade_tematica`.
  - InglÃªs `ut` â†’ `unidade_tematica` (o eixo fica em `bncc_habilidades.eixo`).
  - ComputaÃ§Ã£o EF `eixo` â†’ `unidade_tematica` (Pensamento Computacional, Mundo Digital, Cultura Digital).
- `campo_atuacao` permanece disponÃ­vel para usos legados, mas o campo de atuaÃ§Ã£o oficial de LP serÃ¡ armazenado em `bncc_habilidades.campo_atuacao` (pois a mesma prÃ¡tica/unidade atende vÃ¡rios campos).
- ValidaÃ§Ã£o: upsert por `(disciplina, unidade_tematica, etapa_ensino)`; sem duplicatas.

### 3. `bncc_objetos_conhecimento` â€” Objetos de Conhecimento (Ensino Fundamental)

Campos existentes: `id`, `unidade_tematica_id`, `objeto_conhecimento`, `created_at`.

Regras/mapeamento:
- Origem: contexto tipo `oc` do snapshot EF e `objetos_conhecimento` de ComputaÃ§Ã£o EF.
- Chave natural para upsert: `(unidade_tematica_id, objeto_conhecimento)`.
- Remapear referÃªncias de habilidades antes de remover objetos/unidades duplicados ou obsoletos.
- ValidaÃ§Ã£o: todos os objetos oficiais existem e ficam vinculados Ã  unidade correta.

### 4. `bncc_habilidades` â€” Habilidades BNCC (Ensino Fundamental)

Campos existentes: `id`, `objeto_conhecimento_id`, `codigo_bncc`, `descricao`, `anos`, `etapa_ensino`, `created_at`.

Novos campos:
- `campo_atuacao TEXT NULL` â€” campo de atuaÃ§Ã£o social para LÃ­ngua Portuguesa (ex.: `Todos os campos de atuaÃ§Ã£o`, `Campo da vida cotidiana`, `Campo artÃ­stico-literÃ¡rio`, ...).
- `eixo TEXT NULL` â€” eixo para LÃ­ngua Inglesa (e, se necessÃ¡rio, para ComputaÃ§Ã£o quando nÃ£o representado apenas pela unidade).

Regras/mapeamento:
- Upar por `codigo_bncc` preservando `id`; 1.408 cÃ³digos Ãºnicos (1.304 BNCC + 104 ComputaÃ§Ã£o).
- `descricao` = texto exato do snapshot.
- `anos`: JSONB com rÃ³tulos `"1Âº"`..`"9Âº"`; para cÃ³digos de bloco (`EF15*`/`EF69*`) manter os anos oficiais do snapshot (ex.: 1Âºâ€“5Âº ou 6Âºâ€“9Âº) e o `anos` correspondente ao conjunto oficial.
- `etapa_ensino`: derivada do cÃ³digo/anos (`anos_iniciais`/`anos_finais`).
- `objeto_conhecimento_id`: preenchido com o primeiro objeto oficial (compatibilidade); todos os objetos oficiais ficam na tabela de junÃ§Ã£o abaixo.
- CorreÃ§Ãµes explÃ­citas: incluir `EF04LP27`, `EF67LP31`, `EF05CI11`; eliminar duplicidade de `EF04LP25` (manter um Ãºnico registro oficial e referÃªncia preservada).
- Novo constraint: `UNIQUE (codigo_bncc)`.
- CorreÃ§Ãµes curriculares: todas as descriÃ§Ãµes divergentes (25 no EF atual) sÃ£o substituÃ­das pelos textos exatos do snapshot.

### 5. `bncc_habilidade_objetos_conhecimento` â€” NOVA tabela de junÃ§Ã£o

Objetivo: preservar os 255 vÃ­nculos mÃºltiplos de habilidades do EF com mais de um objeto de conhecimento.

| Campo | Tipo | Regra |
|---|---|---|
| `id` | UUID PK | default `gen_random_uuid()` |
| `habilidade_id` | UUID NOT NULL FK `bncc_habilidades(id)` ON DELETE CASCADE | habilidade intermediÃ¡ria |
| `objeto_conhecimento_id` | UUID NOT NULL FK `bncc_objetos_conhecimento(id)` ON DELETE CASCADE | objeto oficial |
| `created_at` | TIMESTAMPTZ | default `NOW()` |

Constraint/Ã­ndice Ãºnico: `UNIQUE (habilidade_id, objeto_conhecimento_id)`.
PopulaÃ§Ã£o: gerada a partir de `habilidades[].objetos_conhecimento` do snapshot EF e `habilidades_ef[].objetos_conhecimento` da ComputaÃ§Ã£o.

### 6. `bncc_areas_conhecimento` â€” Ãreas (Ensino MÃ©dio e Fundamental)

Campos existentes: `id`, `nome`, `tipo_ensino`, `descricao`, `created_at`.

Mapeamento do Ensino MÃ©dio para os registros existentes:
- `em-area-lgg` â†” `Linguagens e suas tecnologias`
- `em-area-mat` â†” `MatemÃ¡tica e suas tecnologias`
- `em-area-cnt` â†” `CiÃªncias da Natureza e suas tecnologias`
- `em-area-chs` â†” `CiÃªncias Humanas e Sociais Aplicadas`
- ComputaÃ§Ã£o â†” `ComputaÃ§Ã£o`

Regra: preservar IDs e nomes de exibiÃ§Ã£o; validar existÃªncia das 5 Ã¡reas `tipo_ensino='medio'`. Ãreas do Fundamental mantidas como estÃ£o.

### 7. `bncc_competencias` â€” CompetÃªncias especÃ­ficas (Ensino MÃ©dio/ComputaÃ§Ã£o)

Campos existentes: `id`, `area_id`, `codigo`, `descricao`, `created_at`.

Regras:
- Atualizar competÃªncias especÃ­ficas de Ã¡rea do EM a partir de `estrutura.json` (`competencias_especificas` com IDs `em-area-*-ce-XX`) e competÃªncias especÃ­ficas de ComputaÃ§Ã£o do EM a partir de `computacao.json â†’ competencias` (`computacao-em-ce-XX`).
- Mapear `area_id` conforme tabela de Ã¡reas; `codigo` = nÃºmero da competÃªncia (`1..n`); `descricao` = `texto` exato.
- Upsert por `(area_id, codigo)` (preservar IDs existentes) e constraint Ãºnica se ausente.
- NÃ£o alterar competÃªncias de Ensino Fundamental nÃ£o usadas por esta feature.

### 8. `bncc_habilidades_medio` â€” Habilidades do Ensino MÃ©dio

Campos existentes: `id`, `codigo`, `descricao`, `area_id`, `competencia_codigo`, `componente`, `campo_atuacao`, `created_at`.

Regras/mapeamento:
- 209 registros: 183 BNCC 2018 + 26 ComputaÃ§Ã£o; upsert por cÃ³digo preservando ID.
- `area_id`: Ã¡rea correspondente do snapshot (`em-area-*` / ComputaÃ§Ã£o).
- `componente`: `'geral'` para habilidades de Ã¡rea e ComputaÃ§Ã£o; `'lingua_portuguesa'` para `EM13LP*`.
- `campo_atuacao`: para LP, um dos valores canÃ´nicos usados pela UI:
  - `todos_campos` (`EM13LP01`â€“`EM13LP18`)
  - `vida_pessoal` (`EM13LP19`â€“`EM13LP22`)
  - `vida_publica` (`EM13LP23`â€“`EM13LP27`)
  - `praticas_estudo` (`EM13LP28`â€“`EM13LP35`)
  - `jornalistico_midiatico` (`EM13LP36`â€“`EM13LP45`)
  - `artistico_literario` (`EM13LP46`â€“`EM13LP54`)
  - Demais componentes: `NULL`.
- `competencia_codigo`: primeira competÃªncia oficial (compatibilidade); todas as competÃªncias ficam na junÃ§Ã£o.
- `descricao`: texto exato do snapshot (corrige as 14 diferenÃ§as atuais).
- Constraints: `UNIQUE (area_id, componente, codigo)`; Ã­ndices para consulta.

### 9. `bncc_competencia_habilidades` â€” VÃ­nculos habilidade Ã— competÃªncia (Ensino MÃ©dio)

Campos existentes: `id`, `competencia_id`, `habilidade_id`.

Regras:
- Reconstruir/completar vÃ­nculos de todas as 209 habilidades do EM a partir de `competencias_especificas` (BNCC) e `competencia` (ComputaÃ§Ã£o).
- Incluir todas as 20 habilidades de LP com mÃºltiplas competÃªncias (ex.: `EM13LP12` â†’ 1 e 7; `EM13LP25` â†’ 1, 2 e 3).
- Constraint Ãºnica `(competencia_id, habilidade_id)`.
- ValidaÃ§Ã£o: nenhuma competÃªncia/habilidade Ã³rfÃ£; todos os vÃ­nculos oficiais presentes.

### 10. `academico_etapas_ensino` â€” ConsolidaÃ§Ã£o e padronizaÃ§Ã£o (multi-escola)

Campos existentes: `id`, `school_id`, `etapa_codigo`, `etapa_nome`, `etapa_tipo`, `ativa`, `ano_letivo_id`, `created_at`, `updated_at`.

Regras:
- Consolidar por `(school_id, etapa_codigo)`:
  - preferir o registro com `ano_letivo_id` do ano letivo ativo (ou nÃ£o nulo) como canÃ´nico;
  - remapear todas as FKs de `academico_etapas_ensino` (ex.: matrizes curriculares, turmas, subetapas) para o registro canÃ´nico;
  - excluir duplicatas legadas remanescentes.
- Padronizar `etapa_nome` dos cÃ³digos 25/26/27 para `"1Âª SÃ©rie"`, `"2Âª SÃ©rie"` e `"3Âª SÃ©rie"` (e refletir no catÃ¡logo `TabEtapas.tsx` para novas ativaÃ§Ãµes).
- Evitar recorrÃªncia: tratar registros nulos convertendo/associando ao ano letivo ativo ou garantir unicidade efetiva para o escopo de consulta; `getEtapasEnsino` faz deduplicaÃ§Ã£o determinÃ­stica quando consulta sem ano letivo.

### 11. Fonte/snapshot de referÃªncia (documental)

Arquivos versionados em `scripts/bncc/snapshot/dados-2026.08/`:
- `estrutura.json`
- `educacao-infantil.json`
- `ensino-fundamental.json`
- `ensino-medio.json`
- `computacao.json`
- `FONTE.md` (URL, commit SHA, versÃ£o `dados-2026.08`, schema `v1.1.0`, data, checksums, licenÃ§a CC BY 4.0).

## Relacionamentos principais

```text
bncc_unidades_tematicas 1 â”€â”€ N bncc_objetos_conhecimento
bncc_objetos_conhecimento 1 â”€â”€ N bncc_habilidades (objeto principal/compatibilidade)
bncc_habilidades N â”€â”€ N bncc_objetos_conhecimento (via bncc_habilidade_objetos_conhecimento)

bncc_areas_conhecimento 1 â”€â”€ N bncc_competencias
bncc_areas_conhecimento 1 â”€â”€ N bncc_habilidades_medio
bncc_competencias N â”€â”€ N bncc_habilidades_medio (via bncc_competencia_habilidades)

academico_etapas_ensino 1 â”€â”€ N referÃªncias em academico_matrizes_curriculares,
                                      academico_turmas, academico_subetapas, ...
```

## Regras de validaÃ§Ã£o derivadas dos requisitos

- Contagens exatas: EI 104; EF 1.408; EM 209.
- Conjuntos de cÃ³digos idÃªnticos ao snapshot; zero faltantes, excedentes ou duplicados.
- Textos (`descricao`/`texto`) idÃªnticos ao snapshot (comparaÃ§Ã£o literal).
- `campo_atuacao` de todas as LP preenchido e classificado corretamente; contagens 18/4/5/8/10/9.
- Todos os vÃ­nculos de objetos de conhecimento (incluindo 255 mÃºltiplos) e de competÃªncias (incluindo 20 mÃºltiplas de LP) presentes.
- Todas as referÃªncias em `academico_matriz_habilidades_bncc` resolvem para habilidades existentes; nenhuma seleÃ§Ã£o removida.
- Para cada escola/cÃ³digo de etapa, no mÃ¡ximo um registro efetivo na consulta; sÃ©ries 25/26/27 com nomes exatamente `"1Âª SÃ©rie"`, `"2Âª SÃ©rie"`, `"3Âª SÃ©rie"`.
- Snapshot nÃ£o pode ser alterado sem atualizaÃ§Ã£o de `FONTE.md` e do validador (checksums/contagens).
