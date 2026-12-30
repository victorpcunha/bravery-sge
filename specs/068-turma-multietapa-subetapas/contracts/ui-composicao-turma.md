# Contract: UI — Modal de Turma, Composição Multietapa, Subetapas e Disciplinas por Etapa

**Feature**: `specs/068-turma-multietapa-subetapas`  
**Refs**: [spec.md](../spec.md) → [data-model.md](../data-model.md) → [plan.md](../plan.md)

## 1. Ordem dos cards no modal (`TurmaForm.tsx`)

Ordem visual obrigatória (cards condicionais só aparecem quando aplicáveis):

1. **Identificação** (existente)
2. **Turnos e Dias de funcionamento** (existente)
3. **Tipo da Turma** (existente)
4. **Atividades Complementares** (se aplicável)
5. **Configurações** (alterado)
6. **Etapas de Ensino da Turma Multietapa** (novo, somente `multietapa=true` com Etapa principal multietapa selecionada)
7. **Organização Curricular da Turma** (existente, movido para depois de Configurações)
8. **Formas de Organização da Turma** (existente; em multietapa só após ≥ 1 Etapa componente selecionada)
9. **Disciplinas** (existente em etapa única; em multietapa agrupado por Etapa componente)
10. **Profissionais** (existente)

Regras de visibilidade:
- **Configurações** aparece sempre que o tipo de turma exigir etapa/etapas existentes (comportamento atual); o controle **Multietapa** é o primeiro elemento do card, antes de "Etapa Agregada" e "Etapa de Ensino".
- **Etapa Agregada** continua desabilitada em multietapa (preenchida automaticamente) e segue regra atual nos demais tipos.
- **Seletor de Subetapas em etapa única** (`subetapas-etapa-selector`): exibido dentro de Configurações, abaixo de "Etapa de Ensino", somente quando `!multietapa`, há Etapa principal e a estrutura carregada da Etapa possui `subetapas.length > 0`. Nunca exibe seletor vazio nem mensagem "Nenhuma subetapa..." para Etapa sem Subetapas.
- **Etapas de Ensino da Turma Multietapa**: exibido somente com `multietapa=true` e Etapa principal selecionada.
- **Organização Curricular da Turma**: `showOrganizacaoCurricular = isMedio && isCurricular` (regra atual), agora depois de Configurações.
- **Formas de Organização da Turma**:
  - etapa única: regra atual (`etapa selecionada`, `formasDisponiveis.length > 0`, `!isInfantil`).
  - multietapa: somente `componentesSelecionadas.length > 0`, `formasDisponiveis.length > 0`; `formasDisponiveis` = interseção das formas compatíveis com todas as componentes selecionadas (`FORMAS_POR_ETAPA` ∩), na ordem atual.
- **Disciplinas**:
  - `showDisciplinas = isCurricular && !isInfantil` (regra atual, baseada na Etapa principal).
  - etapa única: um único grupo/pills como hoje.
  - multietapa: `disciplinas-por-etapa-card` com um grupo por Etapa componente selecionada, na ordem de `etapa_codigo`; não exibir o card se `showDisciplinas=false`.
- **Profissionais**: sempre visível; sem mudança de posição.

> A ordem dos cards deve ser garantida no JSX do `TurmaForm.tsx` (não via CSS `order`), para que leitores de tela e navegação por teclado sigam a mesma sequência.

---

## 2. Controle "Multietapa" e Configurações

- O botão/pill "Multietapa" mantém o visual atual de pill selecionável (`aria-pressed`) e passa a ocupar a primeira posição do card Configurações, acima da grade "Etapa Agregada + Etapa de Ensino".
- Ao ativar/desativar:
  - limpa `etapa_ensino_id`, `componentesSelecionadas`, `subetapasPorEtapa`, `disciplinasPorEtapa`, `estruturaPorEtapa`, pendências e erros;
  - cancela qualquer carregamento de estrutura em andamento (guarda de sequência);
  - em OFF, também limpa `etapa_agregada`/`etapa_codigo` (usuário precisará re-selecionar a Etapa Agregada/Etapa).
