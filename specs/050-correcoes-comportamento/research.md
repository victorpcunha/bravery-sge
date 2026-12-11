# Research — Correções de Comportamento (Lançamentos, Sessão e Listagens)

**Feature**: `specs/050-correcoes-comportamento/spec.md`
**Date**: 2026-12-10
**Status**: Resolvido — sem `NEEDS CLARIFICATION` pendente

Este documento consolida as decisões técnicas da Fase 0. Cada decisão registra o que foi escolhido, por quê e o que foi descartado.

---

## D1. Primitivo de persistência de campo

**Decision**: Rascunho local como fonte da verdade enquanto o campo está "sujo", combinado com fila *single-flight* por célula, coalescência (último valor vence) e token de geração por célula.

**Rationale**:
- O defeito observado é estrutural: o callback do salvamento aplica o valor capturado no closure (`valor` do momento do envio) sobre o estado atual, independentemente de o usuário ter editado depois.
- Rascunho local elimina a regressão visual; a fila garante que a última escrita no banco seja a última digitada; o token descarta respostas antigas sem depender de ordem de rede.
- Single-flight + coalescência evitam duas escritas concorrentes na mesma linha, que também podem inverter a ordem no banco.

**Alternatives considered**:
- **Desabilitar o campo durante o salvamento**: rejeitado — interrompe a digitação (viola PE-304) e piora a experiência atual.
- **Confiar apenas em `requestId` sem fila**: rejeitado — descarta respostas antigas na UI, mas permite que duas escritas concorrentes cheguem ao banco fora de ordem.
- **Salvar somente no blur (commit explícito)**: rejeitado pelo usuário; muda a semântica aprovada do auto-save.
- **Biblioteca de estado/servidor (React Query, SWR, Zustand)**: rejeitado — novo padrão/dependência sem necessidade (Constituição X) e o problema é de ordenação de escrita, não de cache.

---

## D2. Semântica de confirmação

**Decision**: Manter auto-save com debounce (800 ms na nota; 600 ms em recuperação) e adicionar *flush* determinístico em blur, Enter, troca de aba/disciplina/período/tela e desmontagem.

**Rationale**: Preserva o comportamento que os usuários já conhecem ("Auto-salvo às HH:MM"), atende à decisão aprovada e cobre o caso de o usuário sair antes do debounce.

**Alternatives considered**:
- **Commit apenas por botão/blur**: rejeitado (decisão de produto).
- **Debounce menor sem flush**: rejeitado — ainda permite perda ao trocar de contexto.

---

## D3. Recarga do servidor durante a edição

**Decision**: Chave de dados estável por contexto (`turma|disciplina|período`) e merge que preserva células com rascunho pendente. A resolução tardia de `pessoaId` deixa de disparar recarga da grade.

**Rationale**: Hoje `carregar()` depende de `pessoaId` (e de `metodoId`/`quantidadePeriodos`), então a primeira resolução de permissões refaz a busca e substitui o estado inteiro, apagando o que foi digitado. A grade só deve recarregar quando o contexto visível mudar.

**Alternatives considered**:
- **Bloquear a grade enquanto permissões carregam**: rejeitado — já existe espera suficiente e o usuário perderia a leitura.
- **Merge cego de todos os campos**: rejeitado — reintroduziria a sobrescrita que se quer eliminar.

---

## D4. Atualização parcial na avaliação por indicadores

**Decision**: `salvarAvaliacaoIndicador` passa a aceitar atualização parcial: campo indefinido não é alterado; `null` limpa. Nível e observação passam a ser persistidos independentemente.

**Rationale**: A action atual grava a linha inteira (`nivel_id` + `observacao`). Com chip e observação em paralelo, a última gravação sobrescreve o outro campo mesmo com fila por célula (são dois campos da mesma linha). A atualização parcial remove o conflito na origem.

**Alternatives considered**:
- **Serializar chip e observação na mesma fila**: reduz o risco, mas mantém a possibilidade de o payload carregar valores obsoletos do outro campo.
- **Duas actions separadas**: mais superfície de API para o mesmo recurso; a atualização parcial é menor e retrocompatível.

---

## D5. Gate de sessão

**Decision**: Gate no cliente, dentro do layout interno (`(app)/layout.tsx`), com três estados: verificando (tela neutra), sem sessão (redirect para login, sem shell), autenticado (shell).

