# Contract — Persistência de Campo (lançamentos)

**Feature**: `050-correcoes-comportamento`
**Consumers**: `avaliacoes-numericas.tsx` (piloto), `avaliacao-indicadores.tsx`, `frequencia-por-dia.tsx`, `frequencia-por-aula.tsx`, `parecer-descritivo.tsx`, `conselho-classe-linha-disciplina.tsx`

---

## 1. Núcleo puro — fila por chave

```ts
type Resultado<T> =
  | { ok: true; valor: T; extra?: unknown }
  | { ok: false; erro: string }

type EstadoFila<T> = {
  inFlight: boolean
  pendente: { valor: T; geracao: number } | null
  geracaoConfirmada: number
}

criarFilaSalvamento<T>(executor: (valor: T, geracao: number) => Promise<Resultado<T>>): {
  agendar(chave: string, valor: T): number        // retorna a geração
  flush(chave: string): Promise<void>
  cancelar(chave: string): void
  estado(chave: string): EstadoFila<T>
}
```

### Invariantes

1. Uma única escrita em voo por `chave`.
2. `agendar` sobrescreve o `pendente` (coalescência) e incrementa a geração.
3. Ao concluir uma escrita, se houver `pendente` mais novo, a próxima inicia imediatamente.
4. `executor` recebe exatamente o valor e a geração do `pendente` enviado.
5. `flush` aguarda a conclusão da cadeia daquela chave (inclui o pendente).
6. `cancelar` limpa o pendente e invalida a geração; a escrita em voo pode concluir, mas não é aplicada.

---

## 2. Hook — `useCampoPersistido`

```ts
type StatusCampo = 'idle' | 'saving' | 'saved' | 'error'

useCampoPersistido<T>(options: {
  chave: string
  valorServidor: T | null
  salvar: (valor: T) => Promise<Resultado<T>>
  comparar?: (a: T, b: T) => boolean   // default Object.is
}): {
  valor: T | null                // valor exibido
  editando: boolean
  status: StatusCampo
  erro: string | null
  atualizar(valor: T): void
  confirmar(): void              // blur/Enter/troca de contexto
  tentarNovamente(): void
}
```

### Invariantes de exibição

1. `valor` é o rascunho enquanto `editando = true`; caso contrário, o valor do servidor.
2. **Digitar não grava**: `atualizar` não chama `salvar` e não muda o status para `saving`.
3. **Gravar somente ao confirmar**: `confirmar` (blur/Enter) é o único gatilho, além da troca de contexto/desmontagem.
4. **Sem alteração, sem requisição**: se o valor confirmado for igual ao último salvo/carregado, nada é enviado.
5. Nenhuma resposta do servidor altera `valor` se houve edição posterior (geração diferente).
6. Limpar o campo (`''`/`null`) é um valor válido e deve ser persistido como remoção.
7. Recarga do servidor (`valorServidor` muda) **não** substitui rascunho pendente; ao confirmar, o rascunho vence.
8. `status = 'error'` mantém o rascunho e expõe `erro`; `tentarNovamente` reenvia o mesmo valor.
9. Confirmações repetidas do mesmo valor enquanto a escrita está em voo não geram segunda requisição.

### Regras por tipo de campo

| Campo | Valor | Máximo/validação | Persistência |
|---|---|---|---|
| Nota numérica | `number \| null` | `nota_maxima` da avaliação | ação existente, por aluno/período/descrição |
| Recuperação | `number \| null` | 10 ou máximo da avaliação | por tipo/período/descrição |
| Nível/conceito | `string \| null` | nível válido do indicador | parcial: só `nivel_id` |
| Observação de indicador | `string \| null` | livre | parcial: só `observacao` |
| Parecer descritivo | `string` (HTML) | — | botão/salvar existente; não perde texto por recarga |
| Frequência (dia/aula) | `'P' \| 'F' \| 'FJ' \| null` | status válido | por aluno/dia ou aluno/horário/data |
| Conselho — nota | `number \| null` | 0–10 | por aluno/disciplina/período |
| Conselho — parecer | `string \| null` | livre | idem, pendência independente |

### Invariantes específicas

- Nota/recuperação: o valor não é "corrigido" durante a digitação parcial; a faixa é aplicada ao confirmar.
- Nível e observação: nunca escrevem o campo um do outro (atualização parcial no servidor).
- Frequência: a seleção é otimista; falha reverte visualmente **apenas** a célula afetada e informa.
- Conselho: nota e parecer têm pendências independentes; um não descarta o outro.

---

## 3. Integração com a tela (piloto)

| Contrato | Regra |
|---|---|
| Chave de dados | `turma|disciplina|periodo`; recarrega somente quando muda |
| `pessoaId` tardio | não recarrega a grade; apenas habilita edição |
| Troca de disciplina/período | Confirma rascunhos pendentes antes de trocar; nenhum valor vaza de contexto |
| Unmount | Confirma rascunho pendente (best-effort) e cancela timers |
| Feedback | Nenhum durante a digitação; "Salvando…" somente após a confirmação; "Salvo às HH:MM" após; "Não salvo" + retry em falha |
| Auditoria | inalterada; registra o valor final persistido |

---

## 4. Casos de teste de contrato

| # | Cenário | Esperado |
|---|---|---|
| F1 | `4` → apagar → `5` (throttle 1 s) | exibe `5`; nunca volta a `4` |
| F2 | Escrita de `4` em voo; digitar `5` | banco termina em `5` |
| F3 | Duas células em paralelo | valores independentes |
| F4 | Falha de rede | rascunho preservado; retry salva |
| F5 | Trocar período com pendência | escrita concluída no contexto original |
| F6 | Recarga por resolução de permissão | digitação preservada |
| F7 | Nível + observação em sequência | ambos persistidos |
| F8 | Frequência: clicar P → F rapidamente | estado final F; sem oscilação |
| F9 | Conselho: nota e parecer antes do flush | ambos salvos |
| F10 | Campo esvaziado | remoção persistida, sem reverter |
| F11 | Digitar `7` e permanecer no campo | 0 requisições; sem "Salvando…" |
| F12 | Focar e sair sem alterar | 0 requisições |
| F13 | Confirmar com blur e Enter | 1 requisição |
| F14 | Digitar `7`, confirmar, digitar `7` e confirmar de novo | 1 requisição (a segunda não envia) |
