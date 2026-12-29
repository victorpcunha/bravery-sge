# Implementation Plan: CorreÃ§Ã£o Integral da BNCC e das Etapas de Ensino

**Branch**: `062-correcao-bncc-etapas` | **Date**: 2026-12-29 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/062-correcao-bncc-etapas/spec.md`

## Summary

Substituir a base BNCC carregada de documentos legados por um snapshot versionado e verificado do dataset `bncc-dev/bncc-dados` (`dados-2026.08`, commit `9c268978efa2aa250834c6a9edb6074432752838`), cobrindo BNCC 2018 (93 objetivos EI, 1.304 habilidades EF, 183 habilidades EM) e o complemento de ComputaÃ§Ã£o 2022 (11 EI, 104 EF, 26 EM). A correÃ§Ã£o serÃ¡ gerada por script determinÃ­stico a partir do snapshot JSON, aplicada por migrations idempotentes, validada por conferÃªncia automÃ¡tica de paridade contra o snapshot e refletida nas telas de BNCC, Matrizes e Plano de Ensino. Em paralelo, os registros duplicados de etapas do Ensino MÃ©dio serÃ£o consolidados e padronizados como `"1Âª SÃ©rie"`, `"2Âª SÃ©rie"` e `"3Âª SÃ©rie"`, com deduplicaÃ§Ã£o determinÃ­stica.

Abordagem tÃ©cnica:
- snapshot JSON fixado e commitado com atribuiÃ§Ã£o de licenÃ§a;
- gerador Node.js sem novas dependÃªncias que produz SQL idempotente para os dados e para os ajustes de modelo necessÃ¡rios;
- validador Node.js que compara banco Ã— snapshot e referÃªncias curriculares existentes;
- ajustes mÃ­nimos de schema (contextos ricos do Ensino Fundamental, competÃªncias mÃºltiplas do Ensino MÃ©dio, unicidade);
- ajustes localizados nas telas/actions existentes.

## Technical Context

**Language/Version**: TypeScript 5 (Next.js 16.2.4, React 19.2.4) para aplicaÃ§Ã£o; Node.js 24 para scripts de geraÃ§Ã£o/validaÃ§Ã£o (`.mjs`).

**Primary Dependencies**: Next.js Server Actions, Supabase (`@supabase/supabase-js`, `pg` jÃ¡ instalado), PostgreSQL via Supabase, Sonner/UI existente. O snapshot Ã© JSON puro; nÃ£o Ã© necessÃ¡ria nova dependÃªncia npm nem extraÃ§Ã£o de PDF/OCR.

**Storage**: PostgreSQL/Supabase. Tabelas BNCC existentes (`bncc_objetivos`, `bncc_habilidades`, `bncc_unidades_tematicas`, `bncc_objetos_conhecimento`, `bncc_areas_conhecimento`, `bncc_competencias`, `bncc_competencia_habilidades`, `bncc_habilidades_medio`, `bncc_campos_experiencia`) mais uma tabela de junÃ§Ã£o para mÃºltiplos objetos de conhecimento. Migrations versionadas em `supabase-migrations/`; snapshot em `scripts/bncc/snapshot/dados-2026.08/`.

**Testing**: Sem suÃ­te automatizada de aplicaÃ§Ã£o. ValidaÃ§Ã£o por `npx tsc --noEmit`, `npx eslint` nos arquivos alterados, `npx next build`, script `node scripts/bncc/validar-paridade-bncc.mjs` (paridade banco Ã— snapshot e referÃªncias em matrizes) e roteiro manual do `quickstart.md`.

**Target Platform**: AplicaÃ§Ã£o web Next.js em navegador desktop/mobile; scripts executÃ¡veis em Node.js (Windows/PowerShell e Linux); migrations aplicadas manualmente no SQL Editor do Supabase.

**Project Type**: AplicaÃ§Ã£o web full-stack (Next.js + Server Actions + Supabase) com scripts de dados/pipeline em `scripts/`.

**Performance Goals**: GeraÃ§Ã£o do SQL em poucos segundos; migration Ãºnica idempotente; validaÃ§Ã£o de paridade cabeÃ§alho em paginaÃ§Ã£o de 1.000 registros do PostgREST; telas mantÃªm o tempo de resposta atual (sem consultas N+1 adicionais).

**Constraints**: Snapshot fixado e commitado (sem chamadas de rede em runtime); licenÃ§a CC BY 4.0 com atribuiÃ§Ã£o; preservar IDs/referÃªncias existentes de habilidades BNCC salvas em matrizes; nÃ£o alterar permissÃµes, sessÃ£o, auditoria ou isolamento multi-escola; toda alteraÃ§Ã£o de schema/dados via migrations; nenhum novo recurso de permissÃ£o.

**Scale/Scope**: 104 objetivos EI, 1.408 habilidades EF (incluindo 104 ComputaÃ§Ã£o), 209 habilidades EM (incluindo 26 ComputaÃ§Ã£o); ~1.101 contextos de organizaÃ§Ã£o no Ensino Fundamental (775 objetos, 77 unidades, 7 campos de atuaÃ§Ã£o, 9 prÃ¡ticas de linguagem, 5 eixos); 5 telas/mÃ³dulos consumidores (Consulta BNCC, CompetÃªncias e Habilidades, Matrizes, Plano de Ensino, Estrutura AcadÃªmica/Etapas); 2 migrations principais (dados BNCC + consolidaÃ§Ã£o de etapas) e 2 scripts Node.

## Constitution & Product Experience Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

### Constitution

Confirm that:

- **Server Actions First**: nenhuma lÃ³gica nova serÃ¡ colocada em API Routes. Leituras existentes das telas BNCC permanecem no padrÃ£o vigente; novas necessidades de leitura de competÃªncias/vÃ­nculos serÃ£o expostas por Server Actions em `src/lib/actions/` quando nÃ£o forem obtidas diretamente pelos dados jÃ¡ carregados. Scripts de geraÃ§Ã£o/validaÃ§Ã£o sÃ£o ferramentas de build/dados, nÃ£o lÃ³gica de negÃ³cio.
- **Security First**: nenhuma permissÃ£o serÃ¡ alterada; dados BNCC sÃ£o referÃªncia global; consolidaÃ§Ã£o de etapas mantÃ©m validaÃ§Ãµes server-side existentes e nÃ£o expÃµe dados entre escolas.
- **Multi-Tenant by Design**: a consolidaÃ§Ã£o de etapas serÃ¡ sempre escopada por `school_id`/`ano_letivo_id`; os dados BNCC sÃ£o globais por definiÃ§Ã£o e nÃ£o introduzem hardcode de escola.
- **Design Tokens over Hardcoded Styles / Dark Mode / shadcn/ui**: as alteraÃ§Ãµes visuais sÃ£o mÃ­nimas (rÃ³tulos, agrupamentos, badges de competÃªncia) usando os componentes e tokens jÃ¡ existentes; nada de cores/estilos hardcoded.
- **Database Through Migrations**: todas as mudanÃ§as de schema e dados serÃ£o feitas por migrations em `supabase-migrations/`.
- **Auditability First**: a correÃ§Ã£o Ã© de dados de referÃªncia curricular; nÃ£o altera auditoria de operaÃ§Ãµes do usuÃ¡rio. A origem e versÃ£o da fonte ficam registradas em documentaÃ§Ã£o/migration e o validador gera relatÃ³rio reprodutÃ­vel.
- **Feature-Based Architecture**: scripts em `scripts/bncc/`, dados em `scripts/bncc/snapshot/`, aÃ§Ãµes jÃ¡ existentes em `src/lib/actions/`, telas em `src/app/(app)/bncc/` e `src/app/(app)/gestao-academica/estrutura-academica/`.

Nenhuma violaÃ§Ã£o constitucional identificada; nÃ£o hÃ¡ exceÃ§Ãµes a justificar.

### Product Experience

Confirm that:

- **PE-102**: as telas de consulta e seleÃ§Ã£o passam a refletir a fonte oficial verificada, tornando claro o propÃ³sito de consulta confiÃ¡vel das aprendizagens.
- **PE-205**: detalhes (campos de atuaÃ§Ã£o, competÃªncias, unidades/objetos) sÃ³ sÃ£o exibidos conforme a seleÃ§Ã£o, sem listar Ã¡reas incompatÃ­veis com a disciplina.
- **PE-404**: os ajustes de carregamento/agrupamento preservam indicadores de carregamento existentes e nÃ£o bloqueiam aÃ§Ãµes jÃ¡ disponÃ­veis.
- **PE-405**: falhas de consulta continuam recuperÃ¡veis por estado de erro/vazio no bloco, sem perder filtros.
- **PE-502**: estados vazios (ex.: disciplina sem habilidades BNCC) permanecem distintos de carregamento e erro.
- **PE-601**: nenhum filtro, aÃ§Ã£o ou visualizaÃ§Ã£o Ã© removido; comportamento mobile/desktop permanece funcional.

Nenhuma decisÃ£o do plano contradiz os princÃ­pios selecionados.

## Project Structure

### Documentation (this feature)

```text
specs/062-correcao-bncc-etapas/
â”œâ”€â”€ plan.md              # This file (/speckit.plan command output)
â”œâ”€â”€ research.md          # Phase 0 output
â”œâ”€â”€ data-model.md        # Phase 1 output
â”œâ”€â”€ quickstart.md        # Phase 1 output
â”œâ”€â”€ contracts/
â”‚   â”œâ”€â”€ dados-bncc.md
â”‚   â”œâ”€â”€ etapas-ensino.md
â”‚   â””â”€â”€ validacao-bncc.md
â””â”€â”€ tasks.md             # Phase 2 output (/speckit.tasks command - NOT created here)
```

### Source Code (repository root)

```text
documentacao_interna/BNCC/
â”œâ”€â”€ bncc-dados/
â”‚   â””â”€â”€ dados-2026.08/
â”‚       â”œâ”€â”€ FONTE.md                  # URL, commit SHA, versÃ£o, licenÃ§a CC BY 4.0, checksums
â”‚       â”œâ”€â”€ estrutura.json
â”‚       â”œâ”€â”€ educacao-infantil.json
â”‚       â”œâ”€â”€ ensino-fundamental.json
â”‚       â”œâ”€â”€ ensino-medio.json
â”‚       â””â”€â”€ computacao.json
â”œâ”€â”€ bncc_ensino_infantil.pdf          # somente referÃªncia legada (sem camada de texto)
â”œâ”€â”€ bncc_ensino_fundamental.pdf       # somente referÃªncia legada (sem camada de texto)
â”œâ”€â”€ bncc_ensino_medio.pdf             # rascunho prÃ©-homologaÃ§Ã£o â€” NÃƒO usar como fonte
â””â”€â”€ BNCCComputaoCompletodiagramado.pdf

