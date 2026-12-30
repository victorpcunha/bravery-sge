# Contract: Actions, RPC e módulo neutro — Cópia de Etapas no Ano Letivo

**Feature**: `specs/067-copia-etapas-ano-letivo`

## 1. Módulo neutro `src/lib/etapas-copia.ts`

Sem `'use server'` e sem imports de Supabase (pode ser importado por client components e executado em Node).

### Tipos

```ts
export type SubetapaCopiada = {
  id: string
  nome: string
}

export type EtapaCopiada = {
  id: string
  codigo: number
  nome: string
  tipo: string
  ativa: boolean
  subetapas: SubetapaCopiada[]
}

export type ResumoCopiaEtapas = {
  origemId: string | null
  origemDescricao: string | null
  etapas: EtapaCopiada[]
}
```

### Funções e constantes

```ts
export const MENSAGEM_ERRO_CRIACAO_ANO_COM_COPIA: string
// "Não foi possível criar o ano letivo e copiar as etapas de ensino. Nenhuma alteração foi salva. Tente novamente."

export function copiaEtapasVazia(): ResumoCopiaEtapas
// { origemId: null, origemDescricao: null, etapas: [] }

export function normalizarCopiaEtapasRpc(raw: unknown): ResumoCopiaEtapas
// Aceita o JSONB snake_case de `copia_etapas`:
//   { origem_id, origem_descricao, etapas: [{ id, etapa_codigo, etapa_nome, etapa_tipo, ativa, subetapas: [{ id, nome }] }] }
// Tolerante a null/undefined/campos ausentes: retorna copiaEtapasVazia() quando não há objeto.
// Nunca lança exceção.

export function contarEtapasCopiadas(copia: ResumoCopiaEtapas): number
export function contarSubetapasCopiadas(copia: ResumoCopiaEtapas): number

export function mensagemCriacaoAnoComCopiaEtapas(
  descricaoAno: string,
  copia: ResumoCopiaEtapas,
): string
```

**Regras da mensagem**:
- `etapas = 0` → `Ano letivo criado! Nenhuma etapa de ensino foi copiada (não há etapas configuradas em anos anteriores).`
- `etapas > 0` e `subetapas = 0` → `Ano letivo criado! {E} etapa(s) copiada(s) de {origem}.` (singular/plural)
- `etapas > 0` e `subetapas > 0` → `Ano letivo criado! {E} etapa(s) e {S} subetapa(s) copiadas de {origem}.` (singular/plural: "1 etapa", "N etapas", "1 subetapa", "N subetapas"; verbo "copiada(s)" no plural quando há subetapas, ou seguir a concordância com o total: "1 etapa e 1 subetapa copiadas"; "1 etapa copiada"; "N etapas copiadas")
- `origem` = `copia.origemDescricao?.trim()` ou `'ano anterior'` quando nulo com etapas > 0.
- Nunca retorna string vazia.

## 2. RPC `public.academico_ano_letivo_criar` (migration `patch_copia_etapas_ano_letivo.sql`)

**Assinatura**: `(p_school_id UUID, p_descricao TEXT, p_data_inicio DATE, p_data_termino DATE, p_status TEXT) RETURNS JSONB`

### Invariantes
- Mantém TODAS as validações e retornos de negócio da spec 066 (ordem: valida status; valida dados; lock por escola; bloqueio de ativo/planejamento existente; insert do ano).
- Após o insert do ano (na mesma transação e lock), localiza a origem (seção 2 do data-model) e copia etapas/subetapas.
- **Nenhum** `UPDATE`/`DELETE` em registros da origem; apenas `SELECT`.
- Origem sempre com `school_id = p_school_id` e `id <> v_ano.id`.
- Copia todas as etapas da origem (inclusive `ativa = false`), preservando `etapa_codigo`, `etapa_nome`, `etapa_tipo`, `ativa`; IDs novos; `ano_letivo_id = v_ano.id`.
- Para cada etapa efetivamente inserida (não conflitante), copia todas as subetapas da etapa de origem com IDs novos e `etapa_ensino_id` = nova etapa.
- `ON CONFLICT (school_id, ano_letivo_id, etapa_codigo) DO NOTHING`: não duplica etapa/subetapas já existentes.
- Sem origem (nenhum ano da escola com etapas): nenhum insert de etapa/subetapa; retorno `ok:true` normal com `copia_etapas.etapas = []`.
- Exceção em qualquer ponto → transação aborta; o ano letivo não é criado e nenhuma etapa/subetapa parcial permanece.
- Retorno de sucesso inclui `copia_etapas`:

