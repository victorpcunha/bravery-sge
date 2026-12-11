# Contract — Navegação e Acesso

**Feature**: `050-correcoes-comportamento`
**Consumers**: `src/components/layout/sidebar.tsx`, `src/components/tabs/tab-access-guard.tsx`, `src/components/providers/app-auth-gate.tsx`, `src/app/(app)/layout.tsx`

---

## 1. `AppAuthGate`

Componente cliente que envolve o shell interno.

### Props

| Prop | Tipo | Obrigatório | Descrição |
|---|---|---|---|
| `children` | `ReactNode` | sim | Shell interno (sidebar, topbar, abas) |

### Estados observáveis

| Estado da sessão | Renderização | Efeito |
|---|---|---|
| `loading = true` | tela neutra de carregamento | nenhum |
| `loading = false` e `user = null` | tela neutra de carregamento | `router.replace('/login')` |
| `user` presente | `children` | nenhum |

### Invariantes

1. Com `user = null`, **nenhum** elemento de `children` é montado (sidebar, topbar, abas, conteúdo).
2. A tela neutra não apresenta menu, itens de navegação ou conteúdo de página.
3. O redirecionamento não depende de nenhuma página filha.
4. Trocar de usuário ou perder a sessão reavalia o gate imediatamente.

### Fora de escopo

- Validação de sessão no servidor (cookie/SSR) — dívida registrada.

---

## 2. Manifesto de navegação

### Forma

```ts
type RequisitoDeAcesso =
  | { anyOf: string[] }   // qualquer recurso visualizável
  | { superadmin: true }
  | { publico: true }
  | { negado: true }

type ItemDeNavegacao = {
  module: TabModuleId
  titulo: string
  icon: LucideIcon
  href?: string
  acesso: RequisitoDeAcesso
  oculto?: boolean
  submenu?: ItemDeNavegacao[] | GrupoDeSubmenu[]
}

type GrupoDeSubmenu = {
  group: string
  items: ItemDeNavegacao[]
}
```

### Invariantes

1. **Fonte única**: nenhum outro arquivo declara `recurso` por módulo. Condições especiais de hoje (Auditoria = superadmin, Escolas = `escolas`, Documentos = qualquer um dos três) são dados do manifesto.
2. `titulo` e `icon` são os exibidos no menu; `href` é a rota do item.
3. `oculto: true` significa acessível por URL, nunca exibido no menu (ex.: `/docentes`).
4. `publico` só é permitido para o Dashboard.
5. Todo item com `href` pertence a um módulo de `tab-routes`; todo módulo de `tab-routes` tem entrada em `MODULE_ACCESS`.

### Derivação

```ts
export const MODULE_ACCESS: Record<TabModuleId, RequisitoDeAcesso>
```

- `Record` completo: módulo faltante = erro de compilação.
- Para módulos com mais de um item (submenu), a regra do módulo é a união (`anyOf`) dos recursos dos itens, salvo regra explícita.
- `tab-routes` continua apenas com `pathname → Component`; não conhece permissões.

---

## 3. Sidebar

### Entrada

```ts
{ resolved: boolean, pode: Permissoes, isSuperAdmin: boolean, isSetup: boolean }
```

### Estados

| Condição | Saída |
|---|---|
| `!resolved` | `SidebarSkeleton` (cabeçalho e rodapé reais; itens substituídos por blocos `Skeleton`) |
| `resolved` + item com `publico` | exibido |
| `resolved` + `superadmin` | exibido |
| `resolved` + `anyOf` | exibido se `pode.visualizar` de ao menos um recurso |
| `resolved` + `negado` | não exibido |
| `oculto` | nunca exibido |

### Invariantes

1. Durante `!resolved`, a lista completa **nunca** é exibida.
2. Nenhum item sem permissão aparece em nenhum instante (inclusive na primeira renderização após o login).
3. Grupo/submenu sem item visível não é renderizado.
4. O item ativo continua sendo calculado por segmento de rota, como hoje.
5. A troca de escola (superadmin) reavalia os itens.

---

## 4. Guarda de rota

### Entrada

```ts
{ module: TabModuleId, acesso: RequisitoDeAcesso, resolved: boolean, pode: Permissoes, isSuperAdmin: boolean, isSetup: boolean }
```

### Saída

| Condição | Saída |
|---|---|
| `!resolved` | esqueleto de conteúdo (sem montar a página) |
| permitido | `children` (página) |
| negado | `EmptyState` com ícone `ShieldAlert`, título "Sem permissão" e orientação ao usuário |

### Invariantes

1. Avaliada dentro de cada entrada de aba, cobrindo clique no menu, URL digitada, reload direto e sub-telas.
2. A página protegida **não é montada** quando negada (nenhuma consulta de dados da página é disparada).
3. Rota não resolvida por `resolveTabRoute` ou sem regra = `negado`.
4. Sub-telas herdam o módulo da rota resolvida (detalhe, cadastro, fechamento, matriz, plano, etc.).
5. Superadmin sempre permitido.
6. `isSetup` mantém o comportamento atual e é avaliado pela mesma função do menu.

---

## 5. Casos de teste de contrato

| # | Cenário | Esperado |
|---|---|---|
| C1 | Sem sessão em `/` | login, sem shell |
| C2 | Sessão em verificação | tela neutra, sem menu |
| C3 | Login + permissões em carregamento | sidebar em esqueleto, sem itens |
| C4 | Perfil sem `gestao-turmas.turmas` | item Turmas ausente |
| C5 | URL `/gestao-turmas/turmas` com perfil do C4 | "Sem permissão", sem dados |
| C6 | URL `/gestao-usuarios/perfis/123` com perfil sem perfis | "Sem permissão" |
| C7 | URL `/docentes` com perfil comum | "Sem permissão" (rota oculta/negada) |
| C8 | Superadmin | todos os itens e rotas |
| C9 | Troca de escola (superadmin) | itens recalculados |
| C10 | Módulo novo em `tab-routes` sem regra | falha de compilação |
