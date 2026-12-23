-- ============================================
-- BRAVERY SGE - Faturamento Programado por Mês, Antecipação Manual e Descontos
-- Spec 057: janela de envio por vencimento, desconto manual e cobrança antecipada consolidada
-- Migração aditiva. Aplicar manualmente via SQL Editor do Supabase.
-- ============================================

-- 1. Tabela de cobrança antecipada consolidada (grupo de mensalidades em uma única fatura)
CREATE TABLE IF NOT EXISTS faturamento_cobrancas_antecipadas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  plano_id UUID NOT NULL REFERENCES faturamento_planos(id) ON DELETE CASCADE,
  responsavel_id UUID NULL REFERENCES people(id) ON DELETE SET NULL,
  valor_original NUMERIC(10,2) NOT NULL CHECK (valor_original >= 0),
  desconto_valor NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (desconto_valor >= 0),
  desconto_percentual NUMERIC(5,2) NULL CHECK (desconto_percentual IS NULL OR (desconto_percentual > 0 AND desconto_percentual <= 100)),
  valor_final NUMERIC(10,2) NOT NULL CHECK (valor_final >= 0),
  quantidade_mensalidades INT NOT NULL CHECK (quantidade_mensalidades > 0),
  competencia_inicial DATE NOT NULL,
  competencia_final DATE NOT NULL,
  vencimento DATE NOT NULL,
  motivo TEXT NOT NULL,
  situacao VARCHAR(20) NOT NULL DEFAULT 'pendente'
    CHECK (situacao IN ('pendente', 'preparando', 'enviada', 'paga', 'cancelada', 'erro')),
  ambiente VARCHAR(20) NULL CHECK (ambiente IN ('sandbox', 'producao')),
  asaas_payment_id TEXT NULL UNIQUE,
  asaas_status TEXT NULL,
  asaas_billing_type TEXT NULL,
  invoice_url TEXT NULL,
  sincronizado_em TIMESTAMPTZ NULL,
  erro TEXT NULL,
  criado_por UUID NULL REFERENCES people(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (competencia_final >= competencia_inicial)
);

CREATE INDEX IF NOT EXISTS idx_fat_cob_ant_school ON faturamento_cobrancas_antecipadas(school_id);
CREATE INDEX IF NOT EXISTS idx_fat_cob_ant_plano ON faturamento_cobrancas_antecipadas(plano_id);
CREATE INDEX IF NOT EXISTS idx_fat_cob_ant_situacao ON faturamento_cobrancas_antecipadas(situacao);

DROP TRIGGER IF EXISTS faturamento_cobrancas_antecipadas_updated_at ON faturamento_cobrancas_antecipadas;
CREATE TRIGGER faturamento_cobrancas_antecipadas_updated_at
  BEFORE UPDATE ON faturamento_cobrancas_antecipadas
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE faturamento_cobrancas_antecipadas IS
  'Agrupamento de mensalidades de um plano em uma única cobrança antecipada no Asaas (com ou sem desconto), com histórico de valores e situação.';
COMMENT ON COLUMN faturamento_cobrancas_antecipadas.valor_final IS
  'Valor efetivamente cobrado no Asaas (valor_original - desconto_valor).';
COMMENT ON COLUMN faturamento_cobrancas_antecipadas.asaas_payment_id IS
  'Cobrança consolidada criada no Asaas; também usado como externalReference = id do grupo na reconciliação.';

-- 2. Colunas de desconto e vínculo do grupo em faturamento_mensalidades
ALTER TABLE faturamento_mensalidades
  ADD COLUMN IF NOT EXISTS valor_original NUMERIC(10,2) NULL,
  ADD COLUMN IF NOT EXISTS desconto_valor NUMERIC(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS desconto_percentual NUMERIC(5,2) NULL,
  ADD COLUMN IF NOT EXISTS desconto_motivo TEXT NULL,
  ADD COLUMN IF NOT EXISTS desconto_aplicado_por UUID NULL REFERENCES people(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS desconto_aplicado_em TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS cobranca_antecipada_id UUID NULL REFERENCES faturamento_cobrancas_antecipadas(id) ON DELETE SET NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'faturamento_mensalidades_desconto_valor_check'
  ) THEN
    ALTER TABLE faturamento_mensalidades
      ADD CONSTRAINT faturamento_mensalidades_desconto_valor_check CHECK (desconto_valor >= 0);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'faturamento_mensalidades_desconto_percentual_check'
  ) THEN
    ALTER TABLE faturamento_mensalidades
      ADD CONSTRAINT faturamento_mensalidades_desconto_percentual_check
      CHECK (desconto_percentual IS NULL OR (desconto_percentual > 0 AND desconto_percentual <= 100));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_fat_mens_cobranca_antecipada
  ON faturamento_mensalidades(cobranca_antecipada_id)
  WHERE cobranca_antecipada_id IS NOT NULL;

