-- ============================================
-- BRAVERY SGE — Integração de Faturamento com Asaas (spec 055)
-- ============================================

-- 1. Extensão das mensalidades para sincronização com o provedor
ALTER TABLE faturamento_mensalidades
  ADD COLUMN IF NOT EXISTS asaas_ambiente TEXT
    CHECK (asaas_ambiente IS NULL OR asaas_ambiente IN ('sandbox', 'producao'));
ALTER TABLE faturamento_mensalidades
  ADD COLUMN IF NOT EXISTS asaas_billing_type TEXT;
ALTER TABLE faturamento_mensalidades
  ADD COLUMN IF NOT EXISTS asaas_lock_em TIMESTAMPTZ;

COMMENT ON COLUMN faturamento_mensalidades.asaas_ambiente IS
  'Ambiente em que a cobrança atual (asaas_payment_id) foi criada: sandbox ou producao.';
COMMENT ON COLUMN faturamento_mensalidades.asaas_billing_type IS
  'Forma de pagamento enviada na criação da cobrança (ex.: UNDEFINED), usada em atualizações.';
COMMENT ON COLUMN faturamento_mensalidades.asaas_lock_em IS
  'Lock condicional de envio (expira após 2 minutos) para evitar criação concorrente/duplicada.';
COMMENT ON COLUMN faturamento_planos.asaas_customer_id IS
  'Legado/reservado da spec 043 — não utilizado; o vínculo ativo de cliente fica em faturamento_asaas_clientes.';

-- 2. Cliente Asaas por responsável financeiro (por escola/ambiente)
CREATE TABLE IF NOT EXISTS faturamento_asaas_clientes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  pessoa_id UUID NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  ambiente TEXT NOT NULL DEFAULT 'sandbox'
    CHECK (ambiente IN ('sandbox', 'producao')),
  asaas_customer_id TEXT NULL,
  reservado_em TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_fat_asaas_clientes_pessoa
  ON faturamento_asaas_clientes (school_id, pessoa_id, ambiente);

CREATE UNIQUE INDEX IF NOT EXISTS uq_fat_asaas_clientes_customer
  ON faturamento_asaas_clientes (school_id, ambiente, asaas_customer_id)
  WHERE asaas_customer_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_fat_asaas_clientes_pessoa
  ON faturamento_asaas_clientes (pessoa_id);

DROP TRIGGER IF EXISTS faturamento_asaas_clientes_updated_at ON faturamento_asaas_clientes;
CREATE TRIGGER faturamento_asaas_clientes_updated_at
  BEFORE UPDATE ON faturamento_asaas_clientes
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE faturamento_asaas_clientes IS
  'Mapeamento responsável financeiro (people) -> cliente Asaas por escola/ambiente; reaproveitado entre alunos e planos.';

-- 3. Outbox durável de operações externas (enviar/atualizar/cancelar)
CREATE TABLE IF NOT EXISTS faturamento_asaas_operacoes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  mensalidade_id UUID NULL REFERENCES faturamento_mensalidades(id) ON DELETE SET NULL,
  plano_id UUID NULL REFERENCES faturamento_planos(id) ON DELETE SET NULL,
  ambiente TEXT NOT NULL CHECK (ambiente IN ('sandbox', 'producao')),
  acao TEXT NOT NULL CHECK (acao IN ('enviar', 'atualizar', 'cancelar')),
  situacao TEXT NOT NULL DEFAULT 'pendente'
    CHECK (situacao IN ('pendente', 'processando', 'concluida', 'erro')),
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  erro TEXT NULL,
  tentativas INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processado_em TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_fat_asaas_ops_situacao
  ON faturamento_asaas_operacoes (situacao);
CREATE INDEX IF NOT EXISTS idx_fat_asaas_ops_mensalidade
  ON faturamento_asaas_operacoes (mensalidade_id);
CREATE INDEX IF NOT EXISTS idx_fat_asaas_ops_pendentes
  ON faturamento_asaas_operacoes (school_id, ambiente, situacao)
  WHERE situacao IN ('pendente', 'erro');

-- Evita enfileirar a mesma operação aberta duas vezes para a mesma mensalidade
CREATE UNIQUE INDEX IF NOT EXISTS uq_fat_asaas_ops_aberta
  ON faturamento_asaas_operacoes (mensalidade_id, acao, ambiente)
  WHERE situacao IN ('pendente', 'processando') AND mensalidade_id IS NOT NULL;

DROP TRIGGER IF EXISTS faturamento_asaas_operacoes_updated_at ON faturamento_asaas_operacoes;
CREATE TRIGGER faturamento_asaas_operacoes_updated_at
  BEFORE UPDATE ON faturamento_asaas_operacoes
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE faturamento_asaas_operacoes IS
  'Outbox durável de sincronização com o Asaas; snapshot em payload permite reprocessar mesmo após exclusão da mensalidade/plano.';

-- 4. Eventos de webhook recebidos do Asaas (idempotência e reprocessamento)
CREATE TABLE IF NOT EXISTS faturamento_asaas_eventos_webhook (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asaas_event_id TEXT NOT NULL UNIQUE,
  school_id UUID NULL REFERENCES schools(id) ON DELETE SET NULL,
  evento TEXT NOT NULL,
  asaas_payment_id TEXT NULL,
  payload JSONB NOT NULL,
  situacao TEXT NOT NULL DEFAULT 'recebido'
    CHECK (situacao IN ('recebido', 'processado', 'ignorado', 'erro')),
  erro TEXT NULL,
  recebido_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processado_em TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_fat_asaas_eventos_payment
  ON faturamento_asaas_eventos_webhook (asaas_payment_id);
CREATE INDEX IF NOT EXISTS idx_fat_asaas_eventos_situacao
  ON faturamento_asaas_eventos_webhook (situacao);
CREATE INDEX IF NOT EXISTS idx_fat_asaas_eventos_school
  ON faturamento_asaas_eventos_webhook (school_id);

COMMENT ON TABLE faturamento_asaas_eventos_webhook IS
  'Eventos de webhook do Asaas persistidos antes do processamento (at-least-once / idempotência por asaas_event_id).';
