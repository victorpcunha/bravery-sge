# Contract: UI de Uniformes

**Aba**: Uniformes no cadastro de usuário (somente tipo Aluno)
**Tela**: `/gestao-academica/entrega-uniformes` (Gestão Acadêmica)
**Recurso**: `gestao-academica.entrega-uniformes`

## 1. Aba Uniformes no cadastro de usuário (`PessoaForm`)

### 1.1 Visibilidade e posição

- Renderizada somente quando `isAluno` (`form.perfil` inclui `'aluno'`).
- Ordem das abas para aluno: **Identificação → Condições de Saúde → Endereço → Uniformes** (a aba Uniformes vem imediatamente após Endereço; abas de profissional continuam após, quando aplicável).
- Se o operador abrir a aba Uniformes e depois desmarcar o tipo Aluno, a aba some e o `activeTab` volta para `identificacao` (efeito no `PessoaForm`).
- Os valores de `uniforme_camisa`/`uniforme_calca` permanecem no estado do formulário e no payload mesmo quando a aba está oculta, preservando os tamanhos se Aluno for removido e readicionado.

### 1.2 Componente `UniformesAlunoFields` (`src/components/usuarios/uniformes-aluno-fields.tsx`)

```ts
type UniformesAlunoFieldsProps = {
  camisa: string
  calca: string
  onChangeCamisa: (valor: string) => void
  onChangeCalca: (valor: string) => void
  disabled?: boolean
}
```

Comportamento:

- **Grupo Camisa**: título "Camisa" + `ClickablePill` para cada opção de `TAMANHOS_CAMISA` (`2, 4, 6, 7, 10, 12, 14, PP, P, M, G, GG, EXG, 3G`), em container `flex flex-wrap gap-2`.
- **Grupo Calça**: título "Calça" + `ClickablePill` para cada opção de `TAMANHOS_CALCA` (`2, 4, 6, 8, 10, 12, 14, 16, 34, 36, 38, 40, 42, 44, 46, 48`), mesmo layout.
- Seleção única: clicar em opção diferente seleciona a nova; clicar na opção ativa desmarca (passa `''` para o estado, que o save converte em `null`).
- Pills com `aria-pressed`, foco visível e área de toque ≥ 44 px no celular (`className="min-h-[44px] sm:min-h-[36px]"`). Quando `disabled`, pills desabilitadas.
- Texto auxiliar: "Tamanhos de uso interno para entrega de uniformes. Não são enviados ao Censo Escolar." e indicação de que os campos são opcionais.
- Layout empilhado em uma coluna no mobile e em `grid` de 2 colunas a partir de `md` (ou blocos empilhados com largura total) sem rolagem horizontal.
- Os dois grupos são opcionais; nenhum estado é obrigatório.

### 1.3 Integração com `PessoaForm`

- `defaultForm` recebe `uniforme_camisa: ''` e `uniforme_calca: ''`.
- Carga na edição: o loop de `defaultForm` já copia `person.uniforme_camisa`/`person.uniforme_calca` (adicionados ao tipo `Person`).
- Salvamento: `payload` inclui os campos; o pós-processamento existente converte `''` em `null`; `updatePerson`/`createPerson` validam os valores oficiais (`tamanhoCamisaValido`/`tamanhoCalcaValido`) antes de gravar.
- Auditoria: `updatePerson` já compara o objeto anterior com o novo e grava o diff campo a campo no módulo Usuários; `uniforme_camisa`/`uniforme_calca` aparecem em `alteracoes` quando mudam.
- Nenhuma permissão nova é exigida para a aba; ela faz parte do formulário de usuário existente.

## 2. Tela Entrega de Uniformes

### 2.1 Casca e permissões

- `src/app/(app)/gestao-academica/entrega-uniformes/page.tsx` (`'use client'`):
  - `useAuth()` → `schoolId`;
  - `PageContainer maxWidth="dashboard"`;
  - `PageHeader icon={Shirt} title="Entrega de Uniformes" description="Registre e acompanhe as entregas de uniformes dos alunos"`;
  - `<EntregaUniformesPageClient schoolId={schoolId} />`.
- `EntregaUniformesPageClient`:
  - `useAuth()` (`isSuperAdmin`, `allSchools`, `loading`, `pessoaId: pessoaAuth`), `usePermissoes(schoolId || '')` (`pode`, `loaded`, `pessoaId: pessoaPerm`);
  - `pessoaId = pessoaPerm || pessoaAuth || null`;
  - Se `authLoading`/`!permLoaded`/`!pessoaId` (quando não superadmin) → spinner/skeleton neutro;
  - Sem `pode.visualizar('gestao-academica.entrega-uniformes')` → `EmptyState` com ícone `ShieldAlert`, título "Sem permissão", descrição orientando solicitar o recurso em Perfis e Permissões; nenhuma action de dados é chamada.

