# Research: Faturamento Programado por Mês, Antecipação Manual e Descontos

**Feature**: `057-faturamento-programado-descontos` | **Date**: 2026-12-23

Consolida as decisões técnicas da Fase 0, resolvendo todos os pontos em aberto do `plan.md`. Não há `NEEDS CLARIFICATION` pendentes — as regras de negócio foram fechadas em conversa com o usuário em 2026-12-23 (ver `spec.md` → Clarifications).

## R1 — Janela de envio por vencimento (15 dias antes)

- **Decision**: Redefinir a elegibilidade automática de `estaNaJanelaAutomatica` para `hoje >= vencimento − 15 dias` (constante `DIAS_ANTECEDENCIA_ENVIO = 15` em `faturamento-calculo.ts`). Criar `dataDisponibilidadeEnvio(vencimento)` e `estaProgramada(vencimento, hoje)`. A situação local da mensalidade continua `pendente` (e derivada `vencida` quando vencida); "Programada" é um estado **derivado de exibição/sincronização** (em `SincronizacaoAsaas` e `EstadoFaturaPortal`), não uma nova situação contábil. A janela é aplicada no enfileiramento automático (`asaas-fila.ts`), inclusive no pré-filtro SQL (`vencimento <= hoje + 15 dias`), e também na derivação de estado exibido; envios explícitos (`mensalidadeIds`) e antecipação manual ignoram a janela.
- **Rationale**: Atende o objetivo do usuário (enviar a fatura do mês correto, ~15 dias antes do vencimento, sem criar todas as parcelas do ano no provedor) e mantém Visão Geral/Dashboard intactos, pois estes calculam por `situacao`/`vencimento` locais. Estado derivado evita migration de situação e preserva o histórico de mensalidades já existentes (futuras não enviadas passam a aparecer como "Programada" automaticamente).
- **Alternatives considered**:
  - Enviar somente no mês do vencimento (sem antecedência) — rejeitado: daria pouco tempo para o responsável pagar antes do vencimento e criaria picos no primeiro dia do mês.
  - Nova coluna `situacao='programada'` — rejeitado: quebraria cálculos/invariantes existentes (pendente/pago/cancelado/isento), checks e filtros; o estado é consequência de vencimento × janela, não um fato financeiro.
  - Data fixa (dia 25 do mês anterior) — rejeitado pelo usuário: 15/16 dias antes do vencimento é previsível para dias de vencimento variados (ex.: dia 5, 10, 20) e combina com o exemplo 10/06 → 26/05.
  - Configurar antecedência por escola na configuração de faturamento — adiado; constante única atende o cenário e pode virar campo depois sem quebrar contrato.

## R2 — Fila automática: prioridade, lotes e vencidas antigas

- **Decision**: Estender `faturamento_asaas_operacoes` com `prioridade SMALLINT` e `vencimento DATE` (backfill das operações existentes a partir de `payload.vencimento`) e índice parcial `(situacao, prioridade, vencimento) WHERE situacao IN ('pendente','erro')`. No enfileiramento automático:
  - `prioridade=1` para mensalidades da **janela corrente** (`vencimento >= primeiro dia do mês corrente` e `<= hoje + 15 dias`);
  - `prioridade=2` para **vencidas de meses anteriores** (elegíveis, ainda não enviadas);
  - operações manuais/antecipação/consolidada recebem `prioridade=0` (processadas primeiro).
  A seleção do worker ordena `prioridade ASC, vencimento ASC, created_at ASC`, limita vencidas antigas a `LIMITE_VENCIDAS_ANTIGAS_POR_CICLO = 5` por ciclo e mantém backoff/teto para erros automáticos e recuperação de `processando` stale. O cron diário passa a processar `limiteItens=30`, `orcamentoMs=50000` (rota já tem `maxDuration=60`); o disparo oportunista via `/api/asaas/fila` continua em lotes pequenos (5 itens / 12 s por chamada, até 3 ciclos por abertura de aba) e o portal não dispara envios fora da janela. O enfileiramento em si já é em lote (chunks de 200) e a varredura limita planos (1000–2000).
