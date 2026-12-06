# Implementation Plan: Matrículas em AEE e Atividades Complementares

**Branch**: `044-matriculas-aee-complementares` | **Date**: 2026-10-24 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/044-matriculas-aee-complementares/spec.md`

## Summary

Permitir matrícula em turmas de AEE e Atividade Complementar sem Etapa de Ensino, mantendo a etapa obrigatória para turmas Curriculares e Curriculares com Atividade Complementar. O mesmo aluno passa a ter vínculos simultâneos no ano (1 curricular, 1 AEE e 2 complementares no cenário de referência), bloqueando apenas duplicidade da mesma turma e conflito real de turno + dias de funcionamento. Cada vínculo de AEE/complementar ganha um plano de cobrança próprio no cadastro da matrícula, independente da configuração de faturamento da escola, com preservação integral de parcelas pagas. Documentos oficiais e Portal passam a resolver uma matrícula de referência por aluno/ano, priorizando a curricular ativa.

A implementação reutiliza `faturamento_planos`/`faturamento_mensalidades` (sem novas tabelas de plano), adiciona uma migration para relaxar `academico_matriculas.etapa_ensino_id`, extrai regras de tipo/turno/dias para módulo neutro, cria uma action composta de matrícula + plano e centraliza a resolução de matrícula de referência para documentos/Portal.

## Technical Context

**Language/Version**: TypeScript 5 + Next.js App Router (padrão do repo)

**Primary Dependencies**: shadcn/ui, react-hook-form + zod v4, Sonner, lucide-react; Supabase JS via `getSupabaseAdmin()`; sem novas dependências npm

**Storage**: Supabase Postgres; migration `supabase-migrations/patch_matriculas_aee_complementares.sql` aplicada via SQL Editor

**Testing**: Validação manual pelo [quickstart.md](quickstart.md) + `npx tsc --noEmit` + `npx next build` + eslint (sem suite automatizada existente)

**Target Platform**: Web responsivo (cadastro e card utilizáveis em 360 px; toques ≥ 36 px — PE-6xx)

**Project Type**: Web application (Next.js, actions / components / pages)

**Performance Goals**: validação de conflito consulta apenas vínculos ativos do aluno/ano ( índice composto ); resolução de referência em lote para busca de documentos evita N+1; card carrega responsáveis uma vez por aluno/matrícula

**Constraints**: `'use server'` exporta apenas funções async (helpers puros em módulos neutros); sem hex hardcoded; multi-tenant (`schoolId` em toda consulta); sem novo recurso de permissão; sem tabela nova de plano; sem transação distribuída entre actions

**Scale/Scope**: centenas de matrículas por escola/ano; 1 migration; ~1 action composta + 2 actions de leitura; ~6 actions existentes ajustadas; 3 componentes de UI; 7 consumidores de referência

## Constitution & Product Experience Check

### Constitution

- **I Server Actions First**: leituras/escritas em `src/lib/actions/matriculas.ts`, `matriculas-plano.ts`, `matricula-referencia.ts` e `faturamento.ts`; regras puras em `src/lib/matriculas-regras.ts`. ✅
- **II Security First**: ações de matrícula validam `gestao-academica.matriculas`; ações de plano validam `faturamento.cobrancas`; `schoolId` sempre derivado/validado; o card só é exibido com permissão de visualização de faturamento. ✅
- **III Multi-Tenant**: conflito, plano e referência filtram `school_id`/ano; superadmin mantém o seletor de escola existente. ✅
- **IV/V/VI/XI Design**: `PageContainer`, `FormCard`, `ClickablePill`, `Button`, `Input`, `Select`, `ConfirmDialog`, `StatusBadge`; tokens Tailwind; sem componente visual novo fora de composições locais. ✅
- **VII Migrations**: uma migration idempotente para `etapa_ensino_id` nullable, índice de conflito e check `> 0` do plano; sem seed de permissão. ✅
- **VIII Auditability**: matrícula via `registrarAuditoria`; plano via `registrarAuditoria` (criar/editar/excluir); remoção por cascata de matrícula auditada no registro da matrícula. ✅
- **IX Feature-Based**: regras em `src/lib`, UI em `src/components/matriculas`, página existente em `src/app/(app)/gestao-academica/matriculas/cadastro`. ✅
- **X No New Patterns**: reaproveita o padrão de action composta de `rematricularLote` (`matriculas.ts` chama `createMatricula`), o plano individual da spec 043 e o resolvedor de método já usado em Boletim/Portal. ✅

### Product Experience

- **PE-101/102/103**: o cadastro continua com o objetivo único de vincular aluno e turma; “Salvar” permanece a ação principal e “Salvar e continuar” é secundária. ✅
- **PE-201/204**: o resumo de vínculos ativos separa “Escolarização regular” de “Atendimento complementar”; a etapa “Não Aplicável” deixa explícito o que não compõe escolarização. ✅
- **PE-205**: o card “Plano de Cobrança” usa a pill Sim/Não e só revela os campos com Sim. ✅
- **PE-301/302/304**: o plano individual é configurado no cadastro; o acompanhamento continua no módulo Faturamento existente. ✅
- **PE-401**: remoção de plano e exclusão de vínculo com parcelas pagas usam `ConfirmDialog` e bloqueio explicativo. ✅
- **PE-402**: a mensagem de conflito informa turma, turno, dias e próximo passo. ✅
- **PE-403/404**: o salvamento confirma vínculo e plano; falhas de plano são comunicadas sem perder a matrícula já salva. ✅
- **PE-601/602/603**: grids `grid-cols-1 sm:grid-cols-2`, campos e ações preservados em 360 px; botões com altura mínima. ✅
- **PE-901/905**: bloqueio usa ícone + texto, não apenas cor. ✅

GATE: sem violações — nenhuma exceção a justificar.

## Project Structure

### Documentation (this feature)

```text
specs/044-matriculas-aee-complementares/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── matriculas-actions.md
└── tasks.md              # /speckit.tasks (não criado aqui)
```

### Source Code (repository root)

```text
supabase-migrations/
└── patch_matriculas_aee_complementares.sql   # etapa nullable + índice + check > 0

