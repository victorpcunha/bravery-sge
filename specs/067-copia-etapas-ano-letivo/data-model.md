# Data Model: Cópia Automática de Etapas e Subetapas ao Criar Novo Ano Letivo

**Feature**: `specs/067-copia-etapas-ano-letivo`  
**Date**: 2026-12-30  
**Refs**: [spec.md](./spec.md) · [plan.md](./plan.md) · [research.md](./research.md)

> **Sem alteração estrutural de tabelas, colunas ou índices.** Este documento descreve as entidades existentes envolvidas, a regra determinística de seleção da origem, o mapeamento da cópia, o contrato JSON da RPC de criação, o módulo neutro, mensagens canônicas e o registro de auditoria.

## 1. Entidades existentes

### 1.1 `academico_anos_letivos` (Ano Letivo)

| Campo | Tipo | Uso nesta feature |
|-------|------|-------------------|
| `id` | UUID PK | Destino (ano criado) ou origem da cópia |
| `school_id` | UUID FK `schools` | Isolamento: origem e destino sempre da mesma escola |
| `descricao` | VARCHAR(50) NOT NULL | Nome exibido (ex.: `2027`); usado nas mensagens e na auditoria |
| `data_inicio` | DATE NOT NULL | Critério de desempate para escolher a origem mais recente |
| `data_termino` | DATE NOT NULL | Informativa; não participa da seleção da origem |
| `status` | VARCHAR(20) NOT NULL | `ativo` tem prioridade como origem; `planejamento`/`encerrado` participam como fallback |
| `created_at` / `updated_at` | TIMESTAMPTZ | `created_at` usado como desempate determinístico |

### 1.2 `academico_etapas_ensino` (Etapa de Ensino)

| Campo | Origem → Destino | Regra |
|-------|------------------|-------|
| `id` | novo (gerado pelo banco) | Registro independente; nunca reutiliza o ID da origem |
| `school_id` | mesmo `p_school_id` | Origem e destino pertencem à mesma escola |
| `ano_letivo_id` | `v_ano.id` (novo ano criado) | Vincula a etapa copiada ao novo ano letivo |
| `etapa_codigo` | copiado | Código INEP; único por `(school_id, ano_letivo_id, etapa_codigo)` |
| `etapa_nome` | copiado | Nome preservado exatamente como na origem |
| `etapa_tipo` | copiado | Tipo preservado exatamente como na origem |
| `ativa` | copiado | Situação preservada (ativa permanece ativa; inativa permanece inativa) |
| `created_at` / `updated_at` | novo (default `NOW()`) | Metadados do registro copiado |

**Constraint relevante**: `UNIQUE (school_id, ano_letivo_id, etapa_codigo)` (criada por `patch_etapas_ensino_ano_letivo.sql`). É o alvo do `ON CONFLICT` que protege contra duplicidade. Registros da origem nunca são alterados.

### 1.3 `academico_subetapas` (Subetapa)

| Campo | Origem → Destino | Regra |
|-------|------------------|-------|
| `id` | novo (gerado pelo banco) | Registro independente |
| `etapa_ensino_id` | ID da etapa copiada correspondente (`v_nova_etapa_id`) | Preserva a relação com a etapa do novo ano |
| `nome` | copiado | Nome preservado exatamente como na origem |
| `created_at` / `updated_at` | novo (default `NOW()`) | Metadados do registro copiado |

**FK**: `etapa_ensino_id REFERENCES academico_etapas_ensino(id) ON DELETE CASCADE` — exclusão de uma etapa no novo ano remove apenas as subetapas dela (não afeta a origem, que tem outros IDs). Não há unicidade por nome; a cópia preserva todas as subetapas da etapa de origem.

## 2. Seleção do ano letivo de origem

Executada dentro da função `academico_ano_letivo_criar`, imediatamente após o `INSERT` do novo ano e sob o mesmo `pg_advisory_xact_lock(hashtext('academico_ano_letivo:' || p_school_id::text))`:

