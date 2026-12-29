# Contract: Dados BNCC (fonte canÃ´nica â†’ banco)

**Feature**: `062-correcao-bncc-etapas`

## Fonte

- RepositÃ³rio: `https://github.com/bncc-dev/bncc-dados`
- Commit fixado: `9c268978efa2aa250834c6a9edb6074432752838`
- VersÃ£o de conteÃºdo: `dados-2026.08`
- Schema: `schema-v1.1.0`
- LicenÃ§a dos dados: `CC BY 4.0` (atribuiÃ§Ã£o obrigatÃ³ria no projeto)
- Snapshot local: `scripts/bncc/snapshot/dados-2026.08/`

Arquivos obrigatÃ³rios: `estrutura.json`, `educacao-infantil.json`, `ensino-fundamental.json`, `ensino-medio.json`, `computacao.json`.

## Contagens esperadas

| Conjunto | Origem | Quantidade |
|---|---|---:|
| Objetivos EI BNCC | `educacao-infantil.json â†’ objetivos` | 93 |
| Objetivos EI ComputaÃ§Ã£o | `computacao.json â†’ objetivos_ei` | 11 |
| Total EI (`bncc_objetivos`) | â€” | **104** |
| Habilidades EF BNCC | `ensino-fundamental.json â†’ habilidades` | 1.304 |
| Habilidades EF ComputaÃ§Ã£o | `computacao.json â†’ habilidades_ef` | 104 |
| Total EF (`bncc_habilidades`) | â€” | **1.408** |
| Habilidades EM BNCC | `ensino-medio.json â†’ habilidades` | 183 |
| Habilidades EM ComputaÃ§Ã£o | `computacao.json â†’ habilidades_em` | 26 |
| Total EM (`bncc_habilidades_medio`) | â€” | **209** |
| VÃ­nculos mÃºltiplos de objetos (EF) | habilidades com >1 objeto | 255 |
| Habilidades LP EM com >1 competÃªncia | `ensino-medio.json` | 20 |

## Garantias de entrada/saÃ­da

Entrada: snapshot JSON vÃ¡lido e Ã­ntegro (IDs de contextos/objetos/competÃªncias resolvem).

SaÃ­da (banco apÃ³s migration):
1. `bncc_objetivos`: 104 registros Ãºnicos por `(tipo_ensino, codigo_bncc)`, descriÃ§Ãµes exatas.
2. `bncc_habilidades`: 1.408 registros Ãºnicos por `codigo_bncc`, descriÃ§Ãµes/anos/etapa exatos, `campo_atuacao` para LP, `eixo` para InglÃªs, `objeto_conhecimento_id` preenchido; corrige `EF04LP27`, `EF67LP31`, `EF05CI11` e remove duplicidade de `EF04LP25`.
3. `bncc_habilidade_objetos_conhecimento`: todos os vÃ­nculos oficiais habilidade Ã— objeto (inclui os 255 mÃºltiplos).
4. `bncc_unidades_tematicas` e `bncc_objetos_conhecimento`: contextos oficiais sem duplicidade; ComputaÃ§Ã£o EF presente (3 eixos/unidades e objetos oficiais).
5. `bncc_areas_conhecimento` + `bncc_competencias`: competÃªncias especÃ­ficas do EM/ComputaÃ§Ã£o com textos exatos e `area_id` mapeado.
6. `bncc_habilidades_medio`: 209 registros Ãºnicos por `(area_id, componente, codigo)`, descriÃ§Ãµes exatas, LP com `campo_atuacao` canÃ´nico:
   - `todos_campos` (18), `vida_pessoal` (4), `vida_publica` (5), `praticas_estudo` (8), `jornalistico_midiatico` (10), `artistico_literario` (9).
7. `bncc_competencia_habilidades`: todos os vÃ­nculos oficiais (incluindo as 20 habilidades LP com mÃºltiplas competÃªncias), sem duplicatas.
8. ReferÃªncias em `academico_matriz_habilidades_bncc`: 100% resolvem para cÃ³digos existentes; nenhuma linha removida pelo processo de seed.

## Regras de nÃ£o regressÃ£o

- Upserts preservam `id` existente para objetivos/habilidades/habilidades mÃ©dias/competÃªncias quando a chave natural jÃ¡ existe.
- Nenhuma habilidade atual do EM Ã© removida (conjunto de cÃ³digos Ã© idÃªntico ao snapshot).
- Nenhuma referÃªncia salva em matrizes/planos Ã© alterada ou apagada.
- Sem dependÃªncia de rede em runtime de aplicaÃ§Ã£o; o snapshot local Ã© a Ãºnica entrada do gerador.
