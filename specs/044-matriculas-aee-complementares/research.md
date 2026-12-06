# Research — Matrículas em AEE e Atividades Complementares

**Feature**: 044-matriculas-aee-complementares | **Date**: 2026-10-24

Este documento registra as decisões técnicas verificadas no código antes da implementação. Não há `NEEDS CLARIFICATION`; as decisões abaixo fecham os pontos abertos do plano.

## D1 — Classificação da turma por código INEP, com fallback de rótulo

**Decision**: mapear **todos** os itens de `tipos_turma` com `TIPO_TURMA_ROTULO_PARA_CODIGO` (`src/data/censo/tipo-turma-codigos.ts`) e classificar pela precedência curricular (`6`/`9`) > AEE (`5`) > complementar (`4`) > `outra`:

| Código | Tipo | Etapa obrigatória | Plano individual |
|---|---|---|---|
| `4` | Atividade Complementar | não | sim |
| `5` | AEE | não | sim |
| `6` | Curricular | sim | não (usa config da escola) |
| `9` | Curricular com Atividade Complementar | sim | não (usa config da escola) |

Fallback para rótulos (`curricular`, `aee`, `complementar`) apenas para dados legados sem código, mantendo a mesma precedência. Curricular vence porque uma turma mista (ex.: curricular + AEE) exige etapa e usa a configuração da escola.

**Rationale**: o cadastro já usa códigos para Censo (`buildRegistro20`); a classificação atual por substring (`matriculas.ts:167-174`) trata `Curricular com Atividade Complementar` como curricular por conter “curricular”, mas não distingue AEE/complementar de forma canônica. O código elimina ambiguidade.

**Alternatives rejected**:
- Manter apenas rótulos: quebra com rótulos novos/acentos e não cobre o tipo 9.
- Criar coluna `categoria` em `turmas`: migração e sincronização desnecessárias.

## D2 — Migration mínima, sem tabela nova

**Decision**: uma migration `supabase-migrations/patch_matriculas_aee_complementares.sql` com:

1. `ALTER TABLE academico_matriculas ALTER COLUMN etapa_ensino_id DROP NOT NULL`.
2. Índice de apoio a conflito/referência: `(aluno_id, ano_letivo_id, ativo, situacao)`.
3. Check `faturamento_planos.valor_mensalidade > 0` (`NOT VALID` para não falhar com legados).
4. Comentários de documentação.

**Rationale**: `academico_matriculas.etapa_ensino_id` ainda é `NOT NULL` (`academico_matriculas.sql:12`), enquanto `turmas.etapa_ensino_id` já foi relaxado (`patch_turmas_atividades_complementares.sql`). O plano de cobrança já é 1:1 por matrícula (`faturamento.sql:33-49`), então não há nova tabela.

**Alternatives rejected**:
- Nova tabela `matricula_planos`: duplicaria `faturamento_planos` e o motor de mensalidades.
- Coluna `tipo_vinculo` em `academico_matriculas`: derivável de `turmas.tipos_turma`; criaria risco de divergência.

## D3 — Conflito real: turno + dias, com `Integral` como turno universal

**Decision**:

- Duplicidade da mesma turma sempre bloqueia.
- Segunda matrícula curricular sempre bloqueia.
- Conflito de turno/dia só existe quando há **dias em comum** e os turnos coincidem.
- `Integral` conflita com qualquer turno nos dias em comum.
- Turma sem turno (legado) bloqueia com mensagem para corrigir a turma; não é tratada como “sem conflito”.
- Lista de dias vazia = nenhum dia em comum (não bloqueia por turno).

**Rationale**: a regra atual (`matriculas.ts:193-203`, `:256-260`) já implementa turno+dias, mas `turnosConflitam` retorna `false` para turno vazio. Sem uma checagem explícita, uma turma legada sem turno permitiria qualquer combinação silenciosamente. A spec 044 exige mensagem orientando corrigir a turma.

**Alternatives rejected**:
- Bloquear qualquer turno igual ignorando dias: impede combinações válidas (ex.: AEE e curricular no mesmo turno em dias diferentes).
- Permitir turno vazio como “sem restrição”: cria conflito invisível e dados inválidos no Censo.

## D4 — Etapa dispensada apenas para AEE/complementar

**Decision**: `exigeEtapa(tiposTurma)` retorna `false` para tipos `4`/`5` e `true` para `6`/`9` e para categoria desconhecida (`outra`), preservando a obrigatoriedade legada. No create/update:

- se exigida, valida e persiste a etapa;
- se não exigida, grava `etapa_ensino_id = null` e `subetapa_id = null`, independentemente do que o cliente enviar.

**Rationale**: evita que um cliente antigo/URL manual grave etapa em AEE/complementar e mantém a regra em um único ponto no servidor. O Censo deriva a etapa de `turma.etapa_codigo`, não da matrícula, então `null` é compatível (`censo.ts:61-67`, `:991-997`).

