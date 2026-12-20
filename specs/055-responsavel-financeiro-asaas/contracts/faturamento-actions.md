# Contracts — Server Actions e Tipos (spec 055)

Convenções: `'use server'` só exporta funções async; ações mutáveis recebem `pessoaId?: string | null` como último parâmetro, validam permissão com `validarPermissaoEstrita` + escopo de escola com `validarEscolaDaPessoa`/regras existentes; erros são `throw new Error('mensagem amigável')` sem vazar SQL/segredos. Helpers puros ficam em módulos neutros (`src/lib/*.ts` sem `'use server'`).

## 1. Vínculos aluno↔responsável (`src/lib/actions/people.ts`)

```ts
export type VinculoAlunoResponsavel = {
  id: string
  responsavel_id: string
  aluno_id: string
  tipo_vinculo: string
  principal: boolean
  responsavel_financeiro: boolean
  responsavel_nome: string
  responsavel_cpf: string | null
  responsavel_ativo: boolean
}

getVinculosAluno(alunoId: string): Promise<VinculoAlunoResponsavel[]>
// join responsavel_alunos + people; ordena financeiro desc, nome

buscarResponsaveis(
  schoolId: string | null,
  search: string
): Promise<{ id: string; nome_completo: string; cpf: string | null; codigo_pessoa: number }[]>
// pessoas ativas da escola com perfil contendo 'responsavel'; limite 20; busca por nome (ilike)

vincularResponsavel(
  responsavelId: string,
  alunoId: string,
  dados: Partial<ResponsavelAluno> & { responsavel_financeiro?: boolean },
  pessoaId?: string | null
): Promise<ResponsavelAluno>
// upsert do vínculo; se responsavel_financeiro === true chama RPC definir_responsavel_financeiro;
// se o aluno já tinha outro financeiro e há planos/mensalidades pendentes enviadas, chama
// sincronizarResponsavelFinanceiroDoAluno (faturamento.ts) e audita;
// valida permissão gestao-usuarios.usuarios (criar/editar conforme vínculo novo/existente)

desvincularResponsavel(responsavelId: string, alunoId: string, pessoaId?: string | null): Promise<void>
// se era financeiro, sincroniza planos do aluno (responsavel_id -> null, cancela pendentes enviadas)
// e audita; bloqueia/confirma na UI quando há pendências enviadas

definirResponsavelFinanceiro(
  alunoId: string,
  responsavelId: string,
  pessoaId?: string | null
): Promise<void>
// valida existência do vínculo, chama RPC atômica, sincroniza planos + operações Asaas,
// audita em Usuários/responsavel_alunos (anterior -> novo)
```

Regras:
- `vincularResponsavel` existente (responsável/aluno) passa a aceitar `responsavel_financeiro`; o upsert grava o vínculo com `responsavel_financeiro = false` em caso de novo vínculo e só então chama a RPC quando solicitado (evita violação do índice único parcial).
- `PessoaForm` do aluno salva os vínculos via as mesmas actions (lista em `form.vinculos`), removendo `desvincularResponsavel` no save; a aba Responsáveis do aluno não reenvia responsável financeiro sem permissão.
- Auditoria: `registrarAuditoriaPessoa` (módulo `Usuários`) com entidade `responsavel_alunos`, dados anteriores/novos incluindo `responsavel_financeiro`; sincronização de planos audita em `Faturamento` (entidade `faturamento_planos`).

## 2. Faturamento (`src/lib/actions/faturamento.ts`)

```ts
export type AlunoSemResponsavelFinanceiro = {
  aluno_id: string
  aluno_nome: string
  matricula_id: string
  turma_id: string
  turma_nome: string
  plano_id: string | null
  valor_mensalidade: number | null
  mes_inicial: number | null
  mes_final: number | null
}

listarAlunosSemResponsavelFinanceiro(
  schoolId: string | null,
  filtros: { anoLetivoId: string; turmaId?: string; busca?: string },
  pessoaId?: string | null
): Promise<{ total: number; itens: AlunoSemResponsavelFinanceiro[] }>
// valida escola + permissão de visualização em faturamento.visao-geral OU faturamento.cobrancas;
// base em acadêmico_matriculas ativas/situação Ativo do ano/escola; exclui alunos com
// responsável_financeiro ativo; retorna também plano ativo quando existir; filtro busca nome/turma.

getVisaoGeral(schoolId, filtros) // resposta alterada:
// pendencia sem_responsavel agora: quantidade = total de ALUNOS distintos sem responsável financeiro ativo;
// ação "Ver alunos sem responsável financeiro"; href "/faturamento?pendencia=sem-responsavel";
// novas pendências: sync_asaas (operações pendente/erro + eventos de webhook em erro; ação "Ver pendências de sincronização", href "/faturamento?pendencia=sync-asaas")
// e estorno_chargeback (asaas_status problemático; ação "Ver cobranças com estorno/chargeback", href "/faturamento/cobrancas?asaasSituacao=estorno_chargeback").

listarCobrancas(...) // filtros ganham:
//   asaasSituacao?: FiltroAsaasSituacao ('todos' | 'estorno_chargeback') — filtra mensalidades com asaas_status problemático
// e os itens retornados ganham sincronizacao: StatusSincronizacaoAsaas
```

