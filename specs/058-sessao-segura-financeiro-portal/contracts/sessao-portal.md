# Contrato — Sessão do Portal do Responsável

**Feature**: 058-sessao-segura-financeiro-portal
**Escopo**: login persistente, inatividade de 60 minutos, aviso aos 30 restantes, renovação e expiração.

## Transporte e estado

| Elemento | Regra |
|---|---|
| Cookie de portal | `sge_portal_sid`, `HttpOnly`, `Secure` em produção, `SameSite=Lax`, `Path=/`; `Max-Age` longo o suficiente para reabertura antes de 60 min (ex.: 1 dia); a validade real é `sessoes_portal.expira_em` |
| Registro | `sessoes_portal` com `ultima_atividade_em`, `expira_em`, `status`, `auth_user_id`, `person_id` |
| Sincronização entre guias | `BroadcastChannel('sge-portal-sessao')` e evento `storage` para propagar `expiraEm`/`servidorAgora`/renovação |
| Relógio | Servidor devolve `expiraEm` e `servidorAgora`; cliente calcula `restante = expiraEm - (agoraLocal + offset)` a partir desses valores |
| Independência | Cookie e tabela próprios; não compartilha sessão, cookie ou regra de guia única com o sistema interno |

## Regras temporais

- `TOTAL_INATIVIDADE = 60 min`.
- `JANELA_AVISO = 30 min restantes` (equivale a 30 min sem atividade).
- Criação/login: `ultima_atividade_em = now()`, `expira_em = now() + 60 min`.
- Atividade real (`interacao`/`navegacao`) com restante > 30 min: `ultima_atividade_em = now()`, `expira_em = now() + 60 min`.
- Atividade real com restante ≤ 30 min: **não renova**; apenas exibe timer/pop-up.
- `renovarSessaoPortal` (clique em “Continuar conectado”): renova uma vez para `now() + 60 min`, somente se a sessão ainda estiver ativa e não expirada.
- Expiração: `expira_em <= now()` → status `expirada`; operações recusadas.
- Polling, refresh de background, requisições automáticas e `obterSessaoPortalAtual` não alteram atividade.
- Abertura/reabertura/reload do portal não renova por si só; se restarem ≤ 30 min, timer/pop-up aparecem imediatamente.

## Server Actions — `src/lib/actions/sessao-portal.ts`

### `iniciarLoginPortal({ email, senha, slug })`

- Valida credenciais no Supabase Auth e exige `portal_only = true` e `person_id`.
- Cria `sessoes_portal` ativa; define cookie `sge_portal_sid`.
- Retorna `{ status: 'autenticado', sessao: { expiraEm, servidorAgora } }` ou `{ status: 'invalido', mensagem: 'Usuário ou senha inválidos' }`.
- Substitui o `signInWithPassword` direto no browser do portal.

### `obterSessaoPortalAtual()`

- Lê cookie e sessão; não renova.
- Retorna `{ autenticado: false }` ou `{ autenticado: true, expiraEm, servidorAgora, emAviso: restante <= 30 min, expirada: false }`.
- Se expirada, marca status e retorna `{ autenticado: false, motivo: 'inatividade', expirada: true }`.

### `registrarAtividadePortal({ tipo })`

- `tipo`: `interacao` | `navegacao` (eventos gerados por ação real; cliente faz throttle e nunca em timer/background).
- Guard de sessão de portal; se restante ≤ 30 min, retorna estado sem renovar.
- Caso contrário, atualiza `ultima_atividade_em`/`expira_em` e retorna `{ expiraEm, servidorAgora }`.
- Não é chamada por polling.

### `renovarSessaoPortal()`

- Ação explícita de “Continuar conectado”.
- Se sessão ativa e não expirada: atualiza para `now() + 60 min`; retorna `{ status: 'renovada', expiraEm, servidorAgora }`.
- Se expirada/revogada: retorna `{ status: 'expirada' }`; UI vai ao login com mensagem.

### `sairPortal()`

- Encerra a sessão de portal (`motivo = logout`), revoga/limpa cookie; retorna `{ status: 'ok' }`.
- Deve ser usado pelo botão “Sair agora” e pelo logout normal do portal.

### Actions de negócio do portal (existentes)

- Todas chamam `requireSessaoPortal()` e usam `person_id` da sessão; deixam de aceitar `personId` do cliente como identidade.
- Se a sessão estiver expirada, retornam erro padronizado `SESSAO_PORTAL_EXPIRADA`; UI redireciona ao login.
- O login do portal continua aceitando somente credencial de portal; credencial interna é recusada com erro genérico.

## UI e eventos

### `SessaoPortalTimer` (hero/header do portal)

- Renderiza `Sessão: XXm XXs` (mesmo padrão visual de `src/components/layout/session-timer.tsx`, com `tabular-nums`).
- Visível somente quando `0 < restante <= 30 min`.
- Atualiza a cada segundo a partir do deadline absoluto; recalcula ao `visibilitychange`, foco e evento de sincronização entre guias.
- Em `restante <= 0` dispara verificação/expiração e redirecionamento.

### `InatividadePortalDialog`

- Abre automaticamente ao cruzar 30 min restantes (ou imediatamente ao carregar se já estiver na faixa).
- Conteúdo: título, explicação, `Sessão: XXm XXs` restante, botões “Continuar conectado” (primário) e “Sair agora” (secundário/destrutivo conforme padrão de logout).
- “Continuar conectado”: chama `renovarSessaoPortal`; sucesso → fecha pop-up, limpa timer até nova faixa; falha/expirada → login.
- “Sair agora”: chama `sairPortal` → login.
- Fechar sem confirmar (`Esc`/X): não chama renovação; timer continua visível; pop-up pode ser reaberto por ação/ícone no timer; expiração segue valendo.
- Acessível: `role="alertdialog"`, foco inicial em “Continuar conectado”, foco preso no diálogo, `aria-live="polite"` no tempo (atualização no máximo a cada 30 s para leitor de tela; visual segue por segundo).

### Atividade no cliente

- Listeners globais no shell autenticado do portal: `pointerdown`, `keydown`, `touchstart`, `scroll` (passivo) e mudança de rota.
- Throttle de envio de `registrarAtividadePortal` (ex.: no máximo 1 chamada a cada 60 s).
- Ignorar eventos gerados dentro do pop-up; “Continuar conectado” é a única renovação na faixa de aviso.
- Não registrar atividade por timers, polling, animações ou carregamento inicial.

## Transições de estado

| De | Evento | Para | Efeito |
|---|---|---|---|
| — | Login válido | `ativa` | `expira_em = now()+60min` |
| `ativa` | Atividade real, restante > 30 min | `ativa` | Reinicia 60 min |
| `ativa` | 30 min restantes | `ativa` (aviso) | Timer + pop-up; atividade comum não renova |
| `ativa` (aviso) | “Continuar conectado” | `ativa` | Reinicia 60 min; fecha aviso |
| `ativa` (aviso) | Fechar pop-up | `ativa` (aviso) | Nada muda; timer continua |
| `ativa` | “Sair agora”/logout | `encerrada` | Motivo `logout`; cookie removido |
| `ativa` | `expira_em <= now()` | `expirada` | Motivo `inatividade`; próxima operação/login exige credenciais |
| `expirada` | Nova tentativa de renovar | `expirada` | Recusa e login |
