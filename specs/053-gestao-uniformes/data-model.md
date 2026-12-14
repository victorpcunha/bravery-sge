# Data Model: Gestão de Uniformes

**Feature**: `specs/053-gestao-uniformes`
**Date**: 2026-12-14

## 1. Visão geral

Duas alterações de banco, ambas em `supabase-migrations/` (aplicar via SQL Editor):

1. `uniformes.sql`: duas colunas opcionais em `people` (tamanho padrão do aluno) + tabela `academico_uniformes_entregas` (histórico de entregas por aluno/ano letivo).
2. `patch_recursos_uniformes.sql`: seed do recurso de permissão `gestao-academica.entrega-uniformes`.

Não há totais persistidos: total de Camisa/Calça por aluno/ano é sempre derivado por soma das quantidades dos registros. Nenhuma tabela do Censo Escolar é alterada.

```text
schools
  └── academico_anos_letivos
        └── turmas
              └── academico_matriculas (aluno_id → people)
                                                  │
people ───────────────────────────────────────────┤
  ├── uniforme_camisa TEXT NULL                   │
  ├── uniforme_calca  TEXT NULL                   │
  └── (1) academico_uniformes_entregas ───────────┘
        ├── school_id → schools
        ├── ano_letivo_id → academico_anos_letivos
        ├── aluno_id → people
        ├── registrado_por → people (profissional)
        └── camisa_tamanho/quantidade, calca_tamanho/quantidade
```

## 2. Listas oficiais de tamanho

Fonte única em `src/lib/uniformes.ts` (espelhada nos CHECKs do banco):

- **Camisa** (`TAMANHOS_CAMISA`, 14 opções): `2`, `4`, `6`, `7`, `10`, `12`, `14`, `PP`, `P`, `M`, `G`, `GG`, `EXG`, `3G`.
- **Calça** (`TAMANHOS_CALCA`, 16 opções): `2`, `4`, `6`, `8`, `10`, `12`, `14`, `16`, `34`, `36`, `38`, `40`, `42`, `44`, `46`, `48`.

Representação no banco: `TEXT` com os valores exatamente como exibidos (`'2'`, `'PP'`, `'M'`, etc.), sem conversão numérica — evita ambiguidade entre tamanhos infantis numéricos e letras.

## 3. Alterações em `people`

| Coluna | Tipo | Nulo | Default | Constraint |
|--------|------|------|---------|------------|
| `uniforme_camisa` | `TEXT` | sim | `NULL` | `chk_people_uniforme_camisa`: `uniforme_camisa IS NULL OR uniforme_camisa IN ('2','4','6','7','10','12','14','PP','P','M','G','GG','EXG','3G')` |
| `uniforme_calca` | `TEXT` | sim | `NULL` | `chk_people_uniforme_calca`: `uniforme_calca IS NULL OR uniforme_calca IN ('2','4','6','8','10','12','14','16','34','36','38','40','42','44','46','48')` |

SQL previsto (idempotente):

```sql
ALTER TABLE people
  ADD COLUMN IF NOT EXISTS uniforme_camisa TEXT,
  ADD COLUMN IF NOT EXISTS uniforme_calca TEXT;

ALTER TABLE people DROP CONSTRAINT IF EXISTS chk_people_uniforme_camisa;
ALTER TABLE people ADD CONSTRAINT chk_people_uniforme_camisa
  CHECK (uniforme_camisa IS NULL OR uniforme_camisa IN ('2','4','6','7','10','12','14','PP','P','M','G','GG','EXG','3G'));

ALTER TABLE people DROP CONSTRAINT IF EXISTS chk_people_uniforme_calca;
ALTER TABLE people ADD CONSTRAINT chk_people_uniforme_calca
  CHECK (uniforme_calca IS NULL OR uniforme_calca IN ('2','4','6','8','10','12','14','16','34','36','38','40','42','44','46','48'));

COMMENT ON COLUMN people.uniforme_camisa IS 'Tamanho padrão de camisa do aluno (uso interno, não exportado ao Censo) — spec 053';
COMMENT ON COLUMN people.uniforme_calca IS 'Tamanho padrão de calça do aluno (uso interno, não exportado ao Censo) — spec 053';
```

**Regras**:
- `NULL` = não definido; string vazia nunca é persistida (o `PessoaForm` converte `''` em `null` no payload; `createPerson`/`updatePerson` normalizam).
- Alterações são validadas em `createPerson`/`updatePerson` (`src/lib/actions/people.ts`) contra as listas oficiais antes de gravar, além do CHECK no banco.
- O `updatePerson` já seleciona `*` antes de atualizar e registra auditoria com diff campo a campo — alterações de `uniforme_camisa`/`uniforme_calca` aparecem automaticamente em `alteracoes` com anterior/novo.
- O Censo Escolar não referencia estas colunas; `validarRegistro00`/exportações montam saídas por campo explícito.

