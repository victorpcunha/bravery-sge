# Quickstart: Quadro de Aulas — Refinamento

**Spec**: [spec.md](./spec.md) · **Plan**: [plan.md](./plan.md) · **Data model**: [data-model.md](./data-model.md)

**Pré-requisitos**
- `npx next dev -p 3001`
- Usuário com permissão `gestao-turmas.quadro-aulas` (visualizar/editar).
- Uma turma com quadro salvo, professores vinculados e calendário da etapa configurado.
- Aplicar `supabase-migrations/patch_quadro_aulas_atividades_complementares.sql` no SQL Editor (coluna de atividade no quadro e nas aulas extras).

## 1. Formulário de criação sempre limpo (US1 / FR-001–004)

1. Abrir `/gestao-turmas/quadro-aulas` → “Novo Quadro de Aulas”.
2. Preencher turma, datas, tempo de aula, intervalos e gerar a grade; preencher ao menos uma célula.
3. Clicar em “Voltar” → abrir “Novo Quadro de Aulas” novamente.
   - [ ] Turma, datas, tempo, intervalos, grade, conflitos e Aulas Extras estão vazios.
4. Salvar um quadro e, no retorno automático à listagem, abrir “Novo Quadro de Aulas”.
   - [ ] Formulário inicia limpo.
5. Abrir um quadro existente para edição, voltar à listagem e abrir “Novo Quadro de Aulas”.
   - [ ] Nenhum dado do quadro editado permanece.
6. Abrir “Novo Quadro”, preencher, trocar para **outro módulo** e voltar à aba Quadro de Aulas.
   - [ ] A criação em andamento é **preservada** (bug corrigido: troca de módulo não reseta mais).
7. Fechar a aba interna do cadastro (X) e reabrir “Novo Quadro de Aulas”.
   - [ ] A criação anterior não é reaproveitada (reset só quando a rota do módulo volta à listagem).
8. Abrir uma edição, trocar de módulo e voltar.
   - [ ] A edição em andamento não foi apagada; o quadro continua carregado.
9. Apagar o texto de uma data já preenchida no `DatePicker` e sair do campo.
   - [ ] A data interna e o texto são limpos; o placeholder reaparece; não fica data “fantasma”.

## 2. Popover da célula (US2 / FR-005–015)

### Disciplina com um professor
1. Clicar em uma célula vazia.
   - [ ] O popover abre sobre a célula com o campo Disciplina.
   - [ ] Não existem botões “Atribuir”/“Concluir”.
2. Selecionar uma disciplina com exatamente um professor vinculado.
   - [ ] Professor preenchido automaticamente; célula salva; popover fecha (2 cliques).

### Disciplina com múltiplos professores
3. Clicar em outra célula vazia e selecionar disciplina com 2+ professores.
   - [ ] Campo Professor aparece abaixo da disciplina no mesmo popover.
   - [ ] A célula só é preenchida após escolher o professor; popover fecha em seguida.

### Disciplina sem professor
4. Selecionar uma disciplina sem professor vinculado.
   - [ ] Célula salva sem professor, com indicação visual de ausência; popover fecha.

### Célula preenchida
5. Clicar em uma célula preenchida.
   - [ ] Popover abre com disciplina e professor atuais.
   - [ ] Alterar disciplina/professor segue as regras acima.
6. Clicar na lixeira de uma aula sem frequência.
   - [ ] Aula removida, célula vazia, popover fecha, sem confirmação adicional.
7. Clicar na lixeira de uma aula com frequência lançada no Diário.
   - [ ] Remoção bloqueada com mensagem orientando excluir a frequência primeiro.
8. Abrir o popover e pressionar `Esc` ou clicar fora.
   - [ ] Fecha sem alterar a célula.
9. Criar um conflito de professor (mesmo professor/dia/horário em outra turma com vigência sobreposta).
   - [ ] Célula sinalizada com a mensagem no padrão existente.
   - [ ] “Salvar Quadro” permanece bloqueado até a correção.

## 3. Grade sem rolagem lateral (US3 / FR-016–020)

1. Abrir um quadro com todos os dias preenchidos em viewport **1366×768** (DevTools → Responsive).
   - [ ] A grade cabe na largura disponível; não há rolagem horizontal.
   - [ ] A coluna de horário permanece fixa à esquerda.
