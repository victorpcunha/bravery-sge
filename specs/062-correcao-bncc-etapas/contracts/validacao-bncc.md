# Contract: ValidaÃ§Ã£o de Paridade BNCC

**Feature**: `062-correcao-bncc-etapas`

## Comando

```bash
node scripts/bncc/validar-paridade-bncc.mjs
# opcional:
node scripts/bncc/validar-paridade-bncc.mjs --json
```

PrÃ©-requisitos:
- migrations aplicadas no banco;
- `.env.local` com `NEXT_PUBLIC_SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` (somente leitura);
- snapshot em `scripts/bncc/snapshot/dados-2026.08/`.

## VerificaÃ§Ãµes obrigatÃ³rias

1. **Contagens e cÃ³digos**: EI 104 (93+11), EF 1.408 (1.304+104), EM 209 (183+26); nenhum cÃ³digo faltante, excedente ou duplicado.
2. **Textos exatos**: descriÃ§Ãµes de objetivos, habilidades e competÃªncias iguais ao snapshot (comparaÃ§Ã£o literal, sem normalizaÃ§Ã£o que ignore conteÃºdo).
3. **Contextos EF**: unidades, objetos de conhecimento, campos de atuaÃ§Ã£o, eixos e prÃ¡ticas coerentes; todos os vÃ­nculos de objetos, incluindo os 255 vÃ­nculos mÃºltiplos, presentes.
4. **Ensino MÃ©dio**: Ã¡reas/competÃªncias mapeadas; todas as 20 habilidades LP com mÃºltiplas competÃªncias vinculadas em `bncc_competencia_habilidades`; `campo_atuacao` correto em todas LP (distribuiÃ§Ã£o 18/4/5/8/10/9).
5. **ReferÃªncias curriculares**: todos os cÃ³digos em `academico_matriz_habilidades_bncc` resolvem para habilidades BNCC existentes; relatar total verificado e lista de eventuais Ã³rfÃ£os.
6. **Etapas**: conferir que nÃ£o hÃ¡ duplicidade efetiva por escola/cÃ³digo nos registros ativos de Ensino MÃ©dio e que cÃ³digos 25/26/27 possuem os nomes canÃ´nicos.

## SaÃ­da e cÃ³digos de retorno

- `exit code 0`: zero divergÃªncias; resumo com contagens verificadas.
- `exit code 1`: pelo menos uma divergÃªncia; lista objetiva (tabela/cÃ³digo/esperado/encontrado).
- `--json`: relatÃ³rio JSON estruturado (contagens, divergÃªncias, referÃªncias, etapas) para uso em auditoria/CI.
- O script apenas lÃª dados; nÃ£o altera o banco.