## 4. Tabela `academico_uniformes_entregas`

| Coluna | Tipo | Nulo | Default | Descrição |
|--------|------|------|---------|-----------|
| `id` | `UUID` | não | `gen_random_uuid()` | PK |
| `school_id` | `UUID` | não | — | FK `schools(id) ON DELETE CASCADE` |
| `ano_letivo_id` | `UUID` | não | — | FK `academico_anos_letivos(id) ON DELETE CASCADE` |
| `aluno_id` | `UUID` | não | — | FK `people(id) ON DELETE CASCADE` |
| `camisa_tamanho` | `TEXT` | sim | `NULL` | Tamanho entregue; nulo quando `camisa_quantidade = 0` |
| `camisa_quantidade` | `INTEGER` | não | `0` | Peças de camisa neste registro (≥ 0) |
| `calca_tamanho` | `TEXT` | sim | `NULL` | Tamanho entregue; nulo quando `calca_quantidade = 0` |
| `calca_quantidade` | `INTEGER` | não | `0` | Peças de calça neste registro (≥ 0) |
| `registrado_por` | `UUID` | sim | — | FK `people(id) ON DELETE SET NULL`; profissional que registrou |
| `created_at` | `TIMESTAMPTZ` | não | `NOW()` | Data/hora do registro (preservada na edição) |
| `updated_at` | `TIMESTAMPTZ` | não | `NOW()` | Atualizada por trigger `update_updated_at_column()` |

**Constraints**:

```sql
CONSTRAINT chk_uniformes_camisa_tamanho CHECK (
  camisa_tamanho IS NULL OR camisa_tamanho IN ('2','4','6','7','10','12','14','PP','P','M','G','GG','EXG','3G')
),
CONSTRAINT chk_uniformes_calca_tamanho CHECK (
  calca_tamanho IS NULL OR calca_tamanho IN ('2','4','6','8','10','12','14','16','34','36','38','40','42','44','46','48')
),
CONSTRAINT chk_uniformes_quantidades CHECK (
  camisa_quantidade >= 0 AND calca_quantidade >= 0
),
CONSTRAINT chk_uniformes_ao_menos_uma_peca CHECK (
  camisa_quantidade > 0 OR calca_quantidade > 0
),
CONSTRAINT chk_uniformes_camisa_coerente CHECK (
  (camisa_quantidade > 0 AND camisa_tamanho IS NOT NULL)
  OR (camisa_quantidade = 0 AND camisa_tamanho IS NULL)
),
CONSTRAINT chk_uniformes_calca_coerente CHECK (
  (calca_quantidade > 0 AND calca_tamanho IS NOT NULL)
  OR (calca_quantidade = 0 AND calca_tamanho IS NULL)
)
```

**Índices**:
- `idx_uniformes_entregas_escola_ano_aluno ON academico_uniformes_entregas(school_id, ano_letivo_id, aluno_id, created_at DESC)` — listagem/totais/histórico.
- `idx_uniformes_entregas_aluno_ano ON academico_uniformes_entregas(aluno_id, ano_letivo_id)` — consulta por aluno/histórico.
- `idx_uniformes_entregas_registrado_por ON academico_uniformes_entregas(registrado_por)` — join do profissional (opcional, coberto por FK; incluir se o planner precisar).

**Trigger**:

```sql
DROP TRIGGER IF EXISTS academico_uniformes_entregas_updated_at ON academico_uniformes_entregas;
CREATE TRIGGER academico_uniformes_entregas_updated_at
BEFORE UPDATE ON academico_uniformes_entregas
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
```

**Regras de negócio**:
- Não há UNIQUE por aluno/ano: múltiplas entregas são permitidas e somadas.
- Grupo com quantidade 0 é normalizado para tamanho `NULL` antes de gravar (não compõe o registro). A seleção de tamanho no formulário, mesmo com quantidade 0, já atualiza o tamanho padrão do aluno pela action de atualização automática (ver § 6).
- `ano_letivo_id` deve pertencer à mesma `school_id`; `aluno_id` deve pertencer à mesma `school_id` e ter matrícula na turma/ano informados no registro (validação na action; banco não tem FK composta).
- Edição altera apenas quantidades/tamanhos; `school_id`, `ano_letivo_id`, `aluno_id`, `registrado_por` e `created_at` são imutáveis.
- Exclusão remove a linha; o tamanho padrão do aluno não é revertido.
- Exclusão de aluno remove suas entregas (`ON DELETE CASCADE`); exclusão do profissional mantém as entregas com `registrado_por = NULL` (histórico exibe fallback "Profissional não informado").

## 5. Recurso de permissão