### 2.2 Estado dos filtros e regras de reset

| Filtro | Componente | Visibilidade / regra |
|--------|------------|----------------------|
| Unidade Escolar | `Select` | Somente `isSuperAdmin`; lista `allSchools` (nome). Usuário comum não vê; escola = `schoolId`. Superadmin com 1 escola auto-seleciona; com 0 ou sem seleção → estado "Selecione a unidade escolar". |
| Ano Letivo | `Select` | Sempre visível; obrigatório; opções de `listarAnosLetivosUniformes(escola, pessoaId)`; pré-seleciona o `status === 'ativo'`; se não houver ativo, não seleciona nenhum (placeholder "Selecione o ano letivo"). Não existe opção "Todos". |
| Turma | `Select` | Obrigatória; opções de `listarTurmasUniformes(escola, ano, pessoaId)` (turmas ativas da escola/ano); desabilitada sem escola/ano; placeholder "Selecione a turma". |
| Aluno | `FiltroAlunoUniformes` | Opcional; combobox `Popover` + `Command` com busca local por nome (exibe nome e CPF/nº de chamada como secundário); lista somente alunos da turma selecionada; desabilitado sem turma; inclui opção "Todos os alunos" e botão `X` para limpar (aria-label "Limpar aluno selecionado"). |

Resets:

- Trocar Unidade Escolar → limpa ano letivo, turma, aluno; recarrega anos.
- Trocar Ano Letivo → limpa turma e aluno; recarrega turmas.
- Trocar Turma → limpa aluno se não pertencer à nova turma; recarrega alunos.
- `escolaOperacional = isSuperAdmin ? (escolaSelecionada || (allSchools.length === 1 ? allSchools[0].id : '') || null) : schoolId`.
- Lista de alunos só é consultada quando `escolaOperacional && anoId && turmaId && pessoaId` (`useListagem` com `habilitado` e `chave = `${escolaOperacional}|${anoId}|${turmaId}``). Sem ano ou turma, o card de alunos mostra orientação e não consulta dados.

### 2.3 Card de Filtros (`EntregaUniformesFiltros`)

- `PageSection variant="compact" title="Filtros"`.
- Grid `grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4`.
- Cada campo com `<Label>` e controle shadcn; `aria-label` em cada Select ("Unidade escolar", "Ano letivo", "Turma", "Aluno").
- Erros de carga de anos/turmas → toast do domínio; selects ficam vazios.

### 2.4 Card de Alunos (`CardAlunosUniformes`)

- `PageSection variant="flush" title="Alunos"`; descrição opcional com a turma/ano; sem botão de ação no header.
- Estados:
  - Superadmin sem unidade: `EmptyState` com ícone `School`, título "Selecione a unidade escolar", descrição orientando selecionar a unidade no filtro.
  - Sem ano ou sem turma: `EmptyState` com ícone `Users`, título "Selecione o ano letivo e a turma", descrição "Os alunos aparecerão aqui depois que o ano letivo e a turma forem selecionados."
  - Primeira carga: skeleton de linhas (cards pulsantes).
  - Erro de carga: `EmptyState` com `AlertCircle`, mensagem do domínio e botão "Tentar novamente" (`recarregar`).
  - Turma sem alunos: `EmptyState` "A turma não possui alunos" (sem ação).
  - Aluno filtrado sem correspondência (não ocorre pela lista fechada, mas possível se o aluno sair da lista) ou sem alunos após filtro: `EmptyState` "Nenhum aluno encontrado" com ação "Limpar filtro".
- Lista: `Accordion type="single" collapsible value={alunoExpandidoId} onValueChange={...}` (Radix via `src/components/ui/accordion.tsx`), garantindo **um único item expandido**; todos recolhidos na carga inicial; componente remontado com `key={`${escolaOperacional}|${anoId}|${turmaId}`}` para limpar estado ao trocar filtros.
- Itens filtrados pelo `alunoId` selecionado (se houver); quando selecionado, apenas o item daquele aluno é exibido.
- **Gatilho do item** (`AccordionTrigger`):
  - Nome do aluno (`text-[16px] font-semibold`, `break-words`/`truncate` permitido com título completo em tooltip);
  - CPF (quando existir) como texto secundário opcional;
  - Totais visíveis **antes de expandir**: `Camisa: {camisaTotal}` e `Calça: {calcaTotal}` em badges/chips com `tabular-nums`, rótulos explícitos (não dependem só de cor). Em telas pequenas os totais quebram linha/empilham sem esconder o chevron;
  - Área de toque ≥ 44 px.