```sql
SELECT al.id, al.descricao
INTO v_origem_id, v_origem_descricao
FROM public.academico_anos_letivos al
WHERE al.school_id = p_school_id
  AND al.id <> v_ano.id
  AND EXISTS (
    SELECT 1
    FROM public.academico_etapas_ensino e
    WHERE e.school_id = p_school_id
      AND e.ano_letivo_id = al.id
  )
ORDER BY (al.status = 'ativo') DESC,
         al.data_inicio DESC NULLS LAST,
         al.created_at DESC,
         al.id DESC
LIMIT 1;
```

Regras resultantes:

| Situação da escola | Origem escolhida |
|--------------------|------------------|
| Ano `ativo` com ao menos 1 etapa | Esse ano ativo |
| Vários anos `ativo` (legado) com etapas | Entre os ativos, o de `data_inicio` mais recente (depois `created_at`, `id`) |
| Sem ano ativo, mas com ano `planejamento`/`encerrado` contendo etapas | O ano com etapas de `data_inicio` mais recente |
| Ano `ativo` sem etapas, mas outro ano com etapas | O outro ano com etapas de `data_inicio` mais recente |
| Nenhum ano da escola com etapas | Nenhuma origem (`v_origem_id = NULL`); nenhuma cópia; criação prossegue |
| Outra escola possui etapas | Ignorada (`school_id = p_school_id`) |

## 3. Cópia (laço transacional)

Pseudocódigo do trecho adicionado à função (após `INSERT ... RETURNING * INTO v_ano`):

```text
v_origem_id, v_origem_descricao := SELECT da seção 2
v_copia_etapas := '[]'::jsonb

SE v_origem_id IS NOT NULL:
  PARA cada v_etapa EM (
    SELECT * FROM academico_etapas_ensino
    WHERE school_id = p_school_id AND ano_letivo_id = v_origem_id
    ORDER BY etapa_codigo, id
  ):
    INSERT INTO academico_etapas_ensino
      (school_id, ano_letivo_id, etapa_codigo, etapa_nome, etapa_tipo, ativa)
    VALUES (p_school_id, v_ano.id, v_etapa.etapa_codigo, v_etapa.etapa_nome,
            v_etapa.etapa_tipo, v_etapa.ativa)
    ON CONFLICT (school_id, ano_letivo_id, etapa_codigo) DO NOTHING
    RETURNING id INTO v_nova_etapa_id

    SE v_nova_etapa_id IS NOT NULL:
      INSERT INTO academico_subetapas (etapa_ensino_id, nome)
      SELECT v_nova_etapa_id, s.nome
      FROM academico_subetapas s
      WHERE s.etapa_ensino_id = v_etapa.id
      RETURNING id, nome  -- coletados em JSON ordenados por nome

      v_copia_etapas := v_copia_etapas + jsonb_build_array({
        id, etapa_codigo, etapa_nome, etapa_tipo, ativa, subetapas: [...]
      })
    FIM SE
  FIM PARA
FIM SE
```

**Atomicidade**: toda a função roda em uma transação PostgreSQL (chamada RPC). Se qualquer `INSERT`/consulta lançar exceção, a transação é abortada e o ano letivo também não é criado (nenhum estado parcial). Bloqueios de negócio (`status_invalido`, `dados_invalidos`, `ano_ativo_existente`, `ano_planejamento_existente`) continuam retornando `ok:false` **antes** do insert e sem cópia.

## 4. Contrato da RPC `academico_ano_letivo_criar`

**Assinatura (inalterada)**: `public.academico_ano_letivo_criar(p_school_id UUID, p_descricao TEXT, p_data_inicio DATE, p_data_termino DATE, p_status TEXT) RETURNS JSONB`

**Sucesso**:

```json
{
  "ok": true,
  "ano": {
    "id": "uuid", "school_id": "uuid", "descricao": "2027",
    "data_inicio": "2027-02-01", "data_termino": "2027-12-15",
    "status": "planejamento", "created_at": "...", "updated_at": "..."
  },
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
        "subetapas": [{ "id": "uuid", "nome": "Turma A" }]
      }
    ]
  }
}
```