**Alternatives rejected**:
- Confiar apenas na UI: chamadas diretas à action continuariam gravando etapa.
- Exigir etapa em todos os tipos: viola FR-001/FR-002.

## D5 — UI de etapa: campo visível, desabilitado e “Não Aplicável”

**Decision**: manter Etapa/Subetapa no formulário, mas:

- `disabled` quando a turma não exige etapa;
- placeholder “Não Aplicável”;
- asterisco de obrigatório somente quando exigida;
- ao trocar para turma que não exige, limpar etapa/subetapa e não buscar etapas;
- ao trocar para turma que exige, restaurar o fluxo atual (multietapa/canônica).

**Rationale**: esconder o campo faria o usuário perder o contexto do cadastro; desabilitar com rótulo explícito atende à spec e ao PE-204. O fluxo atual (`content.tsx:363-399`) sempre busca etapas e preenche automaticamente, o que precisa ser condicionado.

**Alternatives rejected**:
- Ocultar o campo: mudança de layout maior e menos clara.
- Deixar o campo habilitado e opcional: permitiria seleção indevida.

## D6 — Etapa nula na exibição e nos documentos

**Decision**: usar `etapa_nome || 'Não Aplicável'` em:

- listagem de matrículas (`page.tsx`, card mobile e tabela desktop);
- Declaração de Matrícula;
- Ficha Individual;
- Boletim;
- Histórico Escolar;
- modal de troca de aluno do Portal.

No domínio, `etapa_nome` continua `string | null`; “Não Aplicável” é apresentação.

**Rationale**: “—” é ambíguo (dado ausente vs. não aplicável). A spec e o PE-204 pedem explicitamente “Não Aplicável”. Os PDFs já usam fallback `'-'`; a troca é localizada.

**Alternatives rejected**:
- Preencher uma etapa fictícia: contaminaria Censo e relatórios.
- Manter “—”: não distingue ausência de inaplicabilidade.

## D7 — Múltiplos vínculos e leitura de vínculos ativos

**Decision**:

- `getVinculosAtivosAluno(alunoId, anoLetivoId, ignoreMatriculaId?)` retorna os vínculos ativos com tipo, turma, turno e dias.
- O cliente usa para um resumo “Escolarização regular × Atendimento complementar” e para antecipar conflito.
- O servidor revalida sempre; a checagem do cliente é apenas feedback rápido.
- `Matricula` ganha `turma.tipos_turma` e `turma.dias_funcionamento`; `getMatricula` e `getTurmasAtivas` passam a selecioná-los.

**Rationale**: `getTurmasAtivas` não traz dias (`matriculas.ts:628-641`) e `getMatricula` não traz tipos/dias (`:125-137`), então a UI não consegue avaliar a regra. A mensagem de conflito precisa citar turma, turno e dias (PE-402).

**Alternatives rejected**:
- Fazer a checagem apenas no servidor: o usuário só descobriria o conflito ao salvar.
- Duplicar a lógica de conflito no componente: divergiria do servidor; por isso helpers neutros são compartilhados.

## D8 — Composição matrícula + plano em Server Action própria

**Decision**: criar `src/lib/actions/matriculas-plano.ts` com `salvarMatriculaComPlano`, que:

1. valida permissões de matrícula (criar/editar) e, quando houver plano, de faturamento;
2. pré-valida o plano (valor, dia, meses, responsável, tipo elegível, período);
3. chama `createMatricula`/`updateMatricula`;
4. chama `criarPlanoIndividual`/`atualizarPlano`/`excluirPlano`;
5. em falha de criação do plano, tenta excluir a matrícula recém-criada;
6. em falha de atualização do plano, mantém a matrícula e retorna erro explícito para retry.

**Rationale**: `faturamento.ts` não importa `matriculas.ts`, então a composição não cria ciclo. Não há helper de transação no repo; uma action composta é o padrão já usado em `rematricularLote` (`matriculas.ts` chama `createMatricula`). Pré-validar tudo reduz a janela de inconsistência.

**Alternatives rejected**:
- UI chamar duas actions: perde a validação atômica de permissões e deixa estados parciais silenciosos.
- Criar RPC/transação no banco: maior complexidade e foge do padrão do projeto.
- Colocar o plano dentro de `createMatricula`: acoplaria matrícula ao Faturamento e quebraria chamadas existentes.

## D9 — Plano individual é a exceção; massa exclui AEE/complementar

**Decision**:

- O card só permite plano para tipos `4`/`5`.
- `criarPlanoIndividual` continua genérico (aceita qualquer matrícula) porque `PlanoDialog` o usa para exceções curriculares.
- A restrição de tipo fica na action composta e no card.
- `carregarMatriculasElegiveis` (`faturamento.ts:222-250`) passa a trazer `turma.tipos_turma` e exclui `4`/`5`; curriculares `6`/`9` seguem a configuração da escola.

