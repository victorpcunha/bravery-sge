# Quickstart — Matrículas em AEE e Atividades Complementares

**Feature**: 044-matriculas-aee-complementares | **Date**: 2026-10-24

Validação manual do fluxo completo. Não há suite automatizada no repo; os comandos de build/typecheck são obrigatórios ao final.

## Pré-requisitos

1. Aplicar a migration no SQL Editor do Supabase:

   `supabase-migrations/patch_matriculas_aee_complementares.sql`

2. Ter uma escola com ano letivo ativo, etapas cadastradas e ao menos:
   - **CUR-MAT**: Curricular (tipo 6), turno Matutino, dias seg/ter.
   - **CUR-2**: Curricular (tipo 6), turno Vespertino, dias qua.
   - **AEE-VES**: AEE (tipo 5), turno Vespertino, dias qua.
   - **AEE-INT**: AEE (tipo 5), turno Integral, dias qua.
   - **COMP-MAT**: Atividade Complementar (tipo 4), turno Matutino, dias qui.
   - **COMP-VES**: Atividade Complementar (tipo 4), turno Vespertino, dias sex.
   - Opcional: **LEGADO-SEM-TURNO**: turma antiga sem turno.
3. Ter um aluno sem matrícula no ano e outro já matriculado em CUR-MAT.
4. Ter responsável financeiro vinculado ao aluno.
5. Ter dois usuários de teste:
   - **SEC**: permissão `gestao-academica.matriculas` (sem faturamento).
   - **FIN**: permissões de matrícula + `faturamento.cobrancas` (visualizar/criar/editar/excluir).

## 1. Etapa não aplicável

1. Entrar em **Gestão Acadêmica → Alunos Matriculados → Nova Matrícula**.
2. Selecionar o aluno e a turma **AEE-VES**.
3. Verificar:
   - Etapa e Subetapa visíveis, desabilitadas, com placeholder **“Não Aplicável”**.
   - Asterisco de obrigatório ausente nesses campos.
4. Preencher data, forma de ingresso e salvar.
5. Verificar na lista: a linha/card mostra **“Não Aplicável”** na etapa.
6. No SQL Editor:

```sql
select etapa_ensino_id, subetapa_id
from academico_matriculas
where turma_id = '<AEE_VES_ID>' and aluno_id = '<ALUNO_ID>';
```

Esperado: ambos `null`.

7. Repetir com **COMP-MAT**. Esperado: etapa nula, sem bloqueio.
8. Repetir com **CUR-MAT**. Esperado: etapa obrigatória, campo habilitado e preenchido; salvar sem etapa deve falhar com “Selecione a etapa de ensino”.

## 2. Múltiplos vínculos e conflitos

### 2.1 Cenário de referência

1. Aluno já matriculado em **CUR-MAT**.
2. Criar **AEE-VES** (qua, Vespertino). Esperado: sucesso — turno diferente e dia sem interseção com CUR-MAT.
3. Criar **COMP-MAT** (qui, Matutino). Esperado: sucesso — mesmo turno de CUR-MAT, mas sem dia em comum.
4. Criar **COMP-VES** (sex, Vespertino). Esperado: sucesso — mesmo turno da AEE, mas sem dia em comum.
5. Resultado: 1 curricular + 1 AEE + 2 complementares.

### 2.2 Bloqueios

| Ação | Esperado |
|---|---|
| Matricular novamente em **CUR-MAT** | “já possui uma matrícula ativa nesta turma” |
| Matricular em **CUR-2** | “já possui uma matrícula ativa em turma Curricular” |
| Criar **COMP-SEG** em **seg**, Matutino | conflito com CUR-MAT (mesmo turno + dia seg) |
| Criar **AEE-INT** em **qua**, Integral | conflito com AEE-VES (Integral × Vespertino + dia qua) |
| Criar **COMP-AEE** em **qua**, Vespertino | conflito com AEE-VES (mesmo turno + dia qua) |
| Criar turma sem turno | “A turma … está sem turno cadastrado. Corrija o turno…” |
| Turnos iguais em dias diferentes | permitido (ex.: CUR-MAT × COMP-MAT) |
| Turnos diferentes no mesmo dia | permitido (ex.: AEE-VES qua × COMP-QUA qua, Matutino) |