```json
{
  "ok": true,
  "ano": { "...": "linha de academico_anos_letivos" },
  "copia_etapas": {
    "origem_id": "uuid|null",
    "origem_descricao": "2026|null",
    "etapas": [
      {
        "id": "uuid",
        "etapa_codigo": 14,
        "etapa_nome": "...",
        "etapa_tipo": "...",
        "ativa": true,
        "subetapas": [{ "id": "uuid", "nome": "..." }]
      }
    ]
  }
}
```

- Bloqueios de negócio: payloads inalterados (`{ ok:false, codigo, ... }`).
- `REVOKE ALL ... FROM PUBLIC`; `GRANT EXECUTE ... TO service_role`; `COMMENT` atualizado mencionando a cópia transacional de etapas/subetapas.

## 3. Server Action `createAnoLetivo` (`src/lib/actions/calendarios.ts`)

```ts
export type ResultadoCriacaoAnoLetivo = {
  ano: AnoLetivo
  copiaEtapas: ResumoCopiaEtapas
}

export async function createAnoLetivo(
  ano: Partial<AnoLetivo>,
  pessoaId?: string | null
): Promise<ResultadoCriacaoAnoLetivo>
```

### Comportamento
1. `await exigirSessaoInterna({ tocarPresenca: false })`.
2. Validações locais existentes (status `ativo|planejamento`, schoolId, descrição, datas e `data_termino >= data_inicio`) → mesmas mensagens canônicas (`MENSAGEM_CRIACAO_STATUS_INVALIDO`, `MENSAGEM_DADOS_INVALIDOS`).
3. `await validarEscolaDaPessoa(pessoaId, schoolId)` (escopo/segurança preservados).
4. Chama `supabase.rpc('academico_ano_letivo_criar', { ... })`.
5. Se `error` (exceção da RPC, incluindo falha na cópia) → `throw new Error(MENSAGEM_ERRO_CRIACAO_ANO_COM_COPIA)`.
6. Normaliza retorno (`normalizarResultadoRpc`); se `ok !== true` → `throw new Error(mensagemResultadoAnoLetivo(...))` (mesmas regras da spec 066, incluindo criação e bloqueios).
7. `novo = resultado.ano` (obrigatório; senão `MENSAGEM_OPERACAO_NAO_CONCLUIDA`).
8. `copiaEtapas = normalizarCopiaEtapasRpc(resultado.copia_etapas)`.
9. Auditoria (best-effort, em sequência):
   - `registrarAuditoria` da criação do ano letivo (como hoje: módulo `Estrutura Acadêmica — Anos Letivos`, entidade `academico_anos_letivos`, ação `criar`).
   - Se `copiaEtapas.etapas.length > 0`: `registrarAuditoria` consolidada da cópia (ver seção 4).
10. Retorna `{ ano: novo, copiaEtapas }`.

### Garantias
- Escopo/permissões: iguais às atuais; nenhum recurso novo. Sem sessão válida a action já falha em `exigirSessaoInterna`; escola fora do escopo falha em `validarEscolaDaPessoa`.
- Mudança de contrato de retorno: único chamador é `TabCalendarios.tsx` (`handleCreateAno`), atualizado nesta entrega.
- Bloqueios (`ok:false`) não geram auditoria de sucesso nem dados.

## 4. Auditoria da cópia

Um único registro por criação com cópia (quando `copiaEtapas.etapas.length > 0`):

| Campo | Valor |
|-------|-------|
| `school_id` | `novo.school_id` |
| `pessoa_id` | `pessoaId \|\| null` |
| `modulo` | `'Estrutura Acadêmica — Etapas'` |
| `entidade` | `'academico_etapas_ensino'` |
| `entidade_id` | `novo.id` |
| `registro_nome` | `` `Etapas copiadas — ${novo.descricao}` `` |
| `acao` | `'criar'` |
| `dados_anteriores` | `null` |
| `dados_novos` | `{ ano_letivo_id, ano_letivo, origem_ano_letivo_id, origem_ano_letivo, etapas }` |

`etapas` contém os itens de `copiaEtapas.etapas` (IDs novos, código, nome, tipo, ativa, subetapas). Best-effort: falha de auditoria não bloqueia nem altera o retorno.

## 5. Invariantes verificáveis

- Duas chamadas bem-sucedidas nunca deixam etapa duplicada por `(school_id, ano_letivo_id, etapa_codigo)`.
- Nenhum registro de `academico_etapas_ensino`/`academico_subetapas` do ano de origem tem `updated_at` alterado pela criação.
- Após falha simulada na cópia, não existe o novo ano letivo nem etapas/subetapas com o `ano_letivo_id` dele.
- `copia_etapas.etapas.length` é igual à quantidade de etapas efetivamente inseridas no novo ano pela cópia, e a soma de `subetapas.length` é igual à quantidade de subetapas inseridas.
