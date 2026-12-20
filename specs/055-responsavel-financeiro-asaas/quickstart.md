# Quickstart — Validação da entrega (Responsável Financeiro + Asaas Sandbox)

**Feature**: `055-responsavel-financeiro-asaas` | **Spec**: [spec.md](./spec.md) | **Data**: 2026-12-15

Guia de homologação manual/manual assistida. Pré-requisitos gerais:

1. Migrations aplicadas no SQL Editor do Supabase: `supabase-migrations/patch_responsavel_financeiro.sql` e `supabase-migrations/asaas_integracao.sql`.
2. `.env.local` (server-only, nunca commitar) com:
   - `ASAAS_BASE_URL=https://api-sandbox.asaas.com/v3`
   - `ASAAS_API_KEY=$aact_hmlg_...` (chave da conta Sandbox)
   - `ASAAS_WEBHOOK_TOKEN=<token aleatório longo>` (definir o mesmo `authToken` no webhook criado no Asaas)
3. Ambiente dev: `npx next dev -p 3001`; usuário com permissão de Faturamento e de Usuários (editar); superadmin ou escola com ano letivo ativo, turmas e alunos matriculados.
4. Para webhook no Sandbox: expor a aplicação por túnel HTTPS (ngrok/cloudflared) ou deploy de preview; cadastrar no Asaas Sandbox (Integrações/Webhooks) a URL `https://<host>/api/webhooks/asaas`, eventos de cobrança (`PAYMENT_RECEIVED`, `PAYMENT_CONFIRMED`, `PAYMENT_OVERDUE`, `PAYMENT_DELETED`, `PAYMENT_REFUNDED`, chargeback etc.) e o `authToken` igual a `ASAAS_WEBHOOK_TOKEN`.
5. Chave Pix cadastrada na conta Sandbox (para gerar QR Code quando testar Pix).

---

## §1 — Responsável financeiro único por aluno

1. Abrir **Usuários** e editar um aluno. Deve existir a aba **Responsáveis**.
2. Buscar e adicionar um responsável já cadastrado, escolher parentesco (Mãe/Pai/Responsável Legal). Salvar. O aluno ainda não tem responsável financeiro.
3. Adicionar um segundo responsável e marcar o primeiro como **Responsável financeiro**. Salvar.
   - **Esperado**: exatamente um vínculo marcado; o outro permanece apenas com parentesco.
4. Marcar o segundo como financeiro. Salvar e confirmar a troca (se houver plano/pendência).
   - **Esperado**: o primeiro é desmarcado; o segundo fica marcado (no máximo um por aluno).
5. Abrir o cadastro do segundo responsável → aba **Vínculos**. O vínculo com o aluno deve aparecer marcado como responsável financeiro; desmarcar lá e conferir no cadastro do aluno que o aluno volta a ficar sem responsável financeiro.
6. Tentar salvar/marcar via ação concorrente (duas abas): apenas um vínculo fica marcado (índice único/RPC).
7. Conferir em **Auditoria** registros de criação/edição/exclusão do vínculo com usuário, escola, data/hora e alteração de `responsavel_financeiro`.
8. Dado legado: alunos que tinham `principal = true` já aparecem com um responsável financeiro migrado.

## §2 — Pendência acionável de alunos sem responsável financeiro

1. Em **Faturamento → Visão Geral**, a pendência deve exibir "**N aluno(s) sem responsável financeiro**" (contagem de alunos distintos, com ou sem plano) e o botão **"Ver alunos sem responsável financeiro"**.
2. Clicar. Abre a lista com aluno, turma e plano/valor quando houver.
   - **Esperado**: todos os alunos ativos sem responsável financeiro do ano letivo selecionado aparecem; filtrar por turma e buscar por nome funciona; estado vazio próprio quando não há pendentes; filtro sem resultado tem mensagem distinta.
3. Clicar em **"Vincular responsável"** em um aluno.
   - **Esperado**: abre `/gestao-usuarios/usuarios?edit=<alunoId>&aba=responsaveis&retorno=<url do Faturamento com pendencia=sem-responsavel&escola&ano&turma>` com o cadastro do aluno aberto na aba Responsáveis e ação "Voltar ao Faturamento".
4. Adicionar/marcar um responsável financeiro e salvar. Acionar "Voltar ao Faturamento" (ou retornar à aba Faturamento).
   - **Esperado**: a Visão Geral reabre o dialog de alunos sem responsável com os filtros preservados e a lista recarregada; o aluno saiu da lista; a contagem diminuiu; se o aluno tinha plano ativo, o plano passou a ter o responsável financeiro (conferir no plano da matrícula/Cobranças).
