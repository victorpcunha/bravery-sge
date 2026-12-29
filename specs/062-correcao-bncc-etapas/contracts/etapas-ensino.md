# Contract: Etapas de Ensino (consolidação e rótulos)

**Feature**: `062-correcao-bncc-etapas`

## Contexto

Hoje existem registros duplicados em `academico_etapas_ensino` por `(school_id, etapa_codigo)` quando há um registro legado (`ano_letivo_id IS NULL`) e outro vinculado ao ano letivo. A consulta sem filtro de ano usa ordenação apenas por `etapa_codigo` e deduplicação pelo primeiro resultado, tornando os rótulos inconsistentes (`1ª Série` vs `Ensino médio - 2ª Série`).

## Contrato de consolidação

Para cada `(school_id, etapa_codigo)` com múltiplos registros:

1. Escolher como canônico o registro vinculado ao ano letivo ativo (ou, na ausência, o registro vinculado a algum ano letivo / o mais antigo).
2. Remapear todas as referências existentes para o registro canônico, inclusive:
   - `academico_matrizes_curriculares.etapa_ensino_id`
   - `academico_turmas.etapa_ensino_id`
   - `academico_subetapas.etapa_ensino_id`
   - demais FKs identificadas no banco que referenciem `academico_etapas_ensino(id)`.
3. Excluir os registros duplicados remanescentes.
4. Para códigos 25, 26 e 27, garantir:

| `etapa_codigo` | `etapa_nome` canônico |
|---:|---|
| 25 | `1ª Série` |
| 26 | `2ª Série` |
| 27 | `3ª Série` |

5. O catálogo de cadastro/ativação (`TabEtapas.tsx`) deve usar os mesmos nomes para os códigos 25/26/27, evitando recriação com nomes divergentes.
6. Impedir recorrência de duplicidade entre registro legado nulo e registro do ano letivo: normalizar/associar o registro legado ao ano letivo aplicável e/ou garantir unicidade efetiva por escola/código no escopo consultado.

## Contrato de `getEtapasEnsino`

- Quando chamado sem `anoLetivoId`, retorna no máximo um registro por `etapa_codigo` por escola, com escolha determinística (preferência para registro do ano letivo ativo/não nulo).
- Quando chamado com `anoLetivoId`, retorna apenas registros daquele ano letivo, sem duplicatas por código.
- O filtro "Etapa de Ensino" da Consulta da BNCC exibe exatamente uma opção para cada série do Ensino Médio, com rótulos `1ª Série`, `2ª Série` e `3ª Série`.

## Critérios de aceite

- Em escola com os registros duplicados atuais, a consulta retorna 1 registro por série (3 opções de Ensino Médio).
- Nenhuma matriz/turma/subetapa perde vínculo após a consolidação (contagem de referências antes = depois, apontando para o registro canônico).
- Reexecutar a migration não cria nem remove registros adicionais (idempotência).
