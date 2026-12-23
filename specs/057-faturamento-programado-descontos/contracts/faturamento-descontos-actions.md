# Contract: Server Actions de desconto, antecipação e cobrança consolidada

**Feature**: `057-faturamento-programado-descontos` | **Date**: 2026-12-23

Arquivo: `src/lib/actions/faturamento-descontos.ts` (`'use server'`; apenas funções async exportadas; helpers puros em `src/lib/faturamento-descontos-calculo.ts`).

## 1. Permissões e escopo (todas as ações)

- Leitura de meses elegíveis: `faturamento.cobrancas` `visualizar` + escopo de escola (padrão `validarEscolaDoItem`/`validarEscolaDaPessoa`) e `pessoaId` autenticado.
- Escrita (aplicar/remover desconto, antecipar, criar/cancelar/reprocessar consolidada): `validarPermissaoEstrita(pessoaId, 'faturamento.descontos', 'editar')` + validação de escola no servidor.
- Superadmin segue o fluxo existente (valida identidade + `validarSuperAdmin` quando não houver escola; `schoolId` obrigatório nas ações de plano).
- Erros lançados em português, acionáveis (`Error` com mensagem; `proximoPasso` quando couber ao provedor). Nenhuma permissão confiada ao cliente.

## 2. Tipos de entrada/saída (públicos)

```ts
export type ModoDesconto = 'percentual' | 'valor'
export type FormatoCobranca = 'mensal' | 'consolidada'

export type DescontoInfo = {
  valor_original: number
  desconto_valor: number
  desconto_percentual: number | null
  valor_final: number
  motivo: string | null
  aplicado_por_nome: string | null
  aplicado_em: string | null
}

export type CobrancaAntecipadaResumo = {
  id: string
  plano_id: string
  valor_original: number
  desconto_valor: number
  desconto_percentual: number | null
  valor_final: number
  quantidade_mensalidades: number
  competencia_inicial: string
  competencia_final: string
  vencimento: string
  motivo: string
  situacao: 'pendente' | 'preparando' | 'enviada' | 'paga' | 'cancelada' | 'erro'
  asaas_status: string | null
  invoice_url: string | null
  erro: string | null
  criado_por_nome: string | null
  created_at: string
}

export type MensalidadeElegivelAjuste = {
  id: string
  competencia: string
  vencimento: string
  valor: number
  valor_original: number | null
  desconto_valor: number
  situacao: 'pendente' | 'pago' | 'cancelado' | 'isento'
  derivada: 'pendente' | 'pago' | 'cancelado' | 'isento' | 'vencida'
  programada: boolean
  disponivel_em: string | null
  elegivel_desconto: boolean
  motivo_inelegivel: string | null
  cobranca_antecipada_id: string | null
}

export type PreviaDesconto = {
  total_original: number
  desconto_total: number
  total_final: number
  itens: Array<{
    mensalidade_id: string
    competencia: string
    valor_original: number
    desconto_valor: number
    valor_final: number
    percentual: number | null
  }>
  vencimento_sugerido: string | null // preenchido no formato consolidada
}
```

## 3. Ações

### `listarMensalidadesElegiveisAjuste(planoId: string, pessoaId?: string | null): Promise<{ plano: PlanoResumo; mensalidades: MensalidadeElegivelAjuste[] }>`

- Valida permissão de leitura/escopo; carrega plano + mensalidades + grupo ativo.
- `elegivel_desconto = true` somente se `situacao='pendente'` e sem grupo ativo (`cobranca_antecipada_id` de grupo em `pendente|preparando|enviada|erro`) e sem `asaas_status` pago/estorno/chargeback.
- `programada`/`disponivel_em` derivados por `estaProgramada`/`dataDisponibilidadeEnvio`.
- `motivo_inelegivel` textual (ex.: "Mensalidade paga", "Mensalidade incluída em cobrança antecipada", "Mensalidade cancelada").
- Ordenado por `competencia ASC`.

### `previsualizarDesconto(input): Promise<PreviaDesconto>`

```ts
input: {
  schoolId: string
  planoId: string
  mensalidadeIds: string[]
  modo: ModoDesconto
  valor: number
  formato: FormatoCobranca
  vencimentoConsolidada?: string | null
  pessoaId?: string | null
}
```

- Valida permissão de escrita/escopo; exige `mensalidadeIds` não vazio, todos do plano/escola informados, todos `elegivel_desconto`.
- `modo='percentual'`: `0 < valor <= 100`; `modo='valor'`: `0 < valor <= total_original` (erro "Desconto maior que o total selecionado").
- Calcula distribuição (ver `data-model.md` D1) e, se `formato='consolidada'`, `vencimento_sugerido = max(data do 1º vencimento do bloco, hoje)`; se informado `vencimentoConsolidada`, valida `>= hoje` (erro "Vencimento não pode ser anterior à data atual").
- Não grava nada.

