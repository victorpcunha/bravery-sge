# Research: Gestão de Uniformes

**Feature**: `specs/053-gestao-uniformes`
**Date**: 2026-12-14
**Status**: Complete (sem NEEDS CLARIFICATION pendente)

Este documento registra as decisões técnicas e de produto que orientam o plano. Cada decisão informa o que foi escolhido, por quê e o que foi descartado.

---

## R-01 — Tamanho padrão do aluno: colunas em `people`

**Decisão**: adicionar duas colunas nullable em `people`:
- `uniforme_camisa TEXT` com CHECK das opções oficiais de Camisa;
- `uniforme_calca TEXT` com CHECK das opções oficiais de Calça.

**Rationale**: o tamanho é um atributo do cadastro do aluno, assim como endereço, saúde e dados pessoais. Manter em `people` permite:
- carregar e salvar junto ao `PessoaForm` existente (loop de `defaultForm` + `updatePerson`);
- auditoria automática pelo diff de `updatePerson` (valores anterior/novo no módulo Usuários);
- leitura única no `listarAlunosUniformes` sem join adicional;
- ausência de linha para alunos sem tamanho (NULL = não definido).

O Censo não é afetado porque suas regras/exportações montam os campos explicitamente; a validação no quickstart confirma que os campos não aparecem em nenhuma saída.

**Alternativas consideradas**:
- **Tabela separada `aluno_uniformes`**: descartada — exigiria action/efeitos próprios no formulário, mais um join na tela de entrega e sincronização de auditoria duplicada; o ganho de separação não compensa para dois campos opcionais.
- **Guardar apenas no histórico de entregas**: descartado — a spec exige tamanho padrão no cadastro do aluno, independentemente de já haver entrega.

---

## R-02 — Entregas em tabela dedicada por aluno/ano letivo

**Decisão**: criar `academico_uniformes_entregas` com:
- `id UUID PK`;
- `school_id`, `ano_letivo_id`, `aluno_id` (FKs);
- `camisa_tamanho`, `camisa_quantidade`, `calca_tamanho`, `calca_quantidade`;
- `registrado_por UUID` (profissional que registrou);
- `created_at`, `updated_at`.

A entrega é vinculada ao **aluno + ano letivo + escola**, não à turma. Checks no banco garantem tamanhos oficiais, quantidades inteiras ≥ 0, ao menos uma peça e coerência tamanho ↔ quantidade (grupo com quantidade > 0 exige tamanho; grupo com quantidade = 0 armazena tamanho nulo). A normalização também é feita no módulo neutro antes do insert/update.

**Rationale**: a entrega é um fato do aluno no ano letivo; se o aluno mudar de turma ou tiver múltiplos vínculos, o histórico e os totais devem ser os mesmos. A ausência de total persistido evita divergência: o total é sempre soma das quantidades dos registros do aluno no ano. Checks no banco são defesa em profundidade contra chamadas diretas/regressões.

**Alternativas consideradas**:
- **Vincular à turma**: descartado — duplicaria ou fragmentaria o histórico de um aluno em mais de uma turma e exigiria regra de qual turma mostra o quê.
- **Guardar totais em coluna do aluno**: descartado — risco de divergência após edição/exclusão; a agregação por turma é pequena (centenas de linhas) e o índice cobre a consulta.
- **Soft delete**: descartado — a spec fala em excluir registro e auditoria preserva os valores anteriores; a exclusão física com auditoria atende e simplifica os totais.

---

## R-03 — Constantes, tipos e validação compartilhados em módulo neutro

