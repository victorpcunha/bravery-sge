# Research: Cópia Automática de Etapas e Subetapas ao Criar Novo Ano Letivo

**Feature**: `specs/067-copia-etapas-ano-letivo`  
**Date**: 2026-12-30

## R-01 — Onde executar a cópia (atomicidade)

**Decision**: Estender a RPC transacional `public.academico_ano_letivo_criar` (criada na spec 066 em `supabase-migrations/patch_ano_letivo_regras.sql`) via `CREATE OR REPLACE FUNCTION` na nova migration `supabase-migrations/patch_copia_etapas_ano_letivo.sql`. A cópia das etapas/subetapas ocorre dentro da mesma transação, após o `INSERT` do ano letivo e sob o mesmo `pg_advisory_xact_lock` por escola. Qualquer exceção durante a cópia reverte também o ano letivo.

**Rationale**:
- Atende FR-016/FR-017 (operação única, sem estado parcial) de forma natural no PostgreSQL.
- Mantém a validação autoritativa no servidor (FR-019) e a Server Action como única porta de entrada (Constituição I).
- Reaproveita o lock por escola já existente, evitando corridas na criação.
- Sem nova tabela/coluna/índice; migration pequena e idempotente.

**Alternatives considered**:
- **Copiar em TS após a RPC**: rejeitada — se a cópia falhar ou a função for interrompida, o ano já existe vazio; exigiria compensação manual (DELETE do ano), sujeita a falhas e a corridas.
- **Trigger `AFTER INSERT` em `academico_anos_letivos`**: rejeitada — comportamento implícito difícil de auditar/errar; dispararia também em seeds/importações/backfills; não retorna o resumo da cópia para a UI.
- **Copiar em action com PostgreSQL de "transação distribuída" (compensação)**: rejeitada por complexidade e risco de inconsistência.

## R-02 — Regra de seleção do ano letivo de referência

**Decision**: Selecionar no SQL, dentro da mesma função, o ano letivo de origem com:

```sql
SELECT al.id, al.descricao
INTO v_origem_id, v_origem_descricao
FROM public.academico_anos_letivos al
WHERE al.school_id = p_school_id
  AND al.id <> v_ano.id
  AND EXISTS (
    SELECT 1 FROM public.academico_etapas_ensino e
    WHERE e.school_id = p_school_id
      AND e.ano_letivo_id = al.id
  )
ORDER BY (al.status = 'ativo') DESC,
         al.data_inicio DESC NULLS LAST,
         al.created_at DESC,
         al.id DESC
LIMIT 1;
```

**Rationale**:
- Prioriza o ano `ativo` quando ele tem etapas (FR-008).
- Se não há ano ativo ou o ativo não tem etapas, escolhe o ano da mesma escola com etapas cuja data de início é mais recente (FR-009), com desempates determinísticos.
- Restringe à mesma escola (FR-011) e exclui o próprio novo ano.
- Se não houver linha, nenhuma cópia é feita, sem erro (FR-010).
- Como a função já roda sob lock da escola, a seleção é consistente com a criação.

**Alternatives considered**:
- **Apenas o ano ativo**: rejeitada — escolas sem ano ativo (ou com ativo vazio, legado do defeito) não copiariam nada.
- **Seleção na action TS antes da RPC**: rejeitada — consulta extra fora da transação/lock, sujeita a corrida com mudanças na origem.
- **Priorizar sempre `data_inicio` ignorando `status`**: rejeitada — poderia copiar de um planejamento futuro em vez do ano ativo vigente.

## R-03 — Conteúdo copiado e proteção contra duplicidade

**Decision**: Para cada etapa da origem (`ORDER BY etapa_codigo, id`):
1. `INSERT INTO public.academico_etapas_ensino (school_id, ano_letivo_id, etapa_codigo, etapa_nome, etapa_tipo, ativa) VALUES (...) ON CONFLICT (school_id, ano_letivo_id, etapa_codigo) DO NOTHING RETURNING id INTO v_nova_etapa_id;`
2. Somente se `v_nova_etapa_id IS NOT NULL`, inserir subetapas com `INSERT INTO public.academico_subetapas (etapa_ensino_id, nome) SELECT v_nova_etapa_id, s.nome FROM public.academico_subetapas s WHERE s.etapa_ensino_id = v_etapa.id RETURNING id, nome` (ordenadas por `nome` para determinismo).
3. Montar `copia_etapas.etapas[]` com `id`, `etapa_codigo`, `etapa_nome`, `etapa_tipo`, `ativa`, `subetapas: [{ id, nome }]`.