Deep link do aluno (fluxo de retorno): a UI de `/faturamento` monta
`/gestao-usuarios/usuarios?edit=<alunoId>&aba=responsaveis&retorno=<encodeURIComponent('/faturamento?pendencia=sem-responsavel&escola=...&ano=...&turma=...')>`.
A página de Usuários lê `retorno` (aceitando somente caminho interno iniciado por `/faturamento`) e o repassa ao
`PessoaForm`, que exibe a ação "Voltar ao Faturamento"; a Visão Geral lê `pendencia`, `escola`, `ano` e `turma`
via `useTabSearchParams`, reabre o dialog e recarrega a lista/contagem ao retornar/ativar a aba.

Mudanças nas actions existentes:
- `simularGeracao`/`gerarPlanosEmMassa`/`carregarResponsaveisPrincipais`: responsável buscado em `responsavel_alunos.responsavel_financeiro = true` (pessoa ativa); fallback `NULL` se não houver (a pendência cobre).
- `criarPlanoIndividual`/`atualizarPlano`/`salvarMatriculaComPlano`: ignoram `responsavel_id` vindo do client; derivam do responsável financeiro do aluno; se ausente/inativo → erro orientando cadastrar o responsável financeiro no cadastro do aluno.
- `atualizarPlano`: além do comportamento atual, enfileira operações `atualizar` (mensalidades pendentes sync com valor/vencimento alterados) e `cancelar` (competências removidas/canceladas); novas competências ficam `nao_enviada`.
- `baixarMensalidades`: após baixa local, enfileira `cancelar` para mensalidades que já tinham cobrança externa pendente.
- `isentarMensalidades`/`cancelarMensalidades`: idem (cancelar cobrança externa pendente).
- `excluirPlano`: bloqueia se houver paga (já existente); antes/depois do delete enfileira `cancelar` para cobranças externas pendentes (operações usam snapshot, sobrevivem ao cascade).
- `tratarSaidaMatricula`: enfileira `cancelar` para as futuras canceladas que tinham cobrança externa pendente.
- `getPlanoPorMatricula`: `PlanoDetalhado.mensalidades[]` ganha `sincronizacao` e `invoice_url` (derivados) e o plano ganha `responsavel_nome` vindo do responsável financeiro.

## 3. Integração Asaas (`src/lib/actions/faturamento-asaas.ts`)

