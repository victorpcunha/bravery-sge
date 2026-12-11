# Data Model — Correções de Comportamento

**Feature**: `specs/050-correcoes-comportamento/spec.md`
**Date**: 2026-12-10

> **Sem alteração de banco.** Nenhuma tabela, coluna, índice, RLS ou migração é criada ou modificada. O único ajuste de persistência é a action de avaliação por indicadores aceitar atualização parcial de campos (`nivel_id` e `observacao` independentes), sem mudança de schema.
>
> As entidades abaixo são **estado de interface e contratos de módulo**, não tabelas.

---

## 1. CampoPersistido

Representa um campo de lançamento em edição.

| Campo | Tipo | Descrição |
|---|---|---|
| `chave` | string | Identidade da célula: `aluno|contexto|avaliação` (ex.: `alunoId|periodo|descricao`) |
| `valorServidor` | `T \| null` | Último valor confirmado pelo servidor |
| `rascunho` | `T \| null \| undefined` | Valor digitado ainda não confirmado; `undefined` = sem rascunho |
| `status` | `'idle' \| 'saving' \| 'saved' \| 'error'` | Estado de persistência |
| `geracao` | number | Incrementada a cada edição; identifica a escrita vigente |
| `geracaoConfirmada` | number | Última geração cuja escrita foi confirmada |
| `inFlight` | boolean | Existe escrita em voo para a chave |
| `pendente` | `T \| null` | Valor aguardando a vez na fila (coalescido) |
| `erro` | string \| null | Mensagem da última falha |

### Regras

- `exibido = rascunho !== undefined ? rascunho : valorServidor`.
- Editar incrementa `geracao` e grava `pendente`.
- Uma escrita só é iniciada quando `!inFlight`; ao terminar, se `pendente` mudou, inicia a próxima.
- Resposta com `geracao !== geracao` da requisição **não** altera `valorServidor` nem `exibido`; apenas libera a fila.
- Sucesso: `valorServidor = valorEnviado`, `geracaoConfirmada = geracaoEnviada`, e o rascunho é limpo **somente** se nenhuma edição ocorreu desde o envio.
- Falha: `status = 'error'`, rascunho **preservado**, `pendente` preservado para retry manual.
- `flush()` envia imediatamente o `pendente` e limpa o timer.
- Desmontar/trocar de contexto: `flush()` da chave pendente; timers cancelados.

### Transições

```text
idle --editar--> saving (após debounce) --sucesso--> saved --4s--> idle
                                  \--falha--> error --retry--> saving
saved --editar--> saving (nova geração)
qualquer --trocar contexto--> flush (se pendente) --> idle
```

---

## 2. FilaSalvamento

Núcleo puro (sem React) que ordena escritas por chave.

| Campo | Tipo | Descrição |
|---|---|---|
| `chaves` | `Map<string, EstadoFila>` | Estado por chave |
| `EstadoFila.inFlight` | boolean | Escrita em voo |
| `EstadoFila.pendente` | `{ valor, geracao } \| null` | Último valor aguardando |
| `EstadoFila.executor` | `(valor, geracao) => Promise<Resultado>` | Escrita injetada |

### Invariantes

1. No máximo **uma** escrita em voo por chave.
2. O valor enviado é sempre o `pendente` mais recente no momento do envio.
3. Uma resposta nunca altera estado de UI; o hook decide com base na geração.
4. `flush(chave)` não cria escrita paralela: se há escrita em voo, apenas garante que o pendente será enviado em seguida.

---

## 3. ContextoDeLancamento

Identifica a que pertence um campo; impede escrita cruzada.

| Campo | Obrigatório | Observação |
|---|---|---|
| `turmaId` | sim | |
| `disciplinaId` | conforme tela | vazio em parecer geral |
| `periodo` | conforme tela | bimestre/período avaliativo |
| `avaliacaoDescricao` | conforme tela | nota numérica |
| `indicadorId` | conforme tela | avaliação por indicadores |
| `alunoId` | sim | |
| `data` | frequência | dia ou data da aula |

### Regra

Trocar qualquer dimensão do contexto invalida timers pendentes daquele contexto e **não** reaproveita rascunho de outro. A chave de dados da tela (`turma|disciplina|periodo`) determina quando a grade deve recarregar.

---

## 4. RequisitoDeAcesso

Regra declarada no manifesto de navegação.

| Variante | Forma | Semântica |
|---|---|---|
| `anyOf` | `{ anyOf: string[] }` | Permite se o perfil visualiza **qualquer** recurso da lista |
| `superadmin` | `{ superadmin: true }` | Somente superadmin |
| `publico` | `{ publico: true }` | Sempre permitido (ex.: Dashboard) |
| `negado` | `{ negado: true }` | Sempre bloqueado (rota órfã sem dono) |

### Regras

