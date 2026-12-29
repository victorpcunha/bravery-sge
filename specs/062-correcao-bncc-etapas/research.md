# Research â€” CorreÃ§Ã£o Integral da BNCC e das Etapas de Ensino

**Feature**: `062-correcao-bncc-etapas` | **Date**: 2026-12-29

## DecisÃ£o 1 â€” Fonte canÃ´nica: snapshot do `bncc-dev/bncc-dados`

**Decision**: Adotar como fonte Ãºnica de verdade o repositÃ³rio pÃºblico `https://github.com/bncc-dev/bncc-dados`, fixado no commit **`9c268978efa2aa250834c6a9edb6074432752838`** (release de conteÃºdo `dados-2026.08`, schema `schema-v1.1.0`). Copiar os cinco JSONs necessÃ¡rios para `scripts/bncc/snapshot/dados-2026.08/` e registrar em `FONTE.md` URL, commit, data de obtenÃ§Ã£o, versÃ£o, checksums e licenÃ§a CC BY 4.0 (dados) / MIT (cÃ³digo).

**Rationale**:
- dataset verificado caractere a caractere contra as fontes oficiais (1.580/1.580 registros da BNCC 2018 + 141/141 de ComputaÃ§Ã£o);
- entrega JSON estruturado com Ã¡reas, componentes, competÃªncias, contextos de organizaÃ§Ã£o, anos, campos de atuaÃ§Ã£o, prÃ¡ticas de linguagem, unidades temÃ¡ticas, objetos de conhecimento, vÃ­nculos e proveniÃªncia;
- evita extraÃ§Ã£o de PDF/OCR e elimina ambiguidades de fonte;
- permite validaÃ§Ã£o reproduzÃ­vel.

**Alternatives considered**:
- **Extrair dos PDFs de `documentacao_interna/BNCC`**: rejeitado. Pelos prÃ³prios `DECISOES.md` do dataset, o PDF de Ensino MÃ©dio do MEC Ã© rascunho prÃ©-homologaÃ§Ã£o; os PDFs de EI/EF sÃ£o baseados em imagem, sem camada de texto extraÃ­vel.
- **Consumir a API online em runtime**: rejeitado. Introduz dependÃªncia de rede e risco de mudanÃ§a de versÃ£o; o snapshot commitado garante reprodutibilidade.
- **Instalar pacote npm `@bncc/dados`**: rejeitado para este escopo; o snapshot JSON evita nova dependÃªncia e mantÃ©m o pipeline explÃ­cito.

## DecisÃ£o 2 â€” Contagens oficiais e correÃ§Ã£o do diagnÃ³stico anterior

**Decision**: Validar a base corrigida contra as contagens oficiais do snapshot:
- **EducaÃ§Ã£o Infantil**: 93 objetivos BNCC 2018 + 11 objetivos `EI03CO` = **104**.
- **Ensino Fundamental**: 1.304 habilidades BNCC 2018 + 104 habilidades `EF..CO` = **1.408**.
- **Ensino MÃ©dio**: 183 habilidades BNCC 2018 + 26 habilidades `EM13CO` = **209**.

**Achados relevantes do estado atual** (auditoria prÃ©via contra o snapshot):
- EI: 93 objetivos BNCC 2018 conferem integralmente; 11 `EI03CO` presentes.
- EF: faltam `EF04LP27`, `EF67LP31` e `EF05CI11`; `EF04LP25` estÃ¡ duplicado; 25 descriÃ§Ãµes diferem; 0 habilidades de ComputaÃ§Ã£o EF presentes.
- EM: cÃ³digos e contagens atuais conferem com a BNCC final homologada; 14 descriÃ§Ãµes tÃªm pequenas diferenÃ§as; 20 habilidades de LP possuem mÃºltiplas competÃªncias e hoje sÃ³ a primeira Ã© preservada; `campo_atuacao` de `EM13LP01`â€“`EM13LP18` estÃ¡ `NULL` e deve ser `todos_campos`.