**Decisão**: criar `src/lib/uniformes.ts` (sem `'use server'`) com:
- `TAMANHOS_CAMISA` (2, 4, 6, 7, 10, 12, 14, PP, P, M, G, GG, EXG, 3G) e `TAMANHOS_CALCA` (2, 4, 6, 8, 10, 12, 14, 16, 34, 36, 38, 40, 42, 44, 46, 48);
- tipos `TamanhoCamisa`, `TamanhoCalca`, `EntregaUniforme`, `AlunoUniforme`, etc.;
- `RECURSO_ENTREGA_UNIFORMES = 'gestao-academica.entrega-uniformes'` e `MODULO_AUDITORIA_UNIFORMES = 'Uniformes'`;
- `validarEntregaUniforme(input)` (quantidades inteiras ≥ 0, ao menos uma peça, tamanho permitido/obrigatório para grupo com quantidade > 0);
- `normalizarEntregaUniforme(input)` (zera tamanho de grupo com quantidade 0);
- `calcularTotaisUniformes(entregas)` (soma por grupo);
- mensagens de erro do domínio.

**Rationale**: a UI precisa das mesmas listas para renderizar as pills e das mesmas mensagens; as actions precisam validar autoritativamente. O projeto exige que arquivos `'use server'` exportem apenas funções assíncronas (Turbopack), portanto constantes e helpers puros ficam no módulo neutro, padrão já usado em `frequencia-regras.ts`, `importacao-validacao.ts`, `portal-modulos.ts`, etc.

**Alternativas consideradas**:
- **Exportar constantes de `actions/uniformes.ts`**: descartado — quebra a regra de exports de `'use server'`.
- **Duplicar listas em componente e action**: descartado — risco de divergência entre UI e servidor.

---

## R-04 — Actions dedicadas com permissão e escopo de escola

**Decisão**: criar `src/lib/actions/uniformes.ts` com 8 actions:
1. `listarAnosLetivosUniformes(schoolId, pessoaId)` — leitura.
2. `listarTurmasUniformes(schoolId, anoLetivoId, pessoaId)` — leitura.
3. `listarAlunosUniformes({ schoolId, anoLetivoId, turmaId, pessoaId })` — leitura (alunos + tamanhos atuais + totais).
4. `listarEntregasAluno({ schoolId, anoLetivoId, alunoId, pessoaId })` — leitura (histórico sob demanda).
5. `atualizarTamanhoUniformeAluno({ schoolId, alunoId, grupo, tamanho, pessoaId })` — atualização automática do padrão.
6. `registrarEntregaUniforme(input)` — criação.
7. `editarEntregaUniforme(input)` e `excluirEntregaUniforme(input)` — edição/exclusão.

Validações em todas: `pessoaId` obrigatório; permissão específica (`visualizar` para leituras, `criar` para registrar, `editar` para editar, `excluir` para excluir; a atualização automática de tamanho aceita `criar` **ou** `editar`); `validarEscolaDaPessoa(pessoaId, schoolId)` contra URL/parâmetros adulterados; turma validada contra escola + ano; aluno validado contra escola (e contra turma/ano no registro da entrega); entrega validada contra escola.

**Rationale**: as actions existentes de outros módulos (`calendarios.ts`, `matriculas.ts`) não têm validação de permissão acoplada e não servem para o novo recurso; criar actions dedicadas mantém segurança primeiro, evita reutilizar leituras sem checagem e concentra as regras do recurso. O padrão de 8 actions cobre leitura/write sem excesso.

**Alternativas consideradas**:
- **Reutilizar `getAnosLetivos`/`getTurmasAtivas` no cliente**: descartado — não validam o novo recurso nem `validarEscolaDaPessoa`; permitiria leitura cruzada de escola.
- **Uma action monolítica `carregarTela`**: descartado — misturaria filtros, alunos e histórico; histórico sob demanda reduz payload e segue PE-205.

---

## R-05 — Atualização automática do tamanho padrão

