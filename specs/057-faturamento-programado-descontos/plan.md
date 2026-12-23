# Implementation Plan: Faturamento Programado por Mês, Antecipação Manual e Descontos

**Branch**: `057-faturamento-programado-descontos` | **Date**: 2026-12-23 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/057-faturamento-programado-descontos/spec.md`

## Summary

Evoluir o faturamento automático (spec 056) e a integração Asaas (spec 055) em três frentes integradas, reutilizando o outbox, o webhook e o motor de faturamento existentes:

1. **Envio por mês** — trocar a janela de elegibilidade de "vencidas + mês corrente" para **15 dias antes do vencimento**; mensalidades futuras ficam no SGE e no Portal com estado derivado **"Programada"** (com data de disponibilidade) e sem ação de pagamento; vencidas antigas entram em fila automática priorizada em lotes controlados; remover o complemento "(vencimento original: ...)" da descrição das faturas.
2. **Antecipação manual** — na tela de Cobranças, a secretaria (com permissão própria) antecipa uma mensalidade ou um bloco "Programada" mediante diálogo de confirmação, individualmente ou como **fatura única consolidada** no valor final.
3. **Desconto manual** — por mensalidade ou bloco, `%` ou `R$`, motivo obrigatório, com valor original/desconto/final, atualização das cobranças externas pendentes, remoção auditada e opção de cobrança consolidada; pagamento da consolidada marca todos os meses como pagos via webhook; auditoria e permissão `faturamento.descontos`.

## Technical Context

**Language/Version**: TypeScript 5, React 19.2, Next.js 16.2.4 (App Router, Server Actions, Route Handlers existentes), Node.js runtime, PostgreSQL (Supabase).

**Primary Dependencies**: `@supabase/supabase-js` 2.105.3 (`getSupabaseAdmin()`), shadcn/ui + Radix, Tailwind CSS v4, `zod` v4, `react-hook-form`, `sonner`, `lucide-react`, cliente Asaas existente via `fetch` nativo (`src/lib/asaas.ts`). **Sem novas dependências npm.**

**Storage**: Supabase PostgreSQL; uma migration nova `supabase-migrations/patch_faturamento_programado_descontos.sql` (aplicar manualmente via SQL Editor):
- colunas de desconto e vínculo de cobrança antecipada em `faturamento_mensalidades`;
- nova tabela `faturamento_cobrancas_antecipadas` (grupo de meses com valor original/desconto/final, vencimento, situação e dados Asaas);
- novas colunas/constraints/índice em `faturamento_asaas_operacoes` (`cobranca_antecipada_id`, `prioridade`, `vencimento`; ações `enviar_antecipada`/`cancelar_antecipada`);
- seed do recurso `faturamento.descontos` + auto-grant aos perfis que já editam `faturamento.cobrancas`.

**Testing**: Sem suíte automatizada no projeto (convenção atual): `npx tsc --noEmit`, `npx eslint` (baseline pré-existente de `any`/`set-state-in-effect` sem novos achados), `npx next build`, smoke Node dos helpers puros (`estaNaJanelaAutomatica`, `dataDisponibilidadeEnvio`, `estaProgramada`, distribuição de desconto/arredondamento, descrição sem sufixo) e homologação manual conforme `quickstart.md`. Sem nova biblioteca de testes.

**Target Platform**: Aplicação web Next.js responsiva (desktop/mobile) na Vercel; webhook e cron existentes (`/api/webhooks/asaas`, `/api/cron/asaas`, `/api/asaas/fila`) sem novas rotas; Asaas Sandbox/Produção conforme ambiente configurado.

**Project Type**: Aplicação web full-stack única (Server Actions + Route Handlers finos já existentes).

**Performance Goals**: Cobranças/Configuração/Visão Geral continuam carregando em ≤3 s (sem chamadas ao Asaas na leitura); envio automático cobre ~300–1.000 faturas/mês dentro da janela de 15 dias via lotes (cron + disparos oportunistas), sem travar telas; 100% das operações elegíveis da janela processadas até a data de disponibilidade em operação normal; consolidação de bloco com até 12 meses responde em uma única fatura.

**Constraints**: Constituição do projeto (Server Actions primeiro, segurança server-side, multi-tenant por `school_id`, Design System/tokens, migrations, auditoria, sem novos padrões sem aprovação); `'use server'` exporta apenas funções async (helpers puros em módulos neutros); segredos Asaas/`CRON_SECRET` somente server-side; sem dados de cartão; `academico_anos_letivos.status` (string); Asaas não aceita vencimento retroativo; Asaas não é usado para calcular desconto; migrations aplicadas manualmente pelo SQL Editor; faturamento usa `faturamento_asaas_operacoes` como outbox durável com lock/claim/idempotência.

**Scale/Scope**: Multi-escola; escola-padrão 300–1.000 alunos com até 12 mensalidades/aluno/ano; janela de envio de 15 dias concentra ~300–1.000 cobranças/mês; Cobranças pagina 10 itens por tela; portal consulta poucos planos/mensalidades por aluno; sem parcelamento/carnê, sem regras automáticas de desconto, sem antecipação pelo responsável.

## Constitution & Product Experience Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

### Constitution

- **I. Server Actions First** — Toda lógica de negócio nova fica em Server Actions (`src/lib/actions/faturamento-descontos.ts` para desconto/antecipação; ajustes em `faturamento.ts`, `faturamento-asaas.ts`, `portal-financeiro.ts`, `matriculas-plano.ts`) apoiada em módulos neutros (`src/lib/faturamento-calculo.ts`, `src/lib/asaas-fila.ts`, `src/lib/asaas-integracao.ts`, novo `src/lib/faturamento-descontos-calculo.ts`). Nenhuma Route Handler nova: reutiliza `/api/asaas/fila`, `/api/cron/asaas` e `/api/webhooks/asaas` apenas como gatilhos/transporte fino para os mesmos módulos server-only.
- **II. Security First** — Novas ações validam permissão estrita (`faturamento.descontos` para desconto/remover/antecipar; `faturamento.cobrancas` `visualizar` para leitura) e escopo de escola no servidor; nunca confiam em permissões do frontend; erros do provedor sanitizados; portal revalida vínculo/módulo/aluno/escola e não permite antecipar/descontar.
- **III. Multi-Tenant by Design** — Toda tabela/consulta/operação carrega `school_id`; consolidação, desconto e fila filtram escola/plano/aluno; nenhuma consulta global sem escopo (exceto cron/superadmin já previstos).
- **IV. Design Tokens over Hardcoded Styles** — Novos badges/estados/diálogos usam apenas tokens (`bg-card`, `text-muted-foreground`, `border-border`, `bg-primary/10`, etc.) e componentes oficiais.
- **V. Dark Mode Compatibility** — Badges/estados com variantes semânticas e texto; nenhum hex/cor fixa.
- **VI. shadcn/ui as UI Standard** — Diálogo de desconto/antecipação com `Dialog`, `Button`, `Input`, `Select`, `Textarea`, `Checkbox`, `Table`, `StatusBadge`/`StatusBadge`, `Tooltip`, `ConfirmDialog`; sem componentes nativos estilizados.
- **VII. Database Through Migrations** — Uma migration nova em `supabase-migrations/`; convenções `nome_completo`/`status`; nenhuma alteração manual de schema.
- **VIII. Auditability First** — Desconto (aplicar/remover), antecipação, criação/cancelamento de cobrança consolidada, envio/cancelamento no provedor, pagamento por webhook e baixa manual auditados em `Faturamento` com usuário, escola, data/hora, aluno/plano, competências, valores e motivo.
- **IX. Feature-Based Architecture** — Novo módulo neutro `src/lib/faturamento-descontos-calculo.ts`; novas actions em `src/lib/actions/faturamento-descontos.ts`; novos componentes em `src/components/faturamento/`; alterações em `src/components/portal/`; nenhuma estrutura paralela.
- **X. No New Patterns Without Approval** — Nenhuma biblioteca/estado/UI novos; reutiliza outbox existente (estendido com nova ação/documento), padrão de permissão por recurso em `perfis_permissoes` (spec 056/043) e estado derivado de sincronização. Extensão do outbox para cobrança consolidada é justificada em Complexity Tracking.
- **XI. Design System First** — Reutiliza `PageContainer`/`PageSection`/`FilterBar`/`Table`/`Dialog`/`StatusBadge`/`ConfirmDialog`/`EmptyState` e padrões de listagem existentes; novos badges reaproveitam `SincronizacaoAsaasBadge`/`StatusBadge`.

### Product Experience

Todos os princípios PE de `spec.md` foram revisados e traduzidos em decisões:
- **PE-101/102/103**: Cobranças mantém objetivo de localizar/operar mensalidades; o diálogo de desconto/antecipação tem fluxo único; ações novas ficam secundárias e condicionadas à permissão; "Programada" e data de disponibilidade são evidentes.
- **PE-201/203/204/205**: Mensalidades na janela/vencidas primeiro; "Programada" e "Em cobrança antecipada" têm badge textual + ícone (nunca só cor); meses do mesmo bloco exibem o mesmo vínculo/cartão; valores original/desconto/final e motivo em resumo expansível.
- **PE-301/302/305**: Listas permanecem em layout de listagem; diálogo usa etapas simples dependentes (seleção → valores/motivo → formato → confirmação).
- **PE-401/402/403/404/405**: Consolidação, cancelamento de faturas individuais e remoção de desconto exigem confirmação; erros orientam próximo passo; feedback imediato; "Preparando fatura" sem bloquear; falha do provedor preserva grupo/desconto e permite reprocessar sem duplicar.
- **PE-501/502**: Estados vazios distintos (nenhuma mensalidade elegível para desconto × filtro sem resultado); lista vazia orienta próximo passo.
- **PE-601–604**: Tabela de Cobranças vira cartões/lista compacta em telas pequenas; diálogo utilizável sem rolagem horizontal; áreas de toque adequadas; competência/valor/vencimento/situação/ação prioritários.
- **PE-701/703/905**: Diálogo sempre identifica aluno, plano/competência e efeito da ação; linguagem simples ("Programada", "Disponível a partir de", "Cobrança antecipada", "Desconto", "Motivo").
- **PE-802/901/902**: Destaque visual de "Programada"/"Em cobrança antecipada"; rótulo + ícone; operável por teclado com foco visível.

## Project Structure

### Documentation (this feature)

```text
specs/057-faturamento-programado-descontos/
├── plan.md                 # Este arquivo
├── research.md             # Fase 0 — decisões e alternativas
├── data-model.md           # Fase 1 — entidades, migration e transições
├── quickstart.md           # Fase 1 — roteiro de validação
├── contracts/
│   ├── faturamento-programado-fila.md
│   ├── faturamento-descontos-actions.md
│   └── portal-financeiro.md
├── checklists/
│   └── requirements.md
├── spec.md
└── tasks.md                # Fase 2 (/speckit.tasks — não criado aqui)
```

### Source Code (repository root)

```text
supabase-migrations/
└── patch_faturamento_programado_descontos.sql   # descontos, cobrança antecipada, fila priorizada, recurso