- **Rationale**: A regra por janela concentra ~300–1.000 cobranças em 15 dias; sem priorização, centenas de vencidas antigas (de testes/alunos que ficaram sem responsável) consumiriam o worker e atrasariam a janela corrente. Lotes por ciclo respeitam o tempo de resposta do Asaas e o limite de execução da Vercel, sem exigir nova infraestrutura (sem `pg_cron`, sem fila externa). Prioridade/vencimento como colunas permitem ordenação eficiente no banco em vez de ordenar JSONB em memória.
- **Alternatives considered**:
  - Processar tudo (janela + vencidas) sem prioridade — rejeitado: risco de fome da janela corrente e pico de cobranças antigas.
  - Enviar vencidas antigas apenas manualmente — rejeitado pelo usuário: aumentaria trabalho da secretaria; lotes automáticos controlados resolvem sem intervenção.
  - Ordenar por `payload->>vencimento` (JSONB) — rejeitado: ordenação/índice menos confiáveis via PostgREST e custo de parsing em fila grande.
  - Aumentar frequência do cron (ex.: a cada hora) — rejeitado no plano atual: planos Hobby da Vercel limitam crons a execução diária; combinar cron diário ampliado + disparos oportunistas é suficiente e não depende do plano.
  - Nova tabela de fila dedicada — rejeitado: o outbox existente já tem lock/unique/idempotência e histórico; adicionar duas colunas e estender `acao` é suficiente.

## R3 — Remover "(vencimento original: ...)" da descrição

- **Decision**: `montarPayloadCobranca` volta a montar apenas `Mensalidade MM/AAAA - Escola - Aluno`. Remover o helper `formatarDataBR` e a lógica condicional. O vencimento externo continua sendo `max(vencimento, hoje)` via `adequarVencimentoAsaas` (o Asaas não aceita data passada); o vencimento original permanece no SGE. Cobranças já criadas no Asaas não são alteradas retroativamente.
- **Rationale**: Decisão explícita do usuário — o complemento gera confusão no responsável; a competência na descrição já identifica o mês.
- **Alternatives considered**: Manter o complemento apenas em faturas consolidadas — rejeitado: mesmo problema de confusão; a descrição consolidada informa o intervalo de competências.

## R4 — Modelo de desconto e cobrança antecipada consolidada

- **Decision**:
  - Desconto é manual, por mensalidade ou bloco de mensalidades pendentes, em `%` ou `R$`, com motivo obrigatório. `valor` continua sendo o **valor final** (usado por todos os cálculos/relatórios/payload) e ganham-se `valor_original` (nullable; nulo = sem desconto), `desconto_valor`, `desconto_percentual`, `desconto_motivo`, `desconto_aplicado_por`, `desconto_aplicado_em`. Na aplicação, `valor_original = COALESCE(valor_original, valor)`; `valor = valor_original − desconto_valor`.
  - Formato "manter faturas mensais": atualiza campos locais; meses com cobrança externa individual pendente recebem operação `atualizar` (valor/descrição) via outbox; meses "Programada" apenas guardam o valor final e serão enviados com ele na janela.
  - Formato "fatura única consolidada": nova tabela `faturamento_cobrancas_antecipadas` (grupo) + vínculo `faturamento_mensalidades.cobranca_antecipada_id`. Cria o grupo (valor original/desconto/final, competências, vencimento, motivo, situação), distribui o desconto entre os meses (mantendo consistência se o grupo for cancelado), cancela no provedor cobranças individuais pendentes dos meses (via outbox `cancelar`, processando antes de enviar a consolidada) e enfileira `enviar_antecipada` no outbox. A cobrança externa usa `externalReference = cobranca.id`, `value = valor_final`, `dueDate = adequarVencimentoAsaas(vencimento, hoje)` (vencimento sugerido = `max(1º vencimento do bloco, hoje)`, editável) e descrição `Mensalidades MM/AAAA a MM/AAAA - Escola - Aluno (pagamento antecipado com desconto)` (sem o parêntese quando não houver desconto).
  - No Asaas, o desconto **não** usa o campo `discount` (que é condicional a pagar até uma data, não negociado); o provedor recebe apenas o valor final.
  - Webhook: pagamento de `asaas_payment_id` pertencente ao grupo marca o grupo `paga` e todas as mensalidades vinculadas como `pago`/`pago_em`/`forma_baixa='Asaas'` de forma idempotente; `PAYMENT_DELETED`/cancelamento marca o grupo `cancelada`, desvincula os meses (preservando valores finais/desconto) e os mantém pendentes na programação normal; estorno/chargeback mantém o tratamento problemático existente e propaga status ao grupo/meses.
  - Remoção de desconto: só para meses pendentes não cobertos por grupo ativo; restaura `valor = valor_original`, zera campos, atualiza cobrança externa individual pendente via `atualizar` e audita. Mês pago nunca é alterado.
  - `atualizarPlano` (edição manual do plano) não sobrescreve meses com desconto; mudança de valor/meses é bloqueada enquanto houver grupo antecipado ativo pendente (orienta cancelar o grupo). `tentarRecalcularPlanoPadrao` ignora planos com desconto ou grupo. `excluirPlano`/`tratarSaidaMatricula`/baixa manual/isenção/cancelamento/troca de responsável cancelam o grupo pendente antes de seguir (meses pagos preservados).
