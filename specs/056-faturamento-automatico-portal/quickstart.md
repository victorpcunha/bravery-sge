# Quickstart: Faturamento Automático e Financeiro no Portal do Responsável

**Feature**: `056-faturamento-automatico-portal` | **Date**: 2026-12-20

Guia de validação ponta a ponta em ambiente local/preview ou produção de teste. Detalhes de contratos em [contracts](./contracts/) e modelo de dados em [data-model.md](./data-model.md).

## 1. Pré-requisitos

- Migration aplicada no SQL Editor do Supabase:
  - `supabase-migrations/patch_faturamento_automatico_portal.sql`
  - Deve adicionar `schools.portal_vis_financeiro` (default `true`) e `idx_fat_asaas_ops_fila` em `faturamento_asaas_operacoes`. Sem ela, o portal/selects que leem a flag falham.
- Variáveis server-side configuradas (`.env.local`/Vercel):
  - Asaas: `ASAAS_BASE_URL`, `ASAAS_API_KEY`, `ASAAS_WEBHOOK_TOKEN` (Sandbox para homologação).
  - Nova: `CRON_SECRET` (string aleatória longa; nunca `NEXT_PUBLIC_*`). Sem ela, `/api/cron/asaas` responde `503`.
    - **Como gerar**: use um gerenciador de senhas (32–64 caracteres) ou, no PowerShell (Windows PowerShell 5.1), rode o bloco:
      ```powershell
      $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
      $bytes = New-Object byte[] 32
      $rng.GetBytes($bytes)
      $rng.Dispose()
      -join ($bytes | ForEach-Object { $_.ToString('x2') })
      ```
    - **Onde configurar**: na Vercel em **Settings → Environment Variables** adicione `CRON_SECRET` em Production (e Preview, se testar previews) e faça novo deploy; localmente, adicione o mesmo valor em `.env.local`. A Vercel envia automaticamente `Authorization: Bearer <CRON_SECRET>` quando executa o cron; chamadas manuais usam o mesmo cabeçalho (ou `x-cron-secret`).
- Webhook Asaas apontando para `https://<host>/api/webhooks/asaas` com o token configurado e eventos de cobrança selecionados no painel Sandbox (incluindo `PAYMENT_CREATED`, `PAYMENT_UPDATED`, `PAYMENT_RECEIVED`, `PAYMENT_CONFIRMED`, `PAYMENT_OVERDUE`, `PAYMENT_DELETED`, estornos/chargeback).
- Dados de teste: uma escola com portal habilitado (`portal_habilitado=true`, `portal_slug`), ano letivo ativo, turmas/etapas, matrículas ativas com e sem responsável financeiro válido, um responsável com `portal_acesso_habilitado=true` (vinculado a 1+ alunos, sendo financeiro em um aluno e não financeiro em outro para testar ambos), e configuração de faturamento aplicável.
- Comandos de qualidade (sem test runner no projeto):
  ```bash
  npx tsc --noEmit
  npx eslint src/lib/actions/faturamento.ts src/lib/actions/faturamento-asaas.ts src/lib/actions/portal-financeiro.ts src/lib/asaas-fila.ts src/lib/faturamento-automatico.ts src/components/portal/financeiro-portal.tsx
  npx next build
  ```
  (Achados basais de `any`/set-state-in-effect já existentes não bloqueiam; não introduzir novos.)

## 2. Cenário A — Configuração gera planos e mensalidades automaticamente

1. Em **Faturamento → Configuração**, criar/ativar uma configuração válida para o ano/unidade com etapas definidas (ou padrão geral).
2. Salvar.
   - **Esperado**: `salvarConfiguracao` retorna configuração + `geracao_automatica`; toast/feedback informa planos/mensalidades gerados e eventual pendência (config ambígua/ausente, matrícula sem responsável, não afetadas).
   - Em **Cobranças**, todas as matrículas ativas elegíveis (curriculares, `situacao='Ativo'`, sem plano) passam a ter plano + mensalidades corretas; **matrículas AEE/complementares não** recebem plano automático geral.
   - Nenhuma chamada ao Asaas é necessária para essa etapa; o salvamento não fica preso aguardando o provedor.
