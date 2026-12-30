# Quickstart: Turma Multietapa, Subetapas e Disciplinas por Etapa de Ensino

**Feature**: `specs/068-turma-multietapa-subetapas`  
**Date**: 2026-12-30

Roteiro de validação end-to-end. Não contém implementação; regras e contratos estão em [spec.md](./spec.md), [data-model.md](./data-model.md) e [contracts/](./contracts/).

## 1. Pré-requisitos

- **Nenhuma migration a aplicar**: a feature reutiliza as tabelas/colunas existentes (`turmas`, `turmas_multietapa`, `turmas_disciplinas`, `academico_etapas_ensino`, `academico_subetapas`, `academico_matrizes_curriculares`, `academico_matriz_periodos`, `academico_matriz_disciplinas`). Não há SQL de schema/backfill pendente.
- **Permissões**: recurso `gestao-turmas.turmas` existente. Perfis de teste:
  - **Operador completo**: `gestao-turmas.turmas` com `criar`, `editar`, `visualizar`.
  - **Somente leitura** (opcional): `visualizar` apenas, para conferir que não salva.
  - **Superadmin** (opcional): para conferir escopo por escola.
- **Dados de teste** (ideal em escola de homologação, ano letivo **ativo**):
  - **Etapas ativas** em `Gestão Acadêmica → Estrutura Acadêmica → Etapas`:
    - `1` — Educação infantil - creche (0 a 3 anos) com Subetapas **Infantil 1**, **Infantil 2**, **Infantil 3**;
    - `2` — Educação infantil - pré-escola (4 e 5 anos) com Subetapas **Infantil 4**, **Infantil 5**;
    - `3` — Educação infantil - unificada (0 a 5 anos) ativa;
    - `14`, `15`, `16` — Ensino fundamental de 9 anos - 1º, 2º e 3º Ano ativos (e, se possível, 4º ao 9º);
    - `22` — Ensino fundamental de 9 anos - multi ativo;
    - Opcional: `56` (EI e EF multietapa) e `72` (EJA Multietapas) para conferir o mapa completo.
  - **Matrizes curriculares ativas** para `14`, `15` e `16` no ano ativo, com disciplinas diferentes ou homônimas entre si (ex.: "Matemática" em 1º e 2º Ano; "Ciências" só em 1º) para validar a separação por Etapa.
  - Para **Cópia de Turmas**: ano letivo de origem `encerrado` e destino `ativo`, ambos com as Etapas/Matrizes equivalentes (regras das specs 063/064).
- **Execução local**: `npx next dev -p 3001` e acesso a `http://localhost:3001`.

### 1.1 SQL de apoio (ambiente de teste)

```sql
-- 1) Conferir Etapas ativas da escola/ano
select e.id, e.etapa_codigo, e.etapa_nome, e.ativa, e.ano_letivo_id
from academico_etapas_ensino e
where e.school_id = '<SCHOOL_ID>'
order by e.etapa_codigo;

-- 2) Conferir Subetapas por Etapa (ex.: Creche e Pré-escola)
select e.etapa_codigo, e.etapa_nome, s.id, s.nome as subetapa
from academico_subetapas s
join academico_etapas_ensino e on e.id = s.etapa_ensino_id
where e.school_id = '<SCHOOL_ID>'
  and e.etapa_codigo in (1, 2)
order by e.etapa_codigo, s.nome;

-- 3) Conferir turma salva (configuração de composição)
select t.id, t.nome, t.multietapa,
       t.etapa_ensino_id,
       t.etapas_ensino_ids,
       t.multietapa_subetapas_ids,
       t.tipos_turma,
       t.etapa_agregada, t.etapa_codigo
from turmas t
where t.id = '<TURMA_ID>';

-- 4) Conferir Etapas componentes da turma multietapa
select tm.turma_id, e.etapa_codigo, e.etapa_nome, e.id as etapa_ensino_id, e.ativa
from turmas_multietapa tm
join academico_etapas_ensino e on e.id = tm.etapa_ensino_id
where tm.turma_id = '<TURMA_ID>'
order by e.etapa_codigo;

-- 5) Conferir Subetapas selecionadas e a Etapa dona
select s.id, s.nome as subetapa, e.etapa_codigo, e.etapa_nome
from academico_subetapas s
join academico_etapas_ensino e on e.id = s.etapa_ensino_id
where s.id = any(
  (select multietapa_subetapas_ids from turmas where id = '<TURMA_ID>')
)
order by e.etapa_codigo, s.nome;

-- 6) Conferir disciplinas da turma e a Etapa de cada item
select td.matriz_disciplina_id,
       d.nome as disciplina,
       e.etapa_codigo, e.etapa_nome
from turmas_disciplinas td
join academico_matriz_disciplinas md on md.id = td.matriz_disciplina_id
join academico_matriz_periodos mp on mp.id = md.periodo_id
join academico_matrizes_curriculares m on m.id = mp.matriz_id
join academico_etapas_ensino e on e.id = m.etapa_ensino_id
left join academico_disciplinas d on d.id = md.disciplina_id
where td.turma_id = '<TURMA_ID>'
order by e.etapa_codigo, d.nome;
```