**Decisão**:
- Na aba Uniformes (cadastro): os campos são salvos junto ao restante do formulário via `updatePerson`; o diff de auditoria de `people` registra anterior/novo.
- Na tela de entrega: ao selecionar/alterar uma pill de tamanho, o cliente atualiza o estado local otimisticamente e chama `atualizarTamanhoUniformeAluno` imediatamente. Escritas são serializadas por aluno+grupo com `criarFilaSalvamento` (1 em voo, última vence, coalescência); em erro, o valor anterior é restaurado e um toast orienta o usuário.
- `registrarEntregaUniforme`/`editarEntregaUniforme` também sincronizam no servidor, para todo tamanho informado cujo valor difira do cadastro, garantindo a regra mesmo se a chamada imediata tiver falhado ou a ação for chamada diretamente.
- Pills na tela de entrega têm semântica de seleção única (clicar na opção ativa não limpa); limpar o tamanho padrão é permitido apenas na aba Uniformes (campo opcional).
- Exclusão de entrega **não** reverte o tamanho padrão.

**Rationale**: atende literalmente "se o profissional alterar o tamanho, o cadastro do aluno é atualizado automaticamente" e "ao finalizar, atribuir o tamanho ao cadastro". A fila evita que cliques rápidos resultem em ordem invertida no banco. A garantia no servidor evita depender só do cliente.

**Auditoria**: `atualizarTamanhoUniformeAluno` grava `modulo: 'Uniformes'`, `entidade: 'people'`, snapshot anterior/novo (comparando `uniforme_camisa`/`uniforme_calca`), com o profissional em `pessoa_id`. Só grava se o valor mudou. A sincronização dentro de registrar/editar reutiliza a mesma rotina interna e grava o mesmo evento quando houver mudança de padrão. Assim como o framework atual, a auditoria é best-effort e não bloqueia a operação principal.

**Alternativas consideradas**:
- **Atualizar só no momento de registrar**: descartado — contraria "ao alterar o tamanho, o cadastro é atualizado automaticamente" e impediria que o padrão mude antes do clique em Registrar.
- **Sem fila, cada clique chama action**: descartado — risco de respostas fora de ordem deixando no banco um tamanho anterior ao último clique.

---

## R-06 — Isolamento por ano letivo

**Decisão**: toda leitura/agregação/histórico de entregas filtra por `school_id` + `ano_letivo_id` + `aluno_id` (ou alunos da turma). O tamanho padrão (`people.uniforme_*`) é global do aluno e não muda com o ano letivo. Não há unique constraint em `(aluno_id, ano_letivo_id)` — múltiplas entregas no mesmo ano são permitidas e somadas. `created_at` é gerado pelo servidor no insert e preservado na edição (junto com `registrado_por`); `updated_at` é atualizado por trigger.

**Rationale**: a spec separa explicitamente os registros por ano letivo e permite várias entregas por aluno; o tamanho padrão é uma característica do aluno, reutilizada em qualquer ano. Preservar o profissional/data/hora originais mantém o histórico fiel; a auditoria registra quem editou e quando.

**Alternativas consideradas**:
- **Tamanho padrão por ano letivo**: descartado — a spec diz que o tamanho preenchido é padrão do aluno e não menciona versionamento anual; a premissa está registrada na spec.
- **Sobrescrever o registro em nova entrega**: descartado — proibido pela spec; cada clique em "Registrar entrega" cria linha nova.

---

## R-07 — Alunos da turma, dedupe e combobox

**Decisão**: em `listarAlunosUniformes`, consultar `academico_matriculas` da turma e ano letivo selecionados sem filtrar situação; deduplicar por `aluno_id` preferindo `situacao = 'Ativo'` e, em empate, maior `data_matricula` (mesma regra de `listarAlunosAcompanhamento`); carregar de `people` `id, nome_completo, cpf, uniforme_camisa, uniforme_calca` em lotes; ordenar por `nome_completo` com `localeCompare('pt-BR')`. O filtro Aluno é um combobox Popover + Command com busca local apenas por nome (e exibição de CPF como dado secundário), no mesmo padrão visual de `filtro-aluno.tsx` da spec 052.

**Rationale**: a turma tem ~40 alunos; carregar todos uma vez e filtrar em memória elimina chamadas por tecla e permite mostrar a lista completa quando nenhum aluno está selecionado. Incluir matrículas encerradas atende alunos transferidos/desistentes. O dedupe evita duplicidade quando há rematrícula/reclassificação na mesma turma.