3. Salvar a mesma configuração novamente (ou duas vezes rápido).
   - **Esperado**: idempotência — zero planos/mensalidades duplicados; planos existentes (inclusive com mensalidades pagas) intactos; nenhum valor/vencimento recalculado.
4. Alterar o valor da configuração e salvar.
   - **Esperado**: planos existentes permanecem com valores anteriores; apenas matrículas elegíveis ainda sem plano usam o novo padrão (se houver).
5. Criar uma configuração com duas regras específicas que cubram a mesma etapa (sobreposição) e salvar.
   - **Esperado**: na tela de Configuração, as etapas já usadas por outra configuração ativa do mesmo ano ficam **bloqueadas/desabilitadas** (com indicação da configuração que as utiliza); o servidor também recusa sobreposição de etapas e mais de uma configuração "Padrão geral" por ano letivo. Se existirem dados legados ambíguos, a geração continua sem criar plano e reporta a inconsistência com motivo e próximo passo.

## 3. Cenário B — Matrícula nova no meio do ano

1. Com configuração de janeiro a dezembro vigente, matricular um aluno novo em **agosto** (matrícula ativa, turma curricular, sem plano individual).
2. Salvar a matrícula em **Gestão Acadêmica → Matrículas**.
   - **Esperado**: plano + mensalidades de **agosto a dezembro** criados automaticamente; **nenhuma** mensalidade de janeiro a julho; responsável financeiro vinculado quando existir; nenhuma ação manual em Plano de Cobrança.
   - O card **Plano de Cobrança** aparece também em **Nova Matrícula** e **Editar Matrícula** para turmas curriculares: com "Não", o plano padrão é gerado automaticamente; com "Sim", é possível criar/ajustar um plano individual.
   - Em **Cobranças**, o plano aparece e as cobranças elegíveis entram na fila automática (estado "Preparando fatura" e depois "Enviada ao Asaas"/"Paga" conforme processamento/provedor).
   - **Primeira parcela (carência)**: vence na data mais tardia entre o vencimento normal do mês e **data da matrícula + 5 dias corridos**, ajustada para o próximo dia útil se cair em sábado/domingo. Ex.: matrícula em 14/07 com vencimento dia 10 → carência 19/07 (domingo) → vencimento **20/07 (segunda)**; matrícula em 14/05 → vencimento **19/05**. Se a carência cair no mês seguinte (ex.: matrícula 28/12), a data é mantida no mês seguinte. As demais parcelas seguem o dia de vencimento configurado.
3. Repetir com matrícula cujo mês de entrada seja posterior ao mês final da configuração (ex.: config jan–jun e matrícula em julho).
   - **Esperado**: matrícula salva normalmente, sem plano; reportada como não afetada.
4. Matricular aluno em turma de **AEE/Atividade Complementar** sem plano individual.
   - **Esperado**: nenhum plano geral automático; continua a regra de plano individual da matrícula. Se configurar plano individual depois (com responsável válido), ele entra no fluxo automático de cobrança.
5. Matricular aluno novo **sem responsável financeiro**.
   - **Esperado**: plano/mensalidades criados; pendência "sem responsável financeiro" visível na Visão Geral; nenhuma cobrança externa emitida; ao definir o responsável financeiro, as cobranças elegíveis entram automaticamente na fila, sem clique manual.