- **Conteúdo expandido** (`AccordionContent`):
  1. `EntregaUniformeForm` para nova entrega (ver § 2.5);
  2. `HistoricoEntregas` (ver § 2.6);
  3. Botão `Registrar entrega` ao final (quando `pode.criar`; ver § 2.5).

### 2.5 Formulário de nova entrega (`EntregaUniformeForm`)

```ts
type ValoresFormularioUniforme = {
  camisaTamanho: string
  camisaQuantidade: string // texto do Input; convertido para número na validação/submit
  calcaTamanho: string
  calcaQuantidade: string
}
```

- Exibido dentro do item expandido, com título de seção "Registrar entrega" ou agrupado por "Camisa" e "Calça".
- Estado inicial ao expandir: quantidades `'0'`/`0`; tamanhos pré-preenchidos com `aluno.camisaTamanho`/`aluno.calcaTamanho` (vazio se não houver padrão).
- Cada grupo:
  - Título "Camisa"/"Calça";
  - Pills de tamanho (mesmas listas oficiais, single-select; clicar na opção ativa mantém selecionada — sem limpar na entrega);
  - Campo Quantidade: `<Input type="number" inputMode="numeric" min={0} step={1} />` com `<Label>` associada (`htmlFor`/`id`); valor inicial `0`; exibe a quantidade de peças daquele registro;
  - Mensagem de erro inline (`role="alert"`) quando validação falhar no campo/grupo.
- **Alteração de tamanho**:
  - Ao clicar em pill de tamanho diferente do atual, atualiza o estado local (otimista), atualiza também o `camisaTamanho`/`calcaTamanho` do aluno na lista (para refletir no item recolhido/próximas entregas) e agenda `atualizarTamanhoUniformeAluno` via `criarFilaSalvamento` com chave `${alunoId}:${grupo}`;
  - Em sucesso, mantém o valor retornado; em erro, restaura o valor anterior do grupo e exibe `toast.error` com a mensagem;
  - A atualização ocorre mesmo sem registrar a entrega e é auditada;
  - Enquanto a fila está em andamento, o botão Registrar aguarda/flush da fila (ou o servidor re-sincroniza os tamanhos no registro) para garantir consistência.
- **Validação no clique "Registrar entrega"**:
  - Converter quantidades para número; usar `validarEntregaUniforme` (mesmas regras do servidor);
  - Se inválido: não chamar action; exibir erros inline e/ou toast com a primeira mensagem (ex.: "Informe ao menos uma peça em Camisa ou Calça.", "Selecione o tamanho de Camisa.");
  - Se válido: chamar `registrarEntregaUniforme` com `schoolId`, `anoLetivoId`, `turmaId`, `alunoId`, tamanhos (string vazia → `null`), quantidades numéricas e `pessoaId`.
- **Durante o salvamento**: botão desabilitado com "Registrando..." / spinner; demais ações do item não travam a tela.
- **Sucesso**:
  - `toast.success('Entrega registrada com sucesso.')`;
  - Recarrega a lista de alunos (totais e tamanhos padrão atualizados) e o histórico do aluno expandido;
  - Zera quantidades (`0`), restaura tamanhos para o padrão atual retornado do aluno;
  - Mantém o aluno expandido.
- **Sem `pode.criar`**: formulário em modo somente leitura/oculto e botão "Registrar entrega" não aparece; exibe aviso "Você não tem permissão para registrar entregas." quando aplicável. O servidor também recusa.
- **Responsividade**: grupos empilhados em 1 coluna no mobile; a partir de `sm`, os dois grupos podem ficar lado a lado se couberem, sempre com `flex-wrap`; pills quebram linha; input de quantidade com largura total no mobile e largura confortável no desktop; nenhum overflow horizontal.

### 2.6 Histórico de entregas (`HistoricoEntregas`)

- Seção expansível **dentro** do item expandido, independente do accordion externo:
  - Botão toggle (`Button variant="ghost"`) com ícone `ChevronDown`/`ChevronUp`, texto "Histórico de entregas" e contador `(N)`; `aria-expanded` e `aria-controls` apontando para o painel; inicia recolhido.
  - Painel (`role="region"`, `aria-label="Histórico de entregas"`) com:
    - Carregando na primeira expansão: skeleton curto;
    - Erro: mensagem do domínio + botão "Tentar novamente";
    - Vazio: `EmptyState` compacto "Nenhuma entrega registrada neste ano letivo.";
    - Lista de registros em ordem do mais recente para o mais antigo.