**Rationale**:
- A sessão do Supabase é persistida no `localStorage`, portanto não está disponível para middleware no servidor. Um gate de servidor exigiria migrar o storage para cookies — mudança de arquitetura e de risco, fora do escopo aprovado.
- O gate no layout elimina o flash visual: nenhum elemento do shell é montado antes de `user` existir.
- `TabWorkspace` já redireciona, mas apenas depois do primeiro paint; o gate antecipa a decisão.

**Alternatives considered**:
- **Middleware Next.js**: rejeitado — não enxerga a sessão em `localStorage`.
- **SSR com cookies (`@supabase/ssr`)**: rejeitado nesta entrega — migração de autenticação, impacto em todas as actions e no portal; registrado como evolução possível.
- **Redirect por página**: rejeitado — é a causa do flash atual.

---

## D6. Estado de permissões "resolvido"

**Decision**: `usePermissoes` passa a expor `resolved`, verdadeiro somente quando as permissões foram calculadas para o usuário **e** a escola atuais. O estado transitório "sem escola ainda" deixa de ser tratado como carregado. Requisições idênticas em voo são compartilhadas.

**Rationale**: Hoje o hook marca `loaded: true` quando `schoolId` ainda é nulo, fazendo a sidebar renderizar apenas o Dashboard e depois expandir. Além disso, sidebar, dashboard e página disparam consultas independentes para o mesmo par usuário/escola.

**Alternatives considered**:
- **Novo campo `loading` separado**: equivalente, mas não distingue "sem escola" de "carregando"; `resolved` expressa a garantia necessária.
- **Cache global de permissões**: rejeitado — invalidação ao alterar perfis fica implícita; compartilhar apenas a promise em voo é suficiente e seguro.

---

## D7. Manifesto único de navegação e acesso

**Decision**: Um único módulo (`src/lib/navegacao.tsx`) declara módulo, título, ícone, href, submenu e regra de acesso. O menu renderiza a partir dele; `route-access.ts` deriva `MODULE_ACCESS: Record<TabModuleId, Acesso>`; `tab-routes.tsx` continua apenas mapeando caminho → componente.

**Rationale**: Atende ao ajuste 1 (sem duas listas de regras). A tipagem `Record` completa transforma "módulo sem regra" em erro de compilação, protegendo contra rotas órfãs (`/docentes`). As condições especiais atuais (Auditoria, Escolas, Documentos) viram dados do manifesto, não `if` espalhados.

**Alternatives considered**:
- **Manter o menu atual e criar um segundo mapa para o guard**: rejeitado explicitamente pelo usuário — é a origem da divergência.
- **Derivar recursos de `tab-routes`**: rejeitado — `tab-routes` não possui metadados de permissão e importa páginas, o que acoplaria a regra ao bundle de cada página.
- **Gerar tudo do banco (`recursos`)**: rejeitado — adicionaria chamada e complexidade; os códigos já são estáveis no código.

---

## D8. Local da guarda de rota

**Decision**: Guarda dentro de `EntryPane` (aba/entrada), avaliando o módulo resolvido da rota contra `MODULE_ACCESS`.

**Rationale**: Todas as páginas internas são renderizadas pelo workspace de abas; a guarda cobre clique no menu, URL digitada e sub-telas dinâmicas em um único ponto, sem editar dezenas de páginas. Bloquear dentro do `openOrFocus` impediria a URL de refletir o destino e quebraria o botão voltar.

**Alternatives considered**:
- **Checagem por página**: rejeitado — 40+ arquivos, alto risco de esquecimento e divergência.
- **Bloquear a abertura da aba**: rejeitado — UX pior (o usuário não entende por que a URL não muda) e não cobre recarregamento direto.
- **Middleware/rota de servidor**: indisponível sem migração de sessão (ver D5).

---

## D9. Esqueleto de sidebar

**Decision**: Enquanto `!resolved`, a sidebar mantém cabeçalho/rodapé e exibe blocos de `Skeleton` no lugar dos itens. Nunca exibe a lista completa.

**Rationale**: Atende ao critério de não mostrar módulos indevidos antes da hora, preservando a estabilidade visual do layout (sem salto de largura).

**Alternatives considered**:
- **Não renderizar a sidebar**: rejeitado — o conteúdo saltaria horizontalmente.
- **Renderizar apenas o Dashboard**: rejeitado — ainda é um estado incorreto e gera segundo salto.

---

## D10. Hook de listagens

**Decision**: Hook próprio (`use-listagem`) com `hasLoadedOnce`, `refreshing`, `requestSeq`, busca debounced e revalidação silenciosa em `useTabActive`. Sem cache global.