6. **Corrigir a data de matrícula de um plano padrão ainda sem pagamento/cobrança**: alterar a data em **Editar Matrícula** (ex.: 14/07 → 14/05) e salvar, mantendo o card em "Plano padrão" (sem alterar campos manualmente).
   - **Esperado**: o sistema recalcula automaticamente o mês inicial/final conforme a configuração (ex.: Maio–Dezembro), cria as competências faltantes e atualiza a primeira parcela pela regra de carência; o plano continua com selo **"Plano padrão"** e não aparece o aviso de divergência.
   - Se o plano já tiver mensalidade paga, cobrança enviada (`asaas_payment_id`) ou operação Asaas pendente/em erro, o recálculo automático **não** ocorre; o aviso orienta revisar o **Plano de Cobrança** e ajustar manualmente pelo botão **"Ajustar plano individualmente"** (o plano passa a ser exceção individual).
7. Abrir **Editar Matrícula** de um aluno com plano gerado pela configuração padrão.
   - **Esperado**: o card **Plano de Cobrança** exibe o selo **"Plano padrão"** e o botão **"Ajustar plano individualmente"** (não o toggle "Sim"); os campos só ficam editáveis após acionar o ajuste, e ao salvar alterações o plano passa a ser individual.
8. Salvar matrícula cuja data de entrada fique após o mês final da configuração ou cuja etapa não tenha configuração:
   - **Esperado**: nenhum plano automático é gerado; a matrícula é salva e aparece o aviso orientando configurar o plano manualmente no card **Plano de Cobrança**.

## 4. Cenário C — Emissão automática de cobranças (sem "Enviar ao Asaas")

**Objetivo**: validar que a secretaria **não precisa clicar em "Enviar ao Asaas"**: ao gerar planos/matrículas (ou ao definir o responsável financeiro), o sistema enfileira e processa as faturas sozinho em segundo plano.

1. Ter um aluno com **responsável financeiro válido** (nome, CPF válido e e-mail ou telefone) e mensalidades pendentes em aberto (vencidas ou do mês corrente).
2. Abrir **Faturamento → Cobranças** (ou alternar para a aba caso ela já estivesse aberta) e apenas observar a coluna **Asaas**, sem clicar em "Enviar ao Asaas":
   - **Esperado**: as mensalidades aparecem primeiro como **"Preparando fatura"** e, conforme o sistema processa em segundo plano, mudam automaticamente para **"Enviada ao Asaas"**, com os botões **"Abrir fatura"** e **"Copiar link"**.
   - Enquanto estiver como "Preparando fatura", **não** deve aparecer botão "Reprocessar" (a fila está trabalhando normalmente, não é erro). Ao trocar para a aba de Cobranças (ou recarregar), o sistema processa os próximos lotes da fila e atualiza a lista.
   - Caso a lista ainda mostre algumas como "Preparando fatura" logo depois de abrir, aguarde alguns segundos e atualize a página/aba: o processamento é feito em lotes para não sobrecarregar o Asaas.
   - Mensalidades futuras (meses seguintes) não geram volume antecipado; ficam disponíveis automaticamente quando entrarem na janela ou sob demanda no portal.
3. Abrir uma fatura enviada e conferir que o link leva à página hospedada do Asaas com Pix, boleto e cartão à vista.
4. (Opcional — teste técnico) Se quiser conferir o processamento em lote pelo agendador, chamar o endereço do cron no PowerShell com o segredo configurado:
   ```powershell
   curl.exe -i "https://bravery-gestao-escolar-ntvb.vercel.app/api/cron/asaas"
   curl.exe -i -H "Authorization: Bearer COLE_AQUI_O_CRON_SECRET" "https://bravery-gestao-escolar-ntvb.vercel.app/api/cron/asaas"
   ```
   - **Esperado**: sem token/segredo → `401`; com o segredo correto → `200` e um JSON com contagens (`enfileiradas`, `processadas`, `sucesso`, `falhas`, `restantes`). Esse passo não é necessário para a secretaria usar o sistema; o próprio cron da Vercel executa isso automaticamente.
