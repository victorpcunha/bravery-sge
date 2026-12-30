# Quickstart: Dias e Horários de Funcionamento da Turma e Regra do Censo (Campos 7 a 13)

**Feature**: `specs/065-turma-dias-horarios-censo`  
**Date**: 2026-12-30

Roteiro de validação end-to-end. Não contém implementação; regras e contratos estão em [data-model.md](./data-model.md), [contracts/](./contracts/) e [spec.md](./spec.md).

## 1. Pré-requisitos

- **Migration a aplicar via SQL Editor do Supabase** (projeto sem CLI): `supabase-migrations/patch_turma_dias_horarios_censo.sql` — cria `turmas.dias_mesmo_horario` e faz backfill de `horario_*`. **Aplicar antes de testar/publicar.**
- **Permissões**: recurso `gestao-turmas.turmas` existente. Perfis de teste:
  - **Operador completo**: `gestao-turmas.turmas` com `criar`, `editar`, `visualizar`.
  - **Operador sem edição** (opcional): somente `visualizar`, para conferir recusa no sistema.
  - **Superadmin** (opcional): para conferir escopo por escola.
- **Dados de teste** (ideal em escola de homologação):
  - Um ano letivo **ativo** (ex.: 2026) com etapa/matriz permitindo turma **Curricular**, e uma turma existente com dias + turno preenchidos (para cenário legado).
  - Opcional: um ano **encerrado** (para copiar turmas) e um ano **ativo destino** (ou usar o mesmo ativo para cópia conforme spec 063 exige origem encerrada/destino ativo).
  - Uma turma **Presencial** e uma turma **Semipresencial/EAD** (para cenários do Censo).
  - Escola com `codigo_inep` preenchido e demais dados mínimos para validar/exportar o Censo.

### 1.1 SQL de apoio (ambiente de teste)

```sql
-- 1) Conferir coluna criada
select column_name, data_type, column_default, is_nullable
from information_schema.columns
where table_name = 'turmas' and column_name = 'dias_mesmo_horario';

-- 2) Conferir turmas e horários persistidos
select id, nome, tipo_mediacao, dias_mesmo_horario,
       dias_funcionamento, turnos,
       horario_domingo, horario_segunda, horario_terca,
       horario_quarta, horario_quinta, horario_sexta, horario_sabado
from turmas
where school_id = '<SCHOOL_ID>'
order by nome;

-- 3) Simular turma legada SEM backfill (após migration já aplicada)
--    (usar apenas em ambiente de teste; restaurar depois)
update turmas
set dias_mesmo_horario = true,
    horario_domingo = null, horario_segunda = null, horario_terca = null,
    horario_quarta = null, horario_quinta = null, horario_sexta = null,
    horario_sabado = null
where id = '<TURMA_PRESSIONAL_ID>';

-- 4) Simular horário legado inválido para a validação do Censo
update turmas
set horario_segunda = '7:00-11:30'
where id = '<TURMA_PRESSIONAL_ID>';
-- (outros exemplos: '07:03-11:30', '11:30-07:00', '07:00-25:00', '07:00-11:30' válido)

-- 5) Restaurar uma turma de teste para um estado válido manualmente (se necessário)
update turmas
set dias_mesmo_horario = true,
    horario_segunda = '07:00-11:30',
    horario_terca = null, horario_quarta = null, horario_quinta = null,
    horario_sexta = null, horario_sabado = null, horario_domingo = null
where id = '<TURMA_PRESSIONAL_ID>';
```

> Em ambiente real, alterar dados de turma apenas pela tela (ou reverter ajustes manuais após o teste). Reaplicar a migration é idempotente (não sobrescreve `horario_*` preenchidos; `ADD COLUMN IF NOT EXISTS`).

## 2. Comandos de verificação

```bash
npx tsc --noEmit
npx eslint src/lib/turma-horarios.ts src/components/turmas/dias-horarios-funcionamento.tsx src/components/ui/pill-toggle.tsx src/lib/actions/turmas.ts src/lib/actions/turmas-copia.ts src/lib/actions/censo.ts src/lib/actions/censo-regras.ts "src/app/(app)/gestao-turmas/turmas/TurmaForm.tsx"
npx next build
npx next dev -p 3001
```

**Esperado**: `tsc` sem erros; eslint sem achados nos arquivos novos e apenas achados pré-existentes nos arquivos antigos; `next build` verde; aplicação em `http://localhost:3001`.

