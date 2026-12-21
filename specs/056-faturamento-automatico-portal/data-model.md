# Data Model: Faturamento Automático e Financeiro no Portal do Responsável

**Feature**: `056-faturamento-automatico-portal` | **Date**: 2026-12-20

Esta feature **não cria tabelas novas**. Reutiliza o domínio de faturamento/matrículas/portal existente e adiciona uma coluna de visibilidade no portal e um índice para a fila.

## 1. Alterações estruturais (migration)

### Arquivo: `supabase-migrations/patch_faturamento_automatico_portal.sql`

| Objeto | Definição | Motivo |
|--------|-----------|--------|
| `schools.portal_vis_financeiro` | `BOOLEAN NOT NULL DEFAULT TRUE` + `COMMENT` | Visibilidade do módulo Financeiro no Portal do Responsável (espelha `portal_vis_boletim` etc. da spec 040); fora do Censo por construção (campos explícitos). Ausência/migration não aplicada = default `true` no código defensivo. |
| `idx_fat_asaas_ops_fila` | índice em `faturamento_asaas_operacoes (situacao, updated_at) WHERE situacao IN ('pendente', 'erro')` | Ordenar/selecionar rapidamente operações pendentes/erro elegíveis à retentativa pelo worker, filtrando por backoff/updated_at. |

**Sem novas colunas** em `faturamento_mensalidades`, `faturamento_planos`, `faturamento_configuracoes` ou `faturamento_asaas_operacoes`. O estado `preparando` é derivado (não armazenado) a partir da existência de operação aberta (`pendente`/`processando`) para a mensalidade. A distinção de operações automáticas é feita por `payload.origem = 'automatica'` (JSONB já existente).

## 2. Entidades e relacionamentos

### Configuração de Faturamento (`faturamento_configuracoes` — existente)
- **Campos relevantes**: `id`, `school_id`, `ano_letivo_id`, `titulo`, `etapa_ids` (array de etapas; `NULL` = padrão geral), `valor_mensalidade`, `dia_vencimento`, `mes_inicial`, `mes_final`, `ativo`.
- **Relações**: pertence a uma escola (`school_id`) e ano letivo; usada pela geração automática; `etapa_ids` resolve configuração mais específica por matrícula/etapa.
- **Regras**: ao salvar/ativar, dispara geração automática para matrículas ativas elegíveis do ano/unidade sem plano; alterações não recalculam planos existentes. Ambiguidade (mais de uma configuração cobrindo a mesma etapa com mesma especificidade) não gera plano e vira pendência.

### Matrícula (`academico_matriculas` — existente)
- **Campos relevantes**: `id`, `school_id`, `aluno_id`, `turma_id`, `ano_letivo_id`, `etapa_ensino_id`, `data_matricula`, `ativo`, `situacao`, `data_saida`.
- **Relações**: aluno, turma (com `tipos_turma` para classificar AEE/complementar), ano letivo, planos (`faturamento_planos`), responsáveis (`responsavel_alunos`).
- **Regras de elegibilidade**: `ativo = true`, `situacao = 'Ativo'`, ano/unidade da configuração, não pertencer a turma AEE/complementar; mês inicial = `max(config.mes_inicial, mês(data_matricula))`; se mês inicial > `mes_final`, não gera plano (não afetada); se já existe plano, preserva; se matrícula nova chega com plano individual, preserva.

### Plano de Cobrança (`faturamento_planos` — existente)
- **Campos relevantes**: `id`, `school_id`, `matricula_id`, `ano_letivo_id`, `responsavel_id` (responsável financeiro), `valor_mensalidade`, `dia_vencimento`, `mes_inicial`, `mes_final`, `qtd_mensalidades`, `config_origem_id`, `situacao` (`ativo`/`encerrado`).
- **Relações**: 1:1 com matrícula; 1:N mensalidades; responsável financeiro opcional até regularização.
- **Regras**: geração automática nunca apaga/substitui plano existente; `responsavel_id` pode ser `null` (pendência de responsável), sem bloquear plano/mensalidades locais; quando o responsável é definido/alterado, planos ativos são atualizados e cobranças automáticas são enfileiradas após cancelamento das antigas pendentes (regra existente da spec 055 reforçada).

