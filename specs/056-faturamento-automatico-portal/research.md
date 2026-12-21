# Research: Faturamento Automático e Financeiro no Portal do Responsável

**Feature**: `056-faturamento-automatico-portal` | **Date**: 2026-12-20

Consolida as decisões técnicas da Fase 0, resolvendo todos os pontos em aberto do `plan.md`. Não há `NEEDS CLARIFICATION` pendentes.

## R1 — Geração automática de planos e mensalidades

- **Decision**: Extrair o núcleo de resolução de elegibilidade/configuração e inserção em lote de `src/lib/actions/faturamento.ts` para um módulo server-only reutilizável (`src/lib/faturamento-automatico.ts`) e chamá-lo em dois gatilhos:
  1. `salvarConfiguracao` (criação/edição de configuração ativa) → gera planos/mensalidades de todas as matrículas ativas elegíveis do ano/unidade ainda sem plano;
  2. `createMatricula` (matrícula nova ativa) → gera o plano/mensalidades da matrícula se houver configuração aplicável, respeitando AEE/Atividade Complementar e plano individual já informado.
  O `gerarPlanosEmMassa` existente passa a compartilhar o mesmo helper de inserção em lote (sem seleção por linha), mantendo as regras de substituição/confirmação atuais. A geração é idempotente e preserva planos existentes.
- **Rationale**: As regras de negócio (configuração mais específica por etapa, ambiguidade, mês de entrada, exclusão de AEE/complementar, responsável financeiro) já existem e são testadas no fluxo atual; reutilizá-las evita regra paralela. Inserir planos/mensalidades em lote com consultas em chunks atende 300+ matrículas sem N+1 e sem depender do provedor externo (o Asaas só entra depois, na fila).
- **Alternatives considered**:
  - Disparar geração apenas pelo botão existente "Gerar planos" — rejeitado: mantém ação manual e não atende matrícula nova no meio do ano.
  - Trigger SQL no banco ao inserir matrícula/configuração — rejeitado: duplicaria regras de negócio em PL/pgSQL, dificultaria auditoria/erros amigáveis e fugiria do padrão Server Actions.
  - Recalcular planos existentes ao salvar configuração — rejeitado: viola imutabilidade/histórico (spec 043) e poderia alterar cobranças já emitidas/pagas.

## R2 — Fila durável e processamento em segundo plano

- **Decision**: Reutilizar `faturamento_asaas_operacoes` como outbox/fila e criar `src/lib/asaas-fila.ts` (server-only) com:
  - **Enfileiramento em lote** (`enfileirarCobrancasAutomaticas`): seleciona mensalidades pendentes elegíveis (plano ativo, situação local pendente, sem cobrança ativa no ambiente atual, sem operação aberta) e insere operações `enviar` em chunks, com snapshot em `payload` marcado `origem: 'automatica'`.
  - **Claim condicional**: antes de executar, a operação é reivindicada por update condicional (`pendente`/`erro` elegível → `processando`), com recuperação de `processando` antigo (stale) por `updated_at`; usa o lock por mensalidade e a reconciliação por `externalReference` já existentes em `executarOperacaoAsaas`.
  - **Retentativa/backoff**: operações `pendente` e `erro` de origem automática com `tentativas` abaixo do teto e `updated_at` anterior ao intervalo de backoff; erros de validação/cadastro não ficam em retry infinito e permanecem visíveis/reprocessáveis manualmente.
  - **Processamento limitado**: `processarFilaAsaas({limiteItens, orcamentoMs})` processa poucos itens por invocação (orçamento de tempo/lote), devolvendo contagens; nunca processa o lote inteiro dentro da ação que salvou configuração/matrícula.
  - **Gatilhos de execução**:
    1. rota fina `GET/POST /api/cron/asaas` autenticada por `CRON_SECRET`, configurada em `vercel.json` (agenda segura; fallback diário) e chamando varredura + processamento;
    2. disparo oportunista autenticado a partir das telas de gestão (após salvar configuração/matrícula e ao carregar Faturamento/Cobranças) e do polling do portal, sempre em lotes pequenos;
    3. ação de preparo sob demanda no portal para uma mensalidade específica (ver R5).