### 2.1 Smoke dos helpers puros (`src/lib/turma-horarios.ts`)

Executar em Node (ou via `npx tsx` conforme disponibilidade), sem banco:

- `formatarMinutosHHMM(270)` → `04:30`; `formatarMinutosHHMM(3360)` → `56:00`; `formatarMinutosHHMM(0)` → `00:00`.
- `calcularDuracaoMinutos('07:00', '11:30')` → `270`; `('10:00', '10:00')` → `null`; `('11:30', '07:00')` → `null`; `('07:03', '11:30')` → `null`.
- `validarIntervaloHorario('07:00', '11:30')` → `null`; `('7:00', '11:30')` → erro de formato; `('24:00', '23:00')`/`('07:00', '25:00')` → erro de hora; `('07:03', '11:30')`/`('07:00', '11:58')` → erro de minutos múltiplos de 5; `('11:30', '07:00')`/`('07:00', '07:00')` → erro de ordem.
- `validarIntervaloTexto('07:00-11:30')` → `null`; `'7:00-11:30'` → erro de formato; `'07:03-11:30'` → erro de minutos; `'07:00-07:00'` → erro de ordem.
- `montarCamposHorarioTurma` modo Sim (dias Seg–Sex, turno 07:00–11:30) → `ok: true` com `horario_domingo: null`, `horario_segunda..sexta: '07:00-11:30'`, `horario_sabado: null`.
- `montarCamposHorarioTurma` modo Não (Seg 07:00–11:30, Qua 07:00–11:30, Sex 07:00–10:00) → `ok: true` com campos correspondentes e nulos nos demais; dia selecionado sem horário → `ok: false` com erro desse dia.
- `resolverResumoHorarios` Sim 5 dias 07:00–11:30 → duração `04:30`, carga `22:30`; Não 04:30+04:30+03:00 → carga `12:00`; dia inválido → `pendente: true` e `diasComErro` contendo o dia (carga/duração `null`).
- `resolverResumoHorarios` Sim 7 dias 08:00–16:00 → duração `08:00`, carga `56:00`.
- `ehMediacaoPresencial('Presencial')`/`('1')` → `true`; `'Semipresencial'`, `'Educação a Distância - EAD'`, `'2'`, `'3'`, `null` → `false`.
- `horariosParaCenso`:
  - Presencial com `horario_segunda: '07:00-11:30'`, `horario_sexta: '07:00-10:00'` → `[null, '07:00-11:30', null, null, null, '07:00-10:00', null]`.
  - Semipresencial/EAD com os 7 campos preenchidos → `[null, null, null, null, null, null, null]`.
- `validarHorariosCenso`:
  - Presencial sem nenhum `horario_*` → 1 erro (`numeroCampo: 7`, `campo: 'horario_domingo'`, `regra: 'Horários da turma'`, mensagem orientando Dias e Horários de Funcionamento).
  - Presencial com `horario_segunda: '07:03-11:30'` → erro do dia (`campo: 'horario_segunda'`, `numeroCampo: 8`, regra de minutos).
  - Semipresencial/EAD com `horario_*` preenchido → `[]`.

## 3. Cenários

### 3.1 Card consolidado e rótulos

1. Entrar como Operador completo e abrir **Gestão de Turmas > Turmas > Nova Turma**.
2. Conferir:
   - Existe **um único card** intitulado **"Turnos e Dias de funcionamento"** com a seleção de Turno (Matutino/Vespertino/Integral/Noturno) e Horário Inicial/Final do turno.
   - Dentro dele, o subcard **"Dias e Horários de Funcionamento"** com as pills dos dias (Domingo, Segunda, Terça, Quarta, Quinta, Sexta, Sábado).
   - Abaixo dos dias: título **"Todos os dias com mesmo horário?"** e pills **"Sim"** / **"Não"** exclusivas, com **Sim** selecionado por padrão.
   - Não existem mais os cards separados "Turno da Turma" e "Dias de Funcionamento".

**Esperado**: FR-001–FR-004, PE-102/PE-204.

### 3.2 Modo Sim — destaque, total por dia e carga semanal

1. Selecionar turno **Matutino**, Horário Inicial `07:00`, Horário Final `11:30`.
2. Marcar **Segunda, Terça, Quarta, Quinta, Sexta** (manter Sim).
3. Conferir o destaque: informa que todos os dias selecionados terão o mesmo horário, mostrando `07:00` e `11:30`; **Total por dia** `04:30`; **Carga horária semanal** `22:30`.
4. Alterar Horário Final para `12:00` e conferir atualização imediata (`05:00` / `25:00`).
5. Limpar Horário Inicial (ou digitar horário inválido, ex.: minutos `03`) e conferir estado de pendência/erro sem totais falsos.

