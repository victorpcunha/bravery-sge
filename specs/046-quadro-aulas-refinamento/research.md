# Research: Quadro de Aulas — Refinamento

**Feature**: `specs/046-quadro-aulas-refinamento/spec.md`

**Data**: 2026-12-05

**Status**: decisões fechadas; nenhum `NEEDS CLARIFICATION` remanescente.

## 1. Reset do formulário de criação

**Decisão**: manter `useSearchParams()` para `editId` e replicar a solução de `src/app/(app)/gestao-academica/matriculas/cadastro/content.tsx:180-287`: `useTabActive()`, `isEditingRef` capturado no mount, `wasTabActiveRef` e `resetCreateForm()`. O reset ocorre quando `wasTabActiveRef.current && !tabActive && !isEditingRef.current`.

**Motivo**: o sistema de abas mantém a entrada montada (keep-alive); ao voltar para a listagem, a entrada de cadastro fica inativa e preserva o estado. O modo precisa ser congelado porque `useSearchParams()` lê a URL global e pode oscilar enquanto a entrada está em segundo plano. A inicialização do quadro (`init`) depende apenas de `user`/`schoolId` (`cadastro/page.tsx:248-251`), então a oscilação não recarrega dados; o ref resolve a decisão de reset.

**Alternativas descartadas**:
- `useTabParams()` para `editId`: a API expõe apenas params de segmento de rota (`useParams`), não query string. `editId` continuaria vindo de `useSearchParams`.
- `useTabSearch()` novo: exigiria alterar `TabParamsProvider`/`EntryPane` e criar uma API genérica para um caso isolado; o padrão do repo já resolve com refs.
- Remontar o componente por `key`: apagaria também a edição ao alternar abas e não distingue criação de edição.

**Efeito no reset**: limpar `turmaId`, `dataInicial`, `dataFinal`, `tempoAula`, `intervalos`, `gradeCells`, `slots`, `conflitos`, `extrasState`, contexto de calendário, flags de carregamento e `extrasPersistedDone`. O ano letivo ativo permanece como contexto somente leitura.

## 2. Fonte e resolução do calendário

**Decisão**: criar helper puro `src/lib/quadro-calendario.ts` com normalização de datas, interseção de etapas, união multietapa, faixa mínima/máxima, expansão de eventos `dia_letivo`, filtro de sábados e fallback para o ano letivo. Criar `getContextoCalendarioTurma(turmaId, schoolId?)` para o I/O.

**Algoritmo**:
1. Buscar turma (`ano_letivo_id`, `etapa_ensino_id`, `dias_funcionamento`, `school_id`).
2. Montar `etapaIds` com a etapa principal + `turmas_multietapa`.
3. Buscar calendários do ano letivo; considerar aplicáveis os que não têm `etapas` ou que intersectam `etapaIds` (comparar por etapa/código, como em `getDiasExtrasDoCalendario`).
4. Faixa = menor `data_inicio` e maior `data_termino` entre os aplicáveis.
5. Sem calendário aplicável: usar `academico_anos_letivos.data_inicio`/`data_termino` e `origem='ano_letivo'`; sem ano letivo, `origem='sem_limite'`.
6. `temSabadoTurma` = `dias_funcionamento` contém `Sábado` (`DIAS_FUNCIONAMENTO_MAP` em `quadro-aulas.ts:523`).
7. `sabadosLetivos` = sábados cobertos por eventos `tipo='dia_letivo'` aplicáveis à(s) etapa(s), dentro da faixa; eventos com `etapas` vazio aplicam-se a todas.

**Motivo**: a regra é compartilhada entre limite de datas, visibilidade das Aulas Extras, coluna de sábado e badge da listagem; centralizar evita divergência entre tela e server.

**Alternativas descartadas**:
- Reutilizar apenas `getDiasExtrasDoCalendario` e derivar a faixa no client: exigiria novas queries e duplicaria a regra de etapa.
- Adicionar coluna de calendário no quadro: o calendário é externo e pode mudar; dado persistido ficaria obsoleto.