5. Usuário somente leitura (sem permissão de editar Usuários) abre a lista: consegue visualizar, mas não vincular/editar; orientação exibida.
6. Abrir **Dashboard → aba Financeiro** (usuário com permissão de `faturamento.visao-geral`): o card/pendência "Alunos sem responsável financeiro" aparece com a contagem e o botão leva a `/faturamento?pendencia=sem-responsavel&escola=...&ano=...` com contexto preservado; em **Configuração do Dashboard**, a visualização `financeiro.pendencia-responsavel` aparece como card Ativo/Inativo e pode ser desativada/reload preservando a preferência.
7. Usuário sem `faturamento.visao-geral` não vê o card nem a opção correspondente na Configuração do Dashboard.

## §3 — Plano de cobrança usa o responsável financeiro do aluno

1. Gerar planos em massa para alunos com e sem responsável financeiro.
   - **Esperado**: alunos com responsável financeiro ativo têm `responsavel_id` preenchido com ele (inclusive após troca posterior, que atualiza planos ativos); alunos sem responsável financeiro continuam na pendência.
2. Abrir o plano de uma matrícula (card Financeiro) / dialog de plano: não existe mais Select para escolher outro responsável; é exibido o responsável financeiro do aluno; se ausente, mensagem orientando cadastrar.
3. Tentar criar plano individual de AEE/complementar para aluno sem responsável financeiro → falha orientada; com responsável financeiro → cria com esse responsável.
4. Alterar o responsável financeiro de um aluno com plano pendente já enviado ao Asaas (após §4):
   - **Esperado**: confirmação explícita; planos ativos atualizados; cobrança externa pendente cancelada (operação) para reenvio ao novo responsável; mensalidades pagas preservadas.
5. Remover o vínculo financeiro de aluno com plano ativo:
   - **Esperado**: plano volta a ficar sem responsável; novas cobranças bloqueadas; cobrança pendente enviada é cancelada; aluno reaparece na pendência.

## §4 — Enviar mensalidades ao Asaas

1. Em **Cobranças**, selecionar mensalidades pendentes de um aluno com responsável financeiro válido (nome, CPF válido, contato) e acionar **"Enviar ao Asaas"**. Confirmar.
   - **Esperado**: resumo com enviadas/ignoradas/falhas; mensalidades marcadas como "Enviada ao Asaas" com link "Abrir fatura"; `situacao` local continua Pendente (ou Vencida derivada).
2. Conferir no Asaas Sandbox: cliente criado/reutilizado (`cpfCnpj` do responsável, `externalReference = escola:pessoa`), cobrança com `billingType = UNDEFINED`, valor, vencimento e `externalReference = id da mensalidade`.
3. Reenviar a mesma mensalidade: deve ser reportada como ignorada (já enviada); nenhuma cobrança duplicada no Asaas.
4. Enviar mensalidades de dois alunos do mesmo responsável financeiro: apenas um cliente no Asaas (reaproveitado).
5. Enviar mensalidade de aluno sem responsável financeiro, responsável inativo ou sem CPF/contato válido:
   - **Esperado**: falha com motivo e próximo passo (ex.: vincular responsável / completar CPF), sem bloquear os demais itens do lote.
6. Envio individual a partir do plano da matrícula: mesmo resultado; badge/link exibidos no plano e em Cobranças.
7. Abrir o link da fatura (`invoiceUrl`) e confirmar que o Asaas oferece as formas habilitadas (Pix/boleto/cartão à vista); testar também "Copiar link" em Cobranças/plano (conteúdo copiado = fatura).

## §5 — Simular pagamento e receber webhook

1. No Sandbox, para cobrança **Pix/Boleto** (a `UNDEFINED` gera fatura e o pagador escolhe; para teste manual, se necessário crie uma cobrança `PIX`/`BOLETO` equivalente no Sandbox): acessar a cobrança e **confirmar o pagamento** na interface. Para cartão à vista, pagar a fatura com o cartão de teste `4444 4444 4444 4444`, CVV `123`, validade futura e titular fictício.
   - **Esperado**: o Asaas envia o webhook; o evento é persistido em `faturamento_asaas_eventos_webhook` e processado; a mensalidade passa a **Pago** com `pago_em` = data de pagamento, `forma_baixa = 'Asaas'`, `asaas_status` atualizado e `sincronizado_em`; indicadores de Recebido/Visão Geral/Cobranças/Dashboard refletem.