src/
├── lib/
│   ├── matriculas-regras.ts                  # NOVO — tipos, etapa, plano, turnos/dias
│   ├── actions/
│   │   ├── matriculas.ts                     # etapa nullable, conflito, vínculos ativos
│   │   ├── matriculas-plano.ts               # NOVO — salvar matrícula + plano
│   │   ├── matricula-referencia.ts           # NOVO — referência por aluno/ano
│   │   ├── faturamento.ts                    # plano por matrícula, exclusão, edição
│   │   ├── documentos.ts                     # referência + etapa "Não Aplicável"
│   │   ├── boletim.ts                        # referência curricular
│   │   ├── historico-escolar.ts              # representante curricular por ano
│   │   └── portal.ts                         # referência curricular + escola
├── components/
│   ├── matriculas/
│   │   ├── plano-cobranca-card.tsx           # NOVO — pill + campos + resumo
│   │   └── resumo-vinculos-aluno.tsx          # NOVO — regular × complementar
│   ├── documentos/
│   │   ├── declaracao-matricula.tsx          # "Não Aplicável"
│   │   ├── ficha-individual-aluno.tsx        # "Não Aplicável"
│   │   ├── boletim-escolar.tsx               # "Não Aplicável"
│   │   └── historico-escolar.tsx             # "Não Aplicável"
│   └── portal/trocar-aluno-modal.tsx          # "Não Aplicável" quando sem etapa
└── app/(app)/gestao-academica/matriculas/
    ├── cadastro/content.tsx                  # etapa condicional, card, continuar
    └── page.tsx                              # "Não Aplicável" na listagem