> `COMP-SEG`, `COMP-AEE` e `COMP-QUA` são turmas temporárias criadas só para os testes de conflito; não fazem parte do cenário de referência.

### 2.3 Resumo na tela

1. Selecionar o aluno com múltiplos vínculos.
2. Verificar o resumo **“Escolarização regular”** (CUR-MAT) e **“Atendimento complementar”** (AEE + COMP).
3. Selecionar uma turma em conflito conhecido.
4. Esperado: mensagem com turma, turno e dias; botão Salvar bloqueado no cliente.
5. Forçar via chamada direta da action (se possível) e confirmar que o servidor também bloqueia.

## 3. Plano de cobrança por vínculo

### 3.1 Criar

1. Como **FIN**, abrir **Nova Matrícula**.
2. Selecionar **AEE-VES**.
3. Verificar o card **“Plano de Cobrança”** após “Dados da Matrícula”.
4. Clicar **Sim**.
5. Preencher:
   - Valor: `150,00`
   - Vencimento: `10`
   - Responsável: principal
   - Mês inicial: `3`
   - Mês final: `12`
6. Salvar.
7. Verificar no SQL Editor:

```sql
select p.id, p.config_origem_id, p.valor_mensalidade, p.qtd_mensalidades,
       count(m.id) as mensalidades,
       count(*) filter (where m.situacao = 'pendente') as pendentes
from faturamento_planos p
join faturamento_mensalidades m on m.plano_id = p.id
where p.matricula_id = '<MATRICULA_AEE_ID>'
group by p.id;
```

Esperado: `config_origem_id` nulo, valor `150.00`, `qtd_mensalidades = 10`, 10 pendentes.

### 3.2 Editar preservando pagas

1. No módulo **Faturamento → Cobranças**, localizar o plano e dar baixa em uma parcela.
2. Voltar ao cadastro da matrícula e editar o plano:
   - Valor: `180,00`
   - Mês final: `10`
3. Salvar.
4. Verificar:
   - Parcela paga mantém valor/vencimento/número originais.
   - Parcelas pendentes dentro de 3–10 recebem `180,00`.
   - Parcelas pendentes de 11–12 passam a `cancelado`.
   - Nenhuma parcela paga é renumerada.
5. Alterar mês final para `12` novamente:
   - Competências 11–12 são inseridas como `pendente`.
   - Se havia `cancelado` em 11–12, não são reativadas.
   - Novas parcelas recebem número após a maior existente.

### 3.3 Remover plano

1. Sem parcela paga: mudar a pill para **Não**, confirmar, salvar. Esperado: plano removido, card limpo, auditoria `excluir`.
2. Com parcela paga: a pill **Não** fica bloqueada com explicação; tentativa direta de `excluirPlano` retorna “plano possui mensalidades pagas”.

### 3.4 Sem permissão de faturamento

1. Como **SEC**, abrir **Nova Matrícula** e selecionar AEE.
2. Esperado: card de plano **não aparece**.
3. Salvar. Esperado: matrícula criada, sem plano, sem erro de permissão.

### 3.5 “Salvar e continuar”

1. Como **FIN**, criar uma matrícula com plano.
2. Clicar **“Salvar e continuar”**.
3. Esperado: toast de sucesso, formulário resetado (aluno, turma, etapa, plano), permanece na tela.
4. Simular falha de plano (ex.: valor `0`) e salvar.
5. Esperado: não reseta, não navega, erro no card; corrigir e salvar com sucesso.

## 4. Documentos e Portal

### 4.1 Aluno com múltiplos vínculos

