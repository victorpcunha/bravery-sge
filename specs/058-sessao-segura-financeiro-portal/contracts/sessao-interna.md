# Contrato — Sessão interna

**Feature**: 058-sessao-segura-financeiro-portal
**Escopo**: autenticação, vínculo de guia, presença, substituição e autorização do sistema interno.

## Transporte

| Elemento | Nome | Regra |
|---|---|---|
| Cookie de sessão | `sge_sid` | `HttpOnly`, `Secure` em produção, `SameSite=Lax`, `Path=/`; segredo opaco aleatório; hash persistido em `sessoes_internas.token_hash` |
| Token de guia | `sessionStorage['sge.aba.token']` + cabeçalho `x-sge-aba` | Gerado por guia (`crypto.randomUUID()`/aleatório); enviado em toda chamada de Server Action e na rota de saída; hash comparado com `aba_token_hash` |
| Identificador de guia não secreto | `sessionStorage['sge.aba.id']` | Usado para BroadcastChannel e diagnóstico; não autoriza sozinho |
| Canal de aviso | `BroadcastChannel('sge-sessao')` | Avisa guias da mesma origem sobre `substituida`, `encerrada`, `renovada` |

O interceptor de `fetch` adiciona `x-sge-aba` a requisições same-origin de Server Action (identificadas por `Next-Action`) e a `/api/sessao/saida`. Falha do interceptor resulta em ausência do cabeçalho e recusa no servidor (falha fechada).

## Regras de autorização

1. `obterSessaoInterna()` lê cookie + cabeçalho, verifica `token_hash` e `aba_token_hash` do mesmo registro, `status = 'ativa'`, `presenca_expira_em > now()` e `fechar_em` nulo/vencido.
2. Retorna `{ sessaoId, authUserId, pessoaId, isSuperAdmin, email, servidorAgora }`.
3. O ator nunca vem de `pessoaId`/`schoolId` do corpo da action. Se a assinatura legada ainda receber `pessoaId`, ele deve ser igual ao da sessão; divergência → `SessaoInvalidaError`.
4. Toda consulta/gravação protegida chama o guard antes de acessar dados. Não existe fallback “sem sessão” ou “pessoa não encontrada = permitido”.
5. `validarPermissao`, `validarEscolaDaPessoa` e `validarPermissaoEstrita` passam a negar quando pessoa/contexto não existir e a usar o ator da sessão.
6. Erros padronizados: `SESSAO_AUSENTE`, `SESSAO_EXPIRADA`, `SESSAO_SUBSTITUIDA`, `SESSAO_ENCERRADA`, `ABA_NAO_AUTORIZADA`, `PERMISSAO_NEGADA`, `ESCOLA_NAO_PERMITIDA`.

## Server Actions — `src/lib/actions/sessao-interna.ts`

### `iniciarLoginInterno({ identificador, senha })`

- Valida identificador (CPF ou e-mail) e senha no servidor.
- Credencial inválida ou apenas `portal_only` sem `system_access` → `{ status: 'invalido', mensagem: 'Usuário ou senha inválidos' }` (sem revelar motivo).
- Credencial válida sem sessão ativa da credencial e sem guia autenticada no cookie atual:
  - cria sessão `ativa` vinculada ao token de guia do request;
  - define cookie `sge_sid`;
  - retorna `{ status: 'autenticado', contexto }`.
- Credencial válida com sessão ativa da mesma credencial (em qualquer dispositivo) ou com sessão ativa de outra credencial no cookie deste navegador:
  - cria `sessoes_internas_confirmacoes` com token temporário (expira em 2 min);
  - não altera a sessão existente;
  - retorna `{ status: 'confirmar_substituicao', confirmacaoToken, expiraEm, mensagem }`.
- Não devolve tokens do Supabase Auth ao browser.

### `confirmarSubstituicaoInterna({ confirmacaoToken })`

- Exige token de guia do request.
- Token inválido/expirado/usado → `{ status: 'confirmacao_invalida' }` (cliente volta ao login).
- Em transação:
  - encerra a sessão anterior (`status = 'substituida'`, motivo `substituicao`, `substituida_por = nova`);
  - encerra eventual sessão da guia anterior do mesmo navegador;
  - cria nova sessão `ativa` vinculada ao token de guia atual;
  - marca confirmação como usada;
  - define novo cookie `sge_sid`.
