# Pipeline oficial da BNCC

Fonte canônica: snapshot versionado do repositório público [`bncc-dev/bncc-dados`](https://github.com/bncc-dev/bncc-dados), fixado no commit `9c268978efa2aa250834c6a9edb6074432752838` (`dados-2026.08`, `schema-v1.1.0`, dados sob CC BY 4.0).

## Estrutura

- `snapshot/dados-2026.08/` — JSONs oficiais verificados (`estrutura.json`, `educacao-infantil.json`, `ensino-fundamental.json`, `ensino-medio.json`, `computacao.json`), `LICENSE.md` e `FONTE.md` (proveniência, checksums e atribuição).
- `lib-bncc.mjs` — leitura/verificação do snapshot e mapeamento para o schema do sistema.
- `gerar-seed-bncc.mjs` — valida o snapshot e gera a migration SQL idempotente.
- `validar-paridade-bncc.mjs` — compara o banco com o snapshot e audita referências curriculares/etapas.

## Comandos

```bash
# Validar snapshot/contagens e exibir resumo
node scripts/bncc/gerar-seed-bncc.mjs --check

# Gerar migration
node scripts/bncc/gerar-seed-bncc.mjs --out-dir supabase-migrations

# Validar banco aplicado contra o snapshot (requer .env.local)
node scripts/bncc/validar-paridade-bncc.mjs

# Relatório JSON
node scripts/bncc/validar-paridade-bncc.mjs --json
```

## Observações

- Os PDFs em `documentacao_interna/BNCC/` são referência legada: o PDF do Ensino Médio é o rascunho pré-homologação de 2018 e os PDFs de Educação Infantil/Ensino Fundamental são baseados em imagem. Não usar seus scripts de extração/seed antigos (`scripts/parse-bncc-fundamental.js`, `scripts/bncc-computacao-medio.sql`, `scripts/load-bncc.js`, `scripts/infantil/`, `scripts/fundamental/`), que estão marcados como legado.
- A aplicação não acessa a internet em runtime: o snapshot local é a única entrada do pipeline.
- Ao atualizar o snapshot, atualize também `FONTE.md`, os checksums em `lib-bncc.mjs`, as contagens esperadas e gere uma nova migration.
