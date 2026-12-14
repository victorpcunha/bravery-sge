# Contract: Actions de Uniformes

**Módulo**: `src/lib/actions/uniformes.ts`
**Helper neutro**: `src/lib/uniformes.ts`
**Recurso**: `gestao-academica.entrega-uniformes`
**Tela**: `/gestao-academica/entrega-uniformes`

Todas as actions recebem `pessoaId`, validam permissão e escopo de escola no servidor e lançam `Error` com mensagem do domínio. Escritas geram auditoria; leituras não geram auditoria.

## Constantes e módulo neutro (`src/lib/uniformes.ts`)

```ts
export const TAMANHOS_CAMISA = [
  '2', '4', '6', '7', '10', '12', '14', 'PP', 'P', 'M', 'G', 'GG', 'EXG', '3G',
] as const

export const TAMANHOS_CALCA = [
  '2', '4', '6', '8', '10', '12', '14', '16', '34', '36', '38', '40', '42', '44', '46', '48',
] as const

export type TamanhoCamisa = (typeof TAMANHOS_CAMISA)[number]
export type TamanhoCalca = (typeof TAMANHOS_CALCA)[number]

export const RECURSO_ENTREGA_UNIFORMES = 'gestao-academica.entrega-uniformes'
export const MODULO_AUDITORIA_UNIFORMES = 'Uniformes'

export type EntradaEntregaUniforme = {
  camisaTamanho: string | null
  camisaQuantidade: number
  calcaTamanho: string | null
  calcaQuantidade: number
}

export type ResultadoValidacaoUniforme =
  | { ok: true; entregaNormalizada: {
      camisaTamanho: TamanhoCamisa | null
      camisaQuantidade: number
      calcaTamanho: TamanhoCalca | null
      calcaQuantidade: number
    } }
  | { ok: false; erro: string }

export function validarEntregaUniforme(input: EntradaEntregaUniforme): ResultadoValidacaoUniforme
export function normalizarEntregaUniforme(input: EntradaEntregaUniforme): {
  camisaTamanho: TamanhoCamisa | null
  camisaQuantidade: number
  calcaTamanho: TamanhoCalca | null
  calcaQuantidade: number
}
export function calcularTotaisUniformes(
  entregas: Pick<EntregaUniforme, 'camisaQuantidade' | 'calcaQuantidade'>[]
): { camisaTotal: number; calcaTotal: number }
export function tamanhoCamisaValido(valor: unknown): valor is TamanhoCamisa
export function tamanhoCalcaValido(valor: unknown): valor is TamanhoCalca
```

### Regras de validação (`validarEntregaUniforme`)

1. Quantidades devem ser inteiros finitos `>= 0` — senão `"Informe uma quantidade inteira maior ou igual a zero."`.
2. Ao menos uma peça: `camisaQuantidade > 0 || calcaQuantidade > 0` — senão `"Informe ao menos uma peça em Camisa ou Calça."`.
3. Se `camisaQuantidade > 0`: `camisaTamanho` obrigatório e em `TAMANHOS_CAMISA` — vazio → `"Selecione o tamanho de Camisa."`; fora da lista → `"Tamanho de Camisa inválido."`.
4. Se `calcaQuantidade > 0`: `calcaTamanho` obrigatório e em `TAMANHOS_CALCA` — vazio → `"Selecione o tamanho de Calça."`; fora da lista → `"Tamanho de Calça inválido."`.
5. Tamanho presente com quantidade 0 também deve ser oficial (usado para atualizar o padrão) — fora da lista → mensagem de tamanho inválido.
6. Normalização: `camisaTamanho = camisaQuantidade > 0 ? camisaTamanho : null`; idem Calça.

## Tipos das actions

```ts
export type AnoLetivoUniforme = {
  id: string
  descricao: string
  dataInicio: string | null
  dataTermino: string | null
  status: string | null
}

export type TurmaUniforme = {
  id: string
  nome: string
}

export type AlunoUniforme = {
  alunoId: string
  nomeCompleto: string
  cpf: string | null
  camisaTamanho: TamanhoCamisa | null
  calcaTamanho: TamanhoCalca | null
  camisaTotal: number
  calcaTotal: number
}

export type EntregaUniforme = {
  id: string
  schoolId: string
  anoLetivoId: string
  alunoId: string
  alunoNome: string
  camisaTamanho: TamanhoCamisa | null
  camisaQuantidade: number
  calcaTamanho: TamanhoCalca | null
  calcaQuantidade: number
  registradoPor: string | null
  registradoPorNome: string | null
  createdAt: string
}

export type GrupoTamanhoUniforme = 'camisa' | 'calca'
```