5. (Opcional — tratamento de erro) Se uma cobrança falhar no Asaas (ex.: indisponibilidade momentânea), o plano/mensalidade continuam intactos e o item passa a exibir **"Erro de sincronização"** com o motivo e o botão **"Reprocessar"**; após o provedor normalizar, "Reprocessar" (ou a nova tentativa automática) conclui sem duplicar a cobrança.
6. Mensalidade paga, isentada ou cancelada localmente antes do envio **não** gera cobrança externa; se já existir cobrança pendente, ela é cancelada automaticamente.

## 5. Cenário D — Portal do Responsável: Financeiro e pagamento

1. Confirmar `portal_vis_financeiro = true` na escola (default) e portal habilitado.
2. Entrar no portal com um responsável com `portal_acesso_habilitado=true` vinculado a um aluno (`/portal/<slug>/login`).
   - **Esperado**: item **Financeiro** no menu lateral e no acesso rápido do Início.
3. Abrir **Financeiro** com um aluno vinculado que possua mensalidades pendentes e pagas.
   - **Esperado**: todas as mensalidades dos planos do aluno naquela escola são exibidas agrupadas por plano/ano (incluindo planos de matrículas distintas, como curricular e AEE/complementar), com competência, vencimento, valor e situação textual ("Pendente", "Vencida", "Paga", "Isenta", "Cancelada"); pagas exibem data e forma; ano letivo ativo em destaque.
   - Para mensalidade pendente/vencida com fatura disponível: botões **"Abrir fatura"** e **"Copiar link"**; "Abrir fatura" leva à página hospedada do Asaas com Pix/boleto/cartão à vista habilitados; "Copiar link" copia o endereço da fatura.
   - **Vencimento exibido na página do Asaas para mensalidades já vencidas**: o Asaas não aceita criar cobrança com data de vencimento no passado, por isso a fatura externa é criada com vencimento na data da emissão (hoje) — ex.: uma mensalidade do SGE vencida em 10/05 pode aparecer no Asaas com vencimento em 21/12 do ano corrente. O vencimento original continua correto no SGE; na descrição da fatura nova deve constar a competência e, quando o vencimento for ajustado, o texto `(vencimento original: dd/mm/aaaa)`. Faturas emitidas antes desse ajuste podem exibir só a competência na descrição.
   - Para mensalidade pendente futura/sob demanda: acionar "Preparar fatura" exibe **"Preparando fatura"**, enfileira/processa somente aquela mensalidade e atualiza para o link quando pronta (polling curto); sem necessidade de ação da secretaria.
4. Testar acesso com responsável **não financeiro** vinculado ao mesmo aluno:
   - **Esperado**: consegue visualizar o Financeiro do aluno e abrir/copiar a fatura normalmente (a restrição é o vínculo, não a flag financeira).
5. Testar acesso cruzado:
   - Responsável do aluno A tentando acessar/consultar aluno B sem vínculo, aluno de outra escola ou URL direta com módulo oculto → **negado pelo sistema** sem retornar dados financeiros.
6. Testar troca de aluno (responsável com 2 alunos vinculados):
   - **Esperado**: ao alternar o aluno visualizado, as mensalidades exibidas correspondem ao aluno selecionado e o cabeçalho identifica o aluno/turma.
7. Pagar uma fatura pendente no Sandbox (cartão de teste `4444 4444 4444 4444`, CVV `123`, validade futura e nome fictício; ou Pix/boleto/simulação conforme interface do Sandbox).
   - **Esperado**: o pagamento é confirmado no Asaas, o webhook atualiza a mensalidade; ao atualizar o Financeiro do portal e a gestão, ela aparece **"Paga"** com data e forma Asaas, sem ação da secretaria; eventos duplicados/antigos não regridem nem duplicam.
8. Validar que o portal é somente leitura e sem dados de cartão:
   - Não existe ação/controle para alterar valor, isentar, cancelar, marcar paga ou excluir; o pagamento ocorre apenas na página do Asaas; nenhum dado de cartão é enviado/armazenado pelo SGE.

