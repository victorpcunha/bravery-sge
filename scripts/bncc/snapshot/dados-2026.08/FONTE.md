# Fonte canônica — BNCC dados abertos

- **Repositório**: https://github.com/bncc-dev/bncc-dados
- **Commit fixado**: `9c268978efa2aa250834c6a9edb6074432752838`
- **Versão de conteúdo**: `dados-2026.08`
- **Schema**: `schema-v1.1.0`
- **Data de obtenção**: 2026-12-29
- **Licença dos dados**: CC BY 4.0 — atribuição obrigatória (ver `LICENSE.md`)
- **Licença do código do projeto de origem**: MIT

## Arquivos do snapshot

| Arquivo | Origem no repositório | SHA-256 |
|---|---|---|
| `estrutura.json` | `dados/bncc-2018/estrutura.json` | `bb909eb1c9e41f37e0703b38b36d3a77dbc01cb28614aadf144d339bf258612e` |
| `educacao-infantil.json` | `dados/bncc-2018/educacao-infantil.json` | `80d35189eaec4053db95a2b550aceb3de747715eb0afcfe9f3ef9a27a86373a1` |
| `ensino-fundamental.json` | `dados/bncc-2018/ensino-fundamental.json` | `bdc84d6bb6f4b38ca1331b0319cb04ea8f9240d076d3097928124c0b9ba38c0b` |
| `ensino-medio.json` | `dados/bncc-2018/ensino-medio.json` | `febcb29cf1df94eb72344d26375d623e558c39264c6dcb9c37253e6c730311a4` |
| `computacao.json` | `dados/computacao-2022/computacao.json` | `6192c381961c55abfc886415e8ae60cc5e16ed783496c63d09bef9c6302b4f69` |
| `LICENSE.md` | `dados/LICENSE.md` | `c5fdaeda765cd49d557837c09de54abc06bd7567c71a73c228b121c26482394d` |

## Observações de proveniência

- O dataset é verificado caractere a caractere contra as fontes oficiais: 1.580/1.580 aprendizagens da BNCC 2018 e 141/141 do complemento de Computação (Parecer CNE/CEB 2/2022).
- O PDF `bncc_ensino_medio.pdf` presente em `documentacao_interna/BNCC/` é o rascunho pré-homologação de 2018 (documentado em `DECISOES.md` do `bncc-dados`) e não deve ser usado para validar textos ou numeração do Ensino Médio.
- Os PDFs de Educação Infantil e Ensino Fundamental em `documentacao_interna/BNCC/` são baseados em imagem (sem camada de texto); o snapshot JSON é a fonte estruturada adotada.
- O snapshot é usado offline; nenhuma chamada de rede é feita em runtime pela aplicação.