**Esperado**: FR-005, FR-007–FR-009, FR-013–FR-017, FR-019; SC-005/SC-007.

### 3.3 Modo Não — lista por dia, obrigatoriedade, Duração e Carga

1. Marcar **"Não"** em "Todos os dias com mesmo horário?".
2. Conferir que os dias selecionados aparecem listados (em ordem Domingo→Sábado; só os marcados), cada um com Horário Inicial, Horário Final, `*` e Duração; e ao final o campo **Carga Horária Semanal** somente leitura.
3. Informar Segunda `07:00`–`11:30`, Quarta `07:00`–`11:30`, Sexta `07:00`–`10:00`.
4. Conferir Durações `04:30`, `04:30`, `03:00` e Carga Horária Semanal `12:00`.
5. Tentar salvar após apagar um Horário Final de um dia: salvar é bloqueado, toast indica o dia/campo, erro inline aparece e nenhum total parcial é exibido como válido.
6. Marcar/desmarcar um dia: linha entra/sai da lista e a Carga Semanal é recalculada.

**Esperado**: FR-006, FR-008, FR-010–FR-012, FR-014–FR-017, FR-019/FR-020; SC-005/SC-006.

### 3.4 Alternância Sim ↔ Não

1. No modo Sim com Seg–Sex `07:00`–`11:30`, alternar para **Não**.
2. Conferir que cada dia listado foi preenchido com `07:00` e `11:30` (ponto de partida do turno) e Duração `04:30`.
3. Alterar um dia para `07:00`–`10:00`; alternar para **Sim** e conferir que o destaque volta a usar o horário do turno para todos os dias (total/carga recalculados) e a lista por dia some.
4. Alternar novamente para **Não** e conferir o preenchimento a partir do turno.

**Esperado**: FR-011, PE-404/PE-904.

### 3.5 Validação de regras de tempo (cliente)

Para horários do turno (modo Sim) e por dia (modo Não), testar:
- `7:00` / `07:0` / `07:00:00` → mensagem de formato `HH:MM`.
- `24:00` / `25:00` → mensagem de hora 00–23.
- `07:03` / `07:58` → mensagem de minutos múltiplos de 5.
- `11:30` como início e `07:00` como fim; `07:00`–`07:00` → mensagem de início anterior ao fim.
- Campos vazios obrigatórios (turno no Sim / cada dia no Não) → mensagem de preenchimento e bloqueio do salvamento.

**Esperado**: FR-013–FR-017; SC-004.

### 3.6 Validação autoritativa no servidor

1. Com o formulário válido, tentar forçar payload inválido via chamada direta da Server Action (console/script com sessão autenticada) ou, se mais simples, aplicar SQL de estado inválido e reabrir/salvar a turma pelo modal: ex.: modo Não com `horario_segunda` inválido/vazio.
2. Conferir que a action recusa com mensagem clara e **não grava** (conferir `select` via SQL de apoio antes/depois).
3. Conferir que tentativa sem permissão de edição (`validarPermWrite`) continua sendo recusada.

**Esperado**: FR-015–FR-018, FR-033; SC-004; Constitution II.

### 3.7 Persistência e reabertura (Sim e Não)

1. Salvar turma no modo **Sim** (Seg–Sex `07:00`–`11:30`); reabrir edição: conferir Sim selecionado, dias, horário do turno, destaque e totais `04:30`/`22:30`; conferir via SQL `horario_segunda..sexta = '07:00-11:30'`, `horario_domingo/sabado = null`, `dias_mesmo_horario = true`.
2. Salvar uma segunda turma no modo **Não** (Seg/Qua `07:00`–`11:30`, Sex `07:00`–`10:00`); reabrir: conferir Não, dias, horários por dia e carga `12:00`; conferir via SQL os campos `horario_*` e `dias_mesmo_horario = false`.
3. Alterar a turma no modal e salvar; conferir na auditoria (se acessível ao perfil/Superadmin) o registro de edição da turma com valores anteriores/novos de dias/horários.

**Esperado**: FR-028, FR-033; SC-008.

### 3.8 Turma legada (backfill e compatibilidade)