- **Rationale**: O outbox já existe, é durável e tem lock/idempotência por mensalidade/ambiente. Na Vercel, uma única solicitação não pode processar 300–1.000 chamadas ao Asaas (cada item leva segundos e há timeout/rate limits); o processamento precisa sobreviver ao fechamento da aba e ser seguro para execuções concorrentes. A rota cron fina é a única forma padronizada de agendar execução HTTP na Vercel.
- **Alternatives considered**:
  - Enviar tudo sincronamente ao salvar configuração/matrícula — rejeitado: bloqueia a UI, estoura tempo da Vercel e perde progresso em falha.
  - Usar `after()` do Next.js para disparar o processamento — rejeitado: na spec 055 o callback não foi executado em produção na Vercel (evento de webhook ficou preso); a correção precisou ser síncrona.
  - Criar nova tabela/fila dedicada — rejeitado: `faturamento_asaas_operacoes` já cobre estados, payload, tentativas, erro e unicidade de operação aberta; evita migration de estrutura pesada.
  - Supabase `pg_cron`/`pg_net` chamando o processador — considerado, mas adiciona extensão/configuração fora do repositório e um segundo padrão de agendamento; a rota cron na Vercel é explícita, versionada e testável localmente. Pode ser adicionada depois sem mudar o domínio.
  - Retry infinito automático — rejeitado: erros permanentes de cadastro/validação consumiriam cotas do Asaas; usar teto de tentativas + reprocessamento manual e reenvio em nova tentativa quando o cadastro for corrigido.

## R3 — Estratégia de emissão: janela de vencimento e sob demanda

- **Decision**: A emissão automática em segundo plano enfileira **mensalidades pendentes vencidas e do mês corrente** (vencimento até o último dia do mês corrente) de planos ativos, além de qualquer mensalidade explicitamente solicitada pelo portal. Mensalidades futuras podem ser preparadas quando o responsável consultar/solicitar a fatura no portal (preparo sob demanda) ou quando entrarem na janela de vencimento. A regra final é que qualquer mensalidade pendente exibida no portal consiga ter a fatura preparada e disponibilizada automaticamente, sem ação da secretaria.
- **Rationale**: Um plano anual gera 12 parcelas; criar todas as cobranças externas de todos os alunos no início do ano multiplicaria chamadas ao Asaas, criaria faturas que precisariam ser canceladas em saídas/trocas e sujeitaria a conta a limites de taxa. A emissão por janela/sob demanda reduz volume para ~1 mês por aluno e mantém a experiência do responsável (ele consegue pagar qualquer parcela pendente). Vencidas do ano corrente/testes também são emitidas automaticamente, atendendo o caso de configurar o faturamento tardiamente.
- **Alternatives considered**:
  - Criar todas as parcelas de todos os planos imediatamente — rejeitado por volume, limites de taxa e custo de cancelamentos futuros.
  - Criar apenas quando o responsável clicar em "Pagar" (100% lazy) — rejeitado: o requisito pede faturas automáticas para o fluxo padrão; a janela de vencimento entrega links já prontos no caso mais comum, com sob demanda apenas para futuras.

## R4 — Autorização, escopo e consulta do Financeiro no portal

- **Decision**: Seguir o padrão das actions do Portal (`src/lib/actions/portal.ts`):
  - `getFinanceiroPortal(responsavelId, alunoId, schoolId?)` valida `validarVinculoPortal(responsavelId, alunoId, schoolId)` (acesso ao portal habilitado + vínculo `responsavel_alunos` + matrícula ativa na escola) e `exigirModuloVisivel(schoolId, 'financeiro')`. A permissão **não** verifica `responsavel_financeiro`, então qualquer responsável vinculado acessa.
  - Para exibir todos os planos do aluno, buscar as matrículas do aluno na escola e os planos/mensalidades vinculados a essas matrículas (não usar apenas `buscarMatriculaReferencia`, que esconderia planos de AEE/complementar ou de outra matrícula do mesmo ano).
  - Dados de leitura vêm do banco local (`faturamento_planos`, `faturamento_mensalidades`, campos `asaas_*`/`invoice_url` e estado de sincronização), sem chamar o Asaas na listagem.
  - Para cada mensalidade pendente, derivar o estado de fatura: `disponivel` (invoice_url existe), `preparando` (operação aberta/em fila), `sob_demanda` (pendente elegível sem operação ainda; futuro ou não enfileirado), `indisponivel_cadastro` (responsável financeiro inexistente/inválido — mensagem genérica orientando secretaria); para pagas, exibir data/forma.