- **Rationale**: Reaproveita `valor` como valor final em todo o sistema (Visão Geral, Dashboard, Portal, payload), evitando tocar dezenas de cálculos; campos originais/desconto preservam transparência e auditoria. A tabela de grupo dá identidade à cobrança única (link, situação, reconciliação `externalReference`, vínculo N:1 com meses) sem sobrecarregar `faturamento_mensalidades` com estado de pagamento cruzado. O outbox existente garante retry/claim/idempotência na criação/cancelamento da cobrança consolidada.
- **Alternatives considered**:
  - Guardar desconto apenas no plano (valor do plano alterado) — rejeitado: perde valor original, não cobre desconto por bloco/mês e colide com o fluxo "Ajustar plano individualmente" (que o usuário quer manter separado).
  - Criar N faturas individuais para o pagamento antecipado — rejeitado: o cenário é pagar 6 meses em uma única cobrança; N faturas geram N pagamentos e não refletem a negociação.
  - Usar `discount` do Asaas — rejeitado: semântica de desconto por pontualidade (até uma data), não negociado; e o valor exibido/liquidado dependeria do vencimento.
  - Reaproveitar `faturamento_asaas_operacoes` como "grupo" — rejeitado: outbox é fila transitória (operações podem ser limpas/concluídas); o grupo precisa de estado próprio (pendente/enviada/paga/cancelada/erro), link e valores.
  - Modelar grupo como "mensalidade sintética" — rejeitado: quebraria invariantes de 1 mensalidade por competência e relatórios por mês.

## R5 — Permissão e auditoria

- **Decision**: Novo recurso `faturamento.descontos` ("Faturamento — Descontos e Antecipação", módulo `Faturamento`) na migration, com auto-grant (`visualizar=criar=editar=excluir=true`) aos perfis que já têm `faturamento.cobrancas` com `editar=true`. Server Actions de desconto/remoção/antecipação/consolidada exigem `validarPermissaoEstrita(pessoaId, 'faturamento.descontos', 'editar')` + validação de escola (padrão de `faturamento-asaas.ts`). Leitura de meses elegíveis exige `faturamento.cobrancas` `visualizar`. Auditoria via framework existente (`registrarAuditoria`/`registrarAuditoriaAgregada`) no módulo `Faturamento`, com entidade `faturamento_planos` (entidade_id = plano) ou `faturamento_cobrancas_antecipadas`, registro_nome do aluno e `dados_novos`: operação (`desconto_aplicado`, `desconto_removido`, `antecipacao_cobranca`, `cobranca_antecipada_criada`, `cobranca_antecipada_cancelada`, `cobranca_antecipada_paga`, `cobranca_antecipada_cancelada_webhook`), competências, valor_original_total, desconto_valor_total, valor_final_total, motivo, formato, asaas_payment_id.
- **Rationale**: Desconto/antecipação movimentam valores e emissão de cobrança; separar a permissão permite restringir a gestores/financeiro sem bloquear quem só opera Cobranças. Auto-grant evita quebrar operação atual no deploy. A auditoria existente atende à constituição VIII sem novo mecanismo.
- **Alternatives considered**:
  - Reutilizar `faturamento.cobrancas` `editar` — rejeitado: excesso de privilégio; contradiz FR-023.
  - Aprovação em duas etapas/workflow — fora do escopo; confirmação + motivo + auditoria atendem o caso atual.
  - Nova tabela de log dedicada — rejeitado: `auditoria` já cobre diffs/JSONB, busca e tela.