scripts/bncc/
â”œâ”€â”€ gerar-seed-bncc.mjs               # snapshot JSON -> SQL idempotente
â””â”€â”€ validar-paridade-bncc.mjs         # banco Ã— snapshot + referÃªncias em matrizes

supabase-migrations/
â”œâ”€â”€ patch_bncc_estrutura_e_dados.sql  # schema/constraints + seed completo (gerado)
â””â”€â”€ patch_etapas_ensino_consolidacao.sql # consolidaÃ§Ã£o/normalizaÃ§Ã£o das etapas

src/app/(app)/bncc/
â”œâ”€â”€ consulta/page.tsx
â”œâ”€â”€ competencias-habilidades/page.tsx
â”œâ”€â”€ areas-conhecimento/page.tsx
â”œâ”€â”€ habilidades/page.tsx
â”œâ”€â”€ unidades-tematicas/page.tsx
â”œâ”€â”€ objetos-conhecimento/page.tsx
â”œâ”€â”€ objetivos/page.tsx
â””â”€â”€ campos-experiencia/page.tsx

src/app/(app)/gestao-academica/estrutura-academica/
â”œâ”€â”€ TabEtapas.tsx
â””â”€â”€ MatrizForm.tsx

src/lib/actions/
â”œâ”€â”€ bncc-competencias.ts
â”œâ”€â”€ etapas-ensino.ts
â”œâ”€â”€ matrizes.ts
â””â”€â”€ plano-ensino.ts