> Em ambiente de teste, criar/ajustar dados de Estrutura Acadêmica e Matrizes preferencialmente pelas telas do sistema. Para simular legado/pendência use os SQLs específicos dos cenários 3.7 e 3.11 e restaure o estado depois.

## 2. Comandos de verificação

```bash
npx tsc --noEmit
npx eslint src/lib/turma-composicao.ts src/lib/actions/turmas.ts \
  src/components/turmas/composicao-etapas-card.tsx \
  src/components/turmas/subetapas-etapa-selector.tsx \
  src/components/turmas/disciplinas-por-etapa-card.tsx \
  "src/app/(app)/gestao-turmas/turmas/TurmaForm.tsx"
npx next build
npx next dev -p 3001
```

**Esperado**: `tsc` sem erros; eslint sem achados novos nos arquivos novos/alterados (baseline pré-existente de `any`/`set-state-in-effect` em arquivos antigos é aceitável); `next build` verde com as mesmas rotas; aplicação em `http://localhost:3001`.

### 2.1 Smoke dos helpers puros (`src/lib/turma-composicao.ts`)

Executar em Node (com type stripping do Node 24 ou `npx tsx` se disponível), sem banco, cobrindo:

- `etapasComponentesElegiveis(3)` → `[1, 2]`; `(22)` → `[14, 15, 16, 17, 18, 19, 20, 21, 41]`; `(56)` → `[1, 2, 14..21, 41]`; `(72)` → `[69, 70]`; `(23)`/`(null)` → `[]`.
- `ehEtapaMultietapa(3)`/`(22)`/`(56)`/`(72)` → `true`; `(1)`/`(14)`/`(23)`/`null` → `false`.
- `ordenarEtapasPorCodigo` ordena por código crescente.
- `calcularExigirDisciplinas(['Curricular'], 22)` → `true`; `(['Curricular'], 3)` → `false`; `(['Curricular'], 1)` → `false`; `(['Curricular'], 56)` → `true`; `(['Atendimento Educacional Especializado (AEE)'], 14)` → `false`.
- `validarComposicaoTurma` com estrutura fictícia:
  - Multietapa sem componentes → erro `etapa_componente_obrigatoria`.
  - Multietapa com componente não elegível (ex.: 23 para principal 22) → `etapa_componente_invalida`.
  - Multietapa principal 22 com componente 14 sem Subetapas → válido (se disciplinas preenchidas).
  - Etapa única Creche com Subetapas disponíveis e nenhuma selecionada → `subetapa_obrigatoria`.
  - Etapa única Creche com Subetapa selecionada correta → válido.
  - Componente Creche com Subetapas disponíveis e nenhuma selecionada → `subetapa_obrigatoria` com `etapaId`/`etapaNome` da Creche.
  - Subetapa selecionada pertencente a Etapa não permitida (ID fora da estrutura da Etapa) → `subetapa_invalida`/`selecao_orfa` detectado.
  - Multietapa Fundamental 22 com componentes 14 e 15 e disciplinas só do 14 → `disciplina_obrigatoria` para o 15.
  - Disciplina de Etapa não selecionada → `disciplina_invalida`.
  - Componente sem matriz ativa (`temMatrizAtiva=false`, `disciplinas=[]`) e `exigirDisciplinas=true` → `disciplina_sem_matriz`/`disciplina_obrigatoria`.
  - `exigirDisciplinas=false` (Infantil) com componentes Creche/Pré-escola e Subetapas corretas → válido mesmo com `disciplinasPorEtapa` vazio.
