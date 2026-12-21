# Contract: Ações de Faturamento Automático

**Feature**: `056-faturamento-automatico-portal` | **Date**: 2026-12-20

Contratos das Server Actions de faturamento que passam a gerar planos e enfileirar cobranças automaticamente. Todas as ações internas continuam validando pessoa, permissão estrita e escopo de escola no servidor.

## 1. Geração automática de planos

### `salvarConfiguracao` (`src/lib/actions/faturamento.ts`)

Assinatura preservada com acréscimo aditivo de resumo:

```ts
salvarConfiguracao(
  schoolId: string,
  input: ConfigFormInput,
  pessoaId?: string | null
): Promise<ConfiguracaoRow & { geracao_automatica?: ResumoGeracaoAutomatica }>
```

Comportamento:
1. Valida `faturamento.configuracao` (`criar`/`editar`), `schoolId` e payload (regras existentes).
2. Insere/atualiza a configuração e audita (regra existente).
3. Executa `gerarPlanosAutomaticos({ schoolId, anoLetivoId: input.ano_letivo_id })` para matrículas ativas elegíveis sem plano.
4. Enfileira cobranças automáticas elegíveis (mensalidades pendentes em aberto — vencidas/mês corrente) e audita resumo agregado (`operacao: 'geracao_automatica_configuracao'`).
5. Não chama o Asaas nesta ação. Se a geração local falhar após salvar a configuração, a configuração permanece salva, `geracao_automatica.falha` é retornado com orientação e a execução é idempotente na próxima tentativa/salvamento/varredura.

```ts
type ResumoGeracaoAutomatica = {
  planosCriados: number
  mensalidadesCriadas: number
  preservados: number
  naoAfetadas: number
  semResponsavel: number
  inconsistencias: { matriculaId: string; alunoNome: string; motivo: string; proximoPasso: string }[]
  cobrancasEnfileiradas: number
  falha?: string
}
```

### `gerarPlanosEmMassa` (`src/lib/actions/faturamento.ts`)

- Assinatura e fluxo de confirmação/substituição preservados.
- Passa a usar o mesmo helper em lote de `src/lib/faturamento-automatico.ts` (sem consulta/seleção por matrícula dentro do loop).
- Após criar planos/mensalidades, enfileira cobranças automáticas elegíveis dos planos criados.

### `createMatricula` (`src/lib/actions/matriculas.ts`) e `salvarMatriculaComPlano` (`src/lib/actions/matriculas-plano.ts`)

- `createMatricula` mantém assinatura/retorno; após inserir a matrícula ativa, executa `gerarPlanoAutomaticoDaMatricula({ schoolId, anoLetivoId, matriculaId })`:
  - se matrícula elegível (curricular, ativa) e configuração aplicável existir sem plano → cria plano + mensalidades com `mesInicial = max(config.mes_inicial, mês(data_matricula))`;
  - se turma AEE/complementar, se mês de entrada > `mes_final` ou se já existe plano → no-op;
  - falha na geração não desfaz a matrícula; fica registrada em auditoria/log e a matrícula permanece elegível para a varredura/pendência "sem plano".
- `salvarMatriculaComPlano` com plano individual (AEE/complementar) preserva o plano informado e chama `enfileirarCobrancasAutomaticas` para o plano/matrícula após criar/atualizar; não cria plano automático paralelo.

### Outros gatilhos de enfileiramento

Após mutações locais que criem/alterem mensalidades pendentes elegíveis, chamar `enfileirarCobrancasAutomaticas` (idempotente, em lote, sem chamada ao provedor):

| Ação/origem | Escopo do enfileiramento |
|-------------|--------------------------|
| `criarPlanoIndividual` | plano criado |
| `atualizarPlano` | novas competências/mensalidades pendentes do plano e alterações que gerem nova emissão |
| `gerarPlanosEmMassa` / geração automática da configuração | planos criados |
| `definirResponsavelFinanceiro` / `vincularResponsavel` / remoção de vínculo | planos ativos do aluno (após sync de responsável/cancelamentos existentes) |
| `baixarMensalidades` / `isentarMensalidades` / `cancelarMensalidades` / `tratarSaidaMatricula` / `excluirPlano` | **não** enfileira envio; mantém apenas cancelamentos/atualizações existentes; garante que nenhuma operação `enviar` seja criada para itens pagos/isentos/cancelados |
| Varredura/cron | mensalidades pendentes elegíveis em aberto de planos ativos (backfill/retomada) |

## 2. Disparo de processamento da fila (staff)

### `processarFilaAsaasAutomatica` (`src/lib/actions/faturamento-asaas.ts`)

```ts
processarFilaAsaasAutomatica(
  schoolId: string | null,
  pessoaId?: string | null,
  opts?: { limite?: number; orcamentoMs?: number }
): Promise<ResultadoCicloFilaAsaas>

type ResultadoCicloFilaAsaas = {
  enfileiradas: number
  processadas: number
  sucesso: number
  falhas: number
  restantes: number
}
```

- Autorização: `pessoaId` obrigatório; valida escola (`validarEscolaDaPessoa` quando houver `schoolId`) e permissão de visualização de Faturamento (`faturamento.cobrancas` ou `faturamento.visao-geral` — `validarPermissao`); processa somente ambiente/escola permitidos (se `schoolId` nulo, escopo do usuário/superadmin).
- Efeito: executa `varreduraEmissoesPendentes` + `processarFilaAsaas` com limites (padrão recomendado: `limite` 5–10 itens e orçamento ~8–15 s, nunca o lote inteiro). Retorna contagens; itens não processados permanecem na fila.
- É idempotente e seguro para chamadas repetidas/concorrentes (claim condicional no outbox).
- Não altera assinaturas existentes `enviarMensalidadesAsaas`, `reprocessarSincronizacaoAsaas`, `reprocessarOperacoesPendentesAsaas` — permanecem como ações de exceção/reprocessamento. O envio manual deixa de ser necessário no fluxo padrão.

## 3. Efeitos observáveis para a UI de gestão

- `CobrancaItem.sincronizacao.estado` pode retornar `'preparando'` (rótulo **"Preparando fatura"**) quando não há `asaas_payment_id` e existe operação aberta de envio sem erro; após sucesso vira `'enviada'`; após falha definitiva/visível vira `'erro_sincronizacao'` com motivo sanitizado e ação "Reprocessar".
- `salvarConfiguracao` retorna `geracao_automatica` para a `configuracao-client` exibir feedback (planos/mensalidades gerados, pendências e cobranças enfileiradas) sem esperar o provedor.
- A geração/enfileiramento não bloqueiam o salvamento em chamadas ao Asaas; o processamento ocorre em segundo plano (cron, disparo oportunista e portal).

## 4. Invariantes de erro e auditoria

- Erros de provedor são sanitizados (`mensagemErroAsaas`), sem chaves/stack; nunca desfazem operação local.
- Geração automática, enfileiramento, processamento, retentativas e reprocessamento geram auditoria em módulo `Faturamento`; em operações automáticas `pessoa_id` é do usuário que disparou o gatilho quando houver, ou `null` com origem sistema no resumo.
- Ações manuais existentes mantêm validações de permissão (`validarPermissaoEstrita`) e não podem ser chamadas sem pessoa/escola válida.