1. Conferir via SQL se turmas existentes com `dias_funcionamento` e `turnos[0]` válidos receberam `horario_*` pelo backfill e `dias_mesmo_horario = true`.
2. Abrir uma turma legada no modal: deve aparecer em **Sim** com os dias existentes e o horário do turno no destaque (sem redigitação) e totais calculados.
3. Simular (SQL 3 do §1.1) uma turma legada sem `horario_*` e com turno válido (ou reaplicar a migration para testar o backfill novamente): deve abrir em Sim com o horário do turno e, após salvar, persistir os `horario_*`.
4. Turma legada sem horário de turno (limpar turno/horários via SQL de teste): abre em Sim indicando pendência; salvar é bloqueado até informar horário válido.

**Esperado**: FR-029, invariantes do data-model; SC-008.

### 3.9 Censo — exportação Presencial (Sim e Não)

Pré-requisito: turma Presencial com configuração válida e demais dados mínimos do Censo para a validação passar (ou usar a tela de validação/exportação do Censo).

1. Turma Presencial **Sim** (turno `07:00`–`11:30`, Seg–Sex), validar e exportar o Censo.
2. Localizar a linha do **Registro 20** (`20|...`) da turma no arquivo gerado e conferir que:
   - campos 7 (Domingo) e 13 (Sábado) estão vazios/nulos;
   - campos 8–12 (Segunda–Sexta) contêm `07:00-11:30`.
3. Turma Presencial **Não** (Seg/Qua `07:00`–`11:30`, Sex `07:00`–`10:00`), validar e exportar:
   - campos 7, 9, 11, 13 vazios; campo 8 e 10 `07:00-11:30`; campo 12 `07:00-10:00`.
4. Conferir por inspeção/SQL que `buildRegistro20` mantém os demais campos/posições e separadores do layout v4 (contar campos do registro 20 conforme versão atual; nenhum deslocamento após os campos 7–13).

**Esperado**: FR-021, FR-022, FR-026; SC-001; US3 cenários 1–2.

### 3.10 Censo — Semipresencial/EAD (campos 7–13 nulos)

1. Criar/editar uma turma **Semipresencial** ou **Educação a Distância - EAD** com dias e horários configurados (ex.: Seg–Sex `08:00`–`12:00`, Sim), salvar (conferir via SQL que `horario_*` foi persistido como configuração interna).
2. Validar o Censo: não deve haver erro de horários para essa turma.
3. Exportar o Censo e localizar o Registro 20 dessa turma: os sete campos 7–13 devem estar vazios/nulos.
4. Alternar a mediação dessa turma para **Presencial** e validar: agora os horários configurados passam a ser exigidos/exportados (campos 7–13 preenchidos conforme config).

**Esperado**: FR-023, FR-025, FR-027; SC-002; US3 cenário 3.

### 3.11 Censo — validação de erros dos campos 7–13

1. Turma Presencial sem nenhum dos 7 horários (SQL 3 do §1.1 ou turma nova sem horários persistidos): validar o Censo → erro identificando a turma e a regra "Pelo menos um dos campos de 7 a 13..." orientando a configurar **Dias e Horários de Funcionamento da turma** (sem mencionar Quadro de Aulas). A URL de correção abre o modal da turma (`edit=<id>`).
2. Turma Presencial com `horario_segunda = '7:00-11:30'` (SQL 4 do §1.1): validar → erro de formato apontando o campo/dia (Segunda-feira, campo 8).
3. Testar `07:03-11:30` (minutos), `07:00-25:00` (hora), `11:30-07:00` (ordem) via SQL e validar: mensagem específica por regra/dia.
4. Conferir que a validação do Censo não usa mais o Quadro de Aulas: em uma turma Presencial com Quadro de Aulas preenchido e sem `horario_*`, a validação deve acusar a ausência da configuração da turma (não passar por causa do Quadro).
5. Conferir a checagem de turmas duplicadas: duas turmas com mesmo nome/mediação/tipo/etapa e os mesmos horários configurados na turma devem ser apontadas; horários diferentes configurados na turma não devem gerar duplicidade.

**Esperado**: FR-021, FR-024–FR-027; SC-003; US3 cenários 4–6.

### 3.12 Cópia de Turmas entre anos letivos

1. Ter uma turma no ano de origem (encerrado, conforme spec 063) salva em **Não** com horários distintos por dia (e outra em Sim).
2. Copiar turmas para o ano ativo (fluxo existente de Cópia de Turmas).
3. Na turma copiada, conferir: `dias_mesmo_horario`, dias, `horario_*` e carga semanal idênticos aos da origem; abrir edição e ver o mesmo modo/horários/totais.
4. Conferir no Censo (se aplicável) que a turma copiada exporta os mesmos campos 7–13 da origem.