**Compatibilidade**: `getDiasExtrasDoCalendario` passa a ser wrapper do novo contexto, retornando **somente sábados** dentro do intervalo opcional. Seu único call-site é `cadastro/page.tsx:123`.

## 3. Preservação de horários e frequência

**Decisão**: alterar `updateQuadroAula` (`quadro-aulas.ts:197`) para sincronizar por chave estável `dia_semana|horario_inicial|horario_final`:
- horário existente com mesma chave e mesmos campos: preservar ID, sem update;
- mesma chave com disciplina/professor alterados: atualizar no lugar se não houver frequência; se houver, bloquear;
- chave nova: inserir;
- chave existente ausente no payload: inativar somente se não houver frequência; se houver, bloquear.

**Motivo**: o fluxo atual inativa **todos** os horários e reinsere novos a cada salvamento, quebrando o vínculo com `academico_frequencias_aula` e criando registros órfãos. A spec 021 já documentou esse tipo de órfão no Boletim. A preservação de IDs atende ao FR-015 sem migration.

**Bloqueio**: reutilizar a consulta de `removerDataExtra` (`quadro-aulas.ts:735`): verificar `academico_frequencias_aula` por `turma_id`/`data_aula` e `academico_frequencias_dia` por `turma_id`/`dia_letivo`. Para a grade regular, a checagem por `horario_id` é mais precisa: contar frequências vinculadas ao horário que será removido/alterado.

**Pré-checagem no popover**: nova action `validarRemocaoAula(horarioId)` (retorno `{ bloqueado, motivo }`) para a lixeira avisar antes da remoção local. A validação definitiva permanece no save.

**Alternativas descartadas**:
- Manter replace-all e apagar frequências: perda de dados.
- Criar tabela de histórico de horários: migration e complexidade desnecessárias para o escopo.
- Bloquear qualquer edição de quadro com frequência: impediria mudanças seguras (ex.: adicionar aula em outro dia).

## 4. Aulas Extras somente em sábado

**Decisão**: o card é derivado de `temSabadoTurma === true` **e** `sabadosLetivos` com pelo menos uma data dentro da vigência do quadro. Não há persistência de visibilidade. A coluna de sábado na grade é filtrada por `temSabadoTurma`, mesmo que existam horários legados de sábado.

**Motivo**: o comportamento atual (`getDiasExtrasDoCalendario` em `quadro-aulas.ts:533`) retorna qualquer dia letivo fora da grade regular, incluindo domingos/feriados/dias de semana, e o card aparece sempre que há extras. A spec 046 restringe a sábado e exige dependência da configuração da turma e do calendário.

**Card ausente**: quando a turma tem sábado mas o calendário não tem sábado letivo, exibir uma dica discreta abaixo da grade (“Sem sábados letivos no calendário da etapa — Aulas Extras indisponível”). Não renderizar o `FormCard` “Aulas Extras” (FR-023). Quando a turma não tem sábado, não exibir dica.

**Persistência**: `saveExtrasDoQuadro`/`removerDataExtra` permanecem. Datas extras antigas que deixarem de ser sábado não são apagadas automaticamente; ficam fora do card (dentro da vigência) e não são reenviadas no próximo save, pois o payload é derivado do estado visível.

**Alternativas descartadas**:
- Persistir flag “tem sábado” no quadro: desatualiza quando a turma/calendário muda.
- Mostrar o card com `EmptyState` “sem sábados”: viola FR-023.
- Limpar extras automaticamente por mudança de calendário: destrutivo e fora do escopo.

## 5. Layout da grade sem rolagem lateral

**Decisão**: `Table` com `table-fixed w-full`, `<colgroup>` (horário ~92px; dias com largura igual), remoção de `min-w-[180px]`, células com `min-w-0`, conteúdo truncado e `Tooltip` no texto. Wrapper mantém `overflow-x-auto` e a tabela recebe `min-w-[720px]` apenas para viewports estreitas. Coluna de horário permanece sticky; `rowSpan` dos intervalos é preservado.

