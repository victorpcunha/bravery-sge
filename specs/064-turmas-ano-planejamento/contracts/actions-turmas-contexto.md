# Contract: Módulo neutro e validação no servidor

**Feature**: `specs/064-turmas-ano-planejamento`
**Refs**: [spec.md](../spec.md) · [data-model.md](../data-model.md) · [plan.md](../plan.md)

## 1. Módulo neutro `src/lib/turmas-contexto.ts`

Sem `'use server'` e sem Supabase; importável por client components, Server Actions e scripts de smoke.

### Tipos

```ts
export type SituacaoAnoLetivo = 'ativo' | 'planejamento' | 'encerrado'

export type AnoLetivoContexto = {
  id: string
  descricao: string
  status: SituacaoAnoLetivo
}

export type BloqueioAnoLetivo = {
  situacao: 'planejamento' | 'encerrado'
  titulo: string
  descricao: string
}

export type EntradaBloqueioAno = {
  ano: Pick<AnoLetivoContexto, 'descricao' | 'status'> | null
  anoAtivoDescricao: string | null
}
```

### Constantes

| Export | Tipo | Valor/conteúdo |
|--------|------|----------------|
| `ROTULO_SITUACAO_ANO` | `Record<SituacaoAnoLetivo, string>` | `{ ativo: 'Ativo', planejamento: 'Em planejamento', encerrado: 'Encerrado' }` |
| `MENSAGEM_CRIACAO_APENAS_ANO_ATIVO` | `string` | `'Turmas só podem ser criadas em um ano letivo ativo.'` |

### Funções puras

| Função | Assinatura | Comportamento |
|--------|------------|---------------|
| `normalizarSituacaoAno` | `(status: unknown) => SituacaoAnoLetivo` | `'ativo'` → `'ativo'`; `'planejamento'` → `'planejamento'`; qualquer outro valor (incluindo `'encerrado'`, nulo/desconhecido) → `'encerrado'` (defensivo: bloqueia o que não é explicitamente ativo/planejamento). Uso interno/exportado para o fallback da página. |
| `rotuloSituacaoAno` | `(status: unknown) => string` | `ROTULO_SITUACAO_ANO[normalizarSituacaoAno(status)]`. |
| `formatarOpcaoAnoLetivo` | `(ano: { descricao: string; status: string | null | undefined }) => string` | `${ano.descricao} — ${rotuloSituacaoAno(ano.status)}` (ex.: `2027 — Em planejamento`). |
| `podeCriarTurmasNoAno` | `(status: unknown) => boolean` | `normalizarSituacaoAno(status) === 'ativo'`. |
| `montarBloqueioAnoLetivo` | `({ ano, anoAtivoDescricao }: EntradaBloqueioAno) => BloqueioAnoLetivo \| null` | `null` se `ano === null` ou situação `ativo`; senão retorna `{ situacao, titulo, descricao }` conforme a tabela de mensagens do [data-model.md](../data-model.md#42-mensagens-de-bloqueio). `anoAtivoDescricao` vazio/`null` usa as variantes "sem ano ativo". |

### Garantias

- Funções determinísticas, sem efeitos colaterais, sem acesso a rede/banco.
- Textos centralizados: a página e a action importam os textos/helpers daqui (não duplicar literais).
- O arquivo não usa APIs de navegador nem de servidor.

### Exemplos

```ts
formatarOpcaoAnoLetivo({ descricao: '2027', status: 'planejamento' })
// => '2027 — Em planejamento'

podeCriarTurmasNoAno('ativo')      // => true
podeCriarTurmasNoAno('planejamento') // => false
podeCriarTurmasNoAno('encerrado')  // => false

montarBloqueioAnoLetivo({
  ano: { descricao: '2027', status: 'planejamento' },
  anoAtivoDescricao: '2026',
})
// => {
//   situacao: 'planejamento',
//   titulo: 'Ano letivo em planejamento',
//   descricao: 'O ano letivo 2027 está em planejamento. Novas turmas só podem ser criadas ou copiadas depois que o ano letivo ativo (2026) for encerrado e o ano letivo 2027 for ativado.',
// }

montarBloqueioAnoLetivo({
  ano: { descricao: '2026', status: 'ativo' },
  anoAtivoDescricao: '2026',
})
// => null
```

## 2. Server Action `createTurma` (`src/lib/actions/turmas.ts`)

### Assinatura (inalterada)

```ts
export async function createTurma(data: {
  school_id: string
  ano_letivo_id: string
  nome: string
  // ...demais campos atuais
}, pessoaId?: string | null): Promise<Turma>
```

### Pré-condições (nessa ordem)

1. `validarPermWrite('gestao-turmas.turmas', 'criar', pessoaId)` — regra existente, inalterada.
2. `validarMatrizTipoEtapa(data)` e `validarAtividadesTurma(data)` — regras existentes, inalteradas.
3. **Nova validação de ano letivo ativo**:
   - Consulta `academico_anos_letivos` por `id = data.ano_letivo_id`, selecionando `id, school_id, status`.
   - Se erro de consulta → lançar `Error('Não foi possível validar o ano letivo. Tente novamente.')`.
   - Se não encontrado, `school_id !== data.school_id` ou `!podeCriarTurmasNoAno(status)` → lançar `Error(MENSAGEM_CRIACAO_APENAS_ANO_ATIVO)`.

### Efeitos

- Sucesso: idêntico ao atual (insert em `turmas`, filhos, `registrarTurma('criar', ...)`).
- Falha na validação de ano: **nenhum** insert, nenhum filho, nenhuma auditoria; a promise rejeita com a mensagem canônica.
- `updateTurma`, `deleteTurma`, `toggleTurmaAtiva` não são alterados.

### Segurança

- A validação de ano letivo é autoritativa e executada no servidor, independentemente da UI.
- A comparação de `school_id` garante que um `ano_letivo_id` de outra escola seja recusado mesmo com payload adulterado.
- A mensagem não revela dados de outra escola.

## 3. Cópia de Turmas (`src/lib/actions/turmas-copia.ts`) — inalterada

Garantias preservadas da spec 063:

- `verificarPreRequisitosCopiaTurmas` considera apenas anos `encerrado` e `ativo` da escola; anos em `planejamento` nunca são origem nem destino.
- `copiarTurmas` recusa origem não `encerrado` e destino não `ativo` (`'O ano letivo de destino precisa estar ativo para receber as turmas.'`) antes de criar qualquer turma.
- A UI oculta o botão "Copiar Turmas" quando o ano em contexto não está ativo; no ano ativo, o fluxo e o alerta de pré-requisito permanecem idênticos.
- Nenhuma alteração de código prevista nesses arquivos.