### `aplicarDesconto(input): Promise<ResultadoDesconto>`

```ts
input: {
  schoolId: string
  planoId: string
  mensalidadeIds: string[]
  modo: ModoDesconto
  valor: number
  motivo: string
  formato: FormatoCobranca
  vencimentoConsolidada?: string | null
  pessoaId?: string | null
}
```

- `motivo` obrigatório e `trim().length >= 3` ("Informe o motivo do desconto").
- Recalcula no servidor (nunca confia na prévia do cliente).
- `formato='mensal'`:
  - atualiza cada mês (`valor_original = COALESCE(valor_original, valor_anterior)`, `desconto_valor`, `desconto_percentual` (percentual informado ou derivado), `valor = valor_original − desconto_valor`, `desconto_motivo`, `desconto_aplicado_por`, `desconto_aplicado_em`);
  - para cada mês com cobrança individual externa pendente (`asaas_payment_id` e `statusPermiteAtualizarOuCancelar`): enfileira e processa `atualizar` com `value = valor final`, `description` nova, `due_date` atual; falha do provedor não desfaz o desconto local — retorna pendência/erro sanitizado e a operação fica rastreável para reprocessar.
  - retorna `{ ok, formato: 'mensal', atualizadas, desconto_total, valor_final_total, falhas_sincronizacao: [{ mensalidade_id, motivo }] }`.
- `formato='consolidada'`: delega a `criarCobrancaAntecipada` (mesmo payload + vencimento); retorna grupo + resultado.
- Reconvalida elegibilidade dentro da transação lógica: se algum mês deixou de ser elegível (pago/coberto por outra ação) → erro com lista/motivo ("Mensalidade X não está mais elegível: ...") e **não aplica nada** (atomicidade local: valida tudo antes de gravar).
- Auditoria: 1 registro por operação em `Faturamento`, entidade `faturamento_planos`, `entidade_id = planoId`, `registro_nome = aluno`, `dados_novos = { operacao: 'desconto_aplicado', formato, modo, valor_informado, competencias: [...], valor_original_total, desconto_valor_total, valor_final_total, motivo, percentual }`.

### `removerDesconto(input: { mensalidadeIds: string[]; motivo: string; pessoaId?: string | null }): Promise<{ removidas: number; falhas_sincronizacao: ... }>`

- Exige `faturamento.descontos` `editar`; `motivo` obrigatório.
- Carrega meses; rejeita se qualquer um não estiver `pendente`, se não tiver desconto (`desconto_valor <= 0`/`valor_original IS NULL`) ou se estiver em grupo ativo (mensagem "Remova o vínculo: cancele a cobrança antecipada antes de remover o desconto"). Valida tudo antes de gravar.
- Restaura `valor = valor_original`, zera `valor_original`, `desconto_valor`, `desconto_percentual`, `desconto_motivo`, `desconto_aplicado_por`, `desconto_aplicado_em`.
- Atualiza cobranças individuais pendentes via outbox `atualizar` (valor/descrição originais); falha fica rastreável.
- Auditoria `desconto_removido` com valores anteriores/novos, competências e motivo.

### `anteciparMensalidades(input: { schoolId: string; mensalidadeIds: string[]; pessoaId?: string | null }): Promise<ResultadoAntecipacao>`

- Exige `faturamento.descontos` `editar` + escopo.
- Rejeita: vazio; mês não pendente; plano não ativo; mês em grupo ativo (mensagem "Mensalidade já está em cobrança antecipada"); responsável financeiro inexistente/inválido (mensagem com próximo passo); ambiente Asaas não configurado.
- Enfileira `enviar` com `payload.origem='manual_antecipada'`, `prioridade=0`, `vencimento`; processa imediatamente via `processarFilaAsaas({ schoolId, apenasMensalidadeId, limiteItens: 1, orcamentoMs: 15000 })` (idempotente/reconciliação).

```ts
type ResultadoAntecipacao = {
  ok: boolean
  itens: Array<{
    mensalidade_id: string
    ok: boolean
    estado: 'enviada' | 'preparando' | 'erro'
    invoice_url: string | null
    motivo?: string
    proximoPasso?: string
  }>
}
```

- Auditoria `antecipacao_cobranca` (uma por lote/plano com competências e resultado).

### `criarCobrancaAntecipada(input): Promise<{ ok: boolean; cobranca: CobrancaAntecipadaResumo; erro?: string }>`

```ts
input: {
  schoolId: string
  planoId: string
  mensalidadeIds: string[]
  desconto?: { modo: ModoDesconto; valor: number } | null
  motivo: string
  vencimento?: string | null
  pessoaId?: string | null
}
```