**Rationale**: a configuração da escola é por etapa; AEE/complementar não têm etapa e cairiam na configuração geral, gerando cobrança indevida. Ao mesmo tempo, `PlanoDialog` precisa continuar criando planos para curriculares fora da configuração.

**Alternatives rejected**:
- Bloquear `criarPlanoIndividual` para tipos 6/9: quebraria exceções curriculares existentes.
- Filtrar só no wizard: planos já gerados ou chamadas diretas continuariam incluindo AEE/complementar.

## D10 — Edição do plano preserva parcelas pagas e não renumera

**Decision**: substituir a regeneração destrutiva de `atualizarPlano` (`faturamento.ts:1142-1181`) por:

1. preservar `pago`, `isento` e `cancelado` sem tocar em valor/vencimento/número;
2. atualizar `pendente` dentro do novo intervalo (valor/vencimento);
3. cancelar `pendente` fora do novo intervalo;
4. inserir competências faltantes como `pendente` (não reativar `cancelado`);
5. numerar novas linhas a partir do maior `numero_parcela` existente + 1;
6. atualizar `qtd_mensalidades` e `config_origem_id` conforme mudança financeira;
7. auditar antes/depois.

**Rationale**: a implementação atual apaga todas as pendentes e depois renumera todas as linhas por competência, incluindo pagas (`:1172-1181`). Isso altera o número de parcelas já pagas e pode confundir recibos/histórico. A regra da spec 044 (FR-024) exige imutabilidade das pagas.

**Alternatives rejected**:
- Apagar e recriar todas as não pagas: perde histórico de cancelamentos e `baixa_por`.
- Renumerar tudo: viola a imutabilidade de pagas.
- Reativar canceladas: duplicaria cobrança de competência já cancelada.

## D11 — Exclusão de plano e de matrícula com pagamento

**Decision**:

- `excluirPlano` bloqueia se qualquer mensalidade estiver `pago`; audita `excluir`.
- `deleteMatricula` verifica o plano e as parcelas pagas antes de excluir; bloqueia com motivo.
- O card oferece remoção apenas com confirmação e sem parcelas pagas; a remoção é aplicada no save (não no clique), para que cancelar o formulário não apague nada.

**Rationale**: `faturamento_planos.matricula_id` é `ON DELETE CASCADE` (`faturamento.sql:34`), então excluir a matrícula apagaria o plano e as mensalidades silenciosamente. A guarda é obrigatória para FR-026.

**Alternatives rejected**:
- Confiar no cascade: apagaria histórico financeiro.
- Excluir apenas o plano e deixar a matrícula: não atende ao fluxo de exclusão.

## D12 — Matrícula de referência única para documentos e Portal

**Decision**: criar `src/lib/actions/matricula-referencia.ts` com resolução determinística:

1. curricular (`6`/`9`) antes de AEE/complementar;
2. ativa (`ativo && situacao='Ativo'`) antes de inativa;
3. `data_matricula` mais recente;
4. `created_at` mais recente.

`buscarMatriculaReferencia` para um aluno e `buscarMatriculasReferencia` em lote. Documentos/Boletim exigem ativa; Histórico aceita inativas/fechadas usando o mesmo critério por ano.

**Rationale**: hoje `getPeriodosBoletim` (`boletim.ts:277-286`), `getDadosBoletim` (`:351-364`), `getDadosDeclaracaoMatricula` (`documentos.ts:268-281`) e `getDadosFichaIndividual` (`:387-...`) escolhem a mais recente sem tipo. Com AEE/complementar, a “mais recente” pode ser complementar e o documento sairia com turma/etapa erradas. `getDadosHistoricoEscolar` (`historico-escolar.ts:175-183`) também não prioriza curricular.

**Alternatives rejected**:
- Adicionar `ORDER BY` diferente em cada função: regra duplicada e divergente.
- Pedir ao usuário escolher a matrícula: a spec define referência automática.

## D13 — Portal: referência filtrada pela escola do slug

**Decision**: `buscarMatriculaVigente` passa a receber `schoolId` e usar o resolvedor; `validarVinculoPortal` também usa o resolvedor com `schoolId`.

**Rationale**: o código atual busca a matrícula mais recente global (`portal.ts:98-105`, `:140-157`) e só depois verifica a escola (`:118-120`, `:207-209`). Se o aluno tem vínculo ativo na escola do slug e um vínculo mais recente em outra escola, o Portal nega ou oculta indevidamente. O filtro precisa ocorrer na seleção.

**Alternatives rejected**:
- Buscar todas e filtrar depois no `getSessaoPortal`: `validarVinculoPortal` continuaria negando.
- Manter `.limit(1)` com filtro de escola: ainda escolheria AEE/complementar em vez da curricular.