## Helpers internos (não exportados)

- `validarPermissaoLeitura(pessoaId)`: exige `pessoaId` não vazio + `validarPermissaoServer(pessoaId, RECURSO_ENTREGA_UNIFORMES, 'visualizar')`.
- `validarPermissaoEscrita(pessoaId, acao)`: exige `pessoaId` + ação específica (`'criar' | 'editar' | 'excluir'`) via `validarPermissaoServer`.
- `validarPermissaoTamanho(pessoaId)`: exige `visualizar` + ao menos uma entre `criar` e `editar` (para atualização automática de tamanho no registro e na edição).
- `carregarEscolaNoEscopo(schoolId, pessoaId)`: `schoolId` obrigatório + `validarEscolaDaPessoa(pessoaId, schoolId)`.
- `buscarTodasAsPaginas(buscar)`: paginação em blocos de 1.000 com `.range(from, to)` e ordenação estável por `id` para leituras de entregas.
- `sincronizarTamanhoPadrao({ schoolId, aluno, grupo?, tamanhos, pessoaId })`: lê o aluno de `people` (id, nome_completo, school_id, uniforme_camisa, uniforme_calca), valida escola/valores, atualiza apenas os campos que mudaram em `people` e registra auditoria em `Uniformes` (entidade `people`, snapshots anterior/novo `{ uniforme_camisa, uniforme_calca }`, `registro_nome = nome_completo`, `acao = 'editar'`). Retorna os tamanhos atuais.

## 1. `listarAnosLetivosUniformes(schoolId: string, pessoaId: string)`

- **Permissão**: `visualizar`.
- **Escopo**: `validarEscolaDaPessoa(pessoaId, schoolId)`; `schoolId` vazio → `"Selecione a unidade escolar."`.
- **Consulta**: `academico_anos_letivos` por `school_id`, ordenado por `descricao` descendente.
- **Retorno**: `AnoLetivoUniforme[]` (`id`, `descricao`, `data_inicio`→`dataInicio`, `data_termino`→`dataTermino`, `status`).
- **Erros**: `Acesso negado: permissão insuficiente`; `Acesso negado: escola não permitida`.
- **Auditoria**: nenhuma.

## 2. `listarTurmasUniformes(schoolId: string, anoLetivoId: string, pessoaId: string)`

- **Permissão**: `visualizar`.
- **Escopo**: escola validada; ano letivo deve existir em `academico_anos_letivos` com `school_id = schoolId` — senão `"Ano letivo não encontrado."`.
- **Consulta**: `turmas` com `school_id`, `ano_letivo_id`, `ativo = true`, ordenado por `nome`; retorna `{ id, nome }`.
- **Retorno**: `TurmaUniforme[]`.
- **Erros**: `Acesso negado: permissão insuficiente`; `Acesso negado: escola não permitida`; `"Selecione o ano letivo."`; `"Ano letivo não encontrado."`.
- **Auditoria**: nenhuma.

## 3. `listarAlunosUniformes(input)`

```ts
input: {
  schoolId: string
  anoLetivoId: string
  turmaId: string
  pessoaId: string
}
```

- **Permissão**: `visualizar`.
- **Escopo e pré-condições**:
  - `schoolId`, `anoLetivoId`, `turmaId` obrigatórios (`"Selecione o ano letivo e a turma."`);
  - turma existe, `turma.school_id = schoolId` e `turma.ano_letivo_id = anoLetivoId` — senão `"Turma não encontrada."`;
  - `validarEscolaDaPessoa(pessoaId, schoolId)`.
- **Carga**:
  - matrículas da turma/ano (todas as situações), dedupe por `aluno_id` preferindo `situacao = 'Ativo'` e depois maior `data_matricula`;
  - pessoas em lotes de 500: `id, nome_completo, cpf, uniforme_camisa, uniforme_calca`; filtrar `school_id = schoolId` (defesa);
  - entregas de `school_id`, `ano_letivo_id`, `aluno_id IN ids` (paginadas), somando quantidades por aluno/grupo.