- **Rationale**: Reutiliza a autorização já estabelecida para o portal e o padrão de módulo visível por escola (spec 040), sem criar novo sistema de permissão. Consultar todas as matrículas do aluno corrige a limitação da matrícula de referência em alunos com AEE/complementar (spec 044). Leitura local mantém o portal rápido e não sobrecarrega o Asaas por acesso.
- **Alternatives considered**:
  - Autorizar somente o responsável financeiro — rejeitado: requisito permite qualquer vínculo; financeiro continua sendo o pagador/cliente no Asaas.
  - Consultar o Asaas para atualizar status a cada abertura do portal — rejeitado: latência, limite de requisições e risco de indisponibilidade; o webhook já mantém o estado local sincronizado.
  - Novo módulo de permissões internas para o portal — rejeitado: portal não usa perfis internos; o controle é vínculo + escola + módulo visível.

## R5 — Preparo de fatura sob demanda no portal

- **Decision**: Criar `prepararFaturaPortal(responsavelId, alunoId, mensalidadeId, schoolId?)` em `src/lib/actions/portal-financeiro.ts`. Ela revalida vínculo/módulo e confirma que a mensalidade pertence a um plano do aluno naquela escola. Se já existir `invoice_url`, retorna disponível. Se o responsável financeiro for inválido, retorna `indisponivel_cadastro` com orientação genérica. Caso contrário, garante a operação `enviar` na fila (idempotente) e executa/alimenta o processamento limitado daquela mensalidade (reutilizando claim/lock/reconciliação) até obter o link ou deixar em "preparando"/erro sanitizado.
- **Rationale**: Garante que qualquer pendência exibida no portal tenha fatura sem intervenção da secretaria, sem chamar o provedor na renderização da lista e sem permitir que responsável dispare operações de outros alunos/escolas. Em caso de provedor lento, a UI mostra "Preparando fatura" e faz polling curto; se a aba fechar, a fila/cron conclui.
- **Alternatives considered**:
  - Preparar todas as mensalidades futuras ao abrir o portal — rejeitado: geraria muitas operações/cobranças antecipadas e carga desnecessária; sob demanda por mensalidade é previsível.
  - Bloquear a página até criar a fatura — rejeitado: piora UX e pode estourar tempo com Asaas lento; o estado "Preparando fatura" atende PE-404.

## R6 — Estado de sincronização `preparando`

- **Decision**: Adicionar `preparando` ao union `SincronizacaoAsaas` em `src/lib/faturamento-tipos.ts`, com rótulo "Preparando fatura" e status visual `info`/`primary`/`muted` com ícone de progresso em `situacao-badge.tsx`; em `derivarSincronizacaoAsaas`, quando não há `asaas_payment_id` e existe operação aberta `pendente`/`processando` (de envio) sem erro, retornar `preparando`; erros continuam `erro_sincronizacao`; sem operação continua `nao_enviada`. Atualizar locais que consomem o union (badges, plano, cobranças, pendências).
- **Rationale**: Atende FR-015/PE-203/PE-404 com estado textual distinto de "não enviada" e evita que a secretaria tente reenviar manualmente enquanto a fila trabalha. O union é pequeno e centralizado.
- **Alternatives considered**:
  - Derivar o rótulo apenas na UI sem alterar o tipo — rejeitado: duplicaria regra e deixaria API/contracts ambíguos; melhor estado explícito no domínio.
  - Reutilizar `nao_enviada` com tooltip — rejeitado: não comunica que o sistema já está trabalhando.

## R7 — Visibilidade do módulo Financeiro por escola