**Alternativas consideradas**:
- **Restringir pelo vínculo de turma do profissional (`pessoaUsaVinculoTurma`)**: descartado para esta tela — o requisito pede turmas do ano letivo e da unidade escolar do profissional, no padrão de Alunos Matriculados (que lista todas as turmas ativas da escola/ano); a permissão do recurso e o escopo da escola controlam o acesso.
- **Busca de aluno no servidor a cada tecla**: descartado — custo desnecessário para lista pequena e já carregada.
- **Apenas matrículas ativas**: descartado — impediria entregas/consulta a alunos transferidos ou desistentes com vínculo no ano.

---

## R-08 — Carga, histórico sob demanda e recálculo

**Decisão**:
- `listarAlunosUniformes` retorna `AlunoUniformes[]` com dados do aluno, tamanhos padrão atuais, `camisaTotal` e `calcaTotal`; os totais são calculados no servidor somando as entregas do aluno na turma/ano (leituras paginadas em blocos de 1.000 quando necessário, ordenadas por `id`).
- `listarEntregasAluno` retorna o histórico do aluno no ano (mais recente primeiro), com nome do profissional (join `people` em `registrado_por`, fallback "Profissional não informado" se nulo).
- O cliente usa `useListagem` (chave `escola|ano|turma`, `habilitado` quando escola+ano+turma preenchidos) para alunos; o componente da sanfona recebe `key` da chave para resetar aluno expandido, histórico e rascunhos ao trocar filtros.
- Ao expandir um aluno: carrega histórico (cache local por aluno dentro da chave; se já carregado e sem mutação, reutiliza). Ao registrar/editar/excluir: recarrega a lista (totais e tamanhos) e o histórico do aluno; mantém o aluno expandido.
- Estados de erro/carregamento por área (lista / histórico) com ação de tentar novamente.

**Rationale**: o histórico sob demanda evita carregar dados de alunos que nunca serão abertos; a soma no servidor garante que o total recolhido esteja sempre correto e independente do histórico carregado. `useListagem` já resolve descarte de respostas fora de ordem, skeleton só na primeira carga e revalidação ao reativar a aba (spec 050).

**Alternativas consideradas**:
- **Carregar todos os históricos na lista**: descartado — payload desnecessário e mais lento com muitas entregas.
- **Somar totais no cliente**: descartado — exigiria carregar todas as entregas de todos os alunos; o servidor já faz a agregação.

---

## R-09 — Auditoria de entregas e de tamanhos

**Decisão**: usar `registrarAuditoria` (`src/lib/auditoria.ts`) em todas as escritas:
- **Registrar entrega**: `acao: 'criar'`, `modulo: 'Uniformes'`, `entidade: 'academico_uniformes_entregas'`, `entidade_id: nova.id`, `registro_nome: aluno.nome_completo`, `dados_novos: snapshot`, `dados_anteriores: null`.
- **Editar entrega**: `acao: 'editar'`, mesmos módulo/entidade/registro_nome, `dados_anteriores` = snapshot atual, `dados_novos` = snapshot novo (o framework calcula `alteracoes` campo a campo automaticamente).
- **Excluir entrega**: `acao: 'excluir'`, `dados_anteriores` = snapshot removido, `dados_novos: null`.
- **Alterar tamanho padrão**: `acao: 'editar'`, `entidade: 'people'`, `entidade_id: alunoId`, `registro_nome: aluno.nome_completo`, snapshots `{ uniforme_camisa, uniforme_calca }`; só grava se mudou.
- Snapshot da entrega inclui `aluno_nome`, `ano_letivo_id`, `camisa_tamanho`, `camisa_quantidade`, `calca_tamanho`, `calca_quantidade`, `registrado_por`, `created_at`. Na edição, `registrado_por`/`created_at` são preservados e iguais no diff.
- Alterações na aba Uniformes entram no diff da auditoria de `updatePerson` (módulo Usuários, entidade `people`), com `pessoa_id` do operador e data/hora.
- Consultas não geram auditoria.