- `agruparSubetapasPorEtapa` agrupa pela `etapaEnsinoId`; `subetapasOrfas` retorna IDs de Subetapas de Etapas não permitidas; `achatarSubetapasPorEtapa`/`achatarDisciplinasPorEtapa` deduplicam.
- `formasOrganizacaoCompativeis` em multietapa retorna a interseção (ex.: 1º Ano e 6º Ano → formas comuns; componente sem formas → `[]`).

## 3. Cenários

### 3.1 Ordem dos cards e controle Multietapa (P1)

1. Abrir **Gestão de Turmas > Turmas > Nova Turma** (ou editar uma existente).
2. Conferir a ordem dos cards: Identificação → Turnos e Dias de funcionamento → Tipo da Turma → [Atividades Complementares, se aplicável] → **Configurações** → [Etapas de Ensino da Turma Multietapa, se multietapa] → **Organização Curricular da Turma** (quando aplicável, ex.: Curricular + Ensino Médio) → **Formas de Organização da Turma** (quando aplicável) → **Disciplinas** (quando aplicável) → Profissionais.
3. Dentro de **Configurações**, conferir que o controle **"Multietapa"** é o primeiro campo, acima de "Etapa Agregada" e "Etapa de Ensino".
4. Selecionar Tipo Curricular + Etapa de Ensino do Ensino Médio (com Etapa Agregada correspondente): o card "Organização Curricular da Turma" só aparece depois de Configurações.
5. Com "Multietapa" desativado, selecionar "Ensino fundamental de 9 anos - multi" (se disponível para o tipo/agregada) ou uma Etapa Fundamental: "Formas de Organização" segue a regra atual.

**Esperado**: FR-001–FR-005; SC-001; PE-102/PE-201.

### 3.2 Etapa única — Subetapas em Configurações (P1)

Pré-requisito: Creche (código 1) com Subetapas Infantil 1, 2, 3 cadastradas.

1. Selecionar Tipo **Curricular**, "Multietapa" desativado, Etapa Agregada **Educação Infantil** e Etapa de Ensino **Educação infantil - creche (0 a 3 anos)**.
2. Conferir que, abaixo de "Etapa de Ensino" no card Configurações, aparece **"Subetapas de Educação infantil - creche (0 a 3 anos)"** com as pills Infantil 1, Infantil 2 e Infantil 3 (somente essas).
3. Marcar **Infantil 1** e **Infantil 3** (seleção múltipla); salvar a turma (demais campos obrigatórios preenchidos).
4. Reabrir a turma para edição: conferir Infantil 1 e Infantil 3 marcadas.
5. Pela SQL de apoio (itens 3 e 5), conferir `multietapa_subetapas_ids` com os dois IDs e ambos pertencentes à Etapa Creche.
6. Abrir uma turma com Creche e tentar salvar sem nenhuma Subetapa marcada: salvamento bloqueado, toast e mensagem inline identificando Creche.
7. Trocar a Etapa para **Pré-escola (4 e 5 anos)** (com Subetapas Infantil 4 e 5): as Subetapas da Creche somem da seleção e aparecem somente Infantil 4 e Infantil 5.
8. Selecionar uma Etapa sem Subetapas cadastradas (ex.: 1º Ano): nenhum seletor de Subetapas aparece e salvar não exige Subetapa.

**Esperado**: FR-006–FR-010; SC-002/SC-003; PE-205/PE-402.

### 3.3 Etapa única — troca de Etapa e disciplinas (P1/P2)

1. Com uma Etapa Fundamental (ex.: 1º Ano) e disciplinas marcadas, trocar para 2º Ano: conferir que as disciplinas do 1º Ano são limpas e o card Disciplinas passa a listar as do 2º Ano.
2. Salvar com 2º Ano e reabrir: conferir disciplinas do 2º Ano restauradas.
3. Conferir que trocar para uma Etapa sem matriz ativa exibe "Nenhuma disciplina encontrada..." e bloqueia salvamento quando o card se aplica.

**Esperado**: FR-032, FR-036; SC-007/SC-008.