**Motivo**: a tabela atual usa `table-auto` e células com `min-w-[180px]`, então o conteúdo força a largura total e gera rolagem mesmo em 1366. Com `table-fixed`, a largura é distribuída pelo container; o truncamento evita que o texto altere a geometria.

**Tooltip**: envolver o `<span className="truncate">` em `TooltipTrigger asChild` dentro do botão do popover; o tooltip abre no hover do texto, sem criar um segundo gatilho conflitante no botão.

**Alternativas descartadas**:
- Cards por dia: quebram a leitura cruzada dia×horário.
- Fonte menor/zoom: reduz legibilidade e não atende PE-604.
- Auto-layout com `overflow-hidden`: conteúdo ainda influencia largura.

## 6. Popover de célula

**Decisão**: criar `src/components/quadro-aulas/celula-aula-popover.tsx` com `Popover` controlado pela chave da célula. Conteúdo: Select de disciplina; Select de professor somente quando `professores.length > 1`; lixeira; estado de célula sem professor. A seleção de disciplina resolve:
- 1 professor → preenche disciplina + professor, valida conflito, fecha;
- >1 professores → preenche disciplina, mantém aberto, exibe professor; ao escolher, valida, fecha;
- 0 professores → preenche disciplina, marca ausência, fecha.

**Motivo**: a página de cadastro tem ~1.190 linhas; extrair o popover evita mais crescimento e mantém a regra de célula isolada. O fluxo atende ao limite de 2 cliques: célula → disciplina (com professor único) ou célula → disciplina → professor (com múltiplos).

**Remoção**: lixeira remove a célula e fecha; se houver frequência, chama `validarRemocaoAula` e mostra toast com a orientação do Diário, sem remover. Esc/clique fora não altera a célula.

**Conflito**: reutilizar `validarConflitosProfessor(..., editId, { dataInicial, dataFinal })` como hoje. A célula fica sinalizada e “Salvar Quadro” continua bloqueado, sem impedir a edição local.

**Alternativas descartadas**:
- Dialog/Sheet: perde o contexto da grade e adiciona passos.
- Popover com botões “Atribuir/Concluir”: proibido por FR-006.
- Edição inline com Selects sempre visíveis: ocupa a célula e mantém a rolagem.

## 7. TimePicker digitável

**Decisão**: reescrever `src/components/ui/time-picker.tsx` no padrão do `DatePicker`: `Input` com máscara `HH:MM` como `PopoverTrigger` + `Popover` com listas de horas e minutos. A API pública permanece (`value`, `onChange`, `disabled`, `placeholder`, `ariaLabel`).

**Comportamento**:
- `onFocus`/clique abre o popover e mantém o foco no input.
- Digitação aceita apenas dígitos; insere `:` após as duas primeiras posições; máximo 5 caracteres.
- `onChange` só é chamado com `HH:MM` válido (`00:00`–`23:59`); em valor inválido, mantém o último válido e exibe hint `Use HH:MM (00:00–23:59)` com `aria-invalid`.
- Lista de horas (00–23); minutos em passos de 5 + o minuto atual quando não múltiplo de 5. Clicar em hora atualiza a hora mantendo o minuto; clicar em minuto atualiza e fecha.
- `Enter` confirma o texto válido e fecha; `Esc` fecha sem gravar valor inválido; `Tab` segue a ordem natural.

**Motivo**: o componente atual é apenas um botão que abre duas listas roláveis, sem digitação. O padrão de input + popover já existe no `DatePicker` e evita dependência nova/tempo nativo inconsistente.

**Alternativas descartadas**:
- `<input type="time">`: visual e comportamento variam por navegador, fora do Design System.
- Biblioteca de time picker: nova dependência sem necessidade.
- Listas de 60 minutos sempre visíveis: rolagem longa; passos de 5 + valor digitado cobrem o caso real.

## 8. Badge de inconsistência na listagem