2. Usar nomes longos de disciplina/professor.
   - [ ] Texto truncado com reticências.
   - [ ] Tooltip exibe o nome completo ao passar o mouse.
3. Em viewport muito estreita (ex.: 600px).
   - [ ] A rolagem horizontal aparece apenas por limitação da tela, não pelo conteúdo.
4. Rolar verticalmente com muitos horários.
   - [ ] Cabeçalho e coluna de horário permanecem legíveis; intervalos com `rowSpan` corretos.

## 4. Aulas Extras somente em sábado (US4 / FR-021–027)

Matriz de cenários:

| Turma tem Sábado | Calendário tem sábado `dia_letivo` | Card esperado |
|---|---|---|
| Não | Sim | **Não** (sem dica) |
| Sim | Não | **Não** (com dica “Sem sábados letivos...”) |
| Sim | Sim | **Sim**, apenas sábados dentro da vigência |

1. Turma sem sábado + calendário com sábados letivos.
   - [ ] Card “Aulas Extras” não aparece.
   - [ ] Coluna de sábado não aparece.
2. Turma com sábado + calendário sem sábados letivos.
   - [ ] Card não aparece; dica discreta abaixo da grade.
3. Turma com sábado + calendário com sábado letivo.
   - [ ] Card aparece com a(s) data(s) de sábado.
   - [ ] Aula extra pode ser adicionada/editada/removida como antes.
4. Criar um novo sábado letivo no calendário e reabrir o quadro.
   - [ ] O novo sábado aparece sem recriar o quadro.
5. Remover o sábado da configuração da turma e reabrir.
   - [ ] O card deixa de aparecer; a coluna de sábado some.
6. Sábado letivo fora da vigência do quadro.
   - [ ] Não aparece no card.
7. Verificar que domingos/feriados/dias de semana letivos **não** aparecem como Aulas Extras.
8. Grade de sábado preenchida + 2 sábados letivos.
   - [ ] As aulas da grade aparecem apenas nos 2 sábados letivos; sábados sem evento não aparecem no Diário/Plano.
9. Sábados comuns + sábado especial.
   - [ ] A grade vale nos sábados sem extras.
   - [ ] No sábado com Aulas Extras, apenas a programação da data aparece (sem duplicar a grade).
10. Data extra vazia.
    - [ ] A grade daquele sábado prevalece.
11. Aviso e badges.
    - [ ] O aviso no card da grade explica a precedência.
    - [ ] Cada data mostra “Substitui a grade” ou “Segue a grade”.
    - [ ] Não há confirmação de duplicidade ao salvar com ambos preenchidos.
12. Frequência de extra (turma `por_aula`).
    - [ ] Lançar frequência de uma aula extra salva.
    - [ ] A frequência aparece no Boletim/Rendimento.
13. Salvar o quadro após lançar frequência de extra.
    - [ ] A frequência é preservada (IDs das aulas extras mantidos).

## 5. Vigência limitada ao calendário (US6 / FR-032–037)

1. Selecionar turma com calendário de 16/02/2026 a 10/12/2026.
   - [ ] A faixa permitida é exibida junto às datas.
2. Tentar selecionar data anterior a 16/02 ou posterior a 10/12.
   - [ ] A seleção é bloqueada; mensagem informa a faixa permitida.
3. Preencher data final anterior à inicial e salvar.
   - [ ] Salvamento bloqueado com mensagem clara.
4. Turma sem calendário de etapa, com ano letivo definido.
   - [ ] Faixa usa o ano letivo; mensagem informa a ausência de calendário específico.
5. Turma multietapa com calendários diferentes.
   - [ ] Faixa usa o menor início e o maior término entre os aplicáveis.
6. Abrir quadro legado com data fora da faixa.
   - [ ] Aviso inline na edição.
   - [ ] Salvar bloqueado até corrigir as datas.
7. Verificar a listagem.
   - [ ] O quadro legado exibe a badge “Fora do calendário” junto ao status.
8. Abrir quadro legado sem data inicial/final.
   - [ ] Carrega; inconsistência sinalizada; save bloqueado até corrigir.

