# Quickstart — Validação: Faturamento Programado por Mês, Antecipação Manual e Descontos

**Feature**: `057-faturamento-programado-descontos` | **Data**: 2026-12-23

Roteiro de validação ponta a ponta (SGE + Portal do Responsável + Asaas Sandbox). Não é necessário programar: os passos são clicáveis na interface; os comandos técnicos são opcionais para conferência.

## 1. Pré-requisitos

1. Aplicar a migration no **Supabase → SQL Editor**:
   - `supabase-migrations/patch_faturamento_programado_descontos.sql`
   - Ela é aditiva (colunas novas, tabela `faturamento_cobrancas_antecipadas`, extensão do outbox e recurso `faturamento.descontos`). Nenhuma migration adicional.
2. Publicar o código (deploy Vercel) e fazer **Ctrl + Shift + R** no navegador.
3. Ter uma escola com:
   - configuração de faturamento ativa para o ano letivo (ex.: mensalidades de janeiro a dezembro, valor R$ 800, vencimento dia 10);
   - pelo menos um aluno com responsável financeiro válido (nome, CPF válido e e-mail ou telefone);
   - Asaas Sandbox configurado no ambiente de teste (se for validar o envio real ao provedor).
4. Datas usadas nos exemplos são ilustrativas; para não esperar meses, use a regra **vencimento − 15 dias** com a data de hoje (ex.: se hoje é 23/12/2026, uma mensalidade com vencimento em 07/01/2027 já está na janela; vencimento em 10/02/2027 está Programada).

Verificações técnicas opcionais:

```powershell
npx tsc --noEmit
npx eslint src/lib/faturamento-calculo.ts src/lib/faturamento-descontos-calculo.ts src/lib/asaas-fila.ts src/lib/asaas-integracao.ts src/lib/asaas-webhook.ts src/lib/actions/faturamento-descontos.ts src/lib/actions/portal-financeiro.ts src/components/faturamento/cobrancas-client.tsx src/components/faturamento/desconto-antecipacao-dialog.tsx src/components/portal/financeiro-portal.tsx
npx next build
```

(Achados basais de `any`/`set-state-in-effect` já existentes não bloqueiam; não pode haver novos.)

## 2. Cenário A — Envio por mês e estado "Programada"

1. Criar/matricular um aluno com plano cobrindo **o mês atual até dezembro** (ex.: matrícula em maio com plano maio–dezembro em um ambiente cuja data atual seja maio; ou usar um aluno existente com mensalidades futuras ainda não enviadas).
2. Abrir **Faturamento → Cobranças** e observar a coluna **Asaas** e os valores:
   - **Esperado**:
     - mensalidades cujo vencimento está a **15 dias ou menos** (inclusive vencidas) são elegíveis e aparecem como **"Preparando fatura"** → **"Enviada ao Asaas"** com "Abrir fatura"/"Copiar link", sem clique da secretaria;
     - mensalidades com vencimento **além de 15 dias** aparecem como **"Programada"** e, ao passar o mouse/olhar a linha, com o texto **"Disponível a partir de dd/mm/aaaa"** (data = vencimento − 15 dias);
     - **"Programada" não exibe botão "Reprocessar" nem "Enviar"**; os valores continuam aparecendo normalmente em **Visão Geral** e no **Dashboard Financeiro** (previsto/em aberto).
3. Abrir o **Portal do Responsável → Financeiro** do aluno:
   - **Esperado**: mensalidades futuras fora da janela exibem **"Programada" + "Disponível para pagamento a partir de dd/mm/aaaa"**, **sem** "Abrir fatura"/"Copiar link"/"Preparar fatura"; as que estão na janela exibem "Abrir fatura"/"Copiar link" quando enviadas (ou "Preparando fatura" por alguns segundos).
4. Conferir a descrição de uma fatura nova enviada ao Asaas (mensalidade vencida):
   - **Esperado**: `Mensalidade MM/AAAA - Escola - Aluno`, **sem** o trecho "(vencimento original: ...)".
5. **(Opcional — limite de datas)** Criar/ajustar uma mensalidade com vencimento exatamente em **hoje + 15 dias**: deve ficar na janela (elegível). Com **hoje + 16 dias**: deve ficar "Programada".
6. **(Opcional — virada de janela)** Alterar a data do sistema/ambiente de teste ou aguardar o dia em que `vencimento − 15 dias` chega e abrir Cobranças:
   - **Esperado**: a mensalidade sai de "Programada" para "Preparando fatura" e depois "Enviada ao Asaas" sozinha, no próximo ciclo do cron ou ao reativar a aba de Cobranças; no portal o link aparece.
7. **Vencidas antigas**: se houver mensalidades vencidas de meses anteriores ainda não enviadas (ex.: aluno que ficou tempo sem responsável e recebeu o responsável agora):
   - **Esperado**: entram na fila automaticamente em lotes (até 5 vencidas antigas por ciclo, depois das mensalidades da janela atual); não bloqueiam o envio das faturas do mês e não geram duplicidade.

## 3. Cenário B — Antecipação manual de faturas futuras