src/lib/
├── faturamento-calculo.ts             # janela 15 dias,Programada, distribuição de desconto/arredondamento, descrição sem sufixo
├── faturamento-descontos-calculo.ts   # NOVO (neutro): distribuição %/R$, totais, vencimento sugerido da consolidada
├── faturamento-tipos.ts               # SincronizacaoAsaas + 'programada'; EstadoFaturaPortal + 'programada'/'cobranca_antecipada'; tipos de grupo/cobrança
├── asaas-status.ts                    # rótulo/derivação 'programada' + disponivelEm
├── asaas-integracao.ts                # remover sufixo de vencimento original; payload consolidado; obterEstados com vencimento; novas operações de grupo
├── asaas-fila.ts                      # elegibilidade por janela, prioridade/lotes, enfileirar antecipação/consolidada
├── asaas-webhook.ts                   # pagamento/cancelamento de cobrança consolidada marca/desagrupa meses
├── faturamento-automatico.ts          # geração automática continua enfileirando só a janela
├── portal-modulos.ts                  # (inalterado)
└── actions/
    ├── faturamento-descontos.ts       # NOVO: previsualizar/aplicar/remover desconto, antecipar, criar/cancelar/listar cobrança antecipada
    ├── faturamento.ts                   # listarCobrancas/getPlanoPorMatricula com desconto e grupo; baixarMensalidades/isentar/cancelar tratam grupo; atualizarPlano protege desconto/grupo; excluirPlano/tratarSaidaMatricula cancelam grupo
    ├── matriculas-plano.ts              # tentarRecalcularPlanoPadrao ignora planos com desconto/grupo
    ├── faturamento-asaas.ts             # envio manual respeita/estende regras; reprocessar grupo
    ├── portal-financeiro.ts             # novos estados/valores/desconto/grupo; prepararFaturaPortal bloqueia 'programada'
    └── people.ts                        # (inalterado; troca de responsável já enfileira/cancela)

