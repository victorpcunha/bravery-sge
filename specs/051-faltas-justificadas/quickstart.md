# Quickstart: Faltas Justificadas

**Feature**: 051-faltas-justificadas
**Date**: 2026-12-10

Guia de validação end-to-end. Não contém código de implementação — os contratos e o modelo de dados ficam em [data-model.md](./data-model.md) e [contracts/](./contracts/).

## Pré-requisitos

1. Aplicar as migrations no SQL Editor (nesta ordem):
   - `supabase-migrations/justificativas_falta.sql`
   - `supabase-migrations/patch_recursos_justificativas.sql`
2. Rodar `npx tsc --noEmit` e `npx next build`.
3. Subir o ambiente: `npx next dev -p 3001`.
4. Perfis de teste:
   - **Superadmin** (acesso irrestrito e seletor de escola).
   - **Coordenação** com `configuracoes.justificativas-falta` e `gestao-academica.faltas-justificadas` (visualizar/criar/editar/excluir) + Diário.
   - **Professor** com `gestao-pedagogica.diario-classe.frequencia` (editar), sem os recursos de Configurações e de Faltas Justificadas.
   - **Somente leitura** com apenas `visualizar` nos dois recursos novos.

## Massa de dados

- Escola com ano letivo **ativo** e calendário da etapa com dias letivos, ao menos um feriado e um sábado letivo.
- Turma **A** com critério `por_aula`, quadro vigente com 2 disciplinas em dias diferentes e 3 alunos com matrícula ativa.
- Turma **B** com critério `por_dia` e 3 alunos.
- Um aluno da turma A com `data_saida` no meio do mês de teste.
- Uma falta justificada **legada** (criada antes da migration) em um aluno, sem justificativa.

## §1 — Catálogo (Configurações)

1. Abrir `/configuracoes/justificativas-falta` como coordenação.
   - **Esperado**: página com filtros (sem “Unidade Escolar”) e card “Justificativas” com “Nova Justificativa”.
2. Criar “Atestado médico” com **Abona falta** marcado e **Ativa**; usar “Salvar e continuar” e criar “Consulta médica” sem abono.
   - **Esperado**: modal permanece aberto após o primeiro salvamento com descrição limpa e pills preservadas; as duas aparecem na lista.
3. Filtrar “Abonadas” + “Ativas” e depois “Não abonadas” + “Inativas”.
   - **Esperado**: listas corretas, uma única pill ativa por filtro.
4. Editar “Atestado médico” e desmarcar o abono.
   - **Esperado**: confirmação informando que a mudança vale só para lançamentos posteriores.
5. Inativar “Consulta médica”.
   - **Esperado**: permanece na lista como “Inativa”, some dos selects de lançamento e não apaga registros.
6. Reativar pela edição.
   - **Esperado**: volta a aparecer nos selects.
7. Entrar como superadmin.
   - **Esperado**: filtro “Unidade Escolar” visível e obrigatório; trocar de escola troca a lista.
8. Entrar como somente leitura.
   - **Esperado**: sem “Nova Justificativa” e sem ações de editar/inativar.
9. Em 320 px, 768 px e 1366 px: conferir que a lista vira cartões e não há rolagem horizontal.

## §2 — Diário de Classe

1. Como professor, abrir o Diário da turma A, aba **Frequência por Dia**, em um dia letivo passado.
2. Marcar **Falta Justificada** para um aluno e cancelar o modal.
   - **Esperado**: célula FJ com indicação “justificativa pendente”; contagem de faltas considera o registro como falta.
3. Reabrir pelo botão “Informar justificativa”, escolher “Atestado médico” (abonada) e salvar.
   - **Esperado**: modal exibe o tratamento automaticamente; célula passa a contar como presença; tooltip mostra a descrição e “Abonada”.
4. Escolher uma justificativa não abonada em outro aluno.
   - **Esperado**: conta como falta, identificada como justificada.
5. Reabrir a falta abonada e usar **Excluir Justificativa**.
   - **Esperado**: volta ao status anterior do professor (presença/falta) ou fica vazia se não havia lançamento.
6. Inativar no catálogo a justificativa usada, voltar ao Diário e reabrir a falta.
   - **Esperado**: registro mantido, opção aparece com “(inativa)”, possível trocar por uma ativa ou excluir.
7. Repetir o fluxo na turma B (Dia Letivo) e na aba **Frequência por Aula**.
8. Criar um período pela coordenação (ver §3) e, como professor, tentar alterar a célula.
   - **Esperado**: alteração bloqueada; alerta lista a aula/dia não alterado com orientação.
