# Contract — Preferências de Relatório e Compatibilidade

**Feature**: `069-relatorios-ajustes-campos`  
**Arquivos**: `src/lib/actions/relatorios.ts`, `src/lib/relatorios/compatibilidade.ts`, `supabase-migrations/patch_relatorios_ajustes.sql`

## 1. Persistência (`relatorios_preferencias`)

Novo campo:

| Coluna | Tipo | Default | Nulo |
|---|---|---|---|
| `exibir_coluna_agrupamento` | `BOOLEAN` | `FALSE` | `NOT NULL` |

Mapeamento DTO:

```ts
type PreferenciaRelatorioDTO = {
  id: string
  nome: string
  entidade: string
  entidadeNome: string
  config: ConfigRelatorio // inclui exibirColunaAgrupamento: boolean
  criadoPorNome: string | null
  atualizadoPorNome: string | null
  createdAt: string
  updatedAt: string
}
```

- `SELECT_PREFERENCIA` inclui `exibir_coluna_agrupamento`.
- `salvarPreferenciaRelatorio` e `atualizarPreferenciaRelatorio` persistem `exibir_coluna_agrupamento` normalizado (`=== true`).
- Snapshots de auditoria (`PreferenciaSnapshot` / `dados_novos` / `dados_anteriores`) incluem `exibir_coluna_agrupamento` (além de filtros, colunas, ordenação, agrupamento).
- Demais fluxos (permissões `relatorios`, escopo da escola, unicidade de nome por escola, auditoria) permanecem inalterados.

## 2. Aliases de campos legados

Constante pura em `src/lib/relatorios/compatibilidade.ts`:

| Entidade | Campo antigo | Campo novo / ação |
|---|---|---|
| `alunos_matriculados` | `aluno_telefone_celular` | `aluno_telefone_secundario` |
| `alunos_matriculados` | `turma_ativa` | `turma_situacao` |
| `alunos_matriculados` | `matricula_ativa` | descartar (`null`) |
| `turmas` | `turma_ativa` | `turma_situacao` |
| `turmas` | `turma_fechada` | `turma_situacao` |
| `profissionais` | `pessoa_telefone_celular` | `pessoa_telefone_secundario` |
| `profissionais` | `pessoa_telefone_fixo` | descartar (`null`) |

## 3. `sanitizarConfigRelatorio(entidadeId, config)`

**Entrada**: `entidadeId` e `config` possivelmente legado (campos desconhecidos/removidos, sem `exibirColunaAgrupamento`).

**Regras**:

1. **Entidade**: se `entidadeId` não existir no catálogo, retornar configuração com `entidade: entidadeId || ''`, `filtros: []`, `colunas: []`, `ordenacao: null`, `agrupamento: null`, `exibirColunaAgrupamento: false`.
2. **Mapeamento de campo** (`mapearCampo`):
   - alias existente e string → id novo;
   - alias `null` → descartado;
   - sem alias → próprio id;
   - após mapear, se id não existir nos campos do catálogo → descartado.
3. **Filtros**: manter apenas filtros cujo campo mapeado existe no catálogo; atualizar `campo` para o id mapeado; preservar `operador`, `valor`, `valorAte`.
4. **Colunas**: mapear cada id, remover nulos/inexistentes, remover duplicatas preservando a primeira ocorrência na ordem original.
5. **Ordenação**: mapear `campo`; resultar `null` quando: não havia ordenação, campo mapeado for descartado/inexistente, campo não estiver nas colunas resultantes ou `campo.ordenar !== true`; caso contrário manter `{ campo, direcao }`.
6. **Agrupamento**: mapear; resultar `null` quando campo descartado/inexistente ou `campo.agrupar !== true`; caso contrário manter id mapeado (não precisa estar em colunas).
7. **Exibir coluna do agrupamento**: `config.exibirColunaAgrupamento === true` (preferências antigas → `false`).
8. Retornar `ConfigRelatorio` normalizado e válido para uso em `validarConfigRelatorio`/`validarConfigParaPreferencia` (exceto filtros incompletos, que continuam sujeitos às regras existentes).

**Ponto de aplicação**:

- `configDaPreferencia(row)` (leitura de preferências em `listarPreferenciasRelatorio`, `buscarPreferenciaPorId` etc.) aplica `sanitizarConfigRelatorio(row.entidade, configBruta)`.
- `validarConfigParaExecucao`/`validarConfigParaPreferencia` normalizam `exibirColunaAgrupamento` e usam o config já sanitizado/servido pelo cliente (cliente envia config atual; validação server-side continua autoritativa).
- `salvarPreferenciaRelatorio`/`atualizarPreferenciaRelatorio` gravam o config validado já com `exibirColunaAgrupamento`.

## 4. Cenários de compatibilidade garantidos

| Cenário | Resultado esperado |
|---|---|
| Preferência antiga com coluna `aluno_telefone_celular` | Passa a usar `aluno_telefone_secundario`; preview/PDF exibem Telefone Secundário |
| Preferência antiga com `matricula_ativa` nas colunas | Coluna descartada; demais preservadas; sem erro |
| Preferência antiga com `turma_ativa` ou `turma_fechada` (Turmas) | Vira `turma_situacao` (deduplicado se ambos existirem) |
| Preferência antiga com `pessoa_telefone_celular` (Profissionais) | Vira `pessoa_telefone_secundario` |
| Preferência antiga com `pessoa_telefone_fixo` (Profissionais) | Descartado; sem erro |
| Preferência antiga com ordenação/agrupamento em campo removido | Ordenação/agrupamento voltam a `null` |
| Preferência antiga sem coluna `exibir_coluna_agrupamento` | Assume `false` (coluna do grupo oculta no detalhe) |
| Preferência antiga com filtro em campo removido | Filtro descartado; demais filtros preservados |
| Atualizar preferência legada após abrir em modo Editar | Salvamento ocorre com config sanitizado; auditoria registra snapshot novo com o flag |

## 5. Invariantes de segurança e auditoria

- Toda operação continua validando permissão `relatorios` e vínculo/escola via `validarAcessoRelatorio` e `validarEntidadeParaAtor`.
- Entidade `mensalidades` continua exigindo recursos de faturamento.
- Auditoria de preferências (módulo `Documentos — Relatórios`, entidade `relatorios_preferencias`) permanece em criar/editar/excluir com snapshots completos (agora incluindo `exibir_coluna_agrupamento`).