**Rationale**: atende FR-008, FR-041, FR-046, FR-048 e FR-050 sem duplicar criação de registros; o diff automático mostra valor anterior/novo; a exclusão mantém os valores no snapshot. A escolha de módulo `'Uniformes'` para a tela agrupa os eventos no filtro de Auditoria.

**Alternativas consideradas**:
- **Auditoria manual em tabela própria**: descartado — duplicaria o framework e a tela de Auditoria não listaria.
- **Auditar só entregas e não tamanho padrão**: descartado — a spec exige auditar alterações de tamanho.

---

## R-10 — Permissões e navegação

**Decisão**:
- Seed de recurso em `patch_recursos_uniformes.sql`:
  ```sql
  INSERT INTO recursos (codigo, nome, modulo) VALUES
    ('gestao-academica.entrega-uniformes', 'Entrega de Uniformes', 'Gestão Acadêmica')
  ON CONFLICT (codigo) DO NOTHING;
  ```
- Sem auto-grant: o gestor libera visualizar/criar/editar/excluir por perfil em Perfis e Permissões; superadmin tem acesso irrestrito.
- `navegacao.tsx`: adicionar `'gestao-academica.entrega-uniformes'` ao `acesso` do módulo Gestão Acadêmica e item de submenu "Entrega de Uniformes" com href `/gestao-academica/entrega-uniformes` e ícone `Shirt` (lucide-react).
- `tab-routes.tsx`: `entrega-uniformes` em `TAB_MODULES`, `MODULES`, e rota exata `'/gestao-academica/entrega-uniformes'`.
- `route-access.ts` deriva automaticamente; nenhuma edição manual.
- UI: página/client verifica `pode.visualizar`; formulário de registro só aparece/habilita com `pode.criar`; ações Editar/Excluir só aparecem com `pode.editar`/`pode.excluir`; botão de registrar oculto/desabilitado sem `criar`. Server-side sempre revalida.

**Rationale**: seguir o padrão da spec 052 (seed sem auto-grant) garante que editar/excluir só existam quando o gestor conceder explicitamente, atendendo ao critério de permissão granular. O manifesto de navegação deriva o acesso da aba sem regra paralela.

**Alternativas consideradas**:
- **Auto-grant a partir de `gestao-academica.matriculas`** (como Faturamento): descartado — concederia editar/excluir automaticamente a perfis que talvez só devam visualizar/registrar, contrariando a exigência de ações condicionadas à permissão.
- **Reutilizar recurso `gestao-academica.matriculas`**: descartado — misturaria permissões de matrícula com uniformes e impediria controle granular.

---

## R-11 — Casca da tela, componentes e interação