9. Tentar salvar um lote misto (itens livres + bloqueados).
   - **Esperado**: itens livres gravados; alerta lista somente os bloqueados.
10. Verificar dia futuro com justificativa da coordenação.
    - **Esperado**: continua bloqueado para edição e identificado como falta justificada.
11. Abrir a falta da coordenação no modal.
    - **Esperado**: somente leitura, “Justificada pela coordenação/secretaria”, apenas “Fechar”.
12. Em celular, usar a lista móvel de presença e acionar “Justificativa”.
    - **Esperado**: mesmo modal, sem rolagem horizontal.

## §3 — Faltas Justificadas por período

1. Abrir `/gestao-academica/faltas-justificadas` como coordenação.
   - **Esperado**: filtros com Ano letivo já no ano ativo, Turma obrigatória, Aluno opcional; nenhuma lista antes da turma.
2. Selecionar a turma A.
   - **Esperado**: card com o critério “Aula Dada — todas as disciplinas” e somente alunos com matrícula ativa.
3. Filtrar por um aluno.
   - **Esperado**: lista apenas esse aluno.
4. Abrir “Justificar faltas” e salvar sem justificativa/data.
   - **Esperado**: validação campo a campo.
5. Informar período de segunda a sexta que inclua um feriado e um fim de semana.
   - **Esperado**: confirmação lista somente as aulas previstas (feriado e fim de semana ignorados), com disciplina, data, nº da aula e valor atual.
6. Confirmar.
   - **Esperado**: todas as disciplinas do aluno no período ficam FJ; aulas não lançadas passam a aparecer como FJ no Diário; auditoria registra a operação.
7. Repetir na turma B (Dia Letivo).
   - **Esperado**: dias letivos do período justificados; feriado/fim de semana ignorados.
8. Informar período com data final futura.
   - **Esperado**: aceito; o Diário mostra os dias futuros identificados e bloqueados.
9. Tentar sobrepor parcialmente um período existente.
   - **Esperado**: bloqueio com o intervalo existente; orientação para editar.
10. Editar um período reduzindo o intervalo.
    - **Esperado**: confirmação lista o que será restaurado e o que será incluído; após confirmar, os dias removidos voltam ao valor anterior (ou ficam sem registro).
11. Excluir um período.
    - **Esperado**: confirmação com contagens; ao confirmar, aulas/dias voltam ao que o professor lançou ou ficam sem registro.
12. Criar período que ultrapassa a `data_saida` de um aluno.
    - **Esperado**: somente dias até a saída são justificados.
13. Abrir como somente leitura.
    - **Esperado**: consulta alunos/períodos, sem ações de justificar/editar/excluir.
14. Em 320 px: cards em uma coluna, listas de impacto com rolagem interna, sem rolagem horizontal.

## §4 — Tratamento nos cálculos

Para um aluno com uma FJ abonada e uma FJ não abonada no mesmo período:

1. Diário: percentual e totais da aba Alunos.
2. Boletim (Documentos → Boletim): frequência e faltas por disciplina.
3. Rendimento Escolar: frequência do aluno e da turma.
4. Painel do Aluno: frequência geral e por disciplina.
5. Dashboard: frequência média e risco de evasão.
6. Fechamento e Conselho de Classe: percentuais e faltas.

**Esperado** em todos: a abonada soma presença e não soma falta; a não abonada soma falta e não soma presença; os totais coincidem entre as telas.

7. Falta justificada legada sem justificativa.
   - **Esperado**: conta como falta em todos os indicadores; Diário sinaliza “justificativa pendente”; ao informar justificativa abonada, passa a presença; se não abonada, continua falta.

## §5 — Permissões, auditoria e regressão

1. Perfil sem os recursos novos não vê os itens no menu e recebe acesso negado ao digitar as rotas.
2. Professor consegue abrir o select de justificativas no Diário mesmo sem o recurso de Configurações.
3. Auditoria (superadmin): conferir criação/edição/inativação do catálogo, justificativa do Diário e aplicação/exclusão de período com contagens.
4. Listagens (spec 050): abrir/voltar às telas novas e confirmar uma única carga, skeleton só no primeiro acesso e atualização sem piscar.
5. `npx tsc --noEmit`, `npx next build` e eslint sem novos achados.

## Comandos

```bash
npx tsc --noEmit
npx next build
npx next dev -p 3001
```

## Critério de conclusão

Todos os cenários de §1–§5 passam, sem erros de console, com os totais de frequência coincidentes entre as seis telas do §4 e sem rolagem horizontal nas telas novas em 320 px.