- Com `multietapa=true`, o select "Etapa de Ensino" lista apenas Etapas multietapa ativas da escola/ano (códigos 3, 22, 56, 72 presentes em `etapas`/estrutura ativa); "Etapa Agregada" permanece desabilitada e é preenchida pelo código da Etapa multietapa selecionada (comportamento atual de `handleEtapaEnsinoChange`).
- Ao selecionar uma Etapa de Ensino em `multietapa=false`:
  - limpa mapas/estrutura/pendências;
  - carrega estrutura da Etapa (`getEstruturaEtapasTurma` com `[etapaId]`);
  - exibe o seletor de Subetapas somente se houver Subetapas;
  - exibe o card Disciplinas com itens da Etapa (se aplicável) a partir da estrutura carregada.
- Ao selecionar uma Etapa de Ensino em `multietapa=true`:
  - limpa mapas/estrutura/pendências/componentes;
  - calcula as Etapas candidatas = `etapas` prop filtradas pelos códigos elegíveis do mapa da Etapa principal (`etapasComponentesElegiveis(codigoPrincipal)`), em ordem de código;
  - chama `getEstruturaEtapasTurma` **uma vez** com todos os IDs candidatos;
  - monta `etapasComponentesOpcoes` com `id`, `codigo`, `nome` e `estrutura.disponivel` para renderizar o card de composição.

---

## 3. Componente `SubetapasEtapaSelector` (etapa única)

**Arquivo**: `src/components/turmas/subetapas-etapa-selector.tsx`  
**Local**: dentro do card Configurações, abaixo de Etapa de Ensino.

### Props

```ts
type Props = {
  etapaNome: string
  subetapas: SubetapaOpcao[]
  selecionadas: string[]
  onToggle: (subetapaId: string) => void
  erro?: string | null
  carregando?: boolean
}
```

### Comportamento e UI

- Título/label: **"Subetapas de {etapaNome}"**.
- Pills oficiais (`PillToggleGroup multiple size="sm"`, grid responsivo 2/3/4 colunas) com o nome de cada Subetapa; estado selecionado via `aria-pressed` do componente.
- Erro de obrigatoriedade/validação exibido em `<p role="alert" className="text-[13px] text-destructive">` abaixo das pills; se `erro` presente, pills recebem destaque de erro quando o componente suportar (ou borda do container).
- Carregando: texto discreto "Carregando subetapas..." com `aria-live="polite"` (sem spinner de página inteira).
- Não renderiza nada quando `!carregando && subetapas.length === 0`.
- Ação de marcar/desmarcar é imediata; o componente não faz chamadas de rede.

---

## 4. Componente `ComposicaoEtapasCard` (multietapa)

**Arquivo**: `src/components/turmas/composicao-etapas-card.tsx`  
**Título do card**: **"Etapas de Ensino da Turma Multietapa"**.

### Props

```ts
type EtapaComponenteOpcao = {
  id: string
  codigo: number
  nome: string
}

type Props = {
  etapasComponentes: EtapaComponenteOpcao[]
  selecionadas: string[]
  estruturaPorEtapa: Record<string, EstruturaEtapaTurma>
  subetapasPorEtapa: Record<string, string[]>
  onToggleEtapa: (etapaId: string) => void
  onToggleSubetapa: (etapaId: string, subetapaId: string) => void
  errosPorEtapa?: Record<string, string[]>
  erroGeral?: string | null
  carregando?: boolean
  erroCarregamento?: string | null
}
```

### Renderização

1. **Carregando estrutura**: estado de carregamento discreto (`aria-live="polite"`) sem exibir "Nenhuma subetapa...".
2. **Sem Etapas componentes elegíveis ativas** (`etapasComponentes.length === 0`): `EmptyState`/mensagem oficial com ícone, título "Nenhuma etapa componente disponível" e descrição orientando a ativar as Etapas de Ensino componentes na **Estrutura Acadêmica → Etapas**; não mostrar seletor de Subetapas; salvamento bloqueado.
3. **Lista de Etapas componentes**:
   - Pills (`PillToggleGroup multiple`) com o nome de cada Etapa componente (ex.: "Creche (0 a 3 anos)", "Pré-escola (4 e 5 anos)" ou "1º Ano"...), na ordem de `codigo`; seleção múltipla.
   - Quando `selecionadas` está vazio: NÃO exibir seletor de Subetapas ainda; opcionalmente texto de apoio "Selecione as etapas de ensino que esta turma atende." (não usar a mensagem de "Nenhuma subetapa configurada...").