### 3.4 Multietapa Educação Infantil — Etapas componentes + Subetapas (P1)

Pré-requisito: Creche e Pré-escola ativas com Subetapas; Infantil Unificada ativa.

1. Selecionar Tipo **Curricular** e ativar **"Multietapa"**.
2. Conferir: "Etapa Agregada" desabilitada/preenchida automaticamente; "Etapa de Ensino" lista somente Etapas multietapa ativas (incluindo **Educação infantil - unificada (0 a 5 anos)**).
3. Selecionar **Educação infantil - unificada (0 a 5 anos)**.
4. Conferir o card **"Etapas de Ensino da Turma Multietapa"**:
   - opções de topo: **Creche (0 a 3 anos)** e **Pré-escola (4 e 5 anos)**;
   - NÃO exibe "Nenhuma subetapa configurada para esta etapa na Estrutura Acadêmica." no nível da Etapa unificada;
   - com nenhuma componente selecionada, não exibe seletor de Subetapas ainda.
5. Selecionar **Creche**: conferir sub-bloco "Subetapas de Creche (0 a 3 anos)" com Infantil 1, 2, 3; marcar **Infantil 3**.
6. Selecionar **Pré-escola**: conferir sub-bloco "Subetapas de Pré-escola (4 e 5 anos)" com Infantil 4 e 5; marcar **Infantil 4** e **Infantil 5**.
7. Salvar e reabrir: conferir Creche + Infantil 3 e Pré-escola + Infantil 4/5 restaurados, cada Subetapa sob sua Etapa.
8. Pela SQL de apoio (itens 3–5): conferir `multietapa=true`, `turmas_multietapa` com Creche e Pré-escola, `etapas_ensino_ids` com principal + componentes, `multietapa_subetapas_ids` com os 3 IDs e as Subetapas sob as Etapas corretas.
9. Desmarcar Pré-escola: bloco e Subetapas dela somem; salvar e conferir que Pré-escola, Infantil 4 e Infantil 5 não estão na turma.
10. Tentar salvar com Creche selecionada e nenhuma Subetapa da Creche: bloqueado com mensagem identificando Creche.
11. Selecionar uma componente sem Subetapas (se testado com código 56/etapa sem subetapas): não bloqueia por ausência de Subetapa.
12. Tentar salvar sem nenhuma componente: bloqueado com mensagem específica.

**Esperado**: FR-011–FR-023, FR-036; SC-004/SC-005/SC-007; PE-204/PE-205.

### 3.5 Multietapa Ensino Fundamental — Formas e Disciplinas por Etapa (P1)

Pré-requisito: 1º, 2º e 3º Ano ativos com matrizes ativas; "Ensino fundamental de 9 anos - multi" (código 22) ativo.

1. Ativar **"Multietapa"** e selecionar **Ensino fundamental de 9 anos - multi**.
2. Conferir que o card **"Formas de Organização da Turma"** NÃO aparece antes de "Etapas de Ensino da Turma Multietapa"; com nenhuma componente selecionada, Formas não aparece.
3. No card de composição, conferir as Etapas componentes oferecidas: 1º ao 9º Ano (as ativas), em ordem; não há Subetapas como opção de topo.
4. Selecionar **1º Ano**, **2º Ano** e **3º Ano**.
5. Conferir o card **"Formas de Organização da Turma"** agora exibido depois da composição e com apenas formas compatíveis com as três Etapas (interseção).
6. Conferir o card **"Disciplinas"** com 3 grupos distintos, na ordem 1º Ano, 2º Ano, 3º Ano, cada um com o nome da Etapa e as disciplinas da respectiva matriz.
7. Em disciplinas homônimas (ex.: "Matemática" em 1º e 2º), marcar/desmarcar em um grupo e conferir que o outro não muda.
8. Usar "Selecionar Todas" no grupo do 1º Ano e conferir que só ele foi afetado; repetir para limpar.
9. Deixar o 2º Ano sem nenhuma disciplina e tentar salvar com os demais preenchidos: bloqueado com toast/mensagem identificando **2º Ano**; nenhum dado gravado.
10. Marcar disciplinas nos três grupos, salvar e reabrir: conferir os 3 grupos e exatamente as disciplinas de cada um.
11. Desmarcar o 2º Ano: grupo e disciplinas somem; salvar deixa de exigir 2º Ano.
12. Se uma componente selecionada não tiver matriz ativa/disciplinas: grupo mostra ausência e salvamento bloqueia até resolver ou desmarcar.
13. Conferir que uma disciplina de uma Etapa não selecionada não aparece em nenhum grupo nem é persistida.