**Rationale**: o PDF `bncc_ensino_medio.pdf` do repositÃ³rio Ã© o rascunho prÃ©-homologaÃ§Ã£o; a BNCC final mantÃ©m 54 habilidades de LÃ­ngua Portuguesa (18 em Todos os Campos de AtuaÃ§Ã£o, com `EM13LP18` = softwares, `EM13LP19` = apresentar-se e `EM13LP54` = criar obras autorais). O dataset confirma isso.

**Alternatives considered**: usar o rascunho do PDF como verdade â€” rejeitado por gerar exatamente a falsa divergÃªncia de 17/18 habilidades e numeraÃ§Ã£o deslocada.

## DecisÃ£o 3 â€” Mapeamento EducaÃ§Ã£o Infantil â†’ `bncc_objetivos`

**Decision**: Fazer upsert por `codigo_bncc` preservando IDs existentes, mapeando:
- `grupo_etario`: `ei-grupo-01` â†’ `etapa='creche'`, faixa `"BebÃªs (zero a 1 ano e 6 meses)"`; `ei-grupo-02` â†’ `etapa='creche'`, faixa `"CrianÃ§as bem pequenas (1 ano e 7 meses a 3 anos e 11 meses)"`; `ei-grupo-03` â†’ `etapa='pre-escola'`, faixa `"CrianÃ§as pequenas (4 anos a 5 anos e 11 meses)"`.
- `campo_experiencias`: mapear IDs `ei-campo-*` para os nomes jÃ¡ usados na interface (`O eu, o outro e o nÃ³s`, `Corpo, Gestos e Movimento`, `TraÃ§os, Sons, Cores e Formas`, `Escuta, Fala, Pensamento e ImaginaÃ§Ã£o`, `EspaÃ§os, tempos, quantidades, relaÃ§Ãµes e transformaÃ§Ãµes`).
- Complemento ComputaÃ§Ã£o EI (`objetivos_ei`): manter `campo_experiencia='ComputaÃ§Ã£o'`, `etapa='pre-escola'`, faixa das crianÃ§as pequenas, conforme dados atuais.
- Criar constraint Ãºnica `(tipo_ensino, codigo_bncc)` apÃ³s conferir inexistÃªncia de duplicatas.

**Rationale**: preserva filtros, telas e vÃ­nculos existentes; os textos dos objetivos sÃ£o atualizados para os do snapshot; ComputaÃ§Ã£o EI continua visÃ­vel no campo prÃ³prio.

**Alternatives considered**: renomear campos/faixas para o texto literal do JSON â€” rejeitado por impactar filtros e chaves de UI sem ganho funcional; os textos normativos dos objetivos continuam exatos.

## DecisÃ£o 4 â€” Mapeamento Ensino Fundamental â†’ schema atual + extensÃµes mÃ­nimas