4. **Para cada Etapa componente selecionada** (na ordem de `etapasComponentes`), renderizar um sub-bloco (card/borda `rounded-md border border-border bg-card p-4 space-y-2`):
   - Cabeçalho: nome da Etapa componente (ex.: "Subetapas de Creche (0 a 3 anos)") ou nome da Etapa + badge "Etapa componente"? Usar título claro "Subetapas de {nome}" quando houver Subetapas; se não houver, mostrar apenas o nome da Etapa com texto neutro "Nenhuma subetapa cadastrada para esta etapa." (sem erro).
   - Se a Etapa componente possuir `estrutura.subetapas.length > 0`: `PillToggleGroup multiple size="sm"` com as Subetapas daquela Etapa; `selectedValues = subetapasPorEtapa[etapaId] ?? []`; `onToggleValue` chama `onToggleSubetapa(etapaId, subetapaId)`.
   - Erros da Etapa (`errosPorEtapa[etapaId]`) em `role="alert"` com `text-destructive`.
5. **Mensagem de erro geral** (`erroGeral`) no topo/fim do card em `role="alert"`.
6. **Erro de carregamento** (`erroCarregamento`): `p role="alert"` com texto "Não foi possível carregar as etapas e disciplinas da estrutura acadêmica. Tente novamente."; não exibir seletor quebrado; salvamento bloqueado.
7. **Sem "Nenhuma subetapa configurada para esta etapa na Estrutura Acadêmica." no nível da Etapa principal**. A única mensagem de ausência de Subetapas é a neutra por componente selecionada sem Subetapas.
8. Não exibir o card quando `multietapa=false` ou sem Etapa principal selecionada.

---

## 5. Componente `DisciplinasPorEtapaCard` (multietapa)

**Arquivo**: `src/components/turmas/disciplinas-por-etapa-card.tsx`  
**Título do card**: **"Disciplinas"** (mesmo título atual), com subtítulo/descrição "Selecione as disciplinas por Etapa de Ensino." quando em multietapa.

### Props

```ts
type GrupoDisciplinasEtapa = {
  etapaId: string
  etapaNome: string
  disciplinas: DisciplinaOpcao[]
  selecionadas: string[]
  temMatrizAtiva: boolean
  erro?: string | null
}

type Props = {
  grupos: GrupoDisciplinasEtapa[]
  onToggle: (etapaId: string, disciplinaId: string) => void
  onToggleTodas: (etapaId: string) => void
  erroGeral?: string | null
}
```

### Renderização

- Um sub-bloco por grupo, na ordem recebida (ordem das Etapas componentes):
  - Cabeçalho com nome da Etapa componente (`text-[15px] font-semibold text-foreground`) exibido sempre; botão à direita "Selecionar Todas"/"Limpar Todas" quando houver disciplinas (escopo **somente** daquele grupo; `size="sm" variant="outline"` como hoje).
  - Se `disciplinas.length === 0`: mensagem "Nenhuma disciplina encontrada na matriz curricular para esta etapa." (ou "Não há disciplinas disponíveis na matriz curricular de {etapa}." quando `!temMatrizAtiva`); não renderizar pills vazias; erro/ pendência em `role="alert"` se `erro`.
  - Se houver disciplinas: `PillToggleGroup multiple size="sm"` com `options`/`labels` das disciplinas do grupo e `selectedValues = selecionadas`; `onToggleValue` chama `onToggle(etapaId, id)`; grade `grid-cols-2 md:grid-cols-3 lg:grid-cols-4` (ajustável para não estourar em 320 px; em `<sm`, 1–2 colunas).
  - Erro do grupo (`erro`) em `<p role="alert" className="text-[13px] text-destructive">`.
- `erroGeral` (ex.: disciplinas órfãs) em `role="alert"` no topo do card.
- O card só é renderizado quando `showDisciplinas=true` e há ≥ 1 Etapa componente selecionada (em multietapa). Sem componentes, não exibir o card (evita "Nenhuma disciplina..." prematuro).
- Em etapa única, o card continua sendo o bloco atual (não usa esse componente).

---

## 6. Estado, validação e mensagens no `TurmaForm`

### 6.1 Estado

```ts
type EstadoComposicao = {
  componentesSelecionadas: string[]
  subetapasPorEtapa: Record<string, string[]>
  disciplinasPorEtapa: Record<string, string[]>
  estruturaPorEtapa: Record<string, EstruturaEtapaTurma>
  carregandoEstrutura: boolean
  erroEstrutura: string | null
  subetapasOrfas: string[]
  disciplinasOrfas: string[]
}
```