**Esperado**: FR-004, FR-024–FR-031, FR-036; SC-006/SC-008; PE-204.

### 3.6 Outros mapas multietapa (P2)

1. Se houver Etapa `56` (EI e EF multietapa) ativa: selecionar Multietapa + 56; conferir componentes de EI (Creche/Pré-escola) e EF (1º ao 9º) ativas, sem a própria 56; ao marcar componentes de EI+EF, conferir grupos de Disciplinas por componente (rótulo de item de matriz correto, sem "Disciplina" genérico) e Subetapas aninhadas nas componentes que as tenham.
2. Se houver Etapa `72` (EJA Multietapas) ativa: conferir componentes **69** (EJA Fundamental anos iniciais) e **70** (anos finais), sem outras Etapas.
3. Em escola sem nenhuma componente elegível ativa para a Etapa multietapa: card de composição exibe estado vazio orientando **Estrutura Acadêmica → Etapas** e salvamento bloqueado.

**Esperado**: FR-011–FR-013, FR-021, FR-025–FR-031; SC-004/SC-005.

### 3.7 Validação autoritativa no servidor (P1/P2)

1. Com uma turma válida, forçar via chamada direta autenticada de `createTurma`/`updateTurma` (script/console com sessão) um payload inválido, por exemplo:
   - `multietapa: true` com `multietapa_etapas: []`;
   - `multietapa_etapas: [idDaEtapa23]` para principal 22;
   - Subetapa de Pré-escola associada apenas à Creche selecionada;
   - `disciplinas: [idDeDisciplinaDo2ºAno]` sem o 2º Ano em `multietapa_etapas`;
   - 1º e 2º Ano selecionados com disciplinas apenas do 1º.
2. Conferir que a action lança erro com mensagem canônica e **não grava** (SQL de apoio antes/depois inalterado, sem novo registro em auditoria).
3. Alternativa sem chamada direta: aplicar via SQL de teste um estado inválido em turma existente (ex.: remover uma Subetapa obrigatória de `multietapa_subetapas_ids`), reabrir a turma e tentar salvar pelo modal: o cliente bloqueia; se o payload chegar ao servidor, ele também recusa. Restaurar o estado depois.
4. Conferir que as validações existentes de permissão, ano letivo ativo (spec 064), matriz Tipo × Etapa e atividades continuam sendo aplicadas antes/em conjunto.

**Esperado**: FR-035, FR-036, FR-041; SC-008/SC-011; Constitution II.

### 3.8 Resets e seleções órfãs (P1)

1. Em multietapa, selecionar Creche + Infantil 3, Pré-escola + Infantil 4/5 e disciplinas; alternar **Multietapa** para OFF e novamente para ON: nenhuma seleção anterior deve permanecer; Etapa de Ensino e componentes vazias.
2. Em multietapa, trocar Infantil Unificada por Ensino Fundamental – multi: componentes/subetapas/disciplinas anteriores são limpos.
3. Em etapa única, trocar Creche por Pré-escola: Subetapas/disciplinas da Creche não persistem.
4. Em multietapa, desmarcar uma componente com Subetapas e disciplinas marcadas e salvar: SQL confirma 0 Subetapas/0 disciplinas daquela componente.

**Esperado**: FR-010, FR-012, FR-022, FR-023, FR-031; SC-007.

### 3.9 Persistência, reabertura e auditoria (P1/P2)

1. Salvar uma turma de etapa única com Subetapas e uma turma multietapa (EI e EF com disciplinas por Etapa); reabrir cada uma e conferir todos os vínculos.
2. Conferir via SQL (itens 3–6) os campos persistidos e as relações corretas.
3. Consultar a auditoria (Superadmin) e conferir o registro de criação/edição da turma com os valores de composição (Subetapas/Etapas componentes/Disciplinas) e usuário/escola/data.

**Esperado**: FR-034, FR-037, FR-041; SC-009/SC-011.

### 3.10 Modal de profissional em multietapa (P2)