**Decisão**:
- Página `/gestao-academica/entrega-uniformes`: client wrapper com `useAuth().schoolId` → `PageContainer maxWidth="dashboard"` + `PageHeader(icon=Shirt)` + `EntregaUniformesPageClient` (mesmo padrão de Acompanhamento de Frequências).
- Filtros: `PageSection variant="compact" title="Filtros"` com grid `grid-cols-1 sm:grid-cols-2 lg:grid-cols-4`: Unidade Escolar (`Select`, só superadmin), Ano Letivo (`Select`, obrigatório, sem opção "todos"; ativo pré-selecionado; sem ano ativo → placeholder "Selecione o ano letivo"), Turma (`Select`, obrigatório, desabilitado sem ano/escola), Aluno (`FiltroAlunoUniformes` Popover+Command, desabilitado sem turma, busca local por nome, botão limpar).
- Superadmin: `escolaIdEfetivo` = seleção ou `allSchools[0].id` quando há 1 escola (padrão Acompanhamento); sem unidade → estado "Selecione a unidade escolar" e nenhuma consulta.
- Card de alunos: `PageSection variant="flush" title="Alunos"` (ação/descrição contextual); `Accordion type="single" collapsible value={alunoExpandido} onValueChange=...` — garante apenas um item expandido; `key` por `escola|ano|turma` para resetar estado ao trocar filtros.
- Item recolhido: gatilho com nome do aluno (quebrando linha) + chips/badges "Camisa: N" e "Calça: N" com `tabular-nums`; no mobile empilha sem perder o chevron.
- Item expandido: `EntregaUniformeForm` com dois grupos (`Camisa` e `Calça`), cada um com pills de tamanho (single-select, sem limpar no clique repetido), campo de quantidade (`Input type="number" min=0 step=1 inputMode="numeric"`) e erro inline; `Histórico de entregas` expansível por botão próprio (`aria-expanded`, `aria-controls`, chevron) com painel condicional; botão `Registrar entrega` ao final (oculto/desabilitado sem `criar`; validação ao clicar exibe mensagens da spec).
- Histórico: lista de registros em cartões/linhas flexíveis (`flex flex-wrap items-start justify-between gap-2`), nunca tabela com largura mínima; cada registro exibe data, hora, profissional, resumo "Camisa: Qtd · Tamanho" e "Calça: Qtd · Tamanho" (somente grupos com quantidade > 0); ações Editar/Excluir com `Button variant="ghost" size="icon-sm"` e `aria-label`, condicionadas a `pode.editar`/`pode.excluir`.
- Edição: `Dialog` (`max-w-lg`, `p-0 gap-0 flex flex-col max-h-[90vh]`) com `DialogHeader`, corpo rolável reutilizando `EntregaUniformeForm`, footer sticky com Cancelar/Salvar; validação igual ao registro; ao alterar tamanho, chama a atualização automática do padrão (permitida para `criar` ou `editar`).
- Exclusão: `ConfirmDialog` destrutivo com nome do aluno, data/hora e resumo das peças; cancelar não altera; confirmar chama `excluirEntregaUniforme`.
- Aba Uniformes: `uniformes-aluno-fields.tsx` controlado (`camisa`, `calca`, `onChange`) com dois blocos e `ClickablePill`; mesma aparência/ordem de opções da spec; `ClickablePill` com `className="min-h-[44px] sm:min-h-[36px]"` para toque no celular; nota de uso interno/não exportado para o Censo.
- `PessoaForm`: `defaultForm.uniforme_camisa = ''`, `uniforme_calca = ''`; trigger `uniformes` renderizado após `endereco` quando `isAluno`; conteúdo só quando `isAluno`; se `activeTab === 'uniformes'` e o tipo Aluno for desmarcado, voltar para `identificacao` (efeito); valores mantidos no payload mesmo com aba oculta para preservar dados ao remover/readicionar Aluno.

**Rationale**: reutiliza o padrão visual solicitado (Alunos Matriculados/Acompanhamento), os componentes oficiais e o mecanismo de portal por aba (Dialog/ConfirmDialog/Select/Popover já montam no container da aba). A sanfona com Radix entrega teclado e `aria-expanded` prontos. O histórico sem tabela elimina rolagem horizontal por construção.

**Alternativas consideradas**:
- **Tabela de histórico com scroll horizontal**: descartada — a spec exige zero rolagem horizontal e histórico adaptável.
- **Acordeão aninhado para histórico**: descartado — risco de conflito de estado/foco com o acordeão externo; botão + painel condicional é mais simples e acessível.
- **Editar inline no histórico**: descartado — campos de quantidade/tamanho precisam de espaço e validação; Dialog focado é mais claro e responsivo.
- **Adicionar `Collapsible` shadcn**: desnecessário — um botão oficial + painel condicional atende sem novo componente base.

---

## R-12 — Censo Escolar intacto

**Decisão**: não alterar nenhum arquivo de Censo. As colunas novas em `people` são ignoradas pelas exportações/validações existentes, que montam os registros por campo (Registro 00, Situação Final, Registro 30 etc.) e não fazem spread do objeto da pessoa. O quickstart inclui verificação de que:
- o TXT/exportação gerado antes e depois de preencher tamanhos é idêntico;
- nenhuma coluna `uniforme_*` aparece em pré-visualizações/consultas do Censo;
- a nova tabela de entregas não é lida pelo Censo.