src/data/censo/
â”œâ”€â”€ etapas-ensino.ts                  # catÃ¡logo oficial de referÃªncia (nÃ£o alterar nomes de Censo)
```

**Structure Decision**: manter a arquitetura atual do projeto. A fonte canÃ´nica fica versionada na pasta de documentaÃ§Ã£o da BNCC; o gerador e o validador ficam isolados em `scripts/bncc/`; as alteraÃ§Ãµes de schema/dados entram como migrations; a aplicaÃ§Ã£o continua consumindo as tabelas BNCC existentes com extensÃµes mÃ­nimas para fidelidade.

## Complexity Tracking

> Sem violaÃ§Ãµes constitucionais ou complexidade excepcional. A Ãºnica extensÃ£o de modelo Ã© a tabela de junÃ§Ã£o de habilidades Ã— objetos de conhecimento e colunas de contexto em `bncc_habilidades`, necessÃ¡rias para representar os 255 vÃ­nculos mÃºltiplos e eixos/campos oficiais sem perder dados.

## Phase 0 â€” Research Summary

Consolidado em [research.md](./research.md):
- fonte canÃ´nica e commit fixados;
- por que os PDFs atuais nÃ£o sÃ£o fonte de extraÃ§Ã£o (EM Ã© rascunho; EI/EF sem texto);
- mapeamento dos trÃªs modelos BNCC (EI/EF/EM) para o schema existente;
- decisÃ£o sobre mÃºltiplos objetos de conhecimento e competÃªncias mÃºltiplas;
- estratÃ©gia de migrations idempotentes preservando IDs e referÃªncias existentes;
- estratÃ©gia de consolidaÃ§Ã£o das etapas duplicadas;
- estratÃ©gia de validaÃ§Ã£o de paridade.

## Phase 1 â€” Design & Contracts

- Modelo de dados, regras de validaÃ§Ã£o e mapeamento de entidades: [data-model.md](./data-model.md)
- Contratos de dados, etapas e validaÃ§Ã£o: `contracts/`
- Guia de validaÃ§Ã£o/execuÃ§Ã£o: [quickstart.md](./quickstart.md)

## Post-Design Constitution & Product Experience Re-Check

ApÃ³s o desenho:
- todas as alteraÃ§Ãµes de dados/schema permanecem em migrations;
- nenhuma nova rota de API de negÃ³cio Ã© criada;
- conceitos multi-escola preservados no ajuste de etapas;
- UI mantÃ©m componentes shadcn/tokens existentes e princÃ­pios PE aplicados;
- escopo e responsabilidades dos scripts estÃ£o isolados e documentados.