**Rationale**:
- Preserva fielmente a configuração: código, nome, tipo, situação ativa/inativa e todas as subetapas (FR-002/FR-003).
- IDs novos + `ano_letivo_id` novo garantem independência (FR-004, FR-013) e a FK/ON DELETE CASCADE já existente cuida do vínculo.
- `ON CONFLICT` + constraint `UNIQUE(school_id, ano_letivo_id, etapa_codigo)` (criada em `patch_etapas_ensino_ano_letivo.sql`) impede duplicidade (FR-018); não copiar subetapas para etapas já existentes preserva a configuração existente.
- Nenhum `UPDATE`/`DELETE` na origem (FR-012).

**Alternatives considered**:
- **Copiar só etapas `ativa = true`**: rejeitada — perde fidelidade da configuração e impede a escola de reativar uma etapa no novo ano sem recadastrá-la.
- **Compartilhar os mesmos registros/IDs entre anos**: rejeitada — viola FR-004/FR-013 (remoção em um ano afetaria o outro) e a unicidade por ano letivo existente.
- **Copiar subetapas com `SELECT` sem `RETURNING`**: rejeitada — não permitiria devolver o detalhamento para feedback/auditoria.

## R-04 — Contrato de retorno da RPC e módulo neutro

**Decision**: A RPC de criação mantém o formato existente e acrescenta `copia_etapas`:

```json
{
  "ok": true,
  "ano": { /* linha de academico_anos_letivos */ },
  "copia_etapas": {
    "origem_id": "uuid | null",
    "origem_descricao": "2026 | null",
    "etapas": [
      {
        "id": "uuid",
        "etapa_codigo": 14,
        "etapa_nome": "Ensino fundamental de 9 anos - 1º Ano",
        "etapa_tipo": "fundamental_inicial",
        "ativa": true,
        "subetapas": [{ "id": "uuid", "nome": "..." }]
      }
    ]
  }
}
```

Sem origem: `copia_etapas = { origem_id: null, origem_descricao: null, etapas: [] }`.

Criar o módulo neutro `src/lib/etapas-copia.ts` (sem `'use server'`/Supabase) com:
- Tipos `EtapaCopiada`, `SubetapaCopiada`, `ResumoCopiaEtapas` (camelCase: `origemId`, `origemDescricao`, `etapas`).
- `copiaEtapasVazia()`, `normalizarCopiaEtapasRpc(raw: unknown): ResumoCopiaEtapas`, `contarEtapasCopiadas(copia)`, `contarSubetapasCopiadas(copia)`.
- `mensagemCriacaoAnoComCopiaEtapas(descricaoAno: string, copia: ResumoCopiaEtapas): string`.
- `MENSAGEM_ERRO_CRIACAO_ANO_COM_COPIA`.

**Rationale**:
- O retorno detalhado permite montar o resumo real para o toast (FR-020) e o snapshot da auditoria (FR-021) sem consultas extras após a transação.
- O módulo neutro é importável por client component (`TabCalendarios.tsx`) e testável em Node (smoke), seguindo o padrão do projeto (`ano-letivo-regras.ts`, `calendarios-utils`).

**Alternatives considered**:
- **RPC retornar apenas contagens**: rejeitada — insuficiente para o snapshot da auditoria; exigiria reconsulta.
- **Formatação de mensagens dentro da action**: rejeitada — dificulta smoke em Node e reutilização; mensagens canônicas ficam no módulo neutro (mesmo padrão de `ano-letivo-regras.ts`).

## R-05 — Contrato da Server Action e do chamador

**Decision**: `createAnoLetivo(ano, pessoaId)` passa a retornar:

```ts
export type ResultadoCriacaoAnoLetivo = {
  ano: AnoLetivo
  copiaEtapas: ResumoCopiaEtapas
}
```

- Lê `resultado.copia_etapas` (novo campo de `ResultadoRpcAnoLetivo`) e normaliza com `normalizarCopiaEtapasRpc`.
- Mantém as validações/erros de negócio (`resultado.ok === false` → `mensagemResultadoAnoLetivo`).
- Exceção da RPC (incluindo falha de cópia) → `throw new Error(MENSAGEM_ERRO_CRIACAO_ANO_COM_COPIA)` (nada foi salvo; orienta tentar novamente).
- Único chamador atual: `TabCalendarios.tsx` (`handleCreateAno`), atualizado para usar `ano` e exibir toast via `mensagemCriacaoAnoComCopiaEtapas`.

**Rationale**:
- Um único ponto de mudança de UI; sem outras telas dependentes.
- Mantém o padrão de erros por `throw Error` já usado na ação; bloqueios de negócio continuam retornando objeto estruturado com mensagem canônica.

**Alternatives considered**:
- **Manter retorno `AnoLetivo` e expor a cópia só em log**: rejeitada — FR-020 exige informar quantidades ao usuário.
- **Retornar união discriminada com `ok`**: rejeitada — mudaria o contrato atual e o tratamento de erro de `handleCreateAno` sem necessidade; os bloqueios já são exceções com mensagem.

## R-06 — Auditoria