- `selectedDisciplinas` plano atual é substituído por `disciplinasPorEtapa`; `multietapaEtapas` atual é substituído por `componentesSelecionadas`; `multietapa_subetapas_ids` plano é derivado via `achatarSubetapasPorEtapa`.
- `etapasComponentesOpcoes` é derivado de `etapas` prop + código da Etapa principal (não é estado separado).
- Handlers:
  - `handleToggleSubetapaEtapa(etapaId, subetapaId)`;
  - `handleToggleComponente(etapaId)`: ao adicionar, apenas adiciona a componente (não auto-seleciona Subetapas/Disciplinas); ao remover, apaga os mapas daquela Etapa e limpa erros dela;
  - `handleToggleDisciplinaEtapa(etapaId, matrizDisciplinaId)`;
  - `handleToggleTodasDisciplinasEtapa(etapaId)`: se todas do grupo estão marcadas, limpa o grupo; senão marca todas do grupo; nunca altera outros grupos;
  - `recarregarEstrutura(etapaIds)`: incrementa `requestId` local, define `carregandoEstrutura`, chama `getEstruturaEtapasTurma`, ignora resposta se `requestId` mudou; em erro define `erroEstrutura`.

### 6.2 Carga em edição

1. `getTurma(editId)` retorna turma, disciplinas, multietapa (componentes), subetapas.
2. Preencher campos do formulário e:
   - `componentesSelecionadas = multietapa.map(m => m.etapa_ensino_id)` (fallback já resolvido no servidor);
   - `subetapasPorEtapa` = agrupar `subetapas` por `etapa_ensino_id`;
   - `disciplinasPorEtapa` = agrupar `disciplinas` por `etapa_ensino_id` (quando `null`, colocar em `disciplinasOrfas`);
   - `subetapasOrfas` = IDs de `subetapas` cuja Etapa não é permitida (principal em única; componentes em multi).
3. Calcular IDs de Etapas para carregar estrutura:
   - única: `[principal]` + Etapas donas de Subetapas legadas (se houver);
   - multi: todas as Etapas candidatas ativas (mapa + `etapas` prop) + componentes salvas + Etapas donas de Subetapas legadas.
4. Chamar `getEstruturaEtapasTurma` uma vez; ao retornar, manter seleções válidas e sinalizar órfãs.
5. Em etapa única, se a estrutura carregada tiver Subetapas e nenhuma selecionada, o seletor aparece vazio; salvar bloqueia com mensagem.

### 6.3 Validação no `handleSave` (cliente)

Ordem atual de validações mantida; após validar Tipo/Etapa/Disciplinas atuais, executar:

```ts
const selecao = montarSelecaoDoEstado(form, componentesSelecionadas, subetapasPorEtapa, disciplinasPorEtapa)
const contexto = {
  estruturaPorEtapa,
  exigirDisciplinas: showDisciplinas,
}
const erros = validarComposicaoTurma(selecao, contexto)
if (erros.length > 0) {
  setErrosComposicao(mapearErrosPorEtapa(erros))
  toast.error(erros[0].mensagem)
  return
}
```

- Antes, validar `componentesSelecionadas.length > 0` quando multietapa e `etapa principal` selecionada; a função cobre.
- Erros devem ser exibidos nos cards correspondentes (Subetapas única, Composição, Disciplinas) e no toast; não deve haver salvamento.
- Se `erroEstrutura` estiver presente ou `carregandoEstrutura`, bloquear salvamento com toast ("Aguarde o carregamento da estrutura acadêmica." / "Não foi possível carregar...").
- Pendências (`subetapasOrfas.length > 0` ou `disciplinasOrfas.length > 0`) geram `selecao_orfa` e bloqueiam até correção.

### 6.4 Payload

```ts
const payload = {
  ...formBase,
  etapa_ensino_id: isTipoComEtapa ? form.etapa_ensino_id : null,
  multietapa: form.multietapa && isTipoComEtapa,
  multietapa_etapas: form.multietapa && isTipoComEtapa ? componentesSelecionadas : [],
  multietapa_subetapas_ids: achatarSubetapasPorEtapa(
    // somente Etapas permitidas (principal em única; componentes em multi)
  ),
  disciplinas: showDisciplinas
    ? achatarDisciplinasPorEtapa(
        // somente grupos das Etapas permitidas
      )
    : [],
  // demais campos como hoje
}
```

