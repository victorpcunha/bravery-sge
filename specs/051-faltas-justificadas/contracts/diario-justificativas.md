# Contract: Justificativa no Diário de Classe

**Módulo**: `src/lib/actions/diario-justificativas.ts` (+ extensões em `diario-classe.ts`)
**Recurso**: `gestao-pedagogica.diario-classe.frequencia`
**Telas**: Diário de Classe — abas Frequência por Dia e Frequência por Aula

## Tipos estendidos

```ts
// FrequenciaDia / FrequenciaAula (diario-classe.ts)
export type JustificativaRegistro = {
  justificativa_id: string | null
  justificativa_descricao: string | null
  justificativa_inativa: boolean
  justificativa_observacao: string | null
  justificativa_origem: 'professor' | 'coordenacao' | 'secretaria' | null
  justificativa_abonada: boolean | null
  justificativa_periodo_id: string | null
  pendente: boolean
  bloqueada: boolean        // origem coordenação/secretaria
}
```

`FrequenciaDia`/`FrequenciaAula` passam a incluir os campos acima (com `NULL` para linhas legadas). `listarFrequenciasDia`/`listarFrequenciasAula` fazem `join` com o catálogo para trazer a descrição e a flag de inativa.

## `salvarJustificativaFrequencia(input, pessoaId?)`

```ts
input:
  | { tipo: 'dia'; turmaId: string; alunoId: string; diaLetivo: string; justificativaId: string; observacao?: string | null }
  | { tipo: 'aula'; turmaId: string; alunoId: string; horarioId: string; dataAula: string; justificativaId: string; observacao?: string | null }
```

- **Permissão**: `editar` em `gestao-pedagogica.diario-classe.frequencia`.
- **Pré-condições**:
  - a linha existe e está com `status='FJ'` (ou a action cria em FJ pendente? **não** — a marcação é feita por `registrarFrequencia*`);
  - a linha não tem origem coordenação/secretaria;
  - a justificativa está ativa e pertence à escola;
  - turma aberta.
- **Persistência**: `justificativa_id`, `justificativa_observacao`, `justificativa_origem='professor'`, `justificativa_abonada = <abona_falta do catálogo>`, `updated_by`.
- **Snapshot**: não altera `snapshot_anterior` (já capturado ao marcar FJ; legado permanece `NULL`).
- **Retorno**: `{ success: true; abonada: boolean }`.
- **Erros**:
  - `Marque a falta justificada antes de informar a justificativa`;
  - `Esta falta foi justificada pela coordenação/secretaria e não pode ser alterada`;
  - `Selecione uma justificativa ativa da escola`;
  - `A turma está fechada. Não é possível registrar frequência.`;
  - `Acesso negado: permissão insuficiente`.
- **Auditoria**: agregada, módulo `Diário de Classe — Justificativas`, resumo `{ turma, aluno, disciplina, data, quantidade: 1, justificativa }`.

## `excluirJustificativaFrequencia(input, pessoaId?)`

```ts
input:
  | { tipo: 'dia'; turmaId: string; alunoId: string; diaLetivo: string }
  | { tipo: 'aula'; turmaId: string; alunoId: string; horarioId: string; dataAula: string }
```

- **Permissão**: `editar` na frequência.
- **Pré-condições**: linha existe, tem `justificativa_id`, origem `professor`; turma aberta.
- **Restauração** (por `snapshot_anterior`):
  - `{}` → apaga a linha (célula vazia);
  - `{ status: 'P' | 'F' }` → resta a linha nesse status, limpa justificativa/abono;
  - `{ status: 'FJ', ... }` → restaura FJ com a justificativa anterior;
  - `NULL` (legado) → limpa justificativa; mantém `FJ` pendente (fallback).
- **Retorno**: `{ success: true; status: 'P' | 'F' | 'FJ' | null }`.
- **Erros**: `Não há justificativa para excluir`, `Esta falta foi justificada pela coordenação/secretaria e não pode ser alterada`, `Acesso negado: permissão insuficiente`.
- **Auditoria**: agregada, ação `excluir`.

## Extensões em `registrarFrequenciaDia/Aula` e `...Lote`

### Marcar `FJ`

- Se a linha não existe: insere `status='FJ'`, `snapshot_anterior='{}'`, sem justificativa (pendente).
- Se existe com `P`/`F`: atualiza `status='FJ'`, `snapshot_anterior = { status: 'P'|'F' }`, limpa justificativa.
- Se já é `FJ`: mantém justificativa/snapshot (não cria pendência nova).
- Se origem é coordenação/secretaria: retorna bloqueio (não altera).

### Mudar de `FJ` para `P`/`F`/`null`

- Limpa `justificativa_id`, observação, origem, abono, `justificativa_periodo_id` e `snapshot_anterior`.
- `null` → apaga a linha (comportamento atual).

### Retorno de bloqueio (single e lote)

```ts
type ItemBloqueado =
  | { tipo: 'dia'; data: string; aluno_id: string }
  | { tipo: 'aula'; horario_id: string; data: string; aluno_id: string; disciplina_nome?: string }

type RetornoFrequencia =
  | { success: true; quantidade?: number; bloqueados?: ItemBloqueado[] }
  | { success: false; error: string; bloqueados?: ItemBloqueado[] }
```

- No lote, as linhas bloqueadas são excluídas da gravação; as demais são gravadas normalmente; `bloqueados` lista **todos** os itens não alterados (aulas e dias separados na UI).
- No single, `success=false` + `bloqueados` com o item.

## Regras de interface

- O popover da célula exibe “Informar justificativa” quando `status='FJ'`; clicar abre o modal.
- Marcar `FJ` abre o modal automaticamente; cancelar mantém a célula em FJ pendente.
- Modal:
  - Justificativa (Select somente ativas; a atual inativa aparece como opção selecionada com “(inativa)”) — obrigatória para salvar;
  - Observação (Textarea, opcional);
  - Texto do tratamento (“Conta como presença” / “Conta como falta justificada”);
  - Rodapé: Cancelar / Salvar Justificativa / Excluir Justificativa (somente professor e com justificativa informada).
- Origem coordenação/secretaria: campos desabilitados, aviso “Justificada pela coordenação/secretaria”, apenas “Fechar”.
- Célula: FJ pendente = ícone com contorno + tooltip “Justificativa pendente”; FJ justificada = ícone cheio + tooltip com descrição e tipo; origem coordenação = tooltip “Justificada pela coordenação/secretaria”.
- Datas futuras continuam bloqueadas para edição; FJ da coordenação aparece identificada (somente leitura).
- Alerta de bloqueio: `FrequenciaBloqueadaDialog` com duas listas (Aulas: disciplina, data, nº da aula; Dias: data) e orientação para procurar a coordenação/secretaria.
- Mobile (`ListaPresencaMobile`): abaixo dos botões, quando `status='FJ'`, exibir “Justificativa” (pendente/com descrição) que abre o mesmo modal; respeitar `disabled` e origem coordenação.
