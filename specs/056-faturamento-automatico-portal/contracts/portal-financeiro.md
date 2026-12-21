# Contract: Portal do Responsável — Financeiro

**Feature**: `056-faturamento-automatico-portal` | **Date**: 2026-12-20

Contratos da tela e das Server Actions do módulo **Financeiro** no Portal do Responsável, incluindo visibilidade por escola e autorização server-side.

## 1. Módulo e visibilidade por escola

- `src/lib/portal-modulos.ts`:
  - `MODULOS_PORTAL` recebe `{ chave: 'financeiro', rotulo: 'Financeiro', coluna: 'portal_vis_financeiro' }`.
  - `ModuloPortal` inclui `'financeiro'`; `todosVisiveis()` retorna `financeiro: true`; `normalizarVisiveis` segue regra existente (`false` oculta; `NULL`/ausente = visível).
- `schools.portal_vis_financeiro BOOLEAN NOT NULL DEFAULT TRUE` (migration `patch_faturamento_automatico_portal.sql`).
- `src/lib/actions/portal-escola.ts`: `getEscolaPortal`, `getModulosVisiveis` e `exigirModuloVisivel` passam a ler/validar `portal_vis_financeiro`; módulo oculto lança `'Módulo indisponível no portal desta escola'` (mesmo contrato dos demais módulos).
- Configuração: `escola-form.tsx` (card "Portal do Responsável") renderiza pill "Financeiro" via iteração de `MODULOS_PORTAL`; `portal_vis_financeiro` entra no schema do formulário (`'1'`/`'0'`) e em `School` (`schools.ts`). Alteração exige `escolas/editar` (fluxo existente); formulário somente leitura para quem não pode editar. Ao desativar com portal habilitado, exige confirmação explícita (ConfirmDialog) antes de salvar.
- Navegação do portal:
  - `PortalSidebar` inclui item `{ href: '/aluno/financeiro', label: 'Financeiro', icon, modulo: 'financeiro' }`, filtrado por `escola.modulosVisiveis.financeiro !== false`.
  - Início (`aluno/page.tsx`) inclui acesso rápido "Financeiro" com a mesma regra.
  - Acesso direto a `/portal/[slug]/aluno/financeiro` com módulo oculto renderiza `ModuloBloqueado` (título "Financeiro", orientação para procurar a secretaria).

## 2. Autorização

Toda action do Financeiro do portal chama, antes de qualquer leitura/escrita:

1. `validarVinculoPortal(responsavelId, alunoId, schoolId)` — exige `people.portal_acesso_habilitado = true`, vínculo em `responsavel_alunos` para o aluno e matrícula ativa na escola do portal (`schoolId` quando provido). Não exige `responsavel_financeiro`.
2. `exigirModuloVisivel(schoolId, 'financeiro')`.
3. Para ações sobre uma mensalidade: confirma que a mensalidade pertence a um `faturamento_planos` ligado a uma matrícula do aluno naquela escola. Caso contrário, retorna erro genérico `'Acesso negado'` / não encontrado sem vazar existência.

Regras de erro:
- Sem vínculo/matrícula/módulo oculto → `'Acesso negado'` ou `'Módulo indisponível no portal desta escola'` (orientação na UI via `ModuloBloqueado`/mensagem).
- Erros técnicos do provedor nunca são exibidos crus ao responsável; UI mostra mensagem orientadora.

## 3. `getFinanceiroPortal` (`src/lib/actions/portal-financeiro.ts`)

```ts
getFinanceiroPortal(
  responsavelId: string,
  alunoId: string,
  schoolId?: string
): Promise<FinanceiroAlunoPortal>
```

- **Somente leitura**; não chama o Asaas nem cria/atualiza cobranças. Usa dados locais (`faturamento_planos`, `faturamento_mensalidades`, campos `asaas_*`/`invoice_url` e estado de sincronização via `obterEstadosSincronizacaoAsaas` ou leitura equivalente em lote).
- Considera **todas as matrículas do aluno na escola** (incluindo AEE/complementar e anos anteriores com planos), agrupando por plano/ano letivo; ano letivo ativo em destaque. Não usa apenas `buscarMatriculaReferencia`.
- Ordenação: planos/ano mais recente/ativo primeiro; dentro do plano, mensalidades por vencimento/competência; em aberto antes das pagas no bloco de destaque, sem esconder o histórico.

```ts
type EstadoFaturaPortal = 'disponivel' | 'preparando' | 'sob_demanda' | 'indisponivel_cadastro' | 'nao_aplicavel'

type FinanceiroAlunoPortal = {
  aluno: { id: string; nome: string; turmaNome: string | null }
  planos: Array<{
    id: string
    anoLetivoId: string
    anoLetivoDescricao: string
    ativoNoAno: boolean
    origem: 'padrao' | 'individual'
    valorMensalidade: number
    situacao: 'ativo' | 'encerrado'
    totais: { previsto: number; pago: number; emAberto: number }
    mensalidades: Array<{
      id: string
      competencia: string
      vencimento: string
      valor: number
      situacao: 'pendente' | 'pago' | 'cancelado' | 'isento'
      derivada: 'pendente' | 'vencida' | 'pago' | 'cancelado' | 'isento'
      pagoEm: string | null
      formaBaixa: string | null
      fatura: {
        estado: EstadoFaturaPortal
        invoiceUrl: string | null
      }
    }>
  }>
  temPreparoEmAndamento: boolean
}
```