- Retorna `{ status: 'autenticado', contexto }`.
- BroadcastChannel: publicar `{ tipo: 'substituida', sessaoAnteriorId }` para a mesma origem.

### `cancelarSubstituicaoInterna({ confirmacaoToken })`

- Marca confirmação como usada/cancelada; não altera sessão anterior; não define cookie.
- Retorna `{ status: 'cancelada' }`.

### `renovarPresencaInterna()`

- Guard de sessão.
- Atualiza `visto_em = now()`, `presenca_expira_em = now() + 120 s`, limpa `fechar_em`.
- Retorna `{ status: 'ativa', servidorAgora }` ou `{ status: 'substituida' | 'expirada' | 'encerrada' }`.
- Chamado a cada 20–30 s enquanto a guia está aberta; não é atividade de usuário e não tem relação com inatividade (fora de escopo).

### `verificarSessaoInterna()`

- Leitura leve (sem atualizar presença).
- Retorna `{ status: 'ativa' | 'substituida' | 'expirada' | 'encerrada', servidorAgora }`.
- Chamado a cada 5 s somente com a guia visível; pausa em segundo plano e revalida ao voltar.

### `obterContextoSessaoInterna()`

- Guard de sessão.
- Retorna o bootstrap único: `{ sessaoId, usuario: { authUserId, pessoaId, nomeCompleto, email, iniciais }, isSuperAdmin, escolas: [{ id, nome_escola }], schoolIds, escolaPadraoId, permissoes, anoLetivoAtivo: { id, descricao } | null }`.
- Usado após login, F5 e troca de escola; não dispara `getUserAuthInfo`, `getPessoaPorEmail`, `getPermissoesPorPessoa` no fluxo normal.
- Perfis/permissões/escolas são calculados no servidor a partir do ator; nunca de parâmetros do cliente.

### `sairSessaoInterna()`

- Guard de sessão (se já inválida, apenas limpa cookie e responde ok).
- Encerra a sessão com motivo `logout`, limpa cookie, publica `{ tipo: 'encerrada' }`.
- Retorna `{ status: 'ok' }`.

## Rota de transporte — `POST /api/sessao/saida`

- Recebe cookie `sge_sid` + cabeçalho `x-sge-aba` via `sendBeacon`/`keepalive` no `pagehide` (não em reload programático).
- Se a sessão/guia for válida e ativa: define `fechar_em = now() + 3 s`; não marca encerrada imediatamente.
- Heartbeat de reload dentro da janela limpa `fechar_em`.
- Sem heartbeat, o próximo guard/varredura converte para `encerrada`/`expirada` com motivo `fechamento_guia`.
- Retorna `204`; corpo vazio. Não contém regra de negócio além do agendamento.

## Fluxo de presença e fechamento

1. Login/confirmação → sessão `ativa`, presença `now() + 120 s`.
2. Guia visível → `verificarSessaoInterna` a cada 5 s; `renovarPresencaInterna` a cada 20–30 s.
3. `pagehide` da guia dona → `POST /api/sessao/saida`; agendar encerramento.
4. F5 → nova carga com mesmo `sge.aba.token`; heartbeat de 0–3 s limpa `fechar_em`; sessão permanece.
5. Fechar guia/navegador → sem heartbeat; `fechar_em` vence e sessão encerra; ao restaurar aba o cookie/storage podem existir, mas o servidor recusa.
6. Crash/queda → presença expira em até 120 s.
7. Outra guia/dispositivo → confirmação; ao confirmar, sessão antiga vira `substituida`; BroadcastChannel bloqueia guias da mesma origem e verificação de 5 s bloqueia as demais; qualquer operação é recusada no guard.

## Compatibilidade e migração

- Remover o uso de `getSupabaseClient()` do fluxo interno de auth (login, provider, change-password, logout).
- Migrar consultas diretas do browser interno (`bncc/*`, agenda, fila Asaas) para actions protegidas ou rota autenticada pela sessão.
- `AuthProvider` mantém a API pública `user`, `signIn`, `signOut`, `schoolId`, `isSuperAdmin`, `allSchools`, `nomeCompleto`, `iniciais`, `pessoaId`, adicionando `sessionStatus`/`sessionExpiredReason`; componentes que usam esses campos continuam funcionando.
- Páginas/ações com parâmetros legados `pessoaId`: manter assinatura quando necessário para reduzir diff, mas validar igualdade com a sessão; novas assinaturas não devem receber identidade do cliente.