src/app/
├── api/asaas/fila/route.ts              # (inalterado na forma; limites de processamento ajustados no módulo)
├── api/cron/asaas/route.ts              # (inalterado na forma; limite/lote ampliado para a janela mensal)
└── (app)/faturamento/cobrancas/page.tsx # (inalterado; client consome novas ações/estados)

src/components/
├── faturamento/
│   ├── cobrancas-client.tsx             # nova coluna/valor com desconto, badge Programada/data, ações Antecipar/Desconto, cartão de consolidada, diálogo
│   ├── desconto-antecipacao-dialog.tsx  # NOVO: seleção de meses, %/R$, motivo, formato mensal/única, vencimento, prévia e confirmação
│   ├── cobranca-antecipada-card.tsx     # NOVO: cartão do grupo (valor final, competências, abrir/copiar, estado)
│   ├── situacao-badge.tsx               # ícone/estado 'programada' e 'em cobrança antecipada'
│   ├── plano-dialog.tsx                 # exibe desconto/estado programada/consolidada e ações condicionadas à permissão
│   └── pendencias-sincronizacao-dialog.tsx # inclui operações de cobrança antecipada em erro
└── portal/
    └── financeiro-portal.tsx            # Programada + disponível em, desconto (original/final), cartão de cobrança antecipada, sem "Preparar" em Programada