**Decision**: Após sucesso da RPC:
1. Manter o registro atual de criação do ano letivo (`modulo: 'Estrutura Acadêmica — Anos Letivos'`, `entidade: 'academico_anos_letivos'`, `acao: 'criar'`).
2. Se `copiaEtapas.etapas.length > 0`, registrar em `auditoria` um único registro consolidado via `registrarAuditoria`:
   - `modulo: 'Estrutura Acadêmica — Etapas'`
   - `entidade: 'academico_etapas_ensino'`
   - `entidade_id: novo.id` (ano letivo de destino)
   - `registro_nome: 'Etapas copiadas — <descrição do ano>'`
   - `acao: 'criar'`
   - `dados_novos`: `{ ano_letivo_id, ano_letivo, origem_ano_letivo_id, origem_ano_letivo, etapas: [...] }` (com IDs, códigos, nomes, tipos, ativas e subetapas)
3. Sem cópia (sem origem/etapas), não registrar o item 2.
4. `registrarAuditoria` é best-effort (já captura falhas internamente); bloqueios/erros não chegam a auditar porque a exceção interrompe a action antes.

**Rationale**:
- FR-021 exige rastreabilidade das etapas/subetapas criadas com usuário, escola, data/hora, entidade e operação, além dos dados do ano de origem.
- Registro consolidado evita dezenas de inserts por criação e cabe no visualizador de auditoria existente (`dados_novos` expansível), seguindo a estratégia já usada para operações em lote.
- O módulo `Estrutura Acadêmica — Etapas` já existe (usado por `etapas-ensino.ts`), aparecendo no filtro de módulos da tela de auditoria.

**Alternatives considered**:
- **Um registro de auditoria por etapa/subetapa**: rejeitada — volume alto (até ~100 inserts best-effort por criação) sem ganho prático; o snapshot consolidado contém todos os IDs criados.
- **Não auditar a cópia (só o ano)**: rejeitada — FR-021 pede identificar a criação das etapas/subetapas.

## R-07 — Tratamento de erros e mensagem de falha

**Decision**: Mensagens canônicas no módulo neutro:

| Situação | Mensagem |
|----------|----------|
| Sucesso com etapas e subetapas | `Ano letivo criado! {E} etapa(s) e {S} subetapa(s) copiadas de {origem}.` (singular/plural corretos) |
| Sucesso com etapas, sem subetapas | `Ano letivo criado! {E} etapa(s) copiada(s) de {origem}.` |
| Sucesso sem etapas copiadas | `Ano letivo criado! Nenhuma etapa de ensino foi copiada (não há etapas configuradas em anos anteriores).` |
| Exceção na criação/cópia | `Não foi possível criar o ano letivo e copiar as etapas de ensino. Nenhuma alteração foi salva. Tente novamente.` |

**Rationale**: atende FR-017/FR-020 e PE-402/PE-905; mensagens curtas e orientadas à ação. Singular/plural tratados em helper puro testável.

**Alternatives considered**:
- **Reusar `error.message` cru da RPC**: rejeitada — expõe detalhes técnicos e não orienta o próximo passo.
- **Toast de erro separado para cópia**: rejeitada — a operação é única (atômica); não existe "ano criado, cópia falhou".

## R-08 — Verificação e impacto em fluxos existentes

**Decision**:
- Verificação: `npx tsc --noEmit`, `npx eslint` nos arquivos novos/alterados, `npx next build`, smoke Node de `src/lib/etapas-copia.ts` e QA manual do [quickstart.md](./quickstart.md).
- `TabEtapas.tsx` e `etapas-ensino.ts` não mudam: `getTodasEtapasEnsino(schoolId, anoLetivoId)` já lê pelos registros do ano; `upsertEtapaEnsino` já filtra por `(school_id, ano_letivo_id, etapa_codigo)`; `removerSubetapa` exclui pelo ID (próprio do novo ano). Logo, editar/desativar/remover no novo ano já é isolado do ano de origem por construção.
- Regra existente de exclusão de ano letivo (`carregarDependenciasExclusaoAnoLetivo` em `calendarios.ts`) trata `etapas` como dependência: um ano recém-criado com etapas copiadas passa a não poder ser excluído pela regra atual. **Isso é preservado de propósito** (FR-025) e documentado no quickstart; a escola pode ativar/usar o ano ou excluí-lo apenas quando não houver dependências (ex.: escola sem etapas na origem).

**Rationale**: minimiza superfície de mudança; a independência entre anos já é garantida pelo modelo (IDs próprios por ano) e pelos filtros existentes por `ano_letivo_id`.

**Alternatives considered**:
- **Permitir excluir ano apagando etapas em cascata**: rejeitada — alteraria regra de exclusão da spec 066 (FR-025) e o diálogo de pendências existente; fora do escopo desta feature.
- **Adicionar botão "Copiar etapas" manual**: rejeitada — o usuário pediu cópia automática ao criar o ano e remoção do indesejado nas configurações; sem etapa adicional no fluxo.