**Decision**: Representar os trÃªs tipos de organizaÃ§Ã£o do EF do snapshot sem perder contexto:
- **Disciplinas**: mapear `componente` do snapshot para os nomes jÃ¡ usados: `ef-comp-lp` â†’ `PortuguÃªs`, `ef-comp-ar` â†’ `Arte`, `ef-comp-ef` â†’ `EducaÃ§Ã£o FÃ­sica`, `ef-comp-li` â†’ `InglÃªs`, `ef-comp-ma` â†’ `MatemÃ¡tica`, `ef-comp-ci` â†’ `CiÃªncias`, `ef-comp-ge` â†’ `Geografia`, `ef-comp-hi` â†’ `HistÃ³ria`, `ef-comp-er` â†’ `Ensino Religioso`; ComputaÃ§Ã£o (`computacao.habilidades_ef`) â†’ `ComputaÃ§Ã£o`.
- **Contextos**: para componentes com `unidade_tematica`, usar `ut` como `bncc_unidades_tematicas.unidade_tematica`; para LP (`campo_pratica`), usar `prÃ¡tica_linguagem` como unidade temÃ¡tica e adicionar/gravar o campo de atuaÃ§Ã£o em `bncc_habilidades.campo_atuacao`; para InglÃªs, usar `ut` como unidade e gravar o `eixo` em `bncc_habilidades.eixo`; para ComputaÃ§Ã£o EF, usar os eixos como unidades (`Pensamento Computacional`, `Mundo Digital`, `Cultura Digital`) com objetos de conhecimento oficiais.
- **Anos**: converter `anos: [1..9]` para o array de rÃ³tulos existente (`["1Âº", ... ]`); `etapa_ensino` derivada do cÃ³digo/anos (`anos_iniciais` para 1Âºâ€“5Âº e blocos `EF15*`; `anos_finais` para 6Âºâ€“9Âº e blocos `EF69*`).
- **MÃºltiplos objetos de conhecimento**: 255 habilidades do EF apontam para mais de um objeto no snapshot. Adicionar tabela de junÃ§Ã£o `bncc_habilidade_objetos_conhecimento (habilidade_id, objeto_conhecimento_id)` para preservar todos os vÃ­nculos. Manter `bncc_habilidades.objeto_conhecimento_id` preenchido com o primeiro objeto oficial como compatibilidade para consultas existentes; o validador confirma que todos os objetos oficiais estÃ£o na junÃ§Ã£o.
- **Novas colunas em `bncc_habilidades`**: `campo_atuacao TEXT NULL` e `eixo TEXT NULL`, alÃ©m das existentes. Criar Ã­ndices Ãºnicos em `bncc_habilidades(codigo_bncc)` (apÃ³s remover duplicidade), em `bncc_unidades_tematicas(disciplina, unidade_tematica, etapa_ensino)` e em `bncc_objetos_conhecimento(unidade_tematica_id, objeto_conhecimento)`.
- **Carga/preservaÃ§Ã£o**: upsert de unidades/objetos por chaves naturais; upsert de habilidades por `codigo_bncc` preservando IDs; relink dos objetos; remoÃ§Ã£o de contextos Ã³rfÃ£os/duplicados apÃ³s remapeamento.

**Rationale**: mantÃ©m compatibilidade com as consultas/actions atuais no caminho `habilidade -> objeto_conhecimento -> unidade_tematica`, ao mesmo tempo em que preserva 100% dos objetos mÃºltiplos, campos de atuaÃ§Ã£o, prÃ¡ticas e eixos oficiais. Evita refatorar toda a Ã¡rvore de leitura do Ensino Fundamental.

**Alternatives considered**:
- Guardar apenas o primeiro objeto de conhecimento: rejeitado; perde 255 vÃ­nculos oficiais.
- Substituir o schema por tabelas totalmente novas: rejeitado pelo custo de migraÃ§Ã£o e risco de quebrar Consulta/Matrizes/Plano de Ensino.

## DecisÃ£o 5 â€” Mapeamento Ensino MÃ©dio â†’ `bncc_habilidades_medio` + vÃ­nculos

**Decision**:
- Upsert de habilidades por `codigo` preservando IDs; atualizar `descricao` para o texto exato do snapshot; manter `area_id` mapeado para as 5 Ã¡reas existentes (`Linguagens e suas tecnologias`, `MatemÃ¡tica e suas tecnologias`, `CiÃªncias da Natureza e suas tecnologias`, `CiÃªncias Humanas e Sociais Aplicadas`, `ComputaÃ§Ã£o`).
- Para LP (`em-comp-lp`), `componente='lingua_portuguesa'` e `campo_atuacao` preenchido com um dos valores canÃ´nicos jÃ¡ usados pela UI: `todos_campos`, `vida_pessoal`, `vida_publica`, `praticas_estudo`, `jornalistico_midiatico`, `artistico_literario`. Para os demais componentes, `componente='geral'` e `campo_atuacao=NULL`.
- Atualizar competÃªncias especÃ­ficas de Ã¡rea/ComputaÃ§Ã£o em `bncc_competencias` a partir de `estrutura.json` (`em-area-*-ce-*`) e `computacao.json` (`computacao-em-ce-*`).
- Preservar **todos** os vÃ­nculos habilidade Ã— competÃªncia em `bncc_competencia_habilidades`, inclusive os 20 casos de LP com 2 ou 3 competÃªncias. Manter `bncc_habilidades_medio.competencia_codigo` preenchido com a primeira competÃªncia oficial por compatibilidade.
- Garantir unicidade `(area_id, componente, codigo)` e `(competencia_id, habilidade_id)`.