- `etapa_ensino_id`, `componentes`, `subetapas` e `disciplinas` devem refletir o estado atual normalizado; nenhum dado de Etapa removida pode entrar no payload.
- `etapa_agregada`/`etapa_codigo` como hoje (`isTipoComEtapa ? form... : null`).
- `form.horarios_por_dia` continua removido do formBase como hoje.

---

## 7. Modal de profissional

- Lista "Disciplinas do Profissional" em etapa única: comportamento atual.
- Em multietapa: lista agregada de `disciplinasPorEtapa` referente às Etapas componentes selecionadas. Se o mesmo nome de disciplina aparecer em mais de uma Etapa componente, o rótulo exibe `"{nome} — {etapaNome}"`; se o nome for único, pode exibir apenas `nome` (ou sempre com etapa em multietapa, a critério de legibilidade; o contrato exige desambiguação quando repetido).
- "Selecionar Todas"/"Limpar Todas" do modal opera sobre a lista agregada exibida (todos os IDs selecionados da turma); continuam salvando `disciplinas_ids` como lista de `matriz_disciplina_id`.
- Carregamento de profissional existente continua usando `profFormDisciplinas` (IDs) como hoje; se algum ID não estiver mais entre as disciplinas selecionadas da turma, não exibir opção (comportamento atual) sem quebrar o salvamento.
- Em Educação Infantil (sem Disciplinas) o bloco continua oculto, como hoje (`!isInfantil`).

---

## 8. Responsividade, acessibilidade e dark mode

- **320 px–1920 px**: cards já empilham; pills com `flex-wrap`; subgrupos de Subetapas/Disciplinas em coluna única em `<sm`, 2–3 colunas em `md`, 3–4 em `lg`; botões "Selecionar Todas" quebram linha ou ficam abaixo do título; nenhuma rolagem horizontal no modal.
- **Teclado**: todos os controles são `PillToggleGroup` (`button` com `aria-pressed`), selects e `Button`; ordem de tab segue a ordem dos cards (Configurações → composição → Formas → Disciplinas); foco visível (tokens `ring`).
- **Leitores de tela**: grupos com `role="group"`/`aria-label` ("Etapas de Ensino componentes", "Subetapas de Creche (0 a 3 anos)", "Disciplinas do 1º Ano"); mensagens de erro com `role="alert"`; carregamento com `aria-live="polite"`; botão "Multietapa" com `aria-pressed`.
- **Não depender de cor**: estado selecionado segue o padrão visual + `aria-pressed`; erros exibem texto e `role="alert"`; badges/textos neutros para ausência de Subetapas.
- **Dark mode**: usar apenas tokens (`bg-card`, `bg-muted/40`, `border-border`, `text-foreground`, `text-muted-foreground`, `text-primary`, `text-destructive`, `bg-primary`, `text-primary-foreground`, `bg-destructive/10` etc.); nenhum hex ou `bg-white`/`text-gray-*`.
- **Loading**: enquanto `carregandoEstrutura`, não exibir falso estado vazio de Subetapas/Disciplinas; mostrar texto/spinner discreto no card de composição/Disciplinas e desabilitar salvamento se necessário.

---

## 9. Critérios de aceite de UI (resumo)

- [ ] "Multietapa" é o primeiro controle de Configurações.
- [ ] "Organização Curricular da Turma" aparece depois de Configurações.
- [ ] Em multietapa, "Formas de Organização" aparece depois do card de composição e só após ≥ 1 componente selecionada.
- [ ] Etapa única com Subetapas cadastradas exibe seletor múltiplo em Configurações; sem Subetapas, não exibe seletor nem erro.
- [ ] Multietapa Infantil Unificada exibe Creche e Pré-escola como componentes e Subetapas aninhadas; nunca exibe "Nenhuma subetapa configurada..." no nível da Etapa unificada.
- [ ] Multietapa Fundamental – multi exibe 1º ao 9º Ano como componentes; Disciplinas em grupos por Etapa, com "Selecionar Todas" por grupo e mensagens por Etapa.
- [ ] Trocar Etapa/Multietapa ou desmarcar componente limpa seleções incompatíveis.
- [ ] Edição restaura composição, Subetapas por Etapa e Disciplinas por Etapa; legado/pendências são sinalizados sem descarte silencioso.
- [ ] Modal de profissional identifica a Etapa quando há disciplinas homônimas em Etapas diferentes.
- [ ] 320 px–1920 px, teclado, leitor de tela e dark mode funcionam sem regressão visual.