```sql
INSERT INTO recursos (codigo, nome, modulo) VALUES
  ('gestao-academica.entrega-uniformes', 'Entrega de Uniformes', 'Gestão Acadêmica')
ON CONFLICT (codigo) DO NOTHING;
```

- Sem auto-grant; permissões (visualizar/criar/editar/excluir) são atribuídas por perfil em Perfis e Permissões.
- Superadmin tem acesso irrestrito via `is_super_admin` (regra existente de `validarPermissao`/`usePermissoes`).

## 6. Sincronização do tamanho padrão

Fluxos que alteram `people.uniforme_*`:

| Origem | Gatilho | Validação | Auditoria |
|--------|---------|-----------|-----------|
| Aba Uniformes (`PessoaForm` → `updatePerson`) | Salvar cadastro do usuário | `validarValorUniforme` em `createPerson`/`updatePerson` + CHECK no banco | Diff automático de `updatePerson` (módulo Usuários, entidade `people`, anterior/novo por campo) |
| Tela de entrega — pill de tamanho | Seleção/alteração imediata da pill (`atualizarTamanhoUniformeAluno`) | Permissão `criar` ou `editar`; escopo da escola; aluno da escola; valor oficial ou `NULL` | `modulo: 'Uniformes'`, `entidade: 'people'`, `entidade_id: alunoId`, `registro_nome`, `acao: 'editar'`, snapshots `{ uniforme_camisa, uniforme_calca }`; só grava se mudou |
| Tela de entrega — registrar entrega | `registrarEntregaUniforme` | Idem + tamanhos oficiais; para grupo com quantidade > 0, tamanho obrigatório | Idem, quando o padrão muda; além da auditoria do registro da entrega |
| Tela de entrega — editar entrega | `editarEntregaUniforme` | Idem | Idem, quando o padrão muda; além da auditoria da edição |

**Regra**: o servidor sincroniza o tamanho padrão usando o tamanho informado no input (mesmo quando a quantidade do grupo é 0, se o tamanho foi enviado). Na gravação do registro, o campo `*_tamanho` da tabela de entregas só é preenchido se a quantidade correspondente for > 0.

**Concorrência**: no cliente, as alterações de tamanho por aluno+grupo passam por `criarFilaSalvamento` (1 escrita em voo, coalescência para o último valor); em erro, o valor anterior é restaurado visualmente e um toast informa.

## 7. Modelos derivados (não persistidos)

### 7.1 `EntregaUniforme`

```ts
export type EntregaUniforme = {
  id: string
  schoolId: string
  anoLetivoId: string
  alunoId: string
  alunoNome: string
  camisaTamanho: TamanhoCamisa | null
  camisaQuantidade: number
  calcaTamanho: TamanhoCalca | null
  calcaQuantidade: number
  registradoPor: string | null
  registradoPorNome: string | null // fallback "Profissional não informado"
  createdAt: string // ISO 8601
}
```

### 7.2 `AlunoUniforme`

```ts
export type AlunoUniforme = {
  alunoId: string
  nomeCompleto: string
  cpf: string | null
  camisaTamanho: TamanhoCamisa | null // tamanho padrão atual
  calcaTamanho: TamanhoCalca | null
  camisaTotal: number // soma de camisa_quantidade no ano letivo
  calcaTotal: number  // soma de calca_quantidade no ano letivo
}
```

### 7.3 `EntradaEntregaUniforme` (validação/normalização)

```ts
export type EntradaEntregaUniforme = {
  camisaTamanho: string | null
  camisaQuantidade: number
  calcaTamanho: string | null
  calcaQuantidade: number
}
```

Validações em `src/lib/uniformes.ts` (`validarEntregaUniforme`):

1. `camisaQuantidade` e `calcaQuantidade` devem ser inteiros finitos `>= 0` (número inteiro; rejeita `NaN`, fração, negativo, texto vazio não convertido).
2. Pelo menos um dos grupos deve ter quantidade `> 0`; senão erro `"Informe ao menos uma peça em Camisa ou Calça."`.
3. Se `camisaQuantidade > 0`, `camisaTamanho` deve ser um dos valores de `TAMANHOS_CAMISA`; senão `"Selecione o tamanho de Camisa."` (ou `"Tamanho de Camisa inválido."` se valor fora da lista).
4. Se `calcaQuantidade > 0`, `calcaTamanho` deve ser um dos valores de `TAMANHOS_CALCA`; senão `"Selecione o tamanho de Calça."` (ou `"Tamanho de Calça inválido."`).
5. Tamanho informado para grupo com quantidade 0, se presente, também deve pertencer à lista oficial (para sincronizar o padrão) — valor inválido é rejeitado.
6. `normalizarEntregaUniforme`: retorna os campos de quantidade e zera `camisaTamanho` quando `camisaQuantidade === 0` e `calcaTamanho` quando `calcaQuantidade === 0`.