Sem origem: `copia_etapas = { "origem_id": null, "origem_descricao": null, "etapas": [] }`.

**Bloqueios (inalterados)**: mesmos códigos e payloads da spec 066 (`status_invalido`, `dados_invalidos`, `ano_ativo_existente` com `anos_ativos`, `ano_planejamento_existente` com `ano_planejamento`).

**Erros**: qualquer exceção (inclusive falha simulada na cópia) aborta a transação; a RPC não retorna `ok:true` e o ano não existe.

**Permissões**: `REVOKE ALL ... FROM PUBLIC` e `GRANT EXECUTE ... TO service_role` reassertos na migration.

## 5. Módulo neutro `src/lib/etapas-copia.ts`

Sem `'use server'`/Supabase (importável por client component e Node):

- `SubetapaCopiada = { id: string; nome: string }`
- `EtapaCopiada = { id: string; codigo: number; nome: string; tipo: string; ativa: boolean; subetapas: SubetapaCopiada[] }`
- `ResumoCopiaEtapas = { origemId: string | null; origemDescricao: string | null; etapas: EtapaCopiada[] }`
- `copiaEtapasVazia(): ResumoCopiaEtapas`
- `normalizarCopiaEtapasRpc(raw: unknown): ResumoCopiaEtapas` — converte o JSONB `copia_etapas` (snake_case, tolerante a nulos) para o tipo acima; entradas inválidas viram resumo vazio.
- `contarEtapasCopiadas(copia): number` / `contarSubetapasCopiadas(copia): number`
- `mensagemCriacaoAnoComCopiaEtapas(descricaoAno: string, copia: ResumoCopiaEtapas): string`
- `MENSAGEM_ERRO_CRIACAO_ANO_COM_COPIA: string`

## 6. Mensagens canônicas

| Situação | Mensagem |
|----------|----------|
| Criado com etapas e subetapas | `Ano letivo criado! 3 etapas e 2 subetapas copiadas de 2026.` |
| Criado com 1 etapa e 1 subetapa | `Ano letivo criado! 1 etapa e 1 subetapa copiadas de 2026.` |
| Criado com etapas, sem subetapas | `Ano letivo criado! 4 etapas copiadas de 2026.` / `1 etapa copiada de 2026.` |
| Criado sem origem/etapas | `Ano letivo criado! Nenhuma etapa de ensino foi copiada (não há etapas configuradas em anos anteriores).` |
| Exceção na criação/cópia | `Não foi possível criar o ano letivo e copiar as etapas de ensino. Nenhuma alteração foi salva. Tente novamente.` |

Regras de formatação: singular/plural em etapas e subetapas; origem usa `origemDescricao` (fallback `ano anterior` se nulo com etapas > 0); `descricaoAno` reservado para extensão (não obrigatório na frase).

## 7. Auditoria

Após sucesso da RPC (somente se `copiaEtapas.etapas.length > 0`), a action registra um único item via `registrarAuditoria` (best-effort):

| Campo | Valor |
|-------|-------|
| `school_id` | `novo.school_id` |
| `pessoa_id` | `pessoaId \|\| null` |
| `modulo` | `Estrutura Acadêmica — Etapas` |
| `entidade` | `academico_etapas_ensino` |
| `entidade_id` | `novo.id` (ano letivo de destino) |
| `registro_nome` | `Etapas copiadas — {novo.descricao}` |
| `acao` | `criar` |
| `dados_novos` | `{ ano_letivo_id, ano_letivo, origem_ano_letivo_id, origem_ano_letivo, etapas: [...] }` (etapas com IDs, código, nome, tipo, ativa e subetapas) |

O registro existente de criação do ano letivo (`modulo: 'Estrutura Acadêmica — Anos Letivos'`, `entidade: 'academico_anos_letivos'`) permanece inalterado. Bloqueios/erros não chegam a auditar (a exceção interrompe a action). Nenhum registro do ano de origem é alterado ou auditado como modificado.