### Mensalidade (`faturamento_mensalidades` — existente)
- **Campos relevantes**: `id`, `plano_id`, `competencia` (`YYYY-MM-01`), `numero_parcela`, `valor`, `vencimento`, `situacao` (`pendente`|`pago`|`cancelado`|`isento`), `pago_em`, `forma_baixa`, `baixa_por`, `observacao`, `asaas_payment_id`, `asaas_status`, `asaas_ambiente`, `asaas_billing_type`, `invoice_url`, `sincronizado_em`, `asaas_lock_em`.
- **Situação derivada**: `vencida` = `situacao = 'pendente'` e `vencimento < hoje` (não armazenada); `cancelado`/`isento`/`pago` imutáveis para emissão externa.
- **Estado de fatura no portal** (derivado, não armazenado):
  - `disponivel`: `invoice_url` preenchido;
  - `preparando`: sem `invoice_url` e existe operação aberta (`pendente`/`processando`) de envio para a mensalidade no ambiente atual;
  - `sob_demanda`: pendente elegível sem operação aberta (tipicamente futura, ou ainda não enfileirada);
  - `indisponivel_cadastro`: pendente sem responsável financeiro válido (nome/CPF/contato) — orientar secretaria;
  - `nao_aplicavel`: paga/isenta/cancelada (sem fatura pendente).

### Operação de Sincronização / Fila (`faturamento_asaas_operacoes` — existente)
- **Campos**: `id`, `school_id`, `mensalidade_id` (FK SET NULL), `plano_id` (FK SET NULL), `ambiente` (`sandbox`|`producao`), `acao` (`enviar`|`atualizar`|`cancelar`), `situacao` (`pendente`|`processando`|`concluida`|`erro`), `payload` JSONB, `erro`, `tentativas`, `created_at`, `updated_at`, `processado_em`.
- **Índices existentes**: `idx_fat_asaas_ops_situacao`, `idx_fat_asaas_ops_mensalidade`, `idx_fat_asaas_ops_pendentes (school_id, ambiente, situacao)`, unique parcial `uq_fat_asaas_ops_aberta (mensalidade_id, acao, ambiente) WHERE situacao IN ('pendente','processando')`.
- **Novo índice**: `idx_fat_asaas_ops_fila (situacao, updated_at) WHERE situacao IN ('pendente','erro')`.
- **Conteúdo do payload de envio automático (snapshot)**: `{ mensalidade_id, plano_id, aluno_nome, valor, vencimento, origem: 'automatica' }` (campos já usados pelo envio manual + origem); após sucesso inclui `asaas_payment_id`/`asaas_customer_id` (comportamento existente).
- **Transições e claim**:
  - Enfileiramento: insere `pendente` se não houver operação aberta para mesma `(mensalidade_id, acao, ambiente)`; conflito de unicidade reaproveita a existente.
  - Worker: claim condicional `pendente`/`erro` elegível → `processando`; executa `executarOperacaoAsaas`; sucesso → `concluida` (`erro=null`, `processado_em`); falha → `erro` (`erro` sanitizado, `tentativas+1`).
  - Recuperação de `processando` stale (sem atualização além do limite) → considerar retomável/erro.
  - Retentativa automática: apenas operações `origem='automatica'` com `tentativas < teto` e `updated_at` anterior ao backoff; após teto permanece `erro` visível/reprocessável manualmente. Operações manuais em `erro` continuam reprocessáveis como hoje.
  - Sucesso de uma operação encerra outras operações `erro` da mesma mensalidade/ação/ambiente (regra implementada na spec 055) para não deixar badge de erro residual.

### Cliente Asaas (`faturamento_asaas_clientes` — existente)
- Mapeamento `(school_id, pessoa_id responsável financeiro, ambiente) → asaas_customer_id`, reserva com expiração e unicidade; reaproveitado entre alunos/planos. Nenhuma alteração estrutural.

### Evento de Webhook (`faturamento_asaas_eventos_webhook` — existente)
- `asaas_event_id UNIQUE`, `school_id`, `evento`, `asaas_payment_id`, `payload`, `situacao` (`recebido`|`processado`|`ignorado`|`erro`), `erro`, `recebido_em`, `processado_em`.
- Regras preservadas: idempotência por evento, pagamento confirmado/recebido marca `situacao='pago'`, `pago_em`, `forma_baixa='Asaas'`, sem regressão de pago, estorno/chargeback registra estado problemático, `DELETED` registra remoção; processamento síncrono na rota (correção da spec 055).

### Vínculo Responsável-Aluno (`responsavel_alunos` — existente)
- `responsavel_id`, `aluno_id`, `responsavel_financeiro` (único por aluno via índice parcial + RPC), `principal`, parentesco.
- **Portal**: qualquer vínculo existente autoriza visualização do Financeiro do aluno (não exige `responsavel_financeiro`); o vínculo financeiro define o responsável/pagador usado para criar cliente/cobrança no Asaas.
- **Acesso ao portal**: `people.portal_acesso_habilitado = true`; matrícula ativa na escola; módulo visível.