1. Em **Documentos → Documentos Oficiais**, gerar **Declaração de Matrícula** para o aluno com CUR-MAT + AEE + COMP.
2. Esperado: turma/etapa da **CUR-MAT** (curricular), nunca AEE/COMP.
3. Repetir **Ficha Individual**, **Boletim** e **Histórico Escolar**.
4. Esperado: mesma referência curricular; etapa preenchida.

### 4.2 Aluno apenas AEE/complementar

1. Criar um aluno só com **AEE-VES**.
2. Gerar **Declaração** e **Ficha**.
3. Esperado: etapa **“Não Aplicável”**, sem erro; turma AEE.
4. **Boletim**: bloqueio existente por ausência de método numérico (não trocar para AEE).
5. **Histórico**: etapa “Não Aplicável”.

### 4.3 Portal

1. Habilitar Portal do Responsável para o aluno e a escola.
2. Acessar `/portal/<slug>`.
3. Verificar:
   - Aluno aparece com a turma curricular.
   - Documentos geram a partir da curricular.
   - Aluno só AEE aparece com etapa “Não Aplicável”.
4. Testar aluno com vínculo ativo na escola A e vínculo mais recente na escola B:
   - Portal da escola A deve manter o aluno (referência filtrada por escola).
   - Portal da escola B não deve vazar dados da escola A.

## 5. Faturamento em massa

1. Configurar cobrança da escola para o ano (configuração geral ou por etapa).
2. Rodar **Simulação de geração** em **Faturamento → Visão Geral**.
3. Esperado:
   - Matrículas **CUR-MAT** (e demais curriculares ativas) entram.
   - Matrículas **AEE-VES**, **COMP-MAT**, **COMP-VES** **não entram**.
4. Confirmar a geração.
5. Verificar que nenhum plano foi criado para AEE/complementar.
6. Criar plano manual no card de AEE e rodar a simulação novamente:
   - A matrícula já configurada deve ser contada como existente, não substituída.

## 6. Exclusão de matrícula

1. Matrícula com plano e parcela paga: tentar excluir na lista. Esperado: bloqueio “possui mensalidades pagas”.
2. Matrícula com plano sem parcela paga: excluir. Esperado: sucesso; plano/mensalidades removidos por cascade; auditoria registra o vínculo.
3. Matrícula sem plano: excluir. Esperado: sucesso.

## 7. Censo

1. Gerar a exportação do Censo para a escola.
2. Verificar:
   - CUR-MAT (e demais curriculares ativas) geram R60 com etapa.
   - AEE-VES e COMP-* geram R60 com etapa vazia.
   - O aluno com 1 curricular + 1 AEE + 2 complementares não estoura limites (4 escolarizações / 2 não técnicas / 4 AEE+complementar).
3. Rodar a validação de vínculos e confirmar que AEE/complementar não contam como escolarização.

## 8. Verificações obrigatórias

```powershell
npx tsc --noEmit
npx next build
```

Lint (o repo tem achados pré-existentes; comparar com o baseline):

```powershell
npx eslint "src/**/*.{ts,tsx}"
```

Smoke dos helpers puros (se criar script local):

```powershell
node --experimental-strip-types .\scripts\smoke-matriculas-044.mjs
```

## 9. Critérios de aceite

- [ ] AEE/complementar salvam com `etapa_ensino_id = null`.
- [ ] Curricular continua exigindo etapa.
- [ ] Mesmo aluno tem 1 curricular + 1 AEE + 2 complementares no cenário de referência.
- [ ] Conflito só bloqueia com turno + dia em comum; `Integral` bloqueia; turno vazio bloqueia com orientação.
- [ ] Card de plano aparece só para AEE/complementar e só com permissão de visualização.
- [ ] Plano individual tem valor > 0, responsável e período válido.
- [ ] Parcelas pagas nunca são alteradas/renumeradas.
- [ ] Remoção de plano/matrícula com paga é bloqueada.
- [ ] Geração em massa não cria planos para AEE/complementar.
- [ ] Documentos/Portal usam a curricular ativa; sem curricular, “Não Aplicável”.
- [ ] `tsc --noEmit` e `next build` verdes.
