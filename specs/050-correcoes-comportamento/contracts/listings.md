# Contract — Listagens e Filtros

**Feature**: `050-correcoes-comportamento`
**Consumers**: Turmas, Alunos Matriculados, Quadro de Aulas, Usuários, Faturamento (Visão Geral, Cobranças, Configuração), Comunicados, Plano de Ensino, Estrutura/Matrizes, Métodos, Perfis, Escolas, Ocorrências e telas de BNCC (segunda etapa)

---

## 1. Hook — `useListagem`

```ts
type EstadoListagem<T> = {
  dados: T[]
  hasLoadedOnce: boolean
  refreshing: boolean
  erro: string | null
}

useListagem<T>(options: {
  habilitado: boolean                    // escopo resolvido (escola/ano)
  chave: string                          // escola + ano + filtros aplicáveis
  buscar: (sinais: { seq: number }) => Promise<T[]>
  revalidarNaAba?: boolean               // default true
}): EstadoListagem<T> & { recarregar(): void }
```

### Invariantes

1. `buscar` é chamado **uma vez** quando `habilitado` passa a verdadeiro e a `chave` é estável.
2. `hasLoadedOnce` vira `true` após a primeira conclusão (sucesso ou vazio) e nunca volta a `false` na mesma sessão de aba.
3. Enquanto `hasLoadedOnce = false`, a tela exibe esqueleto; depois, mantém `dados` e usa `refreshing`.
4. Cada chamada recebe uma `seq` incremental; resposta com `seq` menor que a vigente é **descartada** (dados, erro e flags).
5. Mudança de `chave` não limpa `dados` nem `hasLoadedOnce`.
6. Reativação da aba (`revalidarNaAba`) dispara busca silenciosa; não usa esqueleto.
7. Falha mantém `dados` anteriores, preenche `erro` e encerra `refreshing`.
8. Resposta vazia só esvazia a tela se for a `seq` vigente.

---

## 2. Resolução de filtros padrão

| Tela | Filtro padrão | Regra |
|---|---|---|
| Turmas | ano letivo ativo | resolver ano antes da primeira busca; `chave` inclui o ano |
| Alunos Matriculados | ano letivo ativo | idem; turmas dependentes carregam após o ano |
| Quadro de Aulas | ano letivo ativo | idem |
| Comunicados | ano letivo ativo | idem |
| Plano de Ensino | ano letivo ativo | idem |
| Faturamento | ano letivo ativo + escola | idem; catálogos dependentes após o ano |
| Matrizes/Estrutura | ano + etapa | idem |
| Usuários | escola do usuário | aguardar `schoolId` resolvido; lista + KPIs em uma base |
| Escolas | escola(s) do usuário | aguardar permissões resolvidas |
| Ocorrências | escola do usuário | aguardar permissões resolvidas |

**Regra geral**: nenhuma busca é disparada antes de o escopo mínimo estar resolvido. "Escopo não resolvido" **não** é interpretado como "sem filtro".

---

## 3. Busca por texto

```ts
<SearchInput value onChange debounceMs={300} />
<FilterBar searchValue onSearchChange searchDebounceMs={300} />
```

### Invariantes

1. O valor exibido no input é atualizado **imediatamente** (controlado por estado local), independentemente do debounce.
2. O `onChange` externo é chamado após a pausa de digitação.
3. Timers anteriores são cancelados; apenas a última emissão ocorre.
4. `debounceMs`/`searchDebounceMs` default = `0` (comportamento atual preservado).
5. Busca com debounce não dispara requisição por tecla.
6. Limpar o campo emite imediatamente (não espera a pausa).

---

## 4. Esqueleto e atualização

| Situação | Listagem | Indicador |
|---|---|---|
| Primeiro carregamento | esqueleto do card | — |
| Atualização por filtro | dados anteriores (ou esqueleto se nunca carregou) | discreto, `aria-busy` |
| Retorno à aba | dados anteriores | discreto |
| Falha | dados anteriores | erro com retry |
| Vazio vigente | `EmptyState` | — |

### Invariantes

1. O esqueleto não aparece após `hasLoadedOnce = true`.
2. O indicador de atualização não bloqueia interação com filtros nem com a lista.
3. `EmptyState` diferencia "sem cadastros" de "filtro sem resultado" (PE-501/502).
4. Filtros não são remontados nem resetados por uma atualização de lista.

---

## 5. Casos de teste de contrato

| # | Cenário | Esperado |
|---|---|---|
| L1 | Abrir Turmas | 1 requisição; filtros padrão aplicados |
| L2 | Abrir Turmas e aguardar 5 s | nenhuma requisição adicional |
| L3 | Trocar filtro | 1 requisição; lista atualiza; filtros mantidos |
| L4 | Sair e voltar à aba | dados visíveis + 1 atualização silenciosa |
| L5 | Digitar 5 caracteres na busca | 1 requisição após a pausa |
| L6 | Alterar filtro duas vezes rápido | resultado do último filtro |
| L7 | Falha na atualização | dados anteriores + erro |
| L8 | Lista vazia por filtro | "filtro sem resultado" |
| L9 | Lista vazia sem cadastros | "sem cadastros" + ação de criar (se permitido) |
| L10 | Sem ano letivo ativo | carrega com escopo disponível e informa a ausência |