### Unidade Escolar / Portal (`schools` — existente + flag)
- **Campos do portal**: `portal_habilitado`, `portal_slug`, `portal_vis_boletim`, `portal_vis_frequencia`, `portal_vis_horarios`, `portal_vis_ocorrencias`, `portal_vis_comunicados`, `portal_vis_documentos`, **`portal_vis_financeiro`** (novo, default `true`).
- **Regra**: `portal_vis_financeiro = false` oculta item no menu/Início e bloqueia acesso direto com orientação; alterável apenas com permissão de edição de escolas; registro de alteração via auditoria do fluxo de Unidade Escolar.
- **Catálogo**: `src/lib/portal-modulos.ts` passa a listar `{ chave: 'financeiro', rotulo: 'Financeiro', coluna: 'portal_vis_financeiro' }`.

## 3. Regras de derivação e invariantes

### Geração automática de planos
- **Invariante 1**: no máximo 1 plano por `matricula_id` (regra existente); geração automática nunca cria segundo plano nem altera plano existente.
- **Invariante 2**: para cada plano gerado, `qtd_mensalidades = mes_final - mes_inicial + 1` e há exatamente uma mensalidade por competência do intervalo, com vencimento `calcularVencimento(ano, mês, dia_vencimento)`.
- **Invariante 3**: matrícula AEE/complementar nunca recebe plano automático geral; plano individual segue fluxo próprio.
- **Invariante 4**: matrícula sem responsável financeiro gera plano/mensalidades e pendência; nenhuma operação `enviar` é enfileirada até responsável válido.
- **Invariante 5**: salvar configuração repetidamente é idempotente; erro na inserção desfaz planos criados naquela operação (compensação já usada em `gerarPlanosEmMassa`).

### Emissão automática de cobrança externa
- **Elegibilidade**: `plano.situacao = 'ativo'`, `mensalidade.situacao = 'pendente'`, ambiente configurado atual, sem `asaas_payment_id` ativo no ambiente (ou `DELETED` pode reenviar/reconciliar), sem operação aberta conflitante, responsável financeiro válido (nome, CPF válido, e-mail ou telefone/whatsapp ≥10 dígitos). Vencimento no passado é ajustado para a data atual no payload ao Asaas (regra da spec 055).
- **Janela automática**: `vencimento <= último dia do mês corrente` (vencidas + mês corrente) para varredura; futuras entram sob demanda no portal (`prepararFaturaPortal`) ou quando alcançarem a janela.
- **Invariante 6**: no máximo uma cobrança externa ativa por mensalidade/ambiente; operações concorrentes são rejeitadas pelo lock e unique parcial; reconciliação por `externalReference = mensalidade.id` antes de criar.
- **Invariante 7**: estado local final prevalece: mensalidade paga/isentada/cancelada não gera cobrança; processador revalida antes de criar; baixa manual de mensalidade já emitida enfileira cancelamento pendente e nunca gera nova emissão.
- **Invariante 8**: falha do provedor nunca perde plano/mensalidade/operação; fica `erro` com motivo sanitizado, retentativa automática limitada e reprocessamento manual disponível.
- **Invariante 9**: pagamento confirmado (webhook) → `situacao='pago'`, `pago_em`, `forma_baixa='Asaas'`, `asaas_status` atualizado; nunca regride; duplicidade de evento não duplica nem altera.
- **Invariante 10**: baixa manual (`Registrar pagamento`) mantém comportamento: seleciona apenas pendentes, ignora as demais com orientação, grava data/forma/observação, cancela cobrança externa pendente via outbox (falha mantém baixa local + pendência visível).

### Leitura do portal
- **Invariante 11**: toda consulta do Financeiro é filtrada por aluno vinculado ao responsável e escola do portal; mensalidade só é retornada se pertencer a plano de matrícula do aluno naquela escola; o endpoint/action nunca aceita filtro arbitrário de escola/aluno sem revalidação.
- **Invariante 12**: listagem do portal é somente leitura e não chama o provedor; estados de fatura derivados localmente; "Preparando fatura" reflete operação aberta e some quando `invoice_url` aparece ou erro é tratado.
- **Invariante 13**: agrupamento por plano/ano; todas as matrículas/planos do aluno na escola são considerados (curricular + AEE/complementar); ano letivo ativo em destaque; pagas preservadas no histórico.

## 4. Rastreabilidade requisito → dados/regra

| Requisitos | Entidades/regras |
|-----------|------------------|
| FR-001–FR-010 | Configuração, Matrícula, Plano, Mensalidade; R1; invariantes 1–5 |
| FR-011–FR-023 | Mensalidade, Operação/Fila, Cliente, Evento webhook; R2–R3/R6; invariantes 6–10 |
| FR-024–FR-035 | School (`portal_vis_financeiro`), Responsável-Aluno, Plano, Mensalidade, Evento webhook; R4–R5/R7; invariantes 11–13 |
| FR-036–FR-038 | Mensalidade, Operação/Fila; invariante 10; fluxo existente `baixarMensalidades` |
| FR-039–FR-040 | Auditoria existente (`auditoria`), validações server-side em actions/cron; R2/R4/R8 |