- **Registro (cartão/linha flexível, sem tabela com largura mínima)**:
  - Data (`dd/mm/aaaa`) e hora (`HH:mm`) em `font-mono tabular-nums` ou texto com `tabular-nums`;
  - Profissional (`registradoPorNome` ou "Profissional não informado");
  - Resumo das peças: "Camisa: {qtd} · Tam. {tamanho}" quando `camisaQuantidade > 0`; "Calça: {qtd} · Tam. {tamanho}" quando `calcaQuantidade > 0`; se ausente o grupo, não exibe;
  - Ações à direita (ou abaixo no mobile): botão Editar (`Pencil`, `aria-label="Editar entrega de {data}"`, `Button variant="ghost" size="icon-sm"`) somente se `pode.editar`; botão Excluir (`Trash2`, `text-destructive`, `aria-label="Excluir entrega de {data}"`) somente se `pode.excluir`.
  - Layout `flex flex-wrap items-start justify-between gap-2`; em `<sm` empilha informações e ações sem rolagem horizontal.
- **Edição**:
  - Abre `EditarEntregaDialog` (`Dialog`, `p-0 gap-0 flex flex-col max-h-[90vh]`, `DialogHeader` com título "Editar entrega" e descrição com aluno/data/hora);
  - Corpo rolável com `EntregaUniformeForm` pré-preenchido com quantidades e tamanhos do registro (ou `0`/vazio); alteração de tamanho usa a mesma atualização automática (permitida com `criar` ou `editar`);
  - Footer sticky com "Cancelar" e "Salvar alterações" (desabilitado durante save);
  - Validação igual ao registro (pelo menos uma peça; tamanho obrigatório para grupo com peças);
  - Sucesso: `toast.success('Entrega atualizada com sucesso.')`, fecha dialog, recarrega lista e histórico.
- **Exclusão**:
  - Abre `ConfirmDialog` destrutivo (`variant="destructive"`, título "Excluir entrega", descrição com nome do aluno, data/hora e resumo das peças; confirmação "Excluir", cancelar "Cancelar");
  - Confirmar: chama `excluirEntregaUniforme({ id, schoolId, pessoaId })`; sucesso → `toast.success('Entrega excluída com sucesso.')`, recarrega lista e histórico (total recalculado); erro → toast;
  - Cancelar não altera nada.

### 2.7 Mensagens de UI (referência)

- Sucesso: `"Entrega registrada com sucesso."`, `"Entrega atualizada com sucesso."`, `"Entrega excluída com sucesso."`
- Validação: `"Informe ao menos uma peça em Camisa ou Calça."`, `"Selecione o tamanho de Camisa."`, `"Selecione o tamanho de Calça."`, `"Informe uma quantidade inteira maior ou igual a zero."`, `"Tamanho de Camisa inválido."`, `"Tamanho de Calça inválido."`
- Vazios: `"Selecione a unidade escolar"`, `"Selecione o ano letivo e a turma"`, `"A turma não possui alunos"`, `"Nenhum aluno encontrado"`, `"Nenhuma entrega registrada neste ano letivo."`
- Permissão: "Sem permissão" + orientação para solicitar o recurso; "Você não tem permissão para registrar entregas." quando aplicável.

### 2.8 Acessibilidade e responsividade (checklist de UI)

- Todos os Selects com `aria-label`; Labels associadas aos Inputs de quantidade por `id`/`htmlFor`.
- Pills com `aria-pressed`; accordion Radix com `aria-expanded` e foco visível; botão de histórico com `aria-expanded`/`aria-controls`; diálogo com foco preso (Radix Dialog/AlertDialog).
- Operação completa por teclado (Tab/Shift+Tab/Enter/Espaço/Escape nos diálogos).
- Nenhum texto essencial truncado de forma a esconder informação; `break-words`/`flex-wrap` em nome do aluno, totais, registros e resumo.
- Sem rolagem horizontal em 320, 375, 768, 1024, 1366 e 1440 px; áreas de toque ≥ 44 px no celular.
- Feedback de carregamento/refresh sem deslocar o layout (skeleton com altura aproximada; `aria-live` nos toasts via Sonner).

### 2.9 Navegação e aba

- `navegacao.tsx`: item `{ module: TAB_MODULES['entrega-uniformes'], titulo: 'Entrega de Uniformes', href: '/gestao-academica/entrega-uniformes', acesso: { tipo: 'anyOf', recursos: ['gestao-academica.entrega-uniformes'] } }` no submenu de Gestão Acadêmica (após Acompanhamento de Frequências ou junto às telas acadêmicas); adicionar o recurso ao `acesso` do item pai Gestão Acadêmica.
- `tab-routes.tsx`: `'entrega-uniformes': 'entrega-uniformes'` em `TAB_MODULES`; `MODULES['entrega-uniformes'] = { title: 'Entrega de Uniformes', icon: Shirt }`; rota `{ module: TAB_MODULES['entrega-uniformes'], match: exact('/gestao-academica/entrega-uniformes'), Component: EntregaUniformesPage }`.
- `route-access.ts` deriva automaticamente do manifesto; nenhuma regra paralela.
