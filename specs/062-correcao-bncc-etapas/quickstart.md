# Quickstart â€” CorreÃ§Ã£o Integral da BNCC e das Etapas de Ensino

**Feature**: `062-correcao-bncc-etapas` | **Date**: 2026-12-29

## PrÃ©-requisitos

- Node.js 24+ e dependÃªncias instaladas (`npm install`).
- `.env.local` com `NEXT_PUBLIC_SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` para o validador (somente leitura).
- Snapshot do dataset em `scripts/bncc/snapshot/dados-2026.08/`:
  - `estrutura.json`, `educacao-infantil.json`, `ensino-fundamental.json`, `ensino-medio.json`, `computacao.json`, `FONTE.md`
  - commit fixado `9c268978efa2aa250834c6a9edb6074432752838` (`dados-2026.08` / `schema-v1.1.0`).
- Acesso ao SQL Editor do Supabase para aplicar as migrations geradas.

## Passo 1 â€” Gerar/verificar o SQL de seed

```bash
node scripts/bncc/gerar-seed-bncc.mjs --check
node scripts/bncc/gerar-seed-bncc.mjs --out-dir supabase-migrations
```

Resultado esperado:
- snapshot Ã­ntegro e checksums conferidos;
- arquivo SQL gerado de forma determinÃ­stica;
- contagens impressas: EI 104 (93 + 11), EF 1.408 (1.304 + 104), EM 209 (183 + 26);
- vÃ­nculos: 255 objetos mÃºltiplos EF e 20 competÃªncias mÃºltiplas LP contabilizados.

## Passo 2 â€” Aplicar migrations no SQL Editor

1. `supabase-migrations/patch_bncc_01_base_contextos.sql, supabase-migrations/patch_bncc_02_fundamental_parte1.sql e supabase-migrations/patch_bncc_03_fundamental_parte2.sql`
2. `supabase-migrations/patch_etapas_ensino_consolidacao.sql`

Resultado esperado:
- ambas executam em transaÃ§Ã£o sem erro;
- podem ser reexecutadas sem duplicar registros (idempotÃªncia).

## Passo 3 â€” Validar paridade contra o snapshot

```bash
node scripts/bncc/validar-paridade-bncc.mjs
```

Resultado esperado (exit code 0):
- `bncc_objetivos`: 104 registros, 0 duplicados/ausentes;
- `bncc_habilidades`: 1.408 registros, 0 duplicados/ausentes (`EF04LP25` Ãºnico; `EF04LP27`, `EF67LP31`, `EF05CI11` presentes);
- `bncc_habilidades_medio`: 209 registros, 0 duplicados/ausentes;
- 100% dos textos idÃªnticos ao snapshot;
- 100% dos objetos de conhecimento e vÃ­nculos de competÃªncia presentes;
- LP EM: 54 habilidades, `campo_atuacao` 18/4/5/8/10/9, `EM13LP18`/`EM13LP19`/`EM13LP54` nos campos corretos;
- referÃªncias em matrizes: 100% resolvem, 0 Ã³rfÃ£os;
- etapas: 0 duplicidade por escola/cÃ³digo no Ensino MÃ©dio e nomes canÃ´nicos 25/26/27.

## Passo 4 â€” Verificar a aplicaÃ§Ã£o

```bash
npx tsc --noEmit
npx eslint "src/app/(app)/bncc/**" "src/lib/actions/bncc-competencias.ts" "src/lib/actions/matrizes.ts" "src/lib/actions/plano-ensino.ts" "src/lib/actions/etapas-ensino.ts" "src/app/(app)/gestao-academica/estrutura-academica/TabEtapas.tsx"
npx next build
```

Resultado esperado: `tsc` limpo, sem novos achados de lint nos arquivos alterados, build verde.

## Passo 5 â€” Smoke manual nas telas

1. **Consulta da BNCC â†’ Ensino MÃ©dio**
   - Filtro "Etapa de Ensino" exibe exatamente `1Âª SÃ©rie`, `2Âª SÃ©rie`, `3Âª SÃ©rie` (sem "Ensino mÃ©dio - ..." duplicado).
   - Selecionar Linguagens â†’ Ã¡rea e componente em LÃ­ngua Portuguesa/geral: dados oficiais.
2. **CompetÃªncias e Habilidades â†’ Linguagens e suas tecnologias â†’ LÃ­ngua Portuguesa**
   - Campos exibidos: Todos os Campos de AtuaÃ§Ã£o (18), Vida Pessoal (4), Vida PÃºblica (5), PrÃ¡ticas de Estudo e Pesquisa (8), JornalÃ­stico-MidiÃ¡tico (10), ArtÃ­stico-LiterÃ¡rio (9); total 54.
   - `EM13LP18` em Todos os Campos (Utilizar softwares...), `EM13LP19` em Vida Pessoal (Apresentar-se...), `EM13LP54` em ArtÃ­stico-LiterÃ¡rio.
   - Habilidades com mÃºltiplas competÃªncias exibem todas as competÃªncias vinculadas.
3. **Consulta da BNCC â†’ Ensino Fundamental**
   - Disciplina ComputaÃ§Ã£o disponÃ­vel com 104 habilidades (`EF..CO`).
   - Habilidades antes ausentes (`EF04LP27`, `EF67LP31`, `EF05CI11`) aparecem; `EF04LP25` aparece uma Ãºnica vez.
4. **Consulta da BNCC â†’ EducaÃ§Ã£o Infantil**
   - 93 objetivos BNCC + 11 objetivos de ComputaÃ§Ã£o (`EI03CO`) totalizando 104.
5. **Matrizes / Plano de Ensino**
   - Selecionar disciplina do Ensino MÃ©dio mostra apenas habilidades da Ã¡rea correspondente.
   - Matrizes com habilidades BNCC jÃ¡ salvas continuam exibindo todas as seleÃ§Ãµes (nenhum vÃ­nculo perdido).
   - Selecionar disciplina de ComputaÃ§Ã£o no Ensino Fundamental retorna habilidades `EF..CO` quando aplicÃ¡vel.

## Passo 6 â€” EvidÃªncias de aceite

- SaÃ­da do validador (texto ou `--json`) anexada Ã  tarefa.
- Captura/registro do filtro de etapas sem duplicidade.
- Captura/registro das contagens da tela CompetÃªncias e Habilidades (54 LP; 18/4/5/8/10/9).
- Resultado de `tsc` e `next build`.
