# Migrations da BNCC (spec 062)

A carga completa da BNCC foi dividida em 3 arquivos SQL para caber no limite de ~1 MB do SQL Editor do Supabase. Aplicar **nesta ordem**:

1. `patch_bncc_01_base_contextos.sql` (~344 KB) — schema, deduplicação, competências/habilidades do Ensino Médio e Computação, objetivos da Educação Infantil e contextos (unidades/objetos) do Ensino Fundamental.
2. `patch_bncc_02_fundamental_parte1.sql` (~506 KB) — 1ª metade das habilidades do Ensino Fundamental (1.408) e seus vínculos com objetos de conhecimento.
3. `patch_bncc_03_fundamental_parte2.sql` (~552 KB) — 2ª metade das habilidades do Ensino Fundamental, vínculos restantes e finalização (limpeza de contextos legados e índices únicos).

Depois (ordem independente, pode ser antes ou depois das partes acima):

4. `patch_etapas_ensino_consolidacao.sql` (~4 KB) — consolidação das etapas duplicadas e padronização `1ª Série`/`2ª Série`/`3ª Série`.

Validação após aplicar tudo:

```bash
node scripts/bncc/validar-paridade-bncc.mjs
```

Resultado esperado: exit code 0, com EI 104, EF 1.408, EM 209, 0 códigos duplicados/ausentes, textos idênticos ao snapshot e referências curriculares válidas.

> O arquivo único anterior (`patch_bncc_estrutura_e_dados.sql`, ~1,4 MB) era grande demais para o SQL Editor e foi substituído por estes 3 arquivos. O gerador `scripts/bncc/gerar-seed-bncc.mjs` produz as 3 partes com `--out-dir supabase-migrations` (padrão).