- **Retorno**: `AlunoUniforme[]` ordenado por `nomeCompleto` (`localeCompare('pt-BR')`); vazio se a turma não tiver matrículas.
- **Erros**: `Acesso negado: permissão insuficiente`; `Acesso negado: escola não permitida`; `"Selecione o ano letivo e a turma."`; `"Turma não encontrada."`.
- **Auditoria**: nenhuma.

## 4. `listarEntregasAluno(input)`

```ts
input: {
  schoolId: string
  anoLetivoId: string
  alunoId: string
  pessoaId: string
}
```

- **Permissão**: `visualizar`.
- **Escopo**: valida escola; valida aluno em `people` com `id = alunoId` e `school_id = schoolId` — senão `"Aluno não encontrado."`; `validarEscolaDaPessoa`.
- **Consulta**: `academico_uniformes_entregas` por `school_id`, `ano_letivo_id`, `aluno_id`, ordenado por `created_at DESC, id DESC`; nomes de `registrado_por` em `people` (lote por ids distintos); `alunoNome` da pessoa.
- **Retorno**: `EntregaUniforme[]` com `registradoPorNome` (fallback `"Profissional não informado"` quando nulo/ausente); campos no formato de `EntregaUniforme`.
- **Erros**: `Acesso negado: permissão insuficiente`; `Acesso negado: escola não permitida`; `"Selecione o aluno."`; `"Aluno não encontrado."`.
- **Auditoria**: nenhuma.

## 5. `atualizarTamanhoUniformeAluno(input)`

```ts
input: {
  schoolId: string
  alunoId: string
  grupo: 'camisa' | 'calca'
  tamanho: string | null
  pessoaId: string
}
```

- **Permissão**: `visualizar` + (`criar` ou `editar`) no recurso.
- **Escopo**: valida escola + aluno da escola (`people.school_id = schoolId`); `validarEscolaDaPessoa`.
- **Validação**: `tamanho` deve pertencer à lista oficial do grupo ou ser `null`; senão `"Tamanho de Camisa inválido."`/`"Tamanho de Calça inválido."`.
- **Ação**: compara com o valor atual; se igual, retorna sem atualizar/auditar. Se diferente, atualiza somente a coluna do grupo em `people` e registra auditoria (`modulo: 'Uniformes'`, `entidade: 'people'`, `entidade_id: alunoId`, `registro_nome: aluno.nome_completo`, `acao: 'editar'`, `dados_anteriores`/`dados_novos` com `{ uniforme_camisa, uniforme_calca }`).
- **Retorno**: `{ camisaTamanho: TamanhoCamisa | null; calcaTamanho: TamanhoCalca | null }` (estado atual do aluno).
- **Erros**: `Acesso negado: permissão insuficiente`; `Acesso negado: escola não permitida`; `"Aluno não encontrado."`; `"Tamanho de Camisa inválido."`; `"Tamanho de Calça inválido."`.
- **Nota**: usada na seleção imediata de pills na tela de entrega (registro e edição). Na aba Uniformes o salvamento é via `updatePerson`.

## 6. `registrarEntregaUniforme(input)`

```ts
input: {
  schoolId: string
  anoLetivoId: string
  turmaId: string
  alunoId: string
  camisaTamanho: string | null
  camisaQuantidade: number
  calcaTamanho: string | null
  calcaQuantidade: number
  pessoaId: string
}
```

- **Permissão**: `criar`.
- **Escopo e pré-condições**:
  - `schoolId`, `anoLetivoId`, `turmaId`, `alunoId` obrigatórios;
  - escola validada; ano letivo pertence à escola; turma pertence à escola e ao ano; aluno pertence à escola e possui matrícula na turma/ano (qualquer situação, mesma regra de elegibilidade da listagem) — senão `"Aluno não encontrado nesta turma."`;
  - `validarEscolaDaPessoa`.