## R6 — Portal do Responsável e estados derivados

- **Decision**: Estender `EstadoFaturaPortal` com `programada` (acompanhado de `disponivelEm = dataDisponibilidadeEnvio(vencimento)`) e `cobranca_antecipada`. Em `getFinanceiroPortal`: mês pendente coberto por grupo ativo → `cobranca_antecipada` (link fica no cartão do grupo); com fatura disponível → `disponivel`; operação aberta → `preparando`; sem responsável válido → `indisponivel_cadastro`; fora da janela → `programada`; caso contrário → `sob_demanda`. `prepararFaturaPortal` retorna `programada` (sem enfileirar) se fora da janela e `cobranca_antecipada` se coberto; não prepara nada para programada. `PlanoFinanceiroPortal` ganha `cobrancasAntecipadas: CobrancaAntecipadaPortal[]` (id, valorOriginal, descontoValor, valorFinal, quantidade, competência inicial/final, vencimento, situação, invoiceUrl, erro sanitizado). `MensalidadeFinanceiraPortal` ganha `valorOriginal`, `descontoValor`, `descontoPercentual`, `disponivelEm`. `temPreparoEmAndamento` inclui grupo em `pendente`/`preparando`. A UI de `financeiro-portal.tsx` mostra "Programada" + "Disponível para pagamento a partir de dd/mm/aaaa" sem botão; cartão de cobrança antecipada com "Abrir fatura"/"Copiar link" e meses com badge "Em cobrança antecipada"; desconto exibido como "De R$ X por R$ Y"; polling mantido para `preparando`.
- **Rationale**: Mantém o portal somente leitura, sem chamar o provedor na renderização, e alinhado às mesmas regras da gestão. Reaproveita o cartão/lista existentes e o polling de 3 s já implementado. Bloquear preparo fora da janela elimina o botão "Preparar fatura" para futuras, conforme decidido.
- **Alternatives considered**:
  - Permitir "Preparar fatura" para futuras no portal — rejeitado pelo usuário: antecipação é ação manual da secretaria; responsável só paga o que já está disponível.
  - Estado `programada` compartilhado no enum de `situacao` local — rejeitado (ver R1).
  - Nova rota/action de antecipação no portal — rejeitado: fora do escopo e aumentaria superfície de autorização.

## R7 — Interface de Cobranças e diálogo de desconto/antecipação