1. Em turma multietapa do Fundamental com "Matemática" selecionada no 1º e no 2º Ano, abrir **Adicionar Profissional**.
2. Conferir em "Disciplinas do Profissional" as duas ocorrências identificadas com a Etapa (ex.: "Matemática — 1º Ano" e "Matemática — 2º Ano").
3. Marcar apenas uma delas, salvar o profissional, reabrir o modal e conferir que somente aquela permanece selecionada; SQL `turmas_profissionais.disciplinas_ids` contém o `matriz_disciplina_id` correspondente.
4. Conferir que "Selecionar Todas" do modal opera sobre a lista agregada das Etapas componentes selecionadas.

**Esperado**: FR-033.

### 3.11 Dados legados e pendências (P2)

1. **Turma multietapa legada com Subetapas em lista única**: preparar via SQL de teste uma turma com `multietapa=true`, `turmas_multietapa` contendo Creche/Pré-escola e `multietapa_subetapas_ids` com Infantil 3 e Infantil 4 (sem separação explícita). Abrir a edição: conferir Infantil 3 sob Creche e Infantil 4 sob Pré-escola.
2. **Subetapa órfã**: na mesma turma, remover a Pré-escola de `turmas_multietapa` mantendo Infantil 4 em `multietapa_subetapas_ids`; abrir: o sistema deve sinalizar pendência (Subetapa de Etapa não selecionada) e bloquear salvamento até selecionar Pré-escola ou remover Infantil 4 — sem descartar silenciosamente.
3. **Componentes legadas via `etapas_ensino_ids`**: turma com `multietapa=true`, `turmas_multietapa` vazia e `etapas_ensino_ids` com principal + 1º e 2º Ano; abrir: as componentes devem ser carregadas pelo fallback (mesma lógica da cópia) e exibidas.
4. **Nova subetapa cadastrada depois**: em uma turma de Creche existente sem Subetapas salvas, cadastrar uma Subetapa na Creche e abrir a turma: o seletor aparece vazio e salvar exige escolher ≥ 1; nenhuma Subetapa é auto-selecionada.
5. **Disciplina removida/inativada**: turma com disciplina salva cuja matriz/item não está mais ativo; abrir: o item/ pendência é sinalizado e o salvamento exige revisão, sem perda silenciosa.

**Esperado**: FR-038; SC-009; PE-402.

### 3.12 Cópia de Turmas entre anos letivos (P2)

Pré-requisito: ano origem encerrado com turmas e destino ativo com Etapas/Matrizes equivalentes (specs 063/064).

1. Copiar uma turma de **etapa única com Subetapas** (ex.: Creche + Infantil 1/3) para o ano destino: conferir `multietapa_subetapas_ids` remapeado para as Subetapas da Creche no destino e abertura da edição com as mesmas Subetapas.
2. Copiar a turma **multietapa EI** (Creche + Infantil 3; Pré-escola + Infantil 4/5): conferir componentes em `turmas_multietapa`, Subetapas por Etapa e `etapas_ensino_ids` no destino.
3. Copiar a turma **multietapa EF** (1º/2º/3º Ano + disciplinas por Etapa) com a opção de copiar disciplinas marcada: conferir componentes e disciplinas remapeadas por Etapa da matriz do destino; com a opção desmarcada, conferir que nenhuma disciplina é copiada (comportamento existente).
4. Conferir avisos/bloqueios existentes quando alguma Etapa/Subetapa/item de matriz não existe no destino (`sem_matriz_ativa`, `item_ausente_matriz`, `etapa_indisponivel`).
5. Se alguma cópia falhar no meio, conferir compensação existente (turma não fica parcial).

**Esperado**: FR-039; SC-009.

### 3.13 Censo e demais integrações (P2)

1. Salvar uma turma multietapa do Fundamental (principal 22 "Ensino fundamental de 9 anos - multi", componentes 1º/2º/3º Ano) e exportar/validar o Censo conforme regras atuais: conferir que a Etapa principal/agregada/código usados são os da Etapa selecionada em Configurações e que não houve alteração de layout/regras do Registro 20 por causa desta feature.
2. Conferir que uma turma de etapa única com Subetapas mantém `etapa_ensino_id`, `etapa_agregada` e `etapa_codigo` atuais no Censo.
3. Conferir que `etapas_ensino_ids` da turma multietapa contém principal + componentes e que telas que o utilizam (Matrículas/Rematrículas/Calendário) continuam listando a turma para as Etapas componentes como antes.
4. Conferir que salvar composição/Subetapas/Disciplinas não altera Quadro de Aulas, Matrículas, Faltas ou outros dados operacionais.