```ts
export type ResultadoEnvioAsaas = {
  enviadas: number
  ignoradas: { id: string; nome: string; motivo: string }[]
  falhas: { id: string; nome: string; motivo: string; proximoPasso: string }[]
}

export type OperacaoAsaasPendente = {
  id: string
  mensalidade_id: string | null
  aluno_nome: string | null
  plano_id: string | null
  acao: 'enviar' | 'atualizar' | 'cancelar'
  situacao: 'pendente' | 'processando' | 'erro'
  erro: string | null
  tentativas: number
  created_at: string
}

enviarMensalidadesAsaas(
  ids: string[],
  pessoaId?: string | null
): Promise<ResultadoEnvioAsaas>
// permissão faturamento.cobrancas criar; valida escola de cada item via plano; máximo 500 itens;
// processa sequencialmente; resultado estruturado + auditoria agregada

enviarCobrancaMensalidadeAsaas(
  mensalidadeId: string,
  pessoaId?: string | null
): Promise<{ ok: boolean; mensalidade?: ...; motivo?: string; proximoPasso?: string }>
// permissão faturamento.cobrancas criar; escopo de escola; envio individual usado no plano/cobranças

reprocessarSincronizacaoAsaas(
  alvo: { mensalidadeId?: string; operacaoId?: string },
  pessoaId?: string | null
): Promise<{ ok: boolean; motivo?: string; proximoPasso?: string; operacao?: OperacaoAsaasPendente }>
// permissão faturamento.cobrancas editar; reexecuta operação em erro/pendente

listarOperacoesPendentesAsaas(
  schoolId: string | null,
  filtros?: { anoLetivoId?: string; limite?: number },
  pessoaId?: string | null
): Promise<OperacaoAsaasPendente[]>
// visualização faturamento.visao-geral ou faturamento.cobrancas; para pendência sync_asaas

export type EventoWebhookComErro = {
  id: string
  asaas_event_id: string
  evento: string
  asaas_payment_id: string | null
  erro: string | null
  school_id: string | null
  recebido_em: string
  tentativas_processamento?: number
}

listarEventosWebhookComErro(
  schoolId: string | null,
  pessoaId?: string | null
): Promise<EventoWebhookComErro[]>
// visualização faturamento.visao-geral ou faturamento.cobrancas (superadmin sem schoolId);
// eventos com school_id da escola (ou eventos sem escola somente para superadmin); para o dialog de pendências

reprocessarEventoWebhookAsaas(
  eventoId: string,
  pessoaId?: string | null
): Promise<{ ok: boolean; motivo?: string; proximoPasso?: string }>
// permissão faturamento.cobrancas editar; valida escola derivada (school_id/mensalidade; sem escola exige superadmin);
// reabre evento em erro (situacao='recebido', erro=NULL, processado_em=NULL) e chama processarEventoWebhookAsaas(eventoId, { forcar: true });
// audita em Faturamento com o usuário que acionou
```

## 4. Tipos compartilhados (`src/lib/faturamento-tipos.ts`)

```ts
export type SincronizacaoAsaas =
  | 'nao_enviada'
  | 'enviada'
  | 'paga'
  | 'estornada_chargeback'
  | 'erro_sincronizacao'
  | 'removida'

export type FiltroAsaasSituacao = 'todos' | 'estorno_chargeback'

export type StatusSincronizacaoAsaas = {
  estado: SincronizacaoAsaas
  rotulo: string
  invoice_url: string | null
  asaas_payment_id: string | null
  asaas_status: string | null
  sincronizado_em: string | null
  erro: string | null
  acao_pendente: 'enviar' | 'atualizar' | 'cancelar' | null
}

// CobrancaItem ganha:
//   sincronizacao: StatusSincronizacaoAsaas
//   responsavel_nome já existe
// PlanoDetalhado.mensalidades[i] ganha:
//   asaas_payment_id, invoice_url, sincronizacao: StatusSincronizacaoAsaas

// DashboardFinanceiroData ganha:
//   pendenciaResponsavelFinanceiro?: { quantidade: number; href: string }
//   (retornado somente quando o usuário pode visualizar faturamento.visao-geral; a visualização
//    `financeiro.pendencia-responsavel` é registrada em src/lib/dashboard-config.ts)

// Registrar visualização no registry src/lib/dashboard-config.ts:
// { id: 'financeiro.pendencia-responsavel', tabId: 'financeiro', label: 'Alunos sem responsável financeiro',
//   type: 'card', defaultActive: true, permissions: [FATURAMENTO_VISAO_GERAL], description/tooltip }
```

## 5. Regras contratuais

1. `enviarMensalidadesAsaas` nunca cria cobrança para mensalidade não pendente, já enviada no ambiente atual ou com responsável financeiro ausente/inativo/sem CPF/contato válidos; reporta em `ignoradas`/`falhas`.
2. Reenvio/concorrência não duplica cobrança: lock condicional + verificação de `asaas_payment_id`/`asaas_ambiente` + consulta por `externalReference` antes de criar.
3. Falha em um item não desfaz os demais; seleção do usuário é preservada na UI para nova tentativa.
4. Toda chamada externa bem-sucedida persiste os campos `asaas_*`/`sincronizado_em` e atualiza estado de sincronização; toda falha persiste operação em `erro` com motivo sanitizado e incrementa `tentativas`.
5. `webhook` nunca é responsabilidade de Server Action; processamento em `src/lib/asaas-webhook.ts` chamado pela rota ou por `reprocessarEventoWebhookAsaas` (ver `asaas-integration.md`).
6. Auditoria obrigatória em `Faturamento` (melhor esforço): criação/reuso de cliente (`faturamento_asaas_clientes`), criação/atualização/cancelamento de cobrança (`faturamento_mensalidades`), envio em lote (agregado), processamento de webhook (sistema, `pessoa_id=null`) e reprocessamento (usuário que acionou), com escola, data/hora e IDs externos, sem segredos.