**Rationale**: cÃ³digos atuais do EM jÃ¡ coincidem com o snapshot; a correÃ§Ã£o Ã© de conteÃºdo, campo de atuaÃ§Ã£o e vÃ­nculos de competÃªncia. Preservar IDs e cÃ³digos mantÃ©m intactas as referÃªncias em `academico_matriz_habilidades_bncc`.

**Alternatives considered**:
- Criar nova tabela de habilidades mÃ©dias: rejeitado; desnecessÃ¡rio e arriscado para vÃ­nculos existentes.
- Manter apenas `competencia_codigo`: rejeitado; viola o requisito de preservar competÃªncias mÃºltiplas.

## DecisÃ£o 6 â€” GeraÃ§Ã£o determinÃ­stica e migrations idempotentes

**Decision**: Criar `scripts/bncc/gerar-seed-bncc.mjs` que:
1. lÃª o snapshot JSON versionado;
2. valida contagens e integridade referencial internas (todos os IDs de contexto/objetos/competÃªncias resolvem);
3. gera `supabase-migrations/patch_bncc_01_base_contextos.sql, supabase-migrations/patch_bncc_02_fundamental_parte1.sql e supabase-migrations/patch_bncc_03_fundamental_parte2.sql` com transaÃ§Ã£o Ãºnica, criaÃ§Ã£o de colunas/Ã­ndices/junÃ§Ã£o e operaÃ§Ãµes idempotentes de upsert/link/limpeza;
4. falha com erro claro se o snapshot nÃ£o corresponder aos checksums/contagens esperados.

A migration de etapas serÃ¡ separada (`patch_etapas_ensino_consolidacao.sql`) por ser ajuste de dados multi-escola e nÃ£o depender do snapshot BNCC.

**Rationale**: reproduzÃ­vel, revisÃ¡vel em diff, executÃ¡vel via SQL Editor conforme convenÃ§Ã£o do projeto, sem dependÃªncia de CLI Supabase. Permite rodar novamente sem duplicar.

**Alternatives considered**:
- Script Node conectando direto ao banco com service role: rejeitado para carga principal por contrariar a convenÃ§Ã£o de migrations; o serviÃ§o role fica apenas no validador (leitura) e em scripts auxiliares quando autorizado.
- Inserir dados via arquivos SQL antigos: rejeitado; sÃ£o exatamente a origem dos erros.

## DecisÃ£o 7 â€” ConsolidaÃ§Ã£o das etapas do Ensino MÃ©dio

**Decision**: Migration `patch_etapas_ensino_consolidacao.sql`:
1. para cada `(school_id, etapa_codigo)`, identificar duplicatas entre registro legado (`ano_letivo_id IS NULL`) e registro do ano letivo ativo;
2. escolher como canÃ´nico o registro vinculado ao ano letivo ativo (ou o mais antigo se sÃ³ houver legado), remapear todas as FKs que apontam para `academico_etapas_ensino` (matrizes, turmas, subetapas e demais referÃªncias encontradas) para o registro canÃ´nico;
3. excluir as duplicatas remanescentes;
4. padronizar `etapa_nome` dos cÃ³digos 25, 26 e 27 para `"1Âª SÃ©rie"`, `"2Âª SÃ©rie"`, `"3Âª SÃ©rie"` e atualizar `TabEtapas.tsx` para que novas ativaÃ§Ãµes usem os mesmos rÃ³tulos;
5. impedir recorrÃªncia de duplicatas legadas: converter registros nulos para o ano letivo ativo quando aplicÃ¡vel e criar Ã­ndice Ãºnico parcial ou restriÃ§Ã£o equivalente para o escopo efetivo.