- O manifesto é a **única** fonte; menu e guarda derivam dele.
- `MODULE_ACCESS` deve conter **todos** os módulos de `tab-routes` (garantido por `Record<TabModuleId, ...>`).
- Enquanto `resolved = false`, nenhuma regra é avaliada como permitida — o estado é "carregando".
- Superadmin ignora `anyOf`; usuário sem perfil mantém o comportamento atual (`isSetup`), registrado como dívida.

---

## 5. ItemDeNavegacao

| Campo | Tipo | Descrição |
|---|---|---|
| `module` | `TabModuleId` | Identificador estável do módulo |
| `titulo` | string | Rótulo exibido |
| `icon` | componente | Ícone do menu |
| `href` | string? | Item direto |
| `submenu` | `ItemDeNavegacao[]`? | Subitens (inclui grupos) |
| `acesso` | `RequisitoDeAcesso` | Regra aplicada ao módulo/rota |
| `oculto` | boolean? | Existe para acesso por URL, mas não aparece no menu (ex.: Docentes) |

### Regras de exibição

- Item com `acesso.anyOf`: aparece se `pode.visualizar(qualquerUm)`.
- Submenu sem nenhum item visível não é exibido.
- `oculto` nunca aparece no menu, mas continua avaliado pela guarda.

---

## 6. ResolucaoPermissoes

| Campo | Tipo | Descrição |
|---|---|---|
| `userId` | string | Usuário autenticado |
| `schoolId` | string \| null | Escola ativa do contexto |
| `pessoaId` | string \| null | Pessoa vinculada na escola |
| `permissoes` | `Record<recurso, { visualizar, criar, editar, excluir }>` | Permissões por recurso |
| `resolved` | boolean | `true` somente após calcular para o par usuário+escola atuais |
| `isSetup` | boolean | Sem vínculo de perfil (comportamento atual preservado) |
| `error` | string \| null | Falha de resolução |

### Regras

- `schoolId` nulo **não** implica `resolved = true` (exceto superadmin, que não depende de escola).
- `resolved` volta a `false` quando `schoolId` ou `userId` mudam.
- Requisições idênticas em voo são compartilhadas.
- `resolved` é pré-requisito para renderizar itens de menu e para liberar conteúdo de rota.

---

## 7. EstadoDeListagem

| Campo | Tipo | Descrição |
|---|---|---|
| `dados` | `T[]` | Registros exibidos |
| `hasLoadedOnce` | boolean | Primeiro carregamento concluído |
| `refreshing` | boolean | Atualização em andamento com dados visíveis |
| `requestSeq` | number | Sequência da requisição vigente |
| `filtros` | objeto | Filtros aplicados (ano, escola, tipo, busca) |
| `erro` | string \| null | Falha da última atualização |

### Regras

- `hasLoadedOnce = false` → esqueleto; `true` → manter `dados` e usar `refreshing`.
- `requestSeq` incrementa a cada busca; resposta com sequência menor é descartada.
- Mudança de filtro **não** limpa `dados` nem `hasLoadedOnce`.
- Reativação da aba dispara busca silenciosa (`refreshing = true`, sem esqueleto).
- Falha em atualização preserva `dados` e expõe `erro` com retry.
- Lista vazia só substitui os dados quando a resposta vigente está vazia.

---

## 8. EventoDeAuditoriaDoRelatorio

| Campo | Tipo | Descrição |
|---|---|---|
| `problema` | `'lancamentos' \| 'sessao' \| 'listagens'` | Área |
| `causa` | string | Causa raiz identificada |
| `evidencia` | string | Reprodução/passos e resultado |
| `correcao` | string | O que mudou |
| `telas` | string[] | Telas afetadas |
| `rotaTestada` | string? | Para testes de acesso |
| `perfil` | string? | Perfil usado no teste |
| `resultado` | `'corrigido' \| 'pendente' \| 'nao_ocorreu'` | Situação |

### Regra

- O relatório deve conter ao menos um registro por problema, um por tela auditada e um por módulo restrito testado.
- A dívida de segurança tem seção própria com `prioridade = 'alta'`, proposta e spec futura.

---

## 9. Regras de validação derivadas dos requisitos

| Regra | Origem |
|---|---|
| Rascunho nunca é substituído por resposta de geração anterior | FR-002, FR-004 |
| Valor persistido = última confirmação | FR-003 |
| Falha preserva rascunho e permite retry | FR-006, FR-007 |
| Troca de contexto não grava em outro contexto | FR-010 |
| Faixa (nota máxima) não bloqueia digitação parcial | FR-011 |
| Sem permissão de edição → somente leitura | FR-012 |
| Menu e guarda usam a mesma regra | FR-021 |
| `resolved=false` nunca permite rota/itens | FR-019, FR-020, FR-026 |
| Rota sem regra é negada | FR-024 |
| Esqueleto só no primeiro carregamento | FR-031, FR-032 |
| Resposta antiga descartada | FR-036 |
| Busca só após pausa | FR-037 |
| Falha de refresh preserva dados | FR-038 |