**Rationale**: atende FR-010/SC-003 e evita acoplamento do Censo com o módulo de uniformes.

**Alternativas consideradas**:
- **Filtrar colunas em cada `select('*')` do Censo**: desnecessário para exportação; os pontos de validação que usam `select('*')` já extraem apenas os campos usados e não serializam o objeto inteiro. Se o quickstart encontrar vazamento, ajustar o ponto específico.

---

## R-13 — Dependências e migrações

**Decisão**: zero dependências npm novas. Duas migrations aplicadas manualmente no SQL Editor (sem CLI Supabase):
- `supabase-migrations/uniformes.sql`
- `supabase-migrations/patch_recursos_uniformes.sql`

**Rationale**: todas as primitivas necessárias já existem (`Accordion`, `ClickablePill`, `Popover`, `Command`, `Dialog`, `AlertDialog`, `Input`, `Select`, `useListagem`, `criarFilaSalvamento`, `registrarAuditoria`, `validarPermissaoServer`, `validarEscolaDaPessoa`). O projeto não usa CLI Supabase.

**Alternativas consideradas**:
- **Trigger SQL para atualizar totais**: descartado — totais derivados por soma eliminam estado duplicado e não exigem trigger de agregação.
- **RPC para listagem**: descartado — consultas simples por tabela + agregação em memória são suficientes e mantêm as regras em TypeScript.

---

## R-14 — Responsividade e acessibilidade

**Decisão**:
- Layout sem largura mínima: filtros em grid 1/2/4 colunas; accordion com gatilho `flex-wrap`/`min-w-0` e totais que quebram linha; formulário em 2 colunas a partir de `sm` e 1 coluna no celular; histórico em cartões flexíveis.
- Pills de tamanho quebram linha com `flex-wrap` e altura mínima 44 px no celular; botões de ação com `size="icon-sm"`/`h-10` e `aria-label`.
- Histórico: botão toggle com texto "Histórico de entregas", contador opcional e chevron, `aria-expanded`/`aria-controls`; painel com `role="region"` e `aria-label`.
- Accordion Radix fornece `aria-expanded`, foco visível e operação por Enter/Espaço; pills `aria-pressed`; selects com `aria-label`; inputs de quantidade com `Label` associada por `htmlFor`/`id`.
- Loading: skeleton na primeira carga; `refresh` discreto; históricos com skeleton curto; botões desabilitados com texto "Salvando..." durante mutação.

**Rationale**: atende PE-601 a PE-604, PE-902, PE-904 e os critérios de aceite de responsividade sem rolagem horizontal de 320 px a 1440 px.

**Alternativas consideradas**:
- **Tabela desktop + cartões mobile**: descartado para o histórico — cartões flexíveis já são legíveis em desktop e evitam duplicação de markup/regras; para os filtros/listas os componentes oficiais já são responsivos.

---

## Decisões de produto registradas nas premissas da spec

- Clicar novamente na pill selecionada **na aba Uniformes** desmarca o tamanho (campo opcional); na tela de entrega a pill ativa não é limpa por clique repetido (evita apagar o padrão acidentalmente).
- Alterar tamanho na tela de entrega atualiza o cadastro imediatamente, mesmo sem registrar a entrega; a mudança é auditada.
- Em edição, o histórico continua exibindo o profissional e a data/hora originais; a auditoria registra o profissional que editou e a data/hora da edição.
- Excluir uma entrega não reverte o tamanho padrão do aluno.
- Grupo com quantidade zero não compõe o registro (tamanho armazenado nulo), mas a seleção de tamanho já atualiza o padrão do aluno.
- O tamanho padrão é global do aluno; o isolamento anual é das entregas.
- Alunos elegíveis incluem matrículas encerradas (transferido/desistente) na turma/ano, sem duplicar o mesmo aluno.