```

**Structure Decision**: mantém a arquitetura feature-based existente. A única action composta nova (`matriculas-plano.ts`) evita acoplar o fluxo de matrícula ao módulo Faturamento e permite validar tudo antes de gravar. A resolução de referência vira um módulo de leitura dedicado para não duplicar a regra em Documentos, Boletim, Histórico e Portal.

## Phase 0 — Research (resumo)

Consolidado em [research.md](research.md). Decisões verificadas contra o código:

- `classificarTurma` atual usa rótulos (`matriculas.ts:167-174`); a classificação nova usa os códigos INEP canônicos (`tipo-turma-codigos.ts:6-20`) com fallback para rótulos legados.
- `validarRegraGeralMatricula` já valida duplicidade e turno+dias (`matriculas.ts:205-262`), mas `turnosConflitam` retorna `false` para turno vazio (`:194-198`); turma legada sem turno precisa de erro explícito.
- `getTurmasAtivas` não seleciona `dias_funcionamento` (`matriculas.ts:628-641`); o cliente não consegue antecipar o conflito.
- `content.tsx:576` exige etapa incondicionalmente; `:363-399` sempre carrega etapas ao trocar turma; `:1097` não tem “Salvar e continuar”.
- `academico_matriculas.etapa_ensino_id` é `NOT NULL` (`academico_matriculas.sql:12`); `patch_turmas_atividades_complementares.sql:17` já relaxou apenas `turmas`.
- `faturamento_planos` já é 1:1 por matrícula (`faturamento.sql:31-49`), com `config_origem_id NULL` para exceção; não há tabela nova necessária.
- `faturamento_planos.valor_mensalidade` aceita zero (`faturamento.sql:37`) e `validarPlanoInput` usa `>= 0` (`faturamento.ts:1009-1015`); ambos precisam de `> 0`.
- `atualizarPlano` apaga todas as pendentes e reinsere (`faturamento.ts:1142-1171`), podendo renumerar pagas (`:1172-1181`); a edição nova preserva pagas sem tocar em nenhum campo.
- `tratarSaidaMatricula` já cancela futuras pendentes por vencimento (`faturamento.ts:1194-1245`); será mantido.
- `criarPlanoIndividual` é genérico e atende exceções curriculares do módulo Faturamento; a restrição “somente AEE/complementar” fica na action composta/card, não na action genérica.
- A geração em massa (`faturamento.ts:222-250`) inclui AEE/complementar e usa `etapa_ensino_id` nulo, podendo casar com configuração geral; deve excluir esses tipos.
- `getPeriodosBoletim` (`boletim.ts:277-286`), `getDadosDeclaracao/Ficha` (`documentos.ts:268-281`, `:386-399`) e `validarVinculoPortal` (`portal.ts:98-105`) escolhem a matrícula mais recente sem priorizar curricular; com múltiplos vínculos isso quebra.
- `getSessaoPortal` (`portal.ts:140-157`) também escolhe a mais recente e pode negar um aluno com vínculo ativo na escola se o último vínculo for inativo.
- `getDadosHistoricoEscolar` (`historico-escolar.ts:175-183`) escolhe representante por turma fechada/ativo/data; precisa priorizar curricular por ano.
- O Censo já exporta um R60 por vínculo ativo e deriva a etapa de `turma.etapa_codigo` (`censo.ts:61-67`, `:991-997`), então AEE/complementar saem com etapa vazia sem nova regra; `validarVinculosAluno` conta apenas vínculos com etapa (`censo-regras.ts:4415-4418`).

## Phase 1 — Design

### 1. Regras de domínio neutras (`src/lib/matriculas-regras.ts`)

Criar módulo puro, sem `'use server'`, com:

- `CategoriaTurma = 'curricular' | 'aee' | 'complementar' | 'outra'`
- `classificarTurma(tiposTurma)` — mapeia **todos** os rótulos via `TIPO_TURMA_ROTULO_PARA_CODIGO` (não só o primeiro); precedência curricular (`6`/`9`) > AEE (`5`) > complementar (`4`); fallback por substring legado (`curricular`, `aee`, `complementar`) e `outra`.
- `exigeEtapa(tiposTurma)` — `false` apenas para AEE/complementar (`4`/`5`); `true` para curricular (`6`/`9`) e para tipo desconhecido (`outra`), por segurança legada.
- `permitePlanoIndividual(tiposTurma)` — `true` para códigos `4`/`5`.
- `ehCurricular(tiposTurma)` — `true` para `6`/`9`.
- `nomesTurnos`, `listaDias`, `turnosConflitam`, `diasSobrepostos`, `descreverConflito` — mover a lógica existente, mantendo `Integral` como conflito universal nos dias comuns.
- `validarPlanoMatricula(input)` — valor `> 0`, dia 1–31, meses 1–12, final ≥ inicial, período dentro do ano letivo (competências no ano de `data_inicio`), responsável obrigatório quando exigido.

`turnosConflitam` continua retornando `false` para lista vazia; a checagem de turma sem turno é separada e explícita no servidor.

### 2. Migration

`patch_matriculas_aee_complementares.sql`:

1. `ALTER TABLE academico_matriculas ALTER COLUMN etapa_ensino_id DROP NOT NULL;`
2. `CREATE INDEX IF NOT EXISTS idx_matriculas_aluno_ano_ativa ON academico_matriculas (aluno_id, ano_letivo_id, situacao) WHERE ativo = true;`
3. Ajustar `faturamento_planos` para `valor_mensalidade > 0` (localizar o check existente por `pg_get_constraintdef` e recriar com `NOT VALID`), preservando linhas legadas com zero.
4. Comentários em `etapa_ensino_id` e no índice.

Sem novas tabelas, colunas, seeds ou recursos de permissão.

### 3. Matrícula (server + client)

**Server (`matriculas.ts`)**

- `Matricula.etapa_ensino_id: string | null`; `Matricula.turma` ganha `tipos_turma`, `dias_funcionamento`.
- `getMatricula` passa a selecionar `tipos_turma` + `dias_funcionamento`; `getTurmasAtivas` passa a selecionar `dias_funcionamento` (já traz `tipos_turma`).
- `createMatricula`/`updateMatricula`:
  - derivam a turma efetiva;
  - se `exigeEtapa(tipos_turma)`, exigem etapa; senão forçam `etapa_ensino_id = null` e `subetapa_id = null`;
  - removem o bloqueio incondicional de etapa.
- `validarRegraGeralMatricula`:
  - usa `classificarTurma`/`ehCurricular` (códigos `6`/`9`);
  - bloqueia segunda curricular;
  - bloqueia mesma turma (já coberto pelo índice);
  - antes de comparar, se a nova turma ou a existente não tiver turno, lança erro orientando corrigir a turma;
  - mensagem de conflito com turma, turno, dias e próximo passo.
- Nova leitura `getVinculosAtivosAluno(alunoId, anoLetivoId, ignoreMatriculaId?)` para o resumo e a checagem antecipada no cliente.
- `deleteMatricula`:
  - busca plano da matrícula e parcelas `pago`;
  - se houver paga, bloqueia com motivo e próximo passo;
  - se não houver, exclui a matrícula (plano/mensalidades caem por cascade) e audita a exclusão com o plano em `dados_anteriores`.

**Client (`cadastro/content.tsx`)**

- `exigeEtapa` derivado da turma selecionada.
- `handleTurmaChange`: se não exige, limpa etapa/subetapa e não busca etapas; se exige, mantém o fluxo atual.
- Etapa/Subetapa: `disabled` quando não aplicável; placeholder “Não Aplicável”; asterisco só quando exigida.
- `handleSave`: valida etapa apenas quando exigida; envia `etapa_ensino_id: null` quando não aplicável.
- Carregar vínculos ativos ao selecionar aluno/ano; `ResumoVínculosAluno` mostra regular × complementar e `role="alert"` para conflito.
- Bloquear salvamento no cliente quando o conflito conhecido existir; servidor continua sendo a barreira final.
- Rodapé: “Salvar” (primário) + “Salvar e continuar” (outline, só em criação). “Salvar e continuar” reseta formulário e card após sucesso, sem navegar.
- Em telas pequenas: card e campos em uma coluna; ações com altura mínima.

### 4. Plano de cobrança por matrícula

**Server (`faturamento.ts`)**

- `validarPlanoInput`: valor `> 0`; validação de período dentro do ano letivo.
- `getPlanoPorMatricula`: mantém contrato; retorna `mensalidades` com situação para o card decidir sobre remoção.
- `criarPlanoIndividual`: mantém uso genérico (exceções do módulo Faturamento); `config_origem_id` continua opcional.
- Novo `excluirPlano(planoId, pessoaId)`:
  - permissão `faturamento.cobrancas` `excluir`;
  - bloqueia se houver parcela `pago`;
  - audita `excluir` com plano e mensalidades;
  - remove o plano (cascade).
- `atualizarPlano` — reescrever a edição:
  - nunca atualiza linhas `pago` (nem `numero_parcela`, `valor`, `vencimento`);
  - `isento` e `cancelado` são preservados;
  - para cada `pendente` dentro do novo período — inclui “vencida” derivada — atualiza valor/vencimento;
  - para cada `pendente` fora do novo período — inclui “vencida” — marca `cancelado` (não apaga);
  - para competência desejada sem linha: insere `pendente` (não reativa `cancelado` existente);
  - `numero_parcela` de novas linhas = maior existente + 1, para não tocar nas pagas;
  - atualiza no plano `valor_mensalidade`, `dia_vencimento`, `responsavel_id`, `mes_inicial`, `mes_final`, `qtd_mensalidades`; `config_origem_id = null` quando o financeiro mudou; auditoria antes/depois.
- `tratarSaidaMatricula`: mantém a regra; continua cancelando futuras pendentes e encerrando o plano.
- Geração em massa:
  - `carregarMatriculasElegiveis` passa a trazer `turma:tipos_turma`;
  - exclui vínculos de AEE/complementar (códigos `4`/`5`) do cálculo; eles só entram por plano individual;
  - curriculares (incluindo tipo `9`) seguem a configuração da escola.
- Nova leitura `getResponsaveisDoAluno(alunoId)`; `getResponsaveisDaMatricula` delega para ela.

**Action composta (`matriculas-plano.ts`)**

```ts
salvarMatriculaComPlano({
  modo: 'criar' | 'editar',
  matriculaId?: string,
  matricula: Parameters<typeof createMatricula>[0] | Parameters<typeof updateMatricula>[1],
  plano?: { configurar: boolean, valor_mensalidade: number, dia_vencimento: number,
            responsavel_id: string, mes_inicial: number, mes_final: number }
}, pessoaId?)
```

- Valida `gestao-academica.matriculas` (criar/editar) e, se `plano` presente, `faturamento.cobrancas` (criar/editar/excluir conforme operação).
- Pré-valida todos os campos do plano e a elegibilidade do tipo **antes** de gravar a matrícula.
- Cria/atualiza a matrícula e então cria/atualiza/remove o plano.
- Em falha de criação do plano: compensa excluindo a matrícula recém-criada (não há dependências ainda) e relança erro amigável.
- Em falha de atualização do plano: a matrícula permanece salva; retorna erro “Matrícula atualizada, mas o plano não pôde ser salvo; corrija no card e salve novamente”.
- `plano` ausente = não mexer em plano existente (para usuário sem permissão de faturamento).
- `plano.configurar=false` em edição = remover plano existente, com guarda de parcelas pagas.
- Mudança de turma de AEE/complementar para curricular: o plano existente é preservado como exceção e gerenciado no Faturamento/`PlanoDialog`; o card não aparece. Remoção explícita continua exigindo confirmação e guarda de paga.

**UI (`plano-cobranca-card.tsx`)**

- Renderizado após “Dados da Matrícula” quando `permitePlanoIndividual(tipos_turma)`; sempre exige `faturamento.cobrancas` `visualizar`.
- Pill “Configurar faturamento para esta matrícula” (`ClickablePill`).
- Com Sim: Valor, Vencimento, Responsável, Mês inicial, Mês final — todos obrigatórios; erros por campo com `aria-invalid` + `role="alert"`.
- Com Não: limpa, oculta e não cria plano.
- Com plano existente: pré-preenche Sim; mudar para Não marca remoção e exige `ConfirmDialog`; se houver parcela paga, a opção fica bloqueada com explicação.
- Exibe resumo do plano e parcelas (competência, vencimento, valor, situação) para conferência.
- Defaults: mês inicial = mês da matrícula; mês final = mês de término do ano letivo (limitado a 12); responsável = principal, quando houver.
- `readOnly` para quem só visualiza; sem permissão de visualização, o card não aparece.

### 5. Matrícula de referência (Documentos/Portal)

**Novo módulo `matricula-referencia.ts`**

- `buscarMatriculaReferencia({ alunoId, anoLetivoId?, schoolId?, apenasAtivas? })`
- `buscarMatriculasReferencia(alunoIds, anoLetivoId, schoolId)` — versão em lote para a busca de documentos.
- Seleciona todas as candidatas (não `.limit(1)`), com `turma.tipos_turma`, `turma.ativo`, `etapa.etapa_nome`.
- Ordena:
  1. curricular (`6`/`9`) antes de AEE/complementar;
  2. ativa (`ativo && situacao='Ativo'`) antes de inativa;
  3. `data_matricula` mais recente;
  4. `created_at` mais recente.
- Em Documentos/Boletim, exige vínculo ativo; em Histórico, usa o mesmo comparador por ano, aceitando inativas/fechadas.
- Retorna `etapa_nome: null` para vínculo sem etapa; a UI/PDF traduz para “Não Aplicável”.

**Consumidores**

- `documentos.ts`: `buscarAlunosPorAnoLetivo` deduplica pelo resolvedor; `getDadosDeclaracaoMatricula` e `getDadosFichaIndividual` usam a referência.
- `boletim.ts`: `getPeriodosBoletim` e `getDadosBoletim` usam a referência; se a curricular não tiver avaliação numérica, o bloqueio existente permanece (sem trocar para AEE).
- `historico-escolar.ts`: representante de cada ano prioriza curricular, depois mantém fechada/ativo/data.
- `portal.ts`: `validarVinculoPortal` e `buscarMatriculaVigente` usam a referência ativa, filtrada pela escola do slug; aluno só de AEE/complementar é aceito com etapa nula.
- PDFs e listagens: `etapa_nome || 'Não Aplicável'` em Declaração, Ficha, Boletim, Histórico, listagem de matrículas, card de histórico do Painel e modal de troca de aluno do Portal.

### 6. Censo (verificação, sem regra paralela)

- `buildRegistro60` continua emitindo um registro por vínculo ativo; AEE/complementar saem com etapa vazia porque `turma.etapa_codigo` é nulo.
- `validarVinculosAluno` passa a classificar escolarização por código de tipo (não por etapa não vazia), excluindo `4`/`5`; assim legados com etapa preenchida não contam como escolarização.
- `validarVinculosAluno` continua contando AEE/complementar (códigos `4`/`5`) para o limite de 4; AEE/complementar não entram no limite de escolarização.
- Nenhum limite novo é criado no cadastro; a exportação continua sendo a barreira dos limites do Censo.
- Ajustar somente se o teste revelar consulta que escolha etapa de matrícula nula; não alterar o layout R60.

### 7. Auditoria e permissões

- Matrícula: auditoria existente (`Alunos Matriculados`), com `etapa_ensino_id` nulo no diff.
- Plano: `Faturamento`, entidade `faturamento_planos`, ações `criar`/`editar`/`excluir`; edição registra mensalidades antes/depois.
- Sem recurso novo. A action composta só exige faturamento quando o plano é configurado/removido; matrícula sem plano continua acessível a quem só tem matrícula.

## Phase 2 — Tasks (referência para `/speckit.tasks`)

1. Migration + tipos/helpers neutros.
2. Server de matrícula: etapa nullable, conflito, vínculos ativos, delete guard.
3. Action composta matrícula + plano.
4. Faturamento: validação, edição preservando pagas, exclusão, massa excluindo AEE/complementar.
5. Referência: módulo + Documentos/Boletim/Histórico/Portal + fallback “Não Aplicável”.
6. UI: etapa condicional, resumo de vínculos, card de plano, “Salvar e continuar”, 360 px.
7. Censo: smoke de R60/limites.
8. Verificação: `tsc`, eslint, `next build`, quickstart.

## Risks & Trade-offs

| Risco / decisão | Mitigação |
|---|---|
| Sem transação entre matrícula e plano | Action composta pré-valida tudo; criação compensa com exclusão da matrícula se o plano falhar; edição mantém a matrícula e retorna erro de plano para retry no card. |
| `gerarCompetencias` é single-year | Validação rejeita competência fora do ano de `data_inicio`; ano letivo que cruza ano-calendário é limitação documentada (fora de escopo). |
| Edição de plano e parcelas pagas | Nunca atualiza linhas `pago`; cancela em vez de apagar; não reativa `cancelado`; novas linhas recebem numeração após a maior existente. |
| Plano de AEE gerado em massa pela configuração geral | `carregarMatriculasElegiveis` exclui códigos `4`/`5`; planos desses tipos só nascem no card. |
| Usuário de matrícula sem permissão de faturamento | Card oculto sem `visualizar`; plano não é enviado; matrícula salva normalmente. |
| Múltiplos vínculos e documentos | Referência centralizada e determinística; sem escolha manual; etapa nula vira “Não Aplicável”. |

## Complexity Tracking

> Sem violações do Constitution Check — tabela não aplicável.