AlÃ©m disso, ajustar `getEtapasEnsino` para ordenar/deduplicar de forma determinÃ­stica (preferÃªncia por registro vinculado ao ano letivo ativo/mais recente), mantendo `anoLetivoId` quando informado.

**Rationale**: corrige a causa real (`UNIQUE` com coluna nulÃ¡vel + ausÃªncia de critÃ©rio de ordenaÃ§Ã£o) e evita que a duplicidade volte ao ativar etapa em outro fluxo.

**Alternatives considered**:
- Apenas ajustar a ordenaÃ§Ã£o da consulta: rejeitado; esconderia dados inconsistentes e deixaria referÃªncias apontando para registros legados duplicados.
- Excluir duplicatas sem remapear FKs: rejeitado; risco de quebrar matrizes/turmas.

## DecisÃ£o 8 â€” ValidaÃ§Ã£o de paridade e preservaÃ§Ã£o de referÃªncias

**Decision**: Criar `scripts/bncc/validar-paridade-bncc.mjs` (Node, usando `NEXT_PUBLIC_SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY` do `.env.local`, leitura paginada em blocos de 1.000):
- compara contagens, conjuntos de cÃ³digos, textos exatos, `anos`/`etapa`, campos de atuaÃ§Ã£o, eixos, objetos de conhecimento, competÃªncias e vÃ­nculos contra o snapshot;
- confere duplicidades em todas as tabelas BNCC;
- confere que todas as referÃªncias de `academico_matriz_habilidades_bncc` resolvem para cÃ³digos existentes (EM e EF quando aplicÃ¡vel) e informa contagem/lista de Ã³rfÃ£os;
- retorna exit code 0 apenas com zero divergÃªncias; suporta saÃ­da legÃ­vel e `--json`.

TambÃ©m validar por SQL/rotina a conferÃªncia de etapas (`1` registro ativo por cÃ³digo/sÃ©rie na escola) e que `getEtapasEnsino` retorna exatamente os rÃ³tulos canÃ´nicos.

**Rationale**: atende FR-016/SC-009 com prova objetiva e repetÃ­vel; identifica referÃªncias curriculares afetadas antes/depois.

**Alternatives considered**:
- ValidaÃ§Ã£o apenas manual: rejeitada; alto risco de regressÃ£o silenciosa em ~1.721 registros e centenas de vÃ­nculos.

## DecisÃ£o 9 â€” Ajustes de UI e consumo

**Decision**:
- **Consulta da BNCC**: usar os dados corrigidos; incluir ComputaÃ§Ã£o no Ensino Fundamental (disciplina disponÃ­vel pela lista derivada de unidades temÃ¡ticas); melhorar carregamento de disciplinas para reconhecer `InformÃ¡tica/ComputaÃ§Ã£o`/`ComputaÃ§Ã£o`; manter filtros e agrupamentos existentes.
- **CompetÃªncias e Habilidades (EM)**: remover faixas numÃ©ricas hardcoded de LP e agrupar por `campo_atuacao` oficial (18/4/5/8/10/9); buscar/exibir todas as competÃªncias vinculadas por habilidade (badge/resumo) usando os vÃ­nculos corrigidos; manter estado vazio e contadores.
- **Matrizes/Plano de Ensino**: manter filtro de Ã¡rea/disciplina existente; ajustar sinais de disciplina de ComputaÃ§Ã£o no Fundamental se necessÃ¡rio; nÃ£o duplicar habilidades com mÃºltiplos objetos (junction nÃ£o deve gerar linhas duplicadas nas consultas atuais).
- **Estrutura AcadÃªmica/Etapas**: atualizar catÃ¡logo de rÃ³tulos de novas etapas e limpar duplicatas; nenhuma mudanÃ§a de permissÃ£o.

**Rationale**: garante que a correÃ§Ã£o de dados chegue ao usuÃ¡rio sem redesenho visual ou mudanÃ§a de fluxo.

**Alternatives considered**: redesenhar telas de BNCC â€” fora do escopo e contrÃ¡rio ao princÃ­pio de mudanÃ§a mÃ­nima.