**Esperado**: FR-030; SC-009.

### 3.13 Integrações preservadas (calendário, Quadro de Aulas, permissões)

1. Alterar dias/horários de uma turma e verificar que as telas que usam `dias_funcionamento` (ex.: calendário da turma/Diário) continuam reconhecendo os dias selecionados com os rótulos atuais.
2. Conferir via SQL que salvar a configuração **não altera** `quadro_aulas`/`quadro_aulas_horarios`.
3. Alterar o Quadro de Aulas de uma turma e exportar/validar o Censo: os campos 7–13 permanecem iguais aos configurados na turma.
4. Conferir que usuário sem permissão de editar turma não altera dias/horários (recusa no sistema).
5. Opcional: aluno em duas turmas presenciais com sobreposição nos novos `horario_*` deve ser sinalizado por `validarHorariosCoincidentes` no Censo.

**Esperado**: FR-025, FR-031–FR-033; SC-011.

### 3.14 Responsividade, dark mode e acessibilidade

1. Testar o modal em `1366×768`, `768` e `320 px` de largura (DevTools): card/subcard, pills, linhas do modo Não, TimePicker, destaque do Sim e mensagens de erro sem rolagem horizontal e sem perda de informação.
2. Alternar para dark mode (`.dark`) e conferir contraste/legibilidade de todos os estados (selecionado, erro, pendente, destaque).
3. Operar somente por teclado: selecionar turno, preencher horários, marcar/desmarcar dias, alternar Sim/Não, editar horários por dia, salvar; conferir foco visível e `aria-pressed`/`aria-invalid`/mensagens anunciadas.

**Esperado**: FR-034, FR-035; SC-010; PE-6xx/9xx.

### 3.15 Regressão dos fluxos existentes

1. Criar turma completa em Sim e em Não; editar dados diversos (nome, etapa, disciplinas, profissionais, atividades) mantendo a configuração de horários.
2. Conferir que o salvamento de turma continua respeitando ano letivo ativo (spec 064), validações de matriz/tipo/atividades e permissões.
3. Conferir que `toggleTurmaAtiva` (inativar/reativar) não altera `dias_mesmo_horario` nem `horario_*`.

**Esperado**: SC-011; nenhuma regressão.

## 4. Matriz de rastreabilidade

| Critério / FR | Cenários |
|---------------|----------|
| FR-001–FR-004 (card, rótulos, pills, Sim/Não) | 3.1, 3.14 |
| FR-005, FR-007–FR-009, FR-019/FR-020 (Sim, cálculos, HH:MM) | 3.2, 2.1 |
| FR-006, FR-010–FR-012 (Não, linhas, obrigatoriedade, carga) | 3.3, 3.4 |
| FR-013–FR-018 (regras de tempo, validação cliente/servidor) | 3.5, 3.6, 3.7 |
| FR-021, FR-022, FR-026 (export Presencial/Sim/Não, layout) | 3.9 |
| FR-023, FR-025, FR-027 (EAD nulo, fonte única, mensagens) | 3.10, 3.11, 3.13 |
| FR-024 (validação Censo Presencial/legado/duplicadas) | 3.11 |
| FR-028, FR-029 (persistência, legado/backfill) | 3.7, 3.8 |
| FR-030 (cópia de turmas) | 3.12 |
| FR-031–FR-033 (calendário, Quadro, permissões, auditoria) | 3.7, 3.13, 3.15 |
| FR-034–FR-035 (responsivo, dark mode, acessibilidade) | 3.14 |
| SC-001/SC-002/SC-003 (export/validação Censo) | 3.9, 3.10, 3.11, 2.1 |
| SC-004 (recusa inválidos) | 3.5, 3.6 |
| SC-005/SC-006 (cálculos/dias) | 3.2, 3.3, 2.1 |
| SC-007 (atualização imediata) | 3.2, 3.3, 3.4 |
| SC-008 (reabertura/legado) | 3.7, 3.8 |
| SC-009 (cópia) | 3.12 |
| SC-010 (320px–1920px/acessibilidade) | 3.14 |
| SC-011 (regressão/integrações) | 3.13, 3.15 |
| SC-012 (compreensão Sim/Não e localizar carga) | 3.1, 3.2, 3.3 (teste com usuários) |