**Decisão**: enriquecer `getQuadrosAulas(schoolId, anoLetivoId?)` com `calendario_inconsistente` calculado em lote. Buscar turmas/anos/calendários uma vez para todos os quadros e usar o helper puro; sem consulta por linha.

**Regra**: inconsistente quando há faixa de calendário aplicável e (`data_inicial` ausente, `data_final` ausente, `data_inicial < faixaInicio` ou `data_final > faixaFim`). A listagem exibe `StatusBadge`/ícone “Fora do calendário” junto ao status existente.

**Motivo**: o FR-035 exige sinalização na listagem; calcular sob demanda no client geraria N chamadas e dependeria de dados não carregados.

**Alternativas descartadas**:
- Coluna booleana no banco: migration + backfill + desatualização.
- Consulta por linha na listagem: N+1.
- Só sinalizar na edição: descumpre FR-035.

## 9. Validação de datas

**Decisão**: comparar strings `YYYY-MM-DD` (padrão do repo) contra a faixa resolvida; validar no cliente antes do submit e novamente no server em `createQuadroAula`/`updateQuadroAula`. Mensagem: `Selecione uma data entre DD/MM/AAAA e DD/MM/AAAA, conforme o calendário da etapa.` Sem calendário: `Sem calendário específico para a etapa; a vigência segue o ano letivo (DD/MM/AAAA a DD/MM/AAAA).`

**Edição legada**: carregar normalmente, exibir aviso inline (warning) e bloquear o save enquanto as datas estiverem fora da faixa/ausentes. Não desabilitar os campos; o usuário precisa poder corrigir.

**Alternativas descartadas**:
- Validar somente no `DatePicker`: contorna via submit/URL e não protege o server.
- Usar `new Date()`: risco de shift UTC já documentado no repo.
- Bloquear a abertura do quadro legado: impede a correção.

## 10. Escopo, segurança e dependências

**Decisão**: `getContextoCalendarioTurma` recebe `schoolId` opcional e valida `turma.school_id` quando informado; mutações continuam com `validarPermWrite('gestao-turmas.quadro-aulas', ...)`. Nenhuma migration, nenhuma dependência npm nova, nenhum hex hardcoded.

**Motivo**: leituras usam `getSupabaseAdmin()` (bypass RLS); validar o vínculo da turma evita leitura cross-tenant por ID manipulado. O escopo de escrita já existe e não muda.

**Observação**: o bloqueio por frequência não é um novo padrão; espelha `removerDataExtra` (`quadro-aulas.ts:735`) e a mensagem já usada no módulo.

## 11. Riscos e mitigação

| Risco | Mitigação |
|---|---|
| Oscilação de `editId` em segundo plano apagar criação/edição | `isEditingRef` + `wasTabActiveRef`; reset só quando não é edição |
| Sincronização de horários remover aula usada no Diário | Bloqueio por `horario_id` antes de inativar/alterar; erro orienta excluir frequência |
| Calendário mudar entre abrir e salvar | Revalidar faixa no server; badge e aviso na edição |
| Card de extras reaparecer com data antiga | Card deriva apenas de sábados aplicáveis dentro da vigência; payload usa estado visível |
| Truncamento esconder informação | Tooltip com nome completo; `title`/aria acessível |
| TimePicker gravar valor inválido | `onChange` só com `HH:MM` válido; hint e `aria-invalid` |
| Badge da listagem gerar N+1 | Resolução em lote por ano/etapas, uma vez por listagem |

## 12. Unknowns resolvidos

- **Como limpar o formulário sem quebrar keep-alive?** Refs no padrão de Matrículas; sem remount.
- **Aulas Extras substituem `getDiasExtrasDoCalendario`?** Não; o helper vira wrapper do contexto e restringe a sábados.
- **É preciso migration?** Não; todos os dados já existem.
- **É preciso nova dependência?** Não; `Popover`, `Input`, `Command` e `Tooltip` já existem.
- **Como validar remoção de aula regular?** Por `horario_id` em `updateQuadroAula` + pré-checagem no popover.