## D14 — Censo sem regra paralela

**Decision**:

- `buildRegistro60` continua um R60 por vínculo ativo e etapa derivada de `turma.etapa_codigo`; AEE/complementar saem sem etapa.
- `validarVinculosAluno` passa a classificar escolarização por código de tipo (não por etapa não vazia), excluindo `4`/`5`; assim legados com etapa preenchida não contam como escolarização.
- Limites de 4 escolarizações/2 não técnicas/4 AEE-complementar permanecem no Censo, não no cadastro.

**Rationale**: a spec 044 não cria novas regras de Censo. A mudança em `validarVinculosAluno` é apenas consistência com a nova classificação e evita depender de `etapa_codigo` nulo para reconhecer um vínculo complementar.

**Alternatives rejected**:
- Criar um novo validador de Censo: duplicaria regras.
- Alterar o layout R60: fora de escopo.

## D15 — Período do plano e ano-calendário

**Decision**: validar que todas as competências geradas estão dentro de `academico_anos_letivos.data_inicio`/`data_termino`. O `anoRef` continua sendo o ano de `data_inicio`. Ano letivo que cruza dois anos-calendário é rejeitado para plano individual nesta entrega, com mensagem explícita.

**Rationale**: `gerarCompetencias` (`faturamento-calculo.ts:32-38`) recebe um único ano e monta `YYYY-MM`; não há suporte a ano letivo cross-year. Hoje `validarPlanoInput` não valida período (`faturamento.ts:1009-1015`). Rejeitar é melhor que gerar competências no ano errado.

**Alternatives rejected**:
- Estender `gerarCompetencias` para múltiplos anos: aumento de escopo e risco no motor de cobrança.
- Ignorar: geraria parcelas fora do ano letivo.

## D16 — Permissões: matrícula e faturamento independentes

**Decision**:

- O card exige `faturamento.cobrancas` `visualizar` para aparecer.
- Com apenas `visualizar`, o card é read-only.
- Sem permissão de faturamento, o card não aparece e a action composta não recebe `plano`; a matrícula salva normalmente.
- Criar/editar/remover plano exige as permissões correspondentes de `faturamento.cobrancas`.

**Rationale**: a spec 043 já separa `gestao-academica.matriculas` e `faturamento.cobrancas`; exigir faturamento para matricular violaria o escopo. A action composta só valida faturamento quando há operação de plano.

**Alternatives rejected**:
- Exigir faturamento sempre: bloqueia secretaria.
- Ignorar permissão no card: expõe valores financeiros.

## D17 — “Salvar e continuar” e feedback de falha parcial

**Decision**:

- Botão secundário “Salvar e continuar” apenas em criação; após sucesso, reseta formulário + card e permanece na página.
- Em falha do plano, não reseta e não navega.
- Em edição, mantém apenas “Salvar” (que retorna à lista).
- Sucesso do plano é incluído no toast; falha parcial usa mensagem específica.

**Rationale**: o rodapé atual só tem Cancelar/Salvar (`content.tsx:1091-1101`) e sempre navega (`:673`). O fluxo de secretaria precisa cadastrar vários vínculos sem reabrir a tela, mas sem mascarar falha de cobrança.

**Alternatives rejected**:
- “Salvar e continuar” em edição: menos útil e aumenta risco de duplicidade.
- Resetar mesmo com falha de plano: perderia dados e daria falsa impressão de sucesso.

## D18 — Sem nova dependência ou framework de teste

**Decision**: validar com `npx tsc --noEmit`, eslint, `npx next build` e o quickstart manual. Helpers puros podem ser exercitados por smoke script em Node, como na spec 039, mas não há runner de testes no repo.

**Rationale**: `package.json` não possui script de teste nem Vitest/Jest; adicionar infraestrutura de teste é fora do escopo.

**Alternatives rejected**:
- Introduzir Vitest: nova dependência e configuração não previstas.
- Não validar: o fluxo tem regras de conflito e dinheiro; precisa de smoke manual.

## Resolved unknowns

- **Etapa nula quebra o Censo?** Não: R60 usa `turma.etapa_codigo`; AEE/complementar já têm `etapa_codigo` nulo.
- **Plano de AEE pode entrar na geração em massa?** Não; será explicitamente excluído.
- **Plano individual pode ser restrito globalmente?** Não; `PlanoDialog` usa a mesma action para exceções curriculares. A restrição fica no card/action composta.
- **Como excluir vínculo com plano?** Bloquear se houver parcela paga; caso contrário, o cascade remove plano/mensalidades e a auditoria registra o vínculo.
- **Quem é a referência em documentos?** Curricular ativa; somente AEE/complementar quando não houver curricular.
- **O que exibir sem etapa?** “Não Aplicável” nas telas/PDFs; `null` no domínio.