## 6. Cenário E — Visibilidade do módulo Financeiro por escola

1. Com portal habilitado, abrir **Unidades Escolares → editar escola → aba Identificação → card "Portal do Responsável"**.
   - **Esperado**: pill "Financeiro" visível entre os módulos; desmarcar e salvar exige confirmação explícita quando o portal está ativo.
2. Salvar com Financeiro desativado e abrir o portal como responsável.
   - **Esperado**: item "Financeiro" some do menu e do acesso rápido do Início; abrir diretamente `/portal/<slug>/aluno/financeiro` mostra `ModuloBloqueado` com orientação, sem retornar dados financeiros.
3. Usuário sem permissão de edição de Unidades Escolares abre o cadastro da escola:
   - **Esperado**: pill/controle somente leitura; não consegue alterar/salvar.
4. Reativar o módulo e salvar; portal volta a exibir o Financeiro para os responsáveis habilitados.

## 7. Cenário F — Pagamento em dinheiro (baixa manual) e reflexo no portal

1. Com uma mensalidade pendente já emitida no Asaas (com `invoice_url`), em **Faturamento → Cobranças** selecionar a mensalidade e acionar **"Registrar pagamento"** com data, forma `Dinheiro` e observação.
2. **Esperado**:
   - mensalidade passa a **Paga** localmente com data e forma `Dinheiro`; nenhuma nova emissão automática é criada;
   - cobrança externa pendente correspondente é cancelada automaticamente (outbox); se o cancelamento falhar, a baixa local permanece, a pendência de sincronização aparece no diálogo de pendências e é retentada/reprocessável sem duplicar;
   - no portal do responsável, a mensalidade aparece **"Paga"** com a data/forma manual e sem botão de pagar/fatura pendente.
3. Mensalidades já pagas/canceladas/isentas na seleção: ignoradas com orientação, conforme regra existente.
4. Usuário sem permissão de edição de Cobranças tentando registrar pagamento: negado pelo sistema.

## 8. Cenário G — Volume, fila e desempenho

1. Preparar uma escola de teste com lote representativo (ex.: 300 matrículas/planos ou 1.000 mensalidades pendentes em aberto), aplicar configuração e medir:
   - geração local dos planos/mensalidades conclui sem travar; meta: 300 matrículas em até 5 min (sem ação por aluno);
   - a fila recebe as operações automaticamente (`faturamento_asaas_operacoes`), sem chamadas síncronas ao Asaas no salvamento.
2. Acionar ciclos da fila (cron autenticado ou `processarFilaAsaasAutomatica` em lotes) e acompanhar:
   - **Esperado**: cada invocação processa lote limitado dentro do orçamento, retornando `restantes`; não bloqueia UI/portal; após retentativas, ≥99% de sucesso; itens restantes/falhos visíveis e sem duplicidade; zero perda de operações.
3. Abrir o Portal → Financeiro de um aluno com até 24 mensalidades e medir a leitura:
   - **Esperado**: lista carrega em até 2 s em conexão padrão; refresh/visualização não cria novas cobranças externas; apenas "Preparar fatura" para pendente sob demanda pode gerar operação/cobrança daquela mensalidade, reutilizando se já existente.

## 9. Critérios de aceite da entrega

- Todos os cenários A–G aprovados (ou pendências documentadas com evidência).
- `npx tsc --noEmit` limpo, `npx next build` verde e sem novos achados de lint nos arquivos alterados.
- Nenhuma chave/token Asaas ou `CRON_SECRET` exposta em bundle/resposta/log/client; nenhum dado de cartão no SGE.
- Auditoria registrada para geração automática, enfileiramento/processamento/reprocessamento, pagamento por webhook e baixa manual, com escola/origem/resultado.
- Migration aplicada e documentada no ambiente de homologação; relatório final registra eventuais riscos/pendências.