- **Validação**: `validarEntregaUniforme` (quantidades inteiras ≥ 0, ao menos uma peça, tamanhos oficiais/obrigatórios para grupo com quantidade > 0). Erros do helper.
- **Ação**:
  1. sincroniza o tamanho padrão do aluno para todo `camisaTamanho`/`calcaTamanho` informado (não nulo) que difira do atual, via `sincronizarTamanhoPadrao` (auditoria de tamanho quando mudar);
  2. grava registro normalizado (`camisaTamanho = null` se `camisaQuantidade = 0`; idem Calça) com `school_id`, `ano_letivo_id`, `aluno_id`, `registrado_por = pessoaId`, `created_at` do servidor;
  3. registra auditoria `acao: 'criar'`, `modulo: 'Uniformes'`, `entidade: 'academico_uniformes_entregas'`, `entidade_id: novo.id`, `registro_nome: aluno.nome_completo`, `dados_anteriores: null`, `dados_novos: snapshot` (ver data-model § 9);
  4. retorna a entrega criada com `registradoPorNome`.
- **Retorno**: `EntregaUniforme`.
- **Erros**: permissão/escola; `"Selecione o aluno."`; `"Ano letivo não encontrado."`; `"Turma não encontrada."`; `"Aluno não encontrado nesta turma."`; erros de `validarEntregaUniforme`.
- **Garantia**: nunca altera registros anteriores.

## 7. `editarEntregaUniforme(input)`

```ts
input: {
  id: string
  schoolId: string
  camisaTamanho: string | null
  camisaQuantidade: number
  calcaTamanho: string | null
  calcaQuantidade: number
  pessoaId: string
}
```

- **Permissão**: `editar`.
- **Escopo**: escola validada; busca a entrega por `id` e `school_id` — não existente → `"Entrega não encontrada."`; aluno da entrega validado na escola; `validarEscolaDaPessoa`.
- **Validação**: mesma `validarEntregaUniforme` do registro.
- **Ação**:
  1. monta snapshot anterior completo (incluindo `aluno_nome` e nome do profissional);
  2. sincroniza tamanho padrão do aluno para os tamanhos informados que difiram do atual (auditoria de tamanho se mudar);
  3. atualiza somente `camisa_tamanho`, `camisa_quantidade`, `calca_tamanho`, `calca_quantidade` (normalizados) da linha — preserva `school_id`, `ano_letivo_id`, `aluno_id`, `registrado_por`, `created_at`;
  4. registra auditoria `acao: 'editar'`, `modulo: 'Uniformes'`, `entidade: 'academico_uniformes_entregas'`, `entidade_id: id`, `registro_nome: aluno_nome`, `dados_anteriores: snapshotAnterior`, `dados_novos: snapshotNovo` (diff campo a campo calculado pelo framework);
  5. retorna a entrega atualizada.
- **Retorno**: `EntregaUniforme`.
- **Erros**: permissão/escola; `"Entrega não encontrada."`; erros de `validarEntregaUniforme`.
- **Garantia**: não altera os demais registros do aluno.

## 8. `excluirEntregaUniforme(input)`

```ts
input: {
  id: string
  schoolId: string
  pessoaId: string
}
```

- **Permissão**: `excluir`.
- **Escopo**: escola validada; busca a entrega por `id` e `school_id` — não existente → `"Entrega não encontrada."`; `validarEscolaDaPessoa`.
- **Ação**: captura snapshot anterior (com `aluno_nome`), deleta a linha por `id` e registra auditoria `acao: 'excluir'`, `modulo: 'Uniformes'`, `entidade: 'academico_uniformes_entregas'`, `entidade_id: id`, `registro_nome: aluno_nome`, `dados_anteriores: snapshot`, `dados_novos: null`.
- **Retorno**: `void`.
- **Erros**: `Acesso negado: permissão insuficiente`; `Acesso negado: escola não permitida`; `"Entrega não encontrada."`.
- **Garantia**: não reverte o tamanho padrão do aluno; não altera os demais registros.

## Regras transversais

- `pessoaId` vazio/ausente em qualquer action → `Acesso negado: permissão insuficiente`.
- Toda action valida escola via `validarEscolaDaPessoa` e filtra por `school_id` nas consultas/escritas (defesa em profundidade).
- Superadmin: `validarPermissao` retorna permitido e `validarEscolaDaPessoa` retorna sem restrição; ainda assim `schoolId`/`anoLetivoId`/`turmaId` são validados entre si.
- Erros de permissão não expõem dados; mensagens de negócio em português.
- Auditoria é best-effort (framework atual): falha de auditoria não desfaz a operação principal.
- Consultas (itens 1–4) não auditam.
- `created_at` é gerado pelo banco; o cliente formata data/hora em pt-BR para exibição (sem alterar o valor ISO retornado).