## 6. TimePicker digitável (US5 / FR-028–031)

1. Abrir o campo de horário de um intervalo.
   - [ ] Combobox abre com input focado e listas de horas/minutos disponíveis.
2. Digitar `08:15` e confirmar com `Enter`.
   - [ ] Valor aceito e exibido como `08:15`.
3. Digitar `08` (parcial) e tentar confirmar.
   - [ ] Valor não é gravado; hint de formato é exibido.
4. Digitar `25:00` ou `08:70`.
   - [ ] Valor rejeitado; último valor válido permanece.
5. Selecionar `09` na lista de horas e `30` na de minutos.
   - [ ] Valor final `09:30`.
6. Abrir um campo com valor `10:17` (minuto não múltiplo de 5).
   - [ ] A lista inclui `17` selecionado.
7. Operar apenas com teclado (Tab, setas, Enter, Esc).
   - [ ] Navegação e fechamento funcionam; foco visível.
8. Repetir em um horário de Aula Extra.
   - [ ] Mesmo comportamento (componente compartilhado).

## 7. Persistência, Diário e regressões

1. Editar um quadro: adicionar uma aula, alterar outra e remover uma terceira; salvar e reabrir.
   - [ ] O resultado persiste corretamente.
2. Lançar frequência em uma aula regular no Diário e tentar remover/alterar essa aula no quadro.
   - [ ] Bloqueio com mensagem orientando excluir a frequência primeiro.
3. Excluir a frequência no Diário e repetir a remoção.
   - [ ] A remoção é liberada.
4. Salvar um quadro sem alterar horários.
   - [ ] Nenhuma frequência existente é perdida; Diário/Fechamento continuam consistentes.
5. Verificar auditoria (`/auditoria`, Superadmin).
   - [ ] A edição do quadro é registrada no módulo “Quadro de Aulas”.
6. Verificar Aulas Extras no Diário (`por_aula`).
   - [ ] As aulas extras continuam aparecendo para lançamento.
7. Validar permissões.
   - [ ] Usuário sem `gestao-turmas.quadro-aulas` não acessa/edita.
   - [ ] Superadmin continua acessando a escola selecionada.

## 8. Atividades Complementares no Quadro (FR-040–045)

Pré-requisito: turma **puramente** de Atividade Complementar com atividades nos campos `atividade_complementar_1..6` e profissionais vinculados em `atividades_ids`.

1. Abrir “Novo Quadro”, selecionar a turma complementar pura.
   - [ ] O popover exibe “Atividade complementar” e as atividades da turma, não disciplinas.
2. Selecionar atividade com 1 professor, com 2+ professores e sem professor.
   - [ ] Mesmo fluxo de auto-preenchimento/ausência do modo disciplina.
3. Salvar, reabrir o quadro e editar uma célula.
   - [ ] A atividade e o professor reabrem corretamente.
4. Adicionar aula extra de sábado com atividade (quando o card estiver visível).
   - [ ] A atividade persiste na Aula Extra e reaparece ao reabrir.
5. Abrir uma turma curricular/mista.
   - [ ] O quadro continua exibindo disciplinas normalmente.
6. Verificar o Diário de Classe.
   - [ ] Não há mudança de comportamento para atividades (escopo restrito ao Quadro).

## 9. Gates técnicos

```powershell
npx tsc --noEmit
npx next build
```

- [ ] `tsc` limpo.
- [ ] `next build` verde.
- [ ] Sem novas dependências npm.
- [ ] Migration `patch_quadro_aulas_atividades_complementares.sql` aplicada.
- [ ] `grep` do módulo sem `min-w-[180px]`, sem selects inline na grade e sem `type="date"`.
- [ ] Nenhum hex hardcoded introduzido.

## 10. Evidências sugeridas

- Captura da grade em 1366×768 sem scroll horizontal.
- Captura do popover em célula vazia/preenchida e no modo atividade.
- Captura do card ausente/presente nos três cenários da matriz.
- Captura do aviso de data fora do calendário na edição e da badge na listagem.
- Captura do formulário preservado após troca de módulo e limpo após fechar a aba.
- Log dos comandos `tsc` e `build`.