- Exige `faturamento.descontos` `editar`; `motivo` obrigatório (também para antecipação sem desconto); `mensalidadeIds` não vazio, todos do mesmo plano/escola, todos pendentes/elegíveis (sem grupo ativo, sem cobrança individual paga); se algum inelegível → erro antes de gravar.
- Calcula totais e distribuição (com desconto ou zero); `vencimento = input.vencimento || max(1º vencimento, hoje)`; valida `vencimento >= hoje`.
- Sequência:
  1. cria grupo `pendente` em `faturamento_cobrancas_antecipadas` (snapshot de valores/competências/motivo/responsável/criado_por);
  2. vincula meses (`cobranca_antecipada_id`) e grava campos de desconto/valor final por mês (se houver desconto; sem desconto mantém `valor_original=NULL/desconto=0`);
  3. cancela cobranças individuais externas pendentes dos meses via outbox `cancelar` (processando antes de prosseguir) e encerra operações `enviar` abertas desses meses; se cancelamento falhar → grupo vai a `erro`/`pendente` com motivo, não cria consolidada e retorna erro acionável (sem cobrança duplicada);
  4. enfileira `enviar_antecipada` (`prioridade=0`, `vencimento`, `cobranca_antecipada_id`) e processa imediatamente (`processarFilaAsaas`/execução da operação);
  5. retorna grupo atualizado (`preparando`/`enviada`/`erro`).
- Auditoria `cobranca_antecipada_criada` com competências, valor original, desconto, valor final, motivo, vencimento, formato, resultado do envio.

### `cancelarCobrancaAntecipada(input: { id: string; motivo: string; pessoaId?: string | null }): Promise<{ ok: boolean; estado: 'cancelada'; mensalidades_desvinculadas: number }>`

- Exige `faturamento.descontos` `editar`; motivo obrigatório.
- Rejeita grupo inexistente, `paga` ("Cobrança antecipada paga não pode ser cancelada") ou já `cancelada`.
- Se houver `asaas_payment_id` cancelável: enfileira/processa `cancelar_antecipada`; em sucesso marca grupo `cancelada`/`asaas_status='DELETED'`, desvincula meses (mantendo `valor`, `valor_original`, `desconto_*`), audita `cobranca_antecipada_cancelada`. Se falha do provedor: grupo permanece com erro/estado atual e retorna motivo.
- Se não houver cobrança externa: marca `cancelada` local e desvincula meses (mesmo fluxo).

### `reprocessarCobrancaAntecipada(input: { id: string; pessoaId?: string | null }): Promise<{ ok: boolean; estado: string; motivo?: string }>`

- Exige `faturamento.descontos` `editar`; reabre operação em `erro`/grupo `erro` para `pendente` e executa (padrão `reprocessarSincronizacaoAsaas`); audita `reprocessar_cobranca_antecipada`.

## 4. Efeitos em ações existentes (contratos de integração)

- `listarCobrancas` (`faturamento.ts`): `CobrancaItem` ganha `desconto: DescontoInfo | null` e `cobrancaAntecipada: (CobrancaAntecipadaResumo & { ambiente_atual_ok?: boolean }) | null`; seleciona novas colunas; resolução de nomes de autores em lote; sem N+1.
- `getPlanoPorMatricula`: `mensalidades[]` ganha `valor_original`, `desconto_valor`, `desconto_percentual`, `desconto_motivo`, `cobranca_antecipada_id`; `PlanoDetalhado` ganha `cobrancasAntecipadas: CobrancaAntecipadaResumo[]`.
- `baixarMensalidades` / `isentarMensalidades` / `cancelarMensalidades`: se mês estiver em grupo ativo pendente, cancela o grupo (`cancelarCobrancaAntecipada` interno com motivo da baixa/mudança de situação) e desvincula os meses antes de aplicar a situação; se grupo pago, mês já está pago e é ignorado como não pendente. Retorno mantém campos atuais (`baixadas`, `ignoradas`, `comCobrancaExterna`).
- `excluirPlano` / `tratarSaidaMatricula`: cancela grupos ativos pendentes do plano antes de encerrar/excluir; meses pagos preservados.
- `atualizarPlano`: bloqueia alteração de `valor_mensalidade`/`mes_inicial`/`mes_final` se houver grupo ativo (`pendente|preparando|enviada|erro`) no plano ("Cancele a cobrança antecipada antes de alterar o plano"); não sobrescreve `valor`/vencimento de meses com desconto (`valor_original IS NOT NULL`/`desconto_valor > 0`); permite alterações que não afetem esses meses.
- `tentarRecalcularPlanoPadrao` (`matriculas-plano.ts`): retorna `false` se plano tiver qualquer mês com desconto ou grupo antecipado (ativo ou histórico vinculado) ou operação de grupo aberta.
- `enviarMensalidadesAsaas`/`enviarCobrancaMensalidadeAsaas` (`faturamento-asaas.ts`): continuam disponíveis para envio manual excepcional; se mensalidade coberta por grupo ativo → rejeitar com orientação (não criar cobrança individual duplicada).
- Webhook e reprocessamento: cobertos em `contracts/faturamento-programado-fila.md`.