COMMENT ON COLUMN faturamento_mensalidades.valor_original IS
  'Valor antes do desconto; NULL quando não há desconto (valor é o original).';
COMMENT ON COLUMN faturamento_mensalidades.desconto_valor IS
  'Valor absoluto do desconto aplicado à mensalidade (parcela do bloco quando consolidado).';
COMMENT ON COLUMN faturamento_mensalidades.cobranca_antecipada_id IS
  'Grupo de cobrança antecipada ao qual a mensalidade está vinculada (NULL = sem grupo).';

-- 3. Extensão do outbox: prioridade/vencimento, vínculo de grupo e novas ações
ALTER TABLE faturamento_asaas_operacoes
  ADD COLUMN IF NOT EXISTS cobranca_antecipada_id UUID NULL REFERENCES faturamento_cobrancas_antecipadas(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS prioridade SMALLINT NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS vencimento DATE NULL;

-- Amplia a constraint de ação (nome padrão gerado pelo Postgres)
ALTER TABLE faturamento_asaas_operacoes
  DROP CONSTRAINT IF EXISTS faturamento_asaas_operacoes_acao_check;
ALTER TABLE faturamento_asaas_operacoes
  ADD CONSTRAINT faturamento_asaas_operacoes_acao_check
  CHECK (acao IN ('enviar', 'atualizar', 'cancelar', 'enviar_antecipada', 'cancelar_antecipada'));

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'faturamento_asaas_operacoes_prioridade_check'
  ) THEN
    ALTER TABLE faturamento_asaas_operacoes
      ADD CONSTRAINT faturamento_asaas_operacoes_prioridade_check CHECK (prioridade BETWEEN 0 AND 2);
  END IF;
END $$;

DROP INDEX IF EXISTS idx_fat_asaas_ops_fila;
CREATE INDEX IF NOT EXISTS idx_fat_asaas_ops_fila_prioridade
  ON faturamento_asaas_operacoes (situacao, prioridade, vencimento)
  WHERE situacao IN ('pendente', 'erro');

CREATE UNIQUE INDEX IF NOT EXISTS uq_fat_asaas_ops_antecipada_aberta
  ON faturamento_asaas_operacoes (cobranca_antecipada_id, acao, ambiente)
  WHERE situacao IN ('pendente', 'processando') AND cobranca_antecipada_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_fat_asaas_ops_cobranca_antecipada
  ON faturamento_asaas_operacoes(cobranca_antecipada_id)
  WHERE cobranca_antecipada_id IS NOT NULL;

-- Backfill técnico das operações existentes (vencimento a partir do snapshot em payload)
UPDATE faturamento_asaas_operacoes
SET vencimento = (payload->>'vencimento')::date
WHERE vencimento IS NULL
  AND payload ? 'vencimento'
  AND (payload->>'vencimento') ~ '^\d{4}-\d{2}-\d{2}$';

COMMENT ON COLUMN faturamento_asaas_operacoes.prioridade IS
  '0 = manual/antecipação/consolidada; 1 = janela corrente; 2 = vencidas de meses anteriores.';
COMMENT ON COLUMN faturamento_asaas_operacoes.vencimento IS
  'Vencimento de referência para ordenação da fila (snapshot do payload).';

-- 4. Recurso de permissão: aplicar desconto / antecipar / cobrança consolidada
INSERT INTO recursos (codigo, nome, modulo) VALUES
  ('faturamento.descontos', 'Faturamento — Descontos e Antecipação', 'Faturamento')
ON CONFLICT (codigo) DO NOTHING;

-- Auto-grant aos perfis que já editam Cobranças
INSERT INTO perfis_permissoes (school_id, perfil_id, recurso_id, visualizar, criar, editar, excluir)
SELECT pp.school_id, pp.perfil_id, r.id, true, true, true, true
FROM perfis_permissoes pp
JOIN recursos r_base ON r_base.id = pp.recurso_id
CROSS JOIN recursos r
WHERE r_base.codigo = 'faturamento.cobrancas'
  AND pp.editar = true
  AND r.codigo = 'faturamento.descontos'
ON CONFLICT (perfil_id, recurso_id) DO NOTHING;