- **Decision**: Em `cobrancas-client.tsx`, estender `CobrancaItem` com `desconto` (valor_original, desconto_valor, desconto_percentual, motivo, aplicado_por, aplicado_em) e `cobrancaAntecipada` (id, valorFinal, invoiceUrl, situacao, quantidade, competência inicial/final, erro, ambiente). A coluna Valor mostra o valor final e, quando houver desconto, linha secundária "De R$ X · desconto R$ Y". A coluna Asaas usa `SincronizacaoAsaasBadge` (novo estado Programada + data) e, quando coberto, badge "Em cobrança antecipada" + ações do grupo. Ações novas: "Aplicar desconto" na barra de seleção (múltiplas pendentes), "Remover desconto" em item com desconto, "Antecipar" (por linha em Programada ou em lote) — todas condicionadas a `pode.editar('faturamento.descontos')` e com confirmação. Novo componente `desconto-antecipacao-dialog.tsx` (modo desconto/antecipação) carrega meses elegíveis via `listarMensalidadesElegiveisAjuste`, permite seleção, escolhe formato (mensal × fatura única), modo/valor/motivo (desconto), vencimento sugerido editável (consolidada), mostra prévia (via `previsualizarDesconto` ou cálculo puro no cliente com validação server-side) e confirma com `ConfirmDialog`/etapa de revisão quando houver cancelamento de faturas externas ou envio imediato. `cobranca-antecipada-card.tsx` exibe grupos ativos do filtro acima da tabela (ou resumo). `plano-dialog.tsx`/`plano-cobranca-card.tsx`/`pendencias-sincronizacao-dialog.tsx` refletem os novos dados/estados.
- **Rationale**: Reaproveita a seleção em lote, a tabela, badges e diálogos já existentes, mantendo o padrão visual/Design System; a prévia antes da confirmação atende PE-305/PE-401 e evita ação financeira irreversível por engano. Marcar meses no próprio diálogo cobre o caso de selecionar bloco que não está na página atual (Cobranças pagina 10 itens) sem exigir nova tela.
- **Alternatives considered**:
  - Nova tela dedicada de desconto/antecipação — rejeitado: mais navegação e código; o fluxo é uma ação sobre um plano na própria Cobranças.
  - Editar valores diretamente na tabela — rejeitado: sem motivo/confirmação/prévia, ruim para auditoria e UX.
  - Alterar `PlanoDialog` para concentrar tudo — rejeitado: `PlanoDialog` altera o plano (valor permanente/exceção), conceito diferente do desconto por bloco/cobrança antecipada; manter separado evita confusão (decisão do usuário no item 3).

## R8 — Compatibilidade e migração de dados existentes

- **Decision**: Migration apenas aditiva (colunas nullable/default, tabela nova, colunas de outbox com backfill simples de `payload->>'vencimento'` e `prioridade=1`). Nenhum dado de mensalidade/plano/operação existente é reescrito, exceto backfill técnico das novas colunas da fila. Mensalidades já enviadas/pagas continuam iguais; mensalidades futuras pendentes sem cobrança passam a ser exibidas como "Programada" pela derivação; operações `pendente` legadas passam a ser elegíveis pela nova ordenação (prioridade 1). O recurso novo é inserido em `recursos` e concedido aos perfis que editam Cobranças. Sem alteração de `vercel.json` (mesmo cron diário; apenas limites internos ampliados) e sem nova variável de ambiente.
- **Rationale**: Deploy seguro e reversível, sem janela de indisponibilidade nem script manual de dados; o usuário só precisa aplicar a migration no SQL Editor. A derivação de "Programada" não depende de preenchimento retroativo.
- **Alternatives considered**:
  - Marcar futuras existentes como "programada" em coluna — rejeitado: estado derivado dispensa migração de dados e não fica defasado com a passagem do tempo.
  - Recriar/cancelar cobranças futuras já enviadas antes da mudança — rejeitado: fora do escopo; permanecem como estão (assumption da spec) e a secretaria pode cancelar manualmente se desejar.

## R9 — Verificação sem suíte automatizada

- **Decision**: Validar com `npx tsc --noEmit`, `npx eslint` (comparando com baseline; sem novos `any`/`set-state-in-effect`), `npx next build`, smoke Node dos módulos neutros (`faturamento-calculo.ts`, `faturamento-descontos-calculo.ts`, `asaas-status.ts`): janela exata (`vencimento − 15 dias`), programada antes/depois, virada de mês, distribuição de desconto percentual/valor fixo com arredondamento e total exato, vencimento sugerido nunca no passado, descrição consolidada/simples sem "(vencimento original: ...)". Homologação manual em `quickstart.md` (SGE + Portal + Asaas Sandbox, incluindo simulação de pagamento/reprocessamento e consulta à Auditoria). Sem novas dependências de teste.
- **Rationale**: Segue a convenção do projeto (specs 050–056) e garante cobertura das regras puras mais arriscadas (datas e centavos) sem introduzir ferramenta nova.
- **Alternatives considered**: Adicionar Vitest/Playwright — rejeitado: nova dependência/padrão sem aprovação (Constituição X) e fora do escopo da entrega.