**Rationale**: O problema se repete em 12+ telas com a mesma forma (filtro padrão resolvido depois, `setLoading(true)` em toda busca, ausência de descarte). Um hook pequeno resolve sem introduzir biblioteca (Constituição X). O `requestSeq` cobre respostas fora de ordem; `hasLoadedOnce` separa primeiro carregamento de atualização.

**Alternatives considered**:
- **React Query/SWR**: rejeitado — dependência nova, padrão novo e mudança ampla de arquitetura para um problema localizado.
- **Correção ad-hoc por tela**: rejeitado — já produziu o padrão inconsistente atual.
- **Desabilitar revalidação ao voltar à aba**: rejeitado — perderia a atualização após criar/editar registros.

---

## D11. Busca com debounce

**Decision**: `SearchInput` passa a usar valor controlado + `useDebouncedValue` interno (não devolver cleanup de dentro do `onChange`); `FilterBar` ganha `searchDebounceMs` e delega ao componente. Default permanece sem debounce.

**Rationale**: O código atual retorna uma função de limpeza de dentro do handler de evento; o React ignora o retorno, então o timer nunca é cancelado e cada tecla agenda uma emissão. O default inalterado evita regressão em telas que dependem de emissão imediata.

**Alternatives considered**:
- **Debounce global em todas as buscas**: rejeitado — mudaria comportamento de filtros locais (client-side), que são instantâneos e corretos.

---

## D12. Estratégia de validação

**Decision**: Validação manual instrumentada + verificações estáticas. Sem runner novo.

- Estáticas: `tsc --noEmit`, `next build`, `eslint`.
- Dinâmicas: DevTools com throttling, painel Network, conferência do valor persistido no banco.
- Portão da Fase 2: seis testes definidos no plano antes do rollout.

**Rationale**: O repositório não possui infraestrutura de testes; introduzi-la seria um padrão novo não aprovado e aumentaria o escopo. O risco é mitigado por um portão objetivo e pela ordem piloto → rollout.

**Alternatives considered**:
- **Adicionar Vitest/Playwright**: rejeitado nesta entrega — decisão de infraestrutura, não de correção; pode ser proposta em spec própria.
- **Só validação visual**: rejeitado — não comprova ordem de escrita no banco.

---

## D13. Porta de execução

**Decision**: `http://localhost:3000`.

**Rationale**: O `next dev` deste repositório está ativo na porta 3000 (processo Node apontando para `node_modules/next/dist/server/lib/start-server.js`) e `package.json` usa `next dev` sem `-p`. A referência a `-p 3001` no AGENTS.md está defasada. Reiniciar o servidor durante a Fase 0 invalidaria a reprodução.

**Alternatives considered**:
- **Subir em 3001**: rejeitado — exigiria reiniciar o servidor e mudaria o ambiente já usado na reprodução.

---

## D14. Dívida de segurança (documentação, não correção)

**Decision**: Registrar como prioridade alta no relatório, sem alterar comportamento nesta entrega:

1. usuário sem vínculo de perfil recebe acesso amplo (`isSetup`);
2. identidade do solicitante vem da interface e as actions usam conexão administrativa que ignora isolamento por escola.

**Rationale**: Corrigir qualquer um dos dois exige decisão de produto (fluxo de configuração inicial) e mudança de modelo de autenticação/autorização, com migração e revisão de dezenas de actions. Fazer isso dentro de uma correção de comportamento aumentaria o risco e misturaria escopos. A spec 050 exige apenas o registro com plano e spec dedicada.

**Alternatives considered**:
- **Corrigir `isSetup` agora**: rejeitado — pode bloquear o primeiro acesso de escolas em configuração; exige decisão de produto.
- **Negar tudo sem perfil e liberar manualmente**: rejeitado nesta entrega — mesma razão, além de exigir operação assistida.

---

## D15. Formato do relatório

**Decision**: `specs/050-correcoes-comportamento/relatorio.md`, com seções: Reprodução, Causa por problema, Correção aplicada, Telas auditadas, Matriz rota × perfil, Dívida de segurança P1 + plano de remediação, Evidências (comandos e resultados).

**Rationale**: Fica junto da spec e do plano, versionado no repositório, e atende aos critérios de aceite que exigem causa e evidência — não apenas descrição da correção.

**Alternatives considered**:
- **Relatório em issue/comentário**: rejeitado — não versionado e difícil de auditar.
- **Seção dentro do plan.md**: rejeitado — o plano é escrito antes da execução; o relatório precisa do resultado real.