2. Reenviar o mesmo evento (duplicidade): continua Pago, sem duplicar/alterar errado; evento duplicado não é reprocessado.
3. Enviar um evento antigo de status `PENDING`/`OVERDUE` após o pagamento: o estado local **não regride** para pendente.
4. Enviar `PAYMENT_OVERDUE` para mensalidade pendente: `asaas_status = OVERDUE`, `situacao` continua `pendente` (Vencida derivada no SGE, sem estado armazenado).
5. Enviar payload sem token ou com token errado: 401 e nenhuma alteração. Payload com `id` inexistente/desconhecido: 200, evento marcado `ignorado`, sem erro permanente.
6. Estorno/chargeback (se disponível no Sandbox): mensalidade continua com histórico de pagamento, exibe estado "Estornada/Chargeback" e gera pendência na Visão Geral; clicar na pendência abre `/faturamento/cobrancas?asaasSituacao=estorno_chargeback` com o filtro aplicado e apenas as mensalidades afetadas; sem exclusão silenciosa.
7. Falha de processamento de webhook: forçar um evento a ficar `situacao='erro'` (ex.: interromper temporariamente a gravação local ou atualizar o evento no banco de testes para `erro`); reenviar o mesmo evento pelo Asaas/curl → deve ser reaberto (`situacao='recebido'`) e reprocessado (não apenas ignorado como duplicata). Alternativamente, abrir Faturamento → Visão Geral → pendência de sincronização → "Eventos de webhook com erro" e acionar "Reprocessar".
8. Reprocessamento manual de evento: como usuário com `faturamento.cobrancas` `editar` da escola, acionar "Reprocessar" no evento em `erro` → mensalidade atualizada e auditoria registrada com o usuário; usuário de outra escola/sem permissão recebe negativa; evento desconhecido sem escola só é reprocessável por superadmin.

## §6 — Alterações locais sincronizadas e reprocessamento

1. Mensalidade pendente já enviada → **Registrar pagamento** (baixa manual): baixa local concluída e cobrança externa pendente cancelada no Asaas (`DELETED`); item mostra estado coerente.
2. **Isentar** / **Cancelar** mensalidade pendente enviada: mesma cancelamento externo; item fica Isento/Cancelado localmente.
3. Alterar valor/vencimento no plano de uma mensalidade pendente enviada: cobrança no Asaas atualizada (`PUT`); link/valor refletidos; competências novas ficam "Não enviada".
4. **Saída do aluno** (Transferência/Desistência com "cancelar futuras não pagas"): futuras pendentes enviadas têm cobrança externa cancelada; pagas preservadas.
5. **Excluir plano** sem pagas e com cobrança externa pendente: cobrança cancelada; se o provedor falhar (simular token inválido/desligar rede), a operação local ocorre e a operação externa fica em **erro**, visível como pendência de sincronização; ao restaurar a configuração e acionar **Reprocessar sincronização** (na linha/plano ou no dialog de pendências de sincronização em `/faturamento?pendencia=sync-asaas`), a operação conclui sem duplicar.
6. O dialog de pendências de sincronização (`?pendencia=sync-asaas`) exibe operações `pendente`/`erro` e eventos de webhook em `erro`, com "Reprocessar" por item e estado vazio quando não há pendências; o contador da pendência `sync_asaas` na Visão Geral reflete ambos.
7. Simular falha de rede durante envio: item fica com erro de sincronização, seleção preservada; ao reprocessar, verificar que não há cobrança duplicada no Asaas (reconciliação por `externalReference`).

## §7 — Permissões, auditoria e build

1. Perfil sem `faturamento.cobrancas` não vê botão "Enviar ao Asaas" e recebe negativa do servidor ao tentar executar a action; perfil só com visualização não altera vínculos/planos.
2. Em **Auditoria**, filtrar módulo `Faturamento`: registros de envio (agregado do lote e individual), sincronização/cancelamento, processamento de webhook (usuário sistema) e reprocessamento; em `Usuários`, registros de vínculo/responsável financeiro.
3. Verificar que nenhuma chave Asaas aparece em respostas/logs/client (`grep` por `aact_` no bundle/logs) e que dados de cartão não existem em nenhuma tabela do SGE.
4. Rodar: `npx tsc --noEmit` (limpo), `npx eslint` (sem novos achados) e `npx next build` (verde).