1. Em **Cobranças**, localizar uma mensalidade **"Programada"** (ou selecionar várias pendentes) e acionar **"Antecipar"** (ação de linha/botão da barra de seleção).
   - **Esperado**: abre o diálogo mostrando aluno, competências selecionadas e formatos disponíveis; nada é enviado antes de confirmar.
2. Clicar em **Cancelar**:
   - **Esperado**: o diálogo fecha, nada muda e a mensalidade continua "Programada".
3. Reabrir, escolher **"Cobrar individualmente"**, confirmar:
   - **Esperado**: as mensalidades selecionadas vão para "Preparando fatura"/"Enviada ao Asaas" com "Abrir fatura"/"Copiar link"; no portal, o responsável passa a ver "Abrir fatura".
4. Repetir com **duas ou mais** mensalidades Programadas escolhendo **"Cobrar em fatura única"**, informando o vencimento sugerido (pode editar; não aceita data passada) e confirmar:
   - **Esperado**: nenhuma fatura individual é criada; aparece um **cartão "Cobrança antecipada"** com o valor total, competências cobertas e "Abrir fatura"/"Copiar link"; os meses cobertos exibem **"Em cobrança antecipada"** e não "Programada"/"Vencida" individual.
5. Abrir o Portal do Responsável do aluno:
   - **Esperado**: cartão "Cobrança antecipada" com valor final e competências, ações "Abrir fatura"/"Copiar link"; meses cobertos com badge "Em cobrança antecipada".
6. **Permissão**: entrar com um perfil sem `faturamento.descontos` (ou remover a permissão em **Perfis e Permissões → Faturamento → Descontos e Antecipação**):
   - **Esperado**: as ações "Antecipar"/"Aplicar desconto"/"Remover desconto"/"Cancelar cobrança antecipada" não aparecem; se chamadas diretamente, o servidor recusa com acesso negado.

## 4. Cenário C — Desconto manual mantendo faturas mensais

1. Em **Cobranças**, selecionar um aluno/plano e acionar **"Aplicar desconto"** (ou abrir o diálogo de uma mensalidade com desconto/antecipação):
   - escolher **bloco de 3 mensalidades** pendentes de R$ 800, modo **Percentual**, valor **10%**, motivo `"Desconto acordado com responsável"`, formato **"Manter faturas mensais"**.
   - **Esperado na prévia**: total original R$ 2.400, desconto R$ 240, total final R$ 2.160; cada mês R$ 800 → desconto R$ 80 → valor final R$ 720.
2. Confirmar:
   - **Esperado**: cada mensalidade exibe valor final R$ 720 com linha secundária "De R$ 800 · desconto R$ 80"; o valor final é refletido em **Visão Geral**, **Dashboard Financeiro** e no **Portal** (com indicação de desconto/original);
   - mensalidades ainda "Programada" continuam Programadas e, ao entrarem na janela, são enviadas ao Asaas já com R$ 720;
   - mensalidades já enviadas ao Asaas e pendentes têm a fatura externa atualizada para R$ 720 (sem criar segunda cobrança) e, se a atualização falhar, o desconto local permanece e fica pendência para reprocessar.
3. Testar **desconto em valor fixo** (ex.: R$ 100 em 3 mensalidades): total final = total original − R$ 100 exato, sem diferença de centavos; valor maior que o total é bloqueado com mensagem.
4. Testar **mês pago/cancelado/isento**: abrir o diálogo com um bloco que contenha um mês pago:
   - **Esperado**: o mês pago não é selecionável/fica de fora com motivo ("Mensalidade paga"); apenas os pendentes são incluídos.
5. **Remover desconto**: em um mês com desconto ainda pendente, acionar "Remover desconto", informar motivo e confirmar:
   - **Esperado**: valor volta a R$ 800/original, cobrança externa pendente é atualizada, remoção aparece na Auditoria; mês pago com desconto não permite remoção.
6. Tentar aplicar desconto em mês coberto por cobrança antecipada ativa:
   - **Esperado**: bloqueado com orientação para cancelar a cobrança antecipada antes.

## 5. Cenário D — Cobrança antecipada consolidada com desconto (ex.: 6 meses)

1. Em **Cobranças**, selecionar **6 mensalidades** pendentes de R$ 800 (total R$ 4.800), acionar **"Aplicar desconto"**, modo **Percentual 10%**, motivo `"Pagamento de 6 meses antecipado"`, formato **"Cobrar bloco em fatura única"**:
   - **Esperado na prévia**: original R$ 4.800, desconto R$ 480, total final **R$ 4.320**; vencimento sugerido = maior data entre o 1º vencimento do bloco e hoje (editável, não aceita passado).
2. Confirmar:
   - **Esperado**: o sistema cancela no Asaas eventuais faturas individuais pendentes desses 6 meses (se existirem) e cria **uma única cobrança de R$ 4.320** com descrição `Mensalidades MM/AAAA a MM/AAAA - Escola - Aluno (pagamento antecipado com desconto)`;
   - os 6 meses ficam **"Em cobrança antecipada"** (não vencidos individualmente), com valores finais (R$ 720 cada, somando R$ 4.320);
   - cartão "Cobrança antecipada" em Cobranças e no Portal com "Abrir fatura"/"Copiar link".