### 7.4 Invariantes

- Para todo `(aluno_id, ano_letivo_id)`:
  - `camisaTotal = Σ camisa_quantidade` dos registros daquele aluno/ano/escola;
  - `calcaTotal = Σ calca_quantidade` dos registros daquele aluno/ano/escola;
  - todo registro tem `camisa_quantidade > 0` ou `calca_quantidade > 0`;
  - total nunca diminui por novo registro e é recalculado por soma após edição/exclusão.
- `camisaTotal`/`calcaTotal` são independentes do tamanho usado; uma entrega com tamanho M e outra com G somam as peças de ambas.
- Tamanho padrão (`people.uniforme_*`) é independente do ano letivo e do histórico; é o valor atual do aluno.
- Alterar o ano letivo no filtro nunca altera dados; apenas muda o recorte de leitura.

## 8. Queries de referência (implementação)

- **Anos letivos**: `academico_anos_letivos` por `school_id`, ordenado por `descricao DESC` (status `'ativo'` pré-selecionado na UI).
- **Turmas**: `turmas` com `school_id`, `ano_letivo_id`, `ativo = true`, ordenado por `nome`.
- **Alunos da turma**: `academico_matriculas` com `turma_id`, `ano_letivo_id` (todas as situações), dedupe por `aluno_id` (Ativo > maior `data_matricula`); `people` por `id IN` em lotes de 500 (`id, nome_completo, cpf, uniforme_camisa, uniforme_calca`); ordenar por `nome_completo` (pt-BR).
- **Totais**: `academico_uniformes_entregas` por `school_id`, `ano_letivo_id`, `aluno_id IN` (paginado em blocos de 1.000 com `.range()`, ordenado por `id` para leitura estável); agregar em memória `camisaTotal`/`calcaTotal`.
- **Histórico**: `academico_uniformes_entregas` por `school_id`, `ano_letivo_id`, `aluno_id`, ordenado por `created_at DESC, id DESC`; nomes de `registrado_por` em `people` (lote por ids distintos).
- **Registro**: insert com `registrado_por = pessoaId`, `created_at` default `NOW()`; retorno com join/nome do profissional.
- **Edição**: select do registro por `id` e `school_id`; update apenas de quantidades/tamanhos; `updated_at` via trigger; retorno com nome do profissional.
- **Exclusão**: select anterior por `id` e `school_id`; delete por `id`; auditoria com snapshot anterior.

## 9. Snapshots de auditoria

- **Entrega (criar/editar/excluir)**:

```ts
{
  aluno_id,
  aluno_nome,
  ano_letivo_id,
  camisa_tamanho,
  camisa_quantidade,
  calca_tamanho,
  calca_quantidade,
  registrado_por,
  created_at,
}
```

  Em `editar`, o framework calcula `alteracoes` entre `dados_anteriores` e `dados_novos`; `aluno_id`, `ano_letivo_id`, `registrado_por` e `created_at` permanecem iguais. `modulo = 'Uniformes'`, `entidade = 'academico_uniformes_entregas'`, `entidade_id = id`, `registro_nome = aluno_nome`.

- **Tamanho padrão** (alteração automática na tela de entrega): `modulo = 'Uniformes'`, `entidade = 'people'`, `entidade_id = alunoId`, `registro_nome = aluno.nome_completo`, `acao = 'editar'`, `dados_anteriores = { uniforme_camisa, uniforme_calca }` (valores anteriores), `dados_novos = { uniforme_camisa, uniforme_calca }` (valores novos). Só registra se houve mudança efetiva.

- **Alteração na aba Uniformes**: `updatePerson` registra `modulo = 'Usuários'`, `entidade = 'people'`, `acao = 'editar'`, com o diff completo do cadastro; `uniforme_camisa`/`uniforme_calca` aparecem em `alteracoes` apenas quando mudam.

## 10. Permissões e escopo

| Operação | Permissão exigida | Escopo |
|----------|-------------------|--------|
| Listar anos/turmas/alunos/histórico | `visualizar` | `school_id` do operador (ou unidade escolhida pelo superadmin) |
| Registrar entrega | `criar` | escola + ano + turma + aluno validados |
| Atualizar tamanho padrão pela entrega | `criar` **ou** `editar` | aluno da escola |
| Editar entrega | `editar` | entrega da escola |
| Excluir entrega | `excluir` | entrega da escola |
| Aba Uniformes no cadastro | Permissão do formulário de usuário (salvamento existente) | escola do aluno |

Toda action recebe `pessoaId`; vazio/ausente → `Acesso negado: permissão insuficiente`. `validarEscolaDaPessoa(pessoaId, schoolId)` impede escola diferente da do operador (superadmin livre). Consultas não geram auditoria.