Derivação de `fatura.estado` para mensalidade pendente/vencida:
- `invoice_url` presente e ambiente atual → `disponivel`;
- sem `asaas_payment_id`/`invoice_url` e operação aberta (`pendente`/`processando`) de envio no ambiente atual → `preparando`;
- sem operação aberta e responsável financeiro válido → `sob_demanda`;
- responsável financeiro ausente/inválido (nome, CPF, contato) → `indisponivel_cadastro`;
- situações paga/cancelada/isenta → `nao_aplicavel` (sem botão de pagar; mostrar data/forma).

Observação: para faturas `indisponivel_cadastro`, a UI mostra texto genérico orientando procurar a secretaria; o motivo técnico detalhado permanece na gestão.

## 4. `prepararFaturaPortal` (`src/lib/actions/portal-financeiro.ts`)

```ts
prepararFaturaPortal(
  responsavelId: string,
  alunoId: string,
  mensalidadeId: string,
  schoolId?: string
): Promise<{
  estado: EstadoFaturaPortal
  invoiceUrl: string | null
}>
```

Comportamento:
1. Revalida autorização/módulo/mensalidade do aluno na escola.
2. Se mensalidade não está pendente/vencida → retorna `nao_aplicavel` (sem criar cobrança).
3. Se já tem `invoice_url` no ambiente atual → retorna `disponivel`.
4. Valida responsável financeiro (`obterResponsavelFinanceiroAtivo` + `validarResponsavelParaCobranca`); inválido → `indisponivel_cadastro` (sem erro técnico, sem chamar Asaas).
5. Garante operação de envio na fila (idempotente, `origem:'automatica'`) e executa o processamento limitado escopado a essa mensalidade via `asaas-fila` (claim/lock/reconciliação existentes). Se concluir → `disponivel` com `invoice_url`; se ainda em andamento → `preparando`; se erro → `preparando`/`indisponivel_cadastro`? (erro sanitizado não exposto: retorna `sob_demanda`/mensagem de indisponível temporário e operação fica em `erro` para retentativa/reprocessamento; UI mostra "Não foi possível preparar a fatura agora — tente novamente ou procure a secretaria").
6. Nunca cria cobrança para mensalidade paga/isentada/cancelada nem em ambiente diferente do configurado.

## 5. UI do Financeiro (`financeiro-portal.tsx`)

- Cabeçalho com aluno visualizado e turma (contexto sempre visível — PE-703); sem seleção de aluno dentro da tela (usa o aluno do provider/portal); ao trocar o aluno no menu, recarrega.
- Lista de planos/anos:

  - bloco/card por plano com identificação do ano letivo e origem ("Plano padrão"/"Plano individual") quando relevante;
  - mensalidades em tabela (desktop) e cartões (mobile < 640/768): competência, vencimento, valor, situação textual + badge semântica; pagas exibem data/forma ("20/12/2026 · Asaas" ou "Dinheiro");
  - mensalidade pendente/vencida:
    - `disponivel`: botões **"Abrir fatura"** (`<a href={invoiceUrl} target="_blank" rel="noopener noreferrer">` com ícone) e **"Copiar link"** (clipboard + toast);
    - `sob_demanda`: botão **"Preparar fatura"** (ou "Abrir fatura" que chama `prepararFaturaPortal`; enquanto aguarda mostra spinner/"Preparando fatura");
    - `preparando`: badge/estado **"Preparando fatura"** + spinner; sem duplicar requisições; polling curto (a cada ~3 s) chama `getFinanceiroPortal` enquanto `temPreparoEmAndamento` for true, com limpeza no unmount e pausa quando aba inativa;
    - `indisponivel_cadastro`: badge **"Fatura indisponível"** + texto "Procure a secretaria para regularizar seu cadastro financeiro."; sem botão de pagar.
  - mensalidade paga/cancelada/isenta: badge própria e texto explicativo; sem botão de pagar.
- Estados vazios/erro: `EmptyState` para aluno sem planos/mensalidades; estado de erro com "Tentar novamente"; mensagens orientadoras; nenhum erro técnico.
- Acessibilidade: labels/aria, ícones aria-hidden, foco visível, áreas de toque ≥44 px, textos não dependem só de cor (PE-603/PE-901/PE-902).
- Nenhum formulário/dado de cartão: pagamento sempre na página do Asaas.

## 6. Integração com pagamento e baixa manual

- Webhook existente `/api/webhooks/asaas` continua atualizando `faturamento_mensalidades` (`situacao='pago'`, `pago_em`, `forma_baixa='Asaas'`, `asaas_status`); a próxima leitura do `getFinanceiroPortal` exibe "Paga" com data/forma automaticamente. Eventos duplicados/antigos não geram duplicidade/regressão.
- `baixarMensalidades` (ação "Registrar pagamento" em Cobranças, `faturamento.cobrancas` editar) permanece inalterada em contrato: grava baixa local e enfileira cancelamento da cobrança externa pendente; se o cancelamento falhar, a baixa local prevalece e a pendência de sincronização fica visível/reprocessável. O portal reflete "Paga" com a forma manual informada.
- O módulo Financeiro do portal é **somente leitura**: não expõe actions de alterar/isentar/cancelar/marcar pago/excluir; qualquer tentativa é negada por ausência de action/validação.