**Esperado**: FR-040; SC-011.

### 3.14 Segurança, permissões e isolamento (P2)

1. Com perfil **somente leitura** (ou sem `gestao-turmas.turmas` criar/editar), tentar salvar criação/edição de turma com composição: operação recusada por `validarPermWrite` (nenhum dado alterado).
2. Com Superadmin atuando em escola A, tentar carregar estrutura/etapas de escola B via chamada direta de `getEstruturaEtapasTurma`: ação recusa/não retorna dados de B (`validarEscolaDaPessoa`/filtro por `school_id`).
3. Conferir que Subetapas/Etapas/Matrizes de outra escola nunca aparecem nos seletores nem são aceitas no payload.
4. Conferir auditoria das alterações e ausência de novos recursos de permissão.

**Esperado**: FR-035, FR-041; SC-008/SC-011; Constitution II/III.

### 3.15 Responsividade, dark mode, acessibilidade e performance (P1/P2)

1. Abrir o modal em **1366×768**, **768 px** e **320 px**: conferir ordem dos cards, pills de Etapas componentes, subgrupos de Subetapas, botões "Selecionar Todas" e grupos de Disciplinas sem rolagem horizontal e sem sobreposição; em 320 px tudo empilha em coluna única.
2. Alternar para **dark mode**: conferir contraste de pills selecionadas, erros, textos neutros, loadings e estados vazios.
3. Operar apenas por **teclado**: ativar/desativar Multietapa, selecionar Etapa, componentes, Subetapas e disciplinas, salvar; conferir foco visível e ordem de tab coerente.
4. Conferir com leitor de tela/inspeção: `aria-pressed` nas pills, `role="alert"` nos erros, `aria-live` em loading/estado vazio, labels dos grupos.
5. Medir atualização visual ao marcar/desmarcar componente/Subetapa/Disciplina (pré-carregamento em lote): deve refletir em **< 1 s**, sem recarregar a página e sem requisição de rede por clique.

**Esperado**: FR-042–FR-045; SC-001/SC-010/SC-012; PE-6xx/PE-9xx.

## 4. Matriz de rastreabilidade

| FR / SC | Cenários |
|---------|----------|
| FR-001–FR-005 (ordem, Multietapa primeiro, Organização Curricular após Configurações, Formas após composição) | 3.1, 3.5, 3.15 |
| FR-006–FR-010 (Subetapas em etapa única, múltipla, obrigatória quando existir, limpeza ao trocar Etapa) | 3.2, 3.3, 3.8 |
| FR-011–FR-024 (Multietapa: campos, mapa de componentes, Subetapas aninhadas, sem mensagem errada, vazio, resets, Formas) | 3.4, 3.5, 3.6, 3.8 |
| FR-025–FR-033 (Disciplinas por Etapa, grupos, seleção independente, obrigatoriedade, profissional) | 3.5, 3.10, 3.13 |
| FR-034–FR-037, FR-041 (persistência, validação autoritativa, reabertura, permissões/auditoria) | 3.7, 3.8, 3.9, 3.14 |
| FR-038 (legado e pendências) | 3.11 |
| FR-039 (cópia de turmas) | 3.12 |
| FR-040 (Censo e integrações) | 3.13 |
| FR-042–FR-045 (responsividade, acessibilidade, linguagem) | 3.15, 3.4, 3.5 |
| SC-001/SC-010/SC-012 (ordem, responsividade, atualização < 1 s) | 3.1, 3.5, 3.15 |
| SC-002–SC-005 (Subetapas e multietapa EI/Fundamental) | 3.2, 3.4, 3.5, 3.6 |
| SC-006/SC-008 (disciplinas por Etapa, recusa inválidos) | 3.5, 3.7 |
| SC-007/SC-009 (resets, reabertura, cópia) | 3.8, 3.9, 3.11, 3.12 |
| SC-011 (regressão geral) | 3.13, 3.14 |