3. Abrir o link e simular o pagamento no Asaas Sandbox (Pix/boleto conforme recurso do Sandbox) e aguardar o webhook:
   - **Esperado**: o grupo passa a **Paga** e os **6 meses** ficam **Paga** no SGE e no Portal, com a mesma data/forma (`Asaas`); evento repetido do webhook não altera nada nem duplica pagamento.
4. Repetir os passos 1–2 em outro bloco e **cancelar a cobrança antecipada** (ação no cartão/grupo, com motivo e confirmação):
   - **Esperado**: cobrança é cancelada no Asaas; os meses são desvinculados, voltam a pendentes/programados preservando os valores finais (desconto mantido) e o grupo fica "Cancelada";
   - grupo pago não pode ser cancelado (ação indisponível/erro claro).
5. **Falha do provedor** (opcional): simular indisponibilidade temporária (ex.: chave inválida no teste) ao criar a cobrança consolidada:
   - **Esperado**: o grupo fica em "Erro de sincronização" com motivo sanitizado, os meses/desconto permanecem vinculados e "Reprocessar" conclui sem duplicar a cobrança ao normalizar o provedor.
6. **Baixa manual em mês de grupo pendente**: registrar pagamento em dinheiro de um dos meses de uma cobrança antecipada ainda pendente:
   - **Esperado**: a cobrança consolidada pendente é cancelada no provedor, o mês pago fica Pago e os demais meses são desagrupados e permanecem pendentes com seus valores finais (a secretaria pode reagrupar se quiser).

## 6. Cenário E — Página de Cobranças e visão geral

1. Conferir a coluna **Asaas** em Cobranças: "Programada" (com data de disponibilidade), "Preparando fatura", "Enviada ao Asaas", "Paga no Asaas", "Erro de sincronização", "Em cobrança antecipada" (quando coberto).
   - **Esperado**: "Programada" e "Em cobrança antecipada" têm rótulo + ícone (não dependem só de cor), não exibem "Reprocessar" em "Preparando fatura" e são operáveis por teclado.
2. Conferir no celular (ou janela estreita): ações e diálogo de desconto/antecipação utilizáveis sem rolagem horizontal; tabela/lista legível com competência, valor, vencimento e situação prioritários.
3. Conferir a **Visão Geral** e o **Dashboard Financeiro** após desconto/consolidação:
   - **Esperado**: previsto/em aberto/vencido usam o valor **final**; totais do plano no Portal e na Visão Geral fecham com a soma dos meses; não há mudança de regra de previsto/recebido.

## 7. Cenário F — Regressões da spec 056/043

1. **Carência de 5 dias**: matricular aluno novo em data após o dia de vencimento e conferir primeira parcela = `max(vencimento normal, matrícula + 5 dias)`, próximo dia útil; demais parcelas no dia configurado.
2. **Recálculo de plano padrão**: em plano padrão sem pagamento/cobrança/desconto/grupo, corrigir a data de matrícula e salvar → meses recalculados e plano continua "Plano padrão".
   - **Com desconto ou cobrança antecipada**: o recálculo automático **não** ocorre e o aviso orienta ajuste manual.
3. **Configuração de faturamento**: etapas já usadas em outra configuração ativa continuam bloqueadas; segundo "Padrão geral" bloqueado; salvar configuração continua gerando planos/mensalidades das matrículas elegíveis e enfileirando apenas a janela.
4. **Envio/baixa**: baixa manual de mês já enviado cancela a cobrança externa pendente; isenção/cancelamento não geram cobrança externa.
5. **Auditoria**: aplicar/remover desconto, antecipar, criar/cancelar/reprocessar cobrança antecipada e pagamento por webhook aparecem em **Auditoria** com usuário, escola, aluno/plano, competências, valores e motivo.
6. **Desempenho**: abrir **Configuração**, **Cobranças** e **Visão Geral**, trocar escola/ano → carregamento rápido (sem chamadas ao Asaas na leitura e sem espera de ~15 s).

## 8. Critérios de aceite da entrega

- Mensalidades futuras fora de 15 dias do vencimento exibem "Programada" + data de disponibilidade no SGE e no Portal, sem ação de pagamento/preparo.
- Pelo menos uma mensalidade entrando na janela é enviada automaticamente sem clique da secretaria; descrição sem "(vencimento original: ...)".
- Antecipação manual (individual e bloco) exige confirmação, respeita permissão e reflete no Portal.
- Desconto percentual/valor fixo fecha o total exato, com motivo/autoria/auditoria, atualizando faturas individuais pendentes e preservando pagos.
- Cobrança consolidada: uma única fatura no Asaas pelo valor final, meses agrupados/desvinculados corretamente, pagamento confirmado marca todos os meses, cancelamento devolve meses à programação sem duplicar cobranças.
- Recálculo de plano padrão, carência de 5 dias, etapas sobrepostas e baixa manual sem regressão.
