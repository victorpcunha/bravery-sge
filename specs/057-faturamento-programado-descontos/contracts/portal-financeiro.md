# Contract: Portal do Responsável — Financeiro com Programada, Desconto e Cobrança Antecipada

**Feature**: `057-faturamento-programado-descontos` | **Date**: 2026-12-23

Arquivos: `src/lib/actions/portal-financeiro.ts`, `src/components/portal/financeiro-portal.tsx`, tipos em `src/lib/faturamento-tipos.ts`.

## 1. Autorização (inalterada)

- `getFinanceiroPortal(responsavelId, alunoId, schoolId?)` e `prepararFaturaPortal(responsavelId, alunoId, mensalidadeId, schoolId?)` mantêm `validarVinculoPortal` + `exigirModuloVisivel(schoolId, 'financeiro')` + validação de que a mensalidade/plano pertencem ao aluno/escola.
- Qualquer responsável vinculado ao aluno acessa (financeiro ou não); somente leitura; nenhuma ação de desconto/antecipação é exposta no portal.

## 2. Tipos

```ts
export type EstadoFaturaPortal =
  | 'disponivel' | 'preparando' | 'programada' | 'cobranca_antecipada'
  | 'sob_demanda' | 'indisponivel_cadastro' | 'nao_aplicavel'

export type MensalidadeFinanceiraPortal = {
  id: string
  competencia: string
  vencimento: string
  valor: number                  // valor final
  valorOriginal: number | null   // preenchido quando há desconto
  descontoValor: number          // 0 quando não há
  descontoPercentual: number | null
  situacao: SituacaoMensalidade
  derivada: SituacaoMensalidadeDerivada
  pagoEm: string | null
  formaBaixa: string | null
  disponivelEm: string | null    // preenchido quando fatura.estado = 'programada'
  fatura: { estado: EstadoFaturaPortal; invoiceUrl: string | null }
}

export type CobrancaAntecipadaPortal = {
  id: string
  valorOriginal: number
  descontoValor: number
  valorFinal: number
  quantidadeMensalidades: number
  competenciaInicial: string
  competenciaFinal: string
  vencimento: string
  situacao: 'pendente' | 'preparando' | 'enviada' | 'paga' | 'cancelada' | 'erro'
  invoiceUrl: string | null
  erro: string | null            // sanitizado; mensagem genérica para o responsável
  mensalidadeIds: string[]
}

export type PlanoFinanceiroPortal = {
  // campos atuais +
  cobrancasAntecipadas: CobrancaAntecipadaPortal[]
  // totais.previsto/pago/emAberto continuam somando `valor` (final)
}

export type FinanceiroAlunoPortal = {
  aluno: { id: string; nome: string; turmaNome: string | null }
  planos: PlanoFinanceiroPortal[]
  temPreparoEmAndamento: boolean // inclui grupos pendente/preparando
}
```

## 3. Derivação de estado por mensalidade em `getFinanceiroPortal`

Consulta ampliada: mensalidades selecionam `valor_original, desconto_valor, desconto_percentual, cobranca_antecipada_id`; carrega grupos vinculados (`faturamento_cobrancas_antecipadas`) em lote por plano; operações abertas incluem `enviar` (individual) e grupos `pendente`/`preparando` para `temPreparoEmAndamento`.