- **Decision**: Adicionar `financeiro` ao catálogo `MODULOS_PORTAL` (`chave: 'financeiro'`, `rotulo: 'Financeiro'`, `coluna: 'portal_vis_financeiro'`), default visível (`true`) na migration, e propagar por `normalizarVisiveis`, `getEscolaPortal`, `getModulosVisiveis`, `exigirModuloVisivel`, `EscolaPortal` (tipo), `School` (`schools.ts`), schema/pill de `escola-form.tsx` (o card já itera `MODULOS_PORTAL`, então a pill entra automaticamente) e `portal-sidebar.tsx`/`aluno/page.tsx` (ITENS/acesso rápido). Ao desativar no formulário quando o portal está ativo, exibir confirmação explícita antes de salvar (PE-401). Acesso direto em `/portal/[slug]/aluno/financeiro` com módulo oculto renderiza `ModuloBloqueado`.
- **Rationale**: Reaproveita integralmente o padrão da spec 040/041 para módulos de portal, com coluna própria em `schools` (fora do Censo) e enforcement server-side já existente (`exigirModuloVisivel`). A pill no formulário não exige novo componente.
- **Alternatives considered**:
  - Tabela separada de configuração — rejeitado: uma flag booleana por escola já tem padrão consolidado em `schools` (`portal_vis_*`).
  - Deixar sempre visível sem configuração — rejeitado: requisito permite escola controlar visibilidade; consistência com os demais módulos.

## R8 — Deploy, segredo do cron e arquivos de ambiente

- **Decision**: Nova variável server-side `CRON_SECRET` documentada em `.env.example` (sem valor). A rota `/api/cron/asaas` aceita `Authorization: Bearer <CRON_SECRET>` (formato enviado pela Vercel Cron quando a env existe) e responde `503` se o segredo não estiver configurado, `401` se inválido. `vercel.json` declara o cron com agenda segura/documentada (ex.: diária `0 6 * * *`, ajustável conforme plano da conta). Mesmo sem o cron, o disparo oportunista nas telas/portal processa lotes; o cron é a rede de segurança para itens restantes. Nenhuma chave Asaas é alterada (continua Modelo A por ambiente).
- **Rationale**: Mantém segredo fora do cliente, usa recurso nativo da Vercel sem nova dependência e respeita disponibilidade/planos variados. O processamento é idempotente; executar mais vezes só acelera a drenagem.
- **Alternatives considered**:
  - Chamar endpoint público sem segredo — rejeitado: permitiria abuso/custo de chamadas Asaas.
  - Depender apenas de cron frequente — rejeitado: planos Hobby limitam frequência; combinar com disparo oportunista garante progresso imediato nas interações reais.

## R9 — Estratégia de validação e qualidade

- **Decision**: Manter o padrão do projeto: `npx tsc --noEmit`, `npx eslint` nos arquivos alterados (comparando com baseline pré-existente de `any`/`set-state-in-effect`), `npx next build` e smoke em Node para funções puras novas quando extraídas (ex.: elegibilidade por janela de vencimento, derivação do estado `preparando`, agrupamento do portal). Homologação manual em `quickstart.md` cobrindo configuração/matrícula automática, fila/Asaas Sandbox, portal, visibilidade, baixa manual e volume/idempotência.
- **Rationale**: O repositório não possui framework de testes; introduzir um seria novo padrão sem aprovação (Constituição X). Smoke de helpers puros + build + roteiro manual é o padrão das specs recentes.
- **Alternatives considered**:
  - Adicionar Vitest/Jest — rejeitado nesta entrega: nova dependência/padrão de teste exige aprovação e não é necessária para validar o escopo.

## R10 — Limites de escopo confirmados

- **Decision**: Ficam fora desta entrega: card "Histórico recente" e histórico por cobrança; notificações automáticas do Asaas/SGE (e-mail/SMS/WhatsApp); endpoints separados de QR Pix/boleto (usa-se `invoiceUrl` hospedado com Pix/boleto/cartão); parcelamento de cartão; Modelo B de credenciais/subcontas Asaas por escola; revalidação dos cenários manuais restantes da spec 055 (tratados separadamente).
- **Rationale**: Delimita escopo da spec 056 e evita conflito com decisões já registradas; essas extensões podem ser especificadas depois sem alterar o modelo de dados central.