src/components/matriculas/
└── plano-cobranca-card.tsx              # badges/valores com desconto e estado programada (compatível)

src/lib/actions/portal.ts?              # (inalterado)
```

**Structure Decision**: Mantém a arquitetura existente (Next App Router + Server Actions + Supabase admin + shadcn/ui). A feature estende o domínio de faturamento existente: um módulo neutro de cálculo de desconto, um módulo de actions específico (`faturamento-descontos.ts`), extensão do outbox `faturamento_asaas_operacoes` para operações de cobrança consolidada e do webhook existente. O Portal do Responsável reutiliza a página e os componentes atuais de Financeiro. Nenhuma rota nova é necessária.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| Novas ações no outbox (`enviar_antecipada`/`cancelar_antecipada`) + colunas `cobranca_antecipada_id`/`prioridade`/`vencimento` em `faturamento_asaas_operacoes` | A cobrança consolidada agrupa N mensalidades em 1 pagamento externo; o outbox existente garante lock, tentativa/backoff, auditoria e sobrevivência a falhas. Prioridade/vencimento permitem ordenar janela corrente antes das vencidas antigas sem carregar fila inteira em memória. | Reaproveitar `enviar` por mensalidade criaria N cobranças ou exigiria lógica de agrupamento fora do outbox; processar tudo em uma única chamada síncrona estouraria tempo/limite do Asaas e perderia progresso em falha. |
| Novo módulo neutro `faturamento-descontos-calculo.ts` | Regras de distribuição percentual/valor fixo, arredondamento da última parcela, totais e vencimento sugerido precisam ser testáveis e reutilizadas por prévia, aplicação e consolidação. | Colocar cálculo apenas no componente ou espalhar em actions duplicaria regra e divergiria entre UI e servidor. |
| Novo recurso de permissão `faturamento.descontos` | Desconto é decisão financeira sensível; a spec exige controle dedicado e auditável, independente de quem só edita Cobranças. | Reutilizar `faturamento.cobrancas` `editar` daria poder de desconto a todos que hoje só registram baixa/isentam, contrariando FR-023. |

## Fases de implementação (para `/speckit.tasks`)

### Fase 1 — Fundação: migration, cálculo puro, janela e descrição

1. Criar `supabase-migrations/patch_faturamento_programado_descontos.sql` (ver `data-model.md`): colunas de desconto/vínculo em `faturamento_mensalidades`; tabela `faturamento_cobrancas_antecipadas`; extensão de `faturamento_asaas_operacoes` (constraint de `acao`, `cobranca_antecipada_id`, `prioridade`, `vencimento`, índices/unique parciais, backfill de operações existentes); seed do recurso `faturamento.descontos` + auto-grant por `faturamento.cobrancas` `editar=true`; comentários.
2. `faturamento-calculo.ts`: constante `DIAS_ANTECEDENCIA_ENVIO=15`; `dataDisponibilidadeEnvio(vencimento)` (vencimento − 15 dias); redefinir `estaNaJanelaAutomatica(vencimento, hoje)` = `hoje >= dataDisponibilidadeEnvio`; `estaProgramada(vencimento, hoje)` = pendente e `hoje < dataDisponibilidadeEnvio`; manter `derivarSituacaoMensalidade` (situação local continua "pendente"/"vencida") e helpers de data.
3. `faturamento-descontos-calculo.ts` (novo, neutro): `distribuirDesconto({ valores, modo: 'percentual'|'valor', valor })` retornando por mês `{ valorOriginal, descontoValor, valorFinal, percentual }` com arredondamento em centavos e ajuste de diferença na última mensalidade; `somarTotais`; `sugerirVencimentoConsolidada(vencimentos, hoje)` = `max(primeiroVencimento, hoje)`; `descreverCobrancaConsolidada({ competenciaInicial, competenciaFinal, escola, aluno })` = `Mensalidades MM/AAAA a MM/AAAA - Escola - Aluno (pagamento antecipado com desconto)` (sem sufixo quando não houver desconto: `Mensalidades MM/AAAA a MM/AAAA - Escola - Aluno`).
4. `faturamento-tipos.ts`: `SincronizacaoAsaas` += `'programada'`; `StatusSincronizacaoAsaas` += `disponivel_em: string | null` (aditivo); `EstadoFaturaPortal` += `'programada' | 'cobranca_antecipada'`; novos tipos `DescontoInfo`, `CobrancaAntecipadaResumo`, `CobrancaAntecipadaPortal`, `MensalidadeElegivelAjuste`, `PreviaDesconto`, `ResultadoAcaoDesconto`; `CobrancaItem`/`MensalidadeFinanceiraPortal`/`PlanoFinanceiroPortal`/`FinanceiroAlunoPortal` estendidos.
5. `asaas-status.ts`: rótulo `programada: 'Programada'`; `derivarSincronizacaoAsaas` aceita `vencimento`/`hoje` e retorna `programada` (com `disponivel_em`) quando pendente, sem pagamento/operação aberta e fora da janela; prioridade de precedência preservada (`erro` > `preparando` > pagamento > `programada` > `nao_enviada`).
6. `asaas-integracao.ts`: `montarPayloadCobranca` sem sufixo "(vencimento original: ...)" (remover `formatarDataBR` não usado); `obterEstadosSincronizacaoAsaas` seleciona `vencimento` e passa à derivação; ajustar fallback de `StatusSincronizacaoAsaas` nos call-sites com `disponivel_em: null`.
7. Atualizar `situacao-badge.tsx` (ícone/estado `programada` — ex. `CalendarClock`, status `muted`/`info`; badge para `cobranca_antecipada` no portal/plano) e todos os records exaustivos de `SincronizacaoAsaas` apontados pelo `tsc`.

### Fase 2 — Fila por janela, prioridade e lotes

8. `asaas-fila.ts`:
   - `carregarMensalidadesPorPlanos`: pré-filtro SQL `vencimento <= hoje + 15 dias` (em vez de `<= último dia do mês`) e checagem final `estaNaJanelaAutomatica`; caminho explícito (`mensalidadeIds`) continua sem janela.
   - `enfileirarCobrancasAutomaticas`: gravar `payload.origem='automatica'`, `prioridade` (1 = janela corrente: `vencimento >= primeiroDiaMesAtual`; 2 = vencidas de meses anteriores), `vencimento`; inserir também `prioridade`/`vencimento` no outbox; manter dedupe por operação aberta/`asaas_payment_id`.
   - `selecionarCandidatas`: ordenar por `prioridade ASC, vencimento ASC, created_at ASC` para pendentes; limitar vencidas antigas (`prioridade=2`) a `LIMITE_VENCIDAS_ANTIGAS_POR_CICLO=5` por ciclo; retain backoff para `erro` automático e stale `processando`; operações manuais (`prioridade=0`) primeiro.
   - `processarFilaAsaas`: manter default oportunista (5 itens, 12 s) e permitir `limiteItens` até 50; cron `/api/cron/asaas` passa a chamar `limiteItens=30`, `orcamentoMs=50000`, `maxDuration=60` (e varredura com limite adequado); `/api/asaas/fila` mantém 5/12 s por ciclo (cliente já encadeia até 3 ciclos) — ajustar apenas se necessário após medição.
   - `enfileirarAntecipacaoIndividual({ mensalidadeIds, schoolId, pessoaId })` e `enfileirarCobrancaAntecipada({ cobrancaId })` com `prioridade=0`.
9. `faturamento-automatico.ts` e ações que enfileiram (`salvarConfiguracao`, `createMatricula`, `salvarMatriculaComPlano`, responsável, baixa) passam a enfileirar apenas a janela automaticamente (via filtro do módulo); nenhuma chamada ao provedor em leitura.
10. `portal-financeiro.ts` + `financeiro-portal.tsx` (parte Programada): derivar `programada` com `disponivelEm`; bloquear `prepararFaturaPortal` para mensalidade fora da janela retornando `{ estado: 'programada', invoiceUrl: null, disponivelEm }`; UI sem botão "Preparar fatura" em Programada; manter polling para `preparando` e refletir envio automático quando a janela abrir.

### Fase 3 — Desconto manual e cobrança antecipada (servidor)

11. `src/lib/actions/faturamento-descontos.ts` (novo, `'use server'`, apenas funções async; helpers em módulo neutro):
    - `listarMensalidadesElegiveisAjuste(planoId, pessoaId?)` — retorna meses do plano com situação, valor, desconto, vínculo de grupo e estado de sincronização; exige `faturamento.cobrancas` `visualizar` + escopo.
    - `previsualizarDesconto(input)` — valida `faturamento.descontos` `editar` + escopo; seleciona meses pendentes elegíveis; calcula distribuição/totais/vencimento sugerido; não grava.
    - `aplicarDesconto(input)` — `{ schoolId, planoId, mensalidadeIds, modo: 'percentual'|'valor', valor, motivo, formato: 'mensal'|'consolidada', vencimentoConsolidada?, pessoaId? }`. Para `formato='mensal'`: atualiza cada mês (`valor_original = COALESCE(valor_original, valor)`, `desconto_valor`, `desconto_percentual`, `valor = valor_original - desconto_valor`, motivo, autor, data) e enfileira+processa `atualizar` para meses com cobrança individual pendente no Asaas (payload com novo `value`/`description`). Para `formato='consolidada'`: delega a `criarCobrancaAntecipadaComDesconto`.
    - `removerDesconto({ mensalidadeIds, motivo, pessoaId })` — restaura `valor = valor_original`, zera campos, atualiza cobranças individuais pendentes via `atualizar`, bloqueia pagos/cobertos por consolidada ativa removendo/avisando; audita.
    - `anteciparMensalidades({ schoolId, mensalidadeIds, pessoaId })` — valida permissão/escopo, elegibilidade (pendente, plano ativo, responsável válido, sem consolidada), enfileira `enviar` `prioridade=0` (`origem='manual_antecipada'`), processa em seguida via `processarFilaAsaas({ apenasMensalidadeId })`, retorna resultado por item; audita.
    - `criarCobrancaAntecipada(input)` — `{ schoolId, planoId, mensalidadeIds, desconto?: { modo, valor, motivo } | null, vencimento, pessoaId? }`: valida, calcula totais/distribuição (se desconto), cria grupo `pendente` + vínculo dos meses + campos de desconto (valor final por mês = `valor_original - share`); cancela cobranças individuais pendentes dos meses via outbox (`cancelar`, processado antes) e fecha operações `enviar` abertas; enfileira `enviar_antecipada` (`prioridade=0`) e processa imediatamente; retorna grupo (`situacao`, `invoiceUrl`, `erro`); audita.
    - `cancelarCobrancaAntecipada({ id, motivo, pessoaId })` — bloqueia se paga; enfileira/processa `cancelar_antecipada`; marca grupo `cancelada`, desvincula meses (preserva desconto/valores finais), audita.
    - `reprocessarCobrancaAntecipada({ id, pessoaId })` — reabre op em erro/reprocessa (mesmo padrão de `reprocessarSincronizacaoAsaas`).
12. `asaas-integracao.ts`: suportar `acao='enviar_antecipada' | 'cancelar_antecipada'` em `executarOperacaoAsaas`: `executarEnvioAntecipada` (carrega grupo + meses vinculados, valida pendência, garante cliente Asaas do responsável financeiro, reconcilia por `externalReference = cobranca.id`, cria cobrança única com `valor_final`, `dueDate = adequarVencimentoAsaas(vencimento, hoje)`, descrição do bloco; grava `asaas_payment_id`/`invoice_url`/`asaas_status`/`ambiente` no grupo e `situacao='enviada'`; audita) e `executarCancelamentoAntecipada` (cancela no provedor, marca grupo `cancelada`, limpa vínculo/link dos meses se necessário; audita). Estender `enfileirarOperacaoAsaas` para aceitar `cobrancaAntecipadaId`, `prioridade`, `vencimento`.
13. `asaas-webhook.ts`: ao receber pagamento de `asaas_payment_id` que pertence a `faturamento_cobrancas_antecipadas`: atualizar grupo (`situacao='paga'`, `asaas_status`, `invoice_url`, `sincronizado_em`) e marcar **todas** as mensalidades vinculadas como `pago`, `pago_em` (data do pagamento), `forma_baixa='Asaas'`, `baixa_por=null`, de forma idempotente, sem regredir pagas. Em `PAYMENT_DELETED`/cancelamento: grupo `cancelada` quando aplicável, meses permanecem pendentes (valores finais preservados) e desvinculados; estorno/chargeback registra estado problemático no grupo e nas mensalidades conforme regra existente. Registrar auditoria.
14. Integrações de proteção:
    - `matriculas-plano.ts` `tentarRecalcularPlanoPadrao`: abortar se alguma mensalidade do plano tiver `desconto_valor > 0` ou `cobranca_antecipada_id` preenchido (e considerar operações de grupo abertas).
    - `faturamento.ts` `atualizarPlano`: não sobrescrever meses com desconto (manter `valor_original`/`valor`); bloquear mudança de valor/meses se houver cobrança antecipada ativa pendente (orientar cancelar o grupo); `excluirPlano`/`tratarSaidaMatricula`: cancelar grupo ativo via `cancelarCobrancaAntecipada` antes de encerrar/excluir, preservando meses pagos.
    - `baixarMensalidades` / `isentarMensalidades` / `cancelarMensalidades`: se a mensalidade pertencer a grupo antecipado pendente, cancelar grupo no provedor e desagrupar os meses (sem apagar descontos dos demais); mês pago segue fluxo atual. `people.ts` (troca/remoção de responsável) e `sincronizarCancelamentoExterno` estendidos para cancelar grupo pendente antes de cancelar cobranças individuais.
    - `faturamento.ts` `listarCobrancas`/`getPlanoPorMatricula`: selecionar colunas de desconto e vínculo/grupo; incluir `desconto` e `cobrancaAntecipada` nos itens; `obterEstadosSincronizacaoAsaas` passa a considerar estado de grupo (mês coberto → `em cobranca antecipada` via campo próprio, não alterando `sincronizacao` individual? Definir: `CobrancaItem.sincronizacao.estado` permanece individual; UI mostra badge "Em cobrança antecipada" quando `cobrancaAntecipada` ativo).
15. Auditoria e permissão: helper `exigirPermissaoDescontos(pessoaId)` com `validarPermissaoEstrita(pessoaId, 'faturamento.descontos', 'editar')` + validação de escola (reutilizar `validarEscolaDoItem`/padrão de `faturamento-asaas.ts`); auditoria via `registrarAuditoria`/`registrarAuditoriaAgregada` para cada operação com competências, valores, motivo, formato, origem (`mensal`/`consolidada`) e `asaas_payment_id` quando houver.

### Fase 4 — Interface: Cobranças, diálogo, plano e Portal

16. `cobrancas-client.tsx`:
    - Tipos/valores: Valor exibe valor final + linha secundária "De R$ X · desconto R$ Y" quando houver desconto.
    - Asaas: `SincronizacaoAsaasBadge` com `Programada` + "Disponível a partir de dd/mm/aaaa"; esconder "Reprocessar"/"Enviar" em `programada`; para `em cobranca antecipada`, badge própria + ações do grupo (abrir/copiar link do grupo, cancelar grupo com confirmação).
    - Ações por permissão: "Antecipar envio" (seleção de pendentes ou ação de linha em Programada) → `DialogoDescontoAntecipacao` modo antecipação / confirmação; "Aplicar desconto" na barra de seleção (múltiplos selecionados) → `DialogoDescontoAntecipacao` modo desconto; "Remover desconto" em itens com desconto pendente; botões ocultos/desabilitados sem `pode.editar('faturamento.descontos')`.
    - Cartão/linha de consolidação: componente `cobranca-antecipada-card.tsx` exibido para grupo da página/seleção ou resumo acima da tabela quando houver grupos ativos no filtro (ações abrir/copiar, estado, valor final, competências, erro/reprocessar).
17. `desconto-antecipacao-dialog.tsx` (novo): recebe plano/aluno e `mensalidadeIds` iniciais; carrega meses elegíveis via action; permite marcar/desmarcar meses (pendentes elegíveis), escolher formato:
    - desconto: `%` ou `R$`, valor, motivo (obrigatório, `Textarea`), "Manter faturas mensais" × "Cobrar bloco em fatura única"; mostra prévia (total original, desconto, final por mês e vencimento sugerido editável para consolidada).
    - antecipação: meses selecionados, "Cobrar individualmente" × "Cobrar em fatura única", vencimento sugerido editável quando única; sem campo de desconto (ou opção de combinar com desconto no mesmo fluxo).
    - Confirmação final com `ConfirmDialog`/etapa de revisão para impacto externo (cancelamento de faturas individuais, envio ao provedor); estado de carregamento/erro com mensagem acionável; `DialogContent p-0 gap-0 max-h-[90vh]` com body rolável e footer fixo (padrão do catálogo); responsivo.
18. `plano-dialog.tsx` e `plano-cobranca-card.tsx`: refletir novos campos (valor com desconto, badge Programada, vínculo de cobrança antecipada) e respeitar ações/permissões; não quebrar o fluxo de plano individual/recálculo.
19. `pendencias-sincronizacao-dialog.tsx` (e contagem de pendências): incluir operações `enviar_antecipada`/`cancelar_antecipada` em erro com ação de reprocessar/reabrir.
20. Portal (`portal-financeiro.ts` + `financeiro-portal.tsx`): 
    - `getFinanceiroPortal`: carregar novos campos/grupos; derivar `programada` (`disponivelEm`) e `cobranca_antecipada`; retornar `planos[].cobrancasAntecipadas` e `temPreparoEmAndamento` considerando grupos em `pendente`/`preparando`; valores finais e `valorOriginal`/`descontoValor`.
    - UI: badge "Programada" + "Disponível para pagamento a partir de dd/mm/aaaa" sem botão; cartão de cobrança antecipada com "Abrir fatura"/"Copiar link" e meses cobertos com badge "Em cobrança antecipada"; linha de desconto ("De R$ X por R$ Y"); manter polling quando `preparando`; sem "Preparar fatura" em Programada.
    - `prepararFaturaPortal`: retorno `programada`/`cobranca_antecipada` sem enfileirar fora da janela.
21. `usePermissoes`/telas: expor nova permissão `faturamento.descontos` (vem do banco via recursos/perfis_permissoes; sem hardcode de catálogo). Verificar tela de Perfis e Permissões listando o novo recurso no módulo Faturamento (já carrega de `recursos`).

### Fase 5 — Documentação, verificação e entrega

22. Atualizar `specs/057-faturamento-programado-descontos/quickstart.md` com o roteiro final (se necessário durante a implementação) e `AGENTS.md` (resumo da spec 057 e ajustes da fila/janela/desconto).
23. Verificações: `npx tsc --noEmit`; `npx eslint` nos arquivos novos/alterados (sem novos achados além do baseline); `npx next build` (rotas inalteradas, 60); smoke Node dos helpers puros (janela 15 dias, programada, distribuição de desconto com arredondamento e total exato, vencimento sugerido, descrição sem sufixo); revisar que nenhuma leitura de tela chama o provedor; conferir que `sincronizar`/webhook continuam idempotentes.
24. Entrega: informar aplicação da migration via SQL Editor (obrigatória antes de usar), deploy e roteiro de validação do `quickstart.md` (incluindo ajuste de faturas existentes: futuras não enviadas passam a aparecer como Programada sem migração manual).