Para cada mensalidade `m`:
1. Se `m.situacao !== 'pendente'` → `nao_aplicavel` (pago/isentado/cancelado exibem situação local normalmente; `invoiceUrl` pode ser nulo).
2. Se `m.cobranca_antecipada_id` aponta para grupo existente com situação em `pendente|preparando|enviada|erro` → estado `cobranca_antecipada`, `invoiceUrl = null` (link/ação ficam no cartão do grupo). Se grupo `paga`, a mensalidade já estará `pago` (passo 1). Se grupo `cancelada`, `cobranca_antecipada_id` já foi limpo.
3. Fatura individual disponível (`invoice_url` && `asaas_status !== 'DELETED'` && ambiente atual compatível) → `disponivel`, `invoiceUrl`.
4. Operação aberta de envio para a mensalidade → `preparando`.
5. Sem responsável financeiro ativo/válido → `indisponivel_cadastro`.
6. `estaProgramada(vencimento, hoje)` (fora da janela de 15 dias) → `programada`, `disponivelEm = dataDisponibilidadeEnvio(vencimento)`, `invoiceUrl = null`.
7. Caso contrário → `sob_demanda` (pendente elegível ainda não enfileirado; janela aberta).

Prioridade garante que erro/estorno/pago prevaleçam quando aplicável (o estado `fatura.estado` é de pagamento; status externo problemático pode ser tratado como `indisponivel_cadastro`/`sob_demanda` conforme regra atual, sem expor detalhe técnico).

## 4. `prepararFaturaPortal`

- Revalida vínculo/módulo/aluno/escola como hoje.
- Se `m.situacao !== 'pendente'` → `{ estado: 'nao_aplicavel', invoiceUrl: null }`.
- Se coberto por grupo ativo → `{ estado: 'cobranca_antecipada', invoiceUrl: null }` (sem enfileirar; o responsável usa o link do grupo se disponível).
- Se `estaProgramada(vencimento, hoje)` → `{ estado: 'programada', invoiceUrl: null }` **sem enfileirar** (antecipação é manual da secretaria).
- Se já houver fatura individual disponível → `{ estado: 'disponivel', invoiceUrl }`.
- Caso contrário (dentro da janela): comportamento atual — valida responsável, enfileira/processa sob demanda e retorna `disponivel`/`preparando`/`indisponivel_cadastro`/`sob_demanda`.

## 5. UI (`financeiro-portal.tsx`)

- Rótulos/badges:
  - `programada` → **"Programada"** (status `info`/`muted`, ícone `CalendarClock`) + texto secundário **"Disponível para pagamento a partir de dd/mm/aaaa"**; **sem** botão "Abrir fatura"/"Copiar link"/"Preparar fatura".
  - `cobranca_antecipada` → **"Em cobrança antecipada"** (status `info`, ícone `Receipt`/`Layers`); sem ação individual.
  - `disponivel` → existente ("Fatura disponível" + Abrir/Copiar).
  - `preparando` → existente ("Preparando fatura", polling 3 s).
  - `indisponivel_cadastro` → existente ("Fatura indisponível" + orientação procurar secretaria).
- Desconto: na linha/cartão da mensalidade, valor final em destaque e texto secundário "De R$ X por R$ Y" + tooltip/detalhe com desconto e competência (nunca expor motivo interno da secretaria no portal); totais do plano usam valor final.
- Cobrança antecipada: cartão dentro do bloco do plano (antes/depois da lista de mensalidades) com:
  - título "Cobrança antecipada — N mensalidades (MM/AAAA a MM/AAAA)";
  - valores: original, desconto ("Desconto de R$ ...") e total final em destaque;
  - vencimento e situação textual ("Preparando fatura", "Disponível", "Paga", erro genérico "Não foi possível preparar a fatura. Procure a secretaria." quando `erro`);
  - botões "Abrir fatura" e "Copiar link" quando `invoiceUrl`; "Paga" com data quando `paga`;
  - meses cobertos na lista exibem badge "Em cobrança antecipada".
- Polling: `temPreparoEmAndamento` inclui grupos `pendente`/`preparando`; continua recarregando a cada 3 s e ao voltar o foco.
- Responsividade: cartões/lista já existentes; textos quebram linha sem rolagem horizontal; botões com área de toque adequada; estados com rótulo+ícone (não só cor).
- `rotuloEstadoFatura` e `EstadoFaturaBadge` em `financeiro-portal.tsx` atualizados para os novos estados.
