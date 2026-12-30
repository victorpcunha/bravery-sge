# Data Model: Turma Multietapa, Subetapas e Disciplinas por Etapa de Ensino

**Feature**: `specs/068-turma-multietapa-subetapas`  
**Date**: 2026-12-30  
**Refs**: [spec.md](./spec.md) → [plan.md](./plan.md) → [research.md](./research.md)

Esta feature **não cria migration**: todo o estado necessário já cabe nas tabelas e colunas existentes. Este documento define como cada informação é representada, derivada, validada e lida de volta.

---

## 1. Entidades e estruturas existentes reutilizadas

### 1.1 `turmas` (Turma)

| Campo | Uso nesta feature |
|-------|-------------------|
| `id`, `school_id`, `ano_letivo_id` | Identificação/escopo da turma. |
| `etapa_ensino_id` | **Etapa de Ensino principal**. Em etapa única: a única Etapa. Em multietapa: a Etapa multietapa escolhida em Configurações (ex.: Infantil Unificada, Fundamental – multi). Continua sendo a Etapa de referência para Censo e demais módulos. |
| `etapa_agregada`, `etapa_codigo` | Derivados da Etapa principal pela regra atual (Tabela de Etapas 2026); em multietapa, `etapa_agregada` é preenchida automaticamente. |
| `multietapa` | `false` = turma de etapa única; `true` = turma multietapa. |
| `etapas_ensino_ids` (JSONB) | Lista sincronizada de IDs de Etapas: `[etapa_ensino_id, ...componentes]` (sem duplicatas) em multietapa; `[etapa_ensino_id]` em etapa única. Mantida para consumidores existentes (matrículas, rematrículas, calendário, fechamento, etc.). |
| `multietapa_subetapas_ids` (UUID[]) | **Lista única de Subetapas selecionadas para a turma**, usada em etapa única e em multietapa. A Etapa dona de cada Subetapa é sempre `academico_subetapas.etapa_ensino_id`; a coluna mantém o nome legado por compatibilidade. Sempre sem duplicatas. |
| `tipos_turma`, `outros campos` | Regras existentes de aplicabilidade do card Disciplinas (Curricular/Curricular+Complementar) e demais validações. |

### 1.2 `turmas_multietapa` (Etapas de Ensino componentes da turma)

| Campo | Uso |
|-------|-----|
| `turma_id` | Turma. |
| `etapa_ensino_id` | ID de uma Etapa de Ensino **componente** selecionada para a turma multietapa. |

- `UNIQUE(turma_id, etapa_ensino_id)` já existente.
- Em turma de etapa única, **não há linhas** para a turma (ao mudar de multietapa para etapa única, as linhas são removidas).
- Em multietapa, contém exatamente as Etapas componentes selecionadas (≥ 1), todas elegíveis para a Etapa principal e ativas na Estrutura Acadêmica da escola/ano.

### 1.3 `turmas_disciplinas` (Disciplinas da turma por Etapa)

| Campo | Uso |
|-------|-----|
| `turma_id` | Turma. |
| `matriz_disciplina_id` | Item de `academico_matriz_disciplinas` da matriz curricular ativa de uma Etapa. |

- `UNIQUE(turma_id, matriz_disciplina_id)` já existente.
- Em etapa única: itens pertencem à matriz ativa da Etapa principal (quando o card Disciplinas se aplica).
- Em multietapa: itens pertencem às matrizes ativas das Etapas componentes selecionadas; há ≥ 1 item por Etapa componente quando o card se aplica.
- A Etapa dona de um item é derivada por:
  `turmas_disciplinas.matriz_disciplina_id → academico_matriz_disciplinas.periodo_id → academico_matriz_periodos.matriz_id → academico_matrizes_curriculares.etapa_ensino_id → academico_etapas_ensino.id`.
- Itens homônimos de Etapas diferentes têm `matriz_disciplina_id` diferentes e são vínculos independentes.

### 1.4 Estrutura acadêmica consultada (somente leitura)

| Tabela | Uso |
|--------|-----|
| `academico_etapas_ensino` (`id`, `school_id`, `ano_letivo_id`, `etapa_codigo`, `etapa_nome`, `ativa`) | Fonte das Etapas ativas da escola/ano; valida Etapa principal/componentes. |
| `academico_subetapas` (`id`, `etapa_ensino_id`, `nome`) | Fonte das Subetapas por Etapa; determina a Etapa dona de cada Subetapa. |
| `academico_matrizes_curriculares` (`id`, `school_id`, `ano_letivo_id`, `etapa_ensino_id`, `subetapa_id`, `ativa`) | Identifica a matriz ativa de cada Etapa (primeira em ordem determinística). |
| `academico_matriz_periodos` (`id`, `matriz_id`) | Liga matriz → períodos. |
| `academico_matriz_disciplinas` (`id`, `periodo_id`, `disciplina_id`, `campo_experiencia_catalogo_id`) | Itens selecionáveis (disciplinas e, quando aplicável, campos de experiência). |
| `academico_disciplinas` (`nome`), `academico_campos_experiencia_catalogo`/`bncc_campos_experiencia` (`nome`) | Rótulo do item de matriz (mesmo critério de `turma-copia.ts`). |

### 1.5 `turmas_profissionais`

| Campo | Uso |
|-------|-----|
| `disciplinas_ids` (UUID[]) | Continua armazenando `matriz_disciplina_id` dos itens da turma escolhidos para o profissional. A UI passa a exibir o nome da Etapa componente quando houver nomes repetidos entre Etapas (FR-033). Sem mudança de schema. |

---

## 2. Mapa de Etapas de Ensino componentes

Regra de domínio no módulo neutro `src/lib/turma-composicao.ts` (códigos INEP):

| Etapa de Ensino multietapa (código) | Etapas componentes elegíveis (códigos) |
|-------------------------------------|-----------------------------------------|
| `3` — Educação infantil - unificada (0 a 5 anos) | `1` — Creche (0 a 3 anos); `2` — Pré-escola (4 e 5 anos) |
| `22` — Ensino fundamental de 9 anos - multi | `14`, `15`, `16`, `17`, `18`, `19`, `20`, `21`, `41` — 1º ao 9º Ano |
| `56` — Educação infantil e ensino fundamental - multietapa | `1`, `2`, `14`..`21`, `41` — Etapas regulares de Educação Infantil e Ensino Fundamental |
| `72` — EJA - Ensino fundamental - anos iniciais e anos finais (EJA Multietapas) | `69` — EJA Fundamental anos iniciais; `70` — EJA Fundamental anos finais |

Regras:
- Somente Etapas componentes **ativas** em `academico_etapas_ensino` para o `school_id`/`ano_letivo_id` da turma são oferecidas/selecionáveis.
- A própria Etapa principal multietapa nunca pode ser componente (mapa não a inclui).
- Ordenação visual e de validação: `etapa_codigo` crescente.
- Códigos de Etapa multietapa sem entrada no mapa não são aceitos com `multietapa=true` (validação rejeita).
- Em `multietapa=false`, o mapa não se aplica.

---

## 3. Representação por modo

### 3.1 Turma de etapa única (`multietapa = false`)

Exemplo: Etapa principal `Creche (0 a 3 anos)` com Subetapas `Infantil 1`, `Infantil 2`, `Infantil 3`.

| Informação | Onde fica |
|-----------|-----------|
| Etapa principal | `turmas.etapa_ensino_id` = ID da Creche. |
| Componentes | Nenhuma linha em `turmas_multietapa`. |
| `etapas_ensino_ids` | `[id_creche]`. |
| Subetapas selecionadas (ex.: Infantil 1 e Infantil 3) | `turmas.multietapa_subetapas_ids` = `[id_infantil_1, id_infantil_3]`. A Etapa dona é obtida em `academico_subetapas.etapa_ensino_id = id_creche`. |
| Disciplinas | `turmas_disciplinas` com itens da matriz ativa da Creche (quando o card Disciplinas se aplica; em Educação Infantil pura o card não aparece e a lista fica vazia). |

Invariantes:
- Se a Etapa principal possuir ≥ 1 Subetapa cadastrada, `multietapa_subetapas_ids` deve conter ≥ 1 ID cuja Subetapa pertença à Etapa principal.
- Nenhuma Subetapa de outra Etapa pode estar em `multietapa_subetapas_ids`.
- Se a Etapa principal não possuir Subetapas, `multietapa_subetapas_ids` deve ser vazio.
- Quando o card Disciplinas se aplica, há ≥ 1 item em `turmas_disciplinas` pertencente à matriz ativa da Etapa principal; nenhum item de outra Etapa.

### 3.2 Turma multietapa (`multietapa = true`)

Exemplo A (Educação Infantil): Etapa principal `Infantil Unificada (0 a 5 anos)`, componentes `Creche` e `Pré-escola`, Subetapas `Infantil 3` (Creche), `Infantil 4` e `Infantil 5` (Pré-escola).

Exemplo B (Fundamental): Etapa principal `Ensino fundamental de 9 anos - multi`, componentes `1º Ano`, `2º Ano`, `3º Ano`, disciplinas selecionadas por Etapa componente.

| Informação | Onde fica |
|-----------|-----------|
| Etapa principal multietapa | `turmas.etapa_ensino_id` = ID da Etapa multietapa (`Infantil Unificada`/`Fundamental – multi`). |
| Etapas componentes | `turmas_multietapa` com linhas `(turma_id, id_creche)`, `(turma_id, id_pre_escola)` (ou `1º/2º/3º Ano`). |
| `etapas_ensino_ids` | `[id_principal, id_creche, id_pre_escola]` (dedup, sem a principal repetida). |
| Subetapas selecionadas | `turmas.multietapa_subetapas_ids` = `[id_infantil_3, id_infantil_4, id_infantil_5]`. Cada Subetapa é agrupada pela sua `etapa_ensino_id` (Creche ou Pré-escola). |
| Disciplinas (quando o card se aplica) | `turmas_disciplinas` com itens das matrizes ativas de cada Etapa componente; a Etapa de cada item é derivada da matriz. |

Invariantes:
- `turmas_multietapa` tem ≥ 1 linha; todas as linhas são Etapas componentes elegíveis para o código da Etapa principal, ativas e diferentes da principal.
- `etapas_ensino_ids` contém a principal e todas as componentes (sem duplicatas, sem IDs de outra escola/ano).
- Para cada Etapa componente que possua Subetapas cadastradas, `multietapa_subetapas_ids` contém ≥ 1 Subetapa dela; para componente sem Subetapas, não há exigência.
- Nenhuma Subetapa selecionada pertence a Etapa fora do conjunto `{principal? não; apenas componentes}` — ou seja, toda Subetapa deve pertencer a uma das Etapas componentes selecionadas. (A Etapa principal multietapa não é dona de Subetapas selecionadas no modo multietapa.)
- Quando o card Disciplinas se aplica, há ≥ 1 item de matriz para **cada** Etapa componente selecionada; todo item selecionado pertence à matriz ativa de alguma Etapa componente; nenhum item de Etapa não selecionada.
- Quando o card Disciplinas não se aplica (ex.: Educação Infantil pura, AEE/Atividade Complementar), `turmas_disciplinas` fica vazio para a turma.

### 3.3 Transições de modo/Etapa (limpeza)

| Ação do usuário | Estado que deve ser limpo |
|-----------------|---------------------------|
| Ativar/desativar `Multietapa` | `etapa_ensino_id`, `componentesSelecionadas`, `subetapasPorEtapa`, `disciplinasPorEtapa`, estrutura carregada e pendências; em OFF, `etapa_agregada`/`etapa_codigo` seguem o fluxo atual (novo preenchimento). |
| Trocar `Etapa de Ensino` (única ou multietapa) | Todos os mapas de Subetapas/Disciplinas, componentes (se multietapa), estrutura e pendências; recarrega estrutura da nova Etapa (ou de todas as candidatas, em multietapa). |
| Trocar `Etapa Agregada` (modo única) | Fluxo atual: limpa `etapa_ensino_id`, Subetapas, estrutura e seleções dependentes. |
| Desmarcar uma Etapa componente | Remove a componente, `subetapasPorEtapa[etapaId]`, `disciplinasPorEtapa[etapaId]` e erros/pendências daquela Etapa; `etapas_ensino_ids`/payload deixam de incluir a componente. |
| Desmarcar Subetapa/Disciplina | Remove apenas o ID daquela Etapa. |
| Desmarcar todas as disciplinas de um grupo | `disciplinasPorEtapa[etapaId] = []`, demais grupos intactos. |

---

## 4. Regras de validação e mensagens canônicas

A função pura `validarComposicaoTurma` (cliente) e a validação do servidor (com fatos do banco) produzem a mesma lista de erros `ErroComposicaoTurma`:

```ts
export type ErroComposicaoTurma = {
  codigo:
    | 'etapa_principal_obrigatoria'
    | 'etapa_principal_invalida'
    | 'etapa_multietapa_invalida'
    | 'etapa_componente_obrigatoria'
    | 'etapa_componente_invalida'
    | 'subetapa_obrigatoria'
    | 'subetapa_invalida'
    | 'disciplina_obrigatoria'
    | 'disciplina_invalida'
    | 'disciplina_sem_matriz'
    | 'selecao_orfa'
  campo: 'etapa_principal' | 'componentes' | 'subetapas' | 'disciplinas'
  etapaId?: string
  etapaNome?: string
  mensagem: string
}
```

| Regra | Condição de erro | Mensagem (exemplo) |
|-------|------------------|--------------------|
| Etapa principal | Ausente, inativa, de outra escola/ano, ou em multietapa sem entrada no mapa | "Selecione uma Etapa de Ensino válida para a escola e o ano letivo." / "Selecione uma Etapa de Ensino multietapa válida." |
| Componentes obrigatórias | `multietapa=true` e `componentes.length = 0` | "Selecione ao menos uma Etapa de Ensino componente para a turma multietapa." |
| Componente inválida | Componente não elegível para a Etapa multietapa, inativa, de outra escola/ano, duplicada ou igual à principal | "A Etapa '[nome]' não pode compor esta turma multietapa." |
| Subetapa obrigatória | Etapa permitida (principal em única ou componente selecionada) possui Subetapas cadastradas e nenhuma foi selecionada | "Selecione ao menos uma subetapa de [Etapa]." |
| Subetapa inválida | Subetapa selecionada não existe ou pertence a Etapa fora das permitidas | "A subetapa selecionada não pertence às etapas desta turma. Revise as subetapas por etapa." |
| Disciplina obrigatória | Card Disciplinas aplicável e alguma Etapa componente (ou principal em única) sem item selecionado | "Selecione ao menos uma disciplina para [Etapa]." |
| Disciplina inválida | Item selecionado não pertence à matriz ativa de nenhuma Etapa permitida / pertence a Etapa não selecionada | "Há disciplinas selecionadas que não pertencem às etapas desta turma. Revise as disciplinas por etapa." |
| Disciplina sem matriz | Card aplicável e Etapa componente sem matriz ativa ou sem itens | "Não há disciplinas disponíveis na matriz curricular de [Etapa]." |
| Seleção órfã/residual | Subetapa ou disciplina de Etapa removida/troca anterior permanece no payload | "Remova as seleções de etapas que não fazem mais parte da turma." |

Aplicabilidade do card Disciplinas (`exigirDisciplinas`), preservando a regra atual:
- `isCurricular = tipos_turma` contém `Curricular` ou `Curricular com Atividade Complementar`;
- `isInfantil = etapa principal pertence à agregada 301` (códigos 1, 2 ou 3);
- `exigirDisciplinas = isCurricular && !isInfantil`.

Observações:
- Em multietapa com Etapa principal código 22 (agregada 303), `exigirDisciplinas = true`; em código 3 (agregada 301), `false`; em código 56 (agregada 303), `true` (o card lista os itens das matrizes das componentes, com rótulo de disciplina ou campo de experiência).
- Subetapas de uma Etapa com Subetapas cadastradas são obrigatórias mesmo em etapa única; não há seleção opcional.
- Em etapa única, `componentes` deve ser vazio; se o payload trouxer componentes, são descartados antes da validação (servidor normaliza conforme `multietapa`).

---

## 5. Leitura, agrupamento e legado

### 5.1 Estrutura em lote (`getEstruturaEtapasTurma`)

Retorno por Etapa:

```ts
export type SubetapaOpcao = { id: string; etapaEnsinoId: string; nome: string }
export type DisciplinaOpcao = {
  id: string                  // matriz_disciplina_id
  nome: string                // disciplina ou campo de experiência
  disciplinaId?: string | null
  campoExperienciaId?: string | null
}
export type EstruturaEtapaTurma = {
  etapaId: string
  codigo: number
  nome: string
  subetapas: SubetapaOpcao[]
  disciplinas: DisciplinaOpcao[]
  temMatrizAtiva: boolean
}
```

- `etapas` retornadas: somente ativas da escola/ano.
- Subetapas: todas as cadastradas para a Etapa, ordenadas por nome.
- Disciplinas: itens da primeira matriz ativa da Etapa no ano (ordem determinística `created_at asc, id asc`), deduplicados por chave (`d:<disciplina_id>` / `c:<campo_experiencia_catalogo_id>`), com `id` = `matriz_disciplina_id` do primeiro item e `nome` resolvido.
- Etapa sem matriz ativa ou sem itens: `disciplinas = []`, `temMatrizAtiva = false` (ou true com lista vazia); UI/validação distinguem "sem matriz" e "matriz sem itens" pela mensagem.

### 5.2 `getTurma` enriquecido

Além do retorno atual (`turma`, `disciplinas`, `profissionais`, `multietapa`):
- `subetapas`: linhas de `academico_subetapas` para os IDs em `turma.multietapa_subetapas_ids` (`id`, `etapa_ensino_id`, `nome`), para agrupar por Etapa dona mesmo em legado.
- `multietapa`: linhas de `turmas_multietapa` com dados da Etapa (`etapa_ensino_id`, `etapa_codigo`, `etapa_nome`, `ativa`); se a tabela estiver vazia e `turma.multietapa=true`, resolve os IDs extras de `turma.etapas_ensino_ids` (menos a principal) em `academico_etapas_ensino` e devolve como componentes (fallback legado, mesma lógica de `extrasDaTurma`).
- `disciplinas`: cada linha de `turmas_disciplinas` ganha `etapa_ensino_id` derivado da matriz do item (mesmo caminho da seção 1.3) e o nome/rótulo do item, para a UI agrupar/identificar pendências mesmo quando a matriz atual não contém mais o item.

### 5.3 Montagem do estado de edição

1. Carregar `result = getTurma(editId)`.
2. Definir Etapa principal, `multietapa`, componentes (`result.multietapa`).
3. Determinar Etapas candidatas:
   - etapa única: `[principal]` + Etapas donas de Subetapas salvas (para detectar pendência);
   - multietapa: todas as Etapas componentes elegíveis ativas (do mapa + `etapas` prop) + Etapas donas de Subetapas salvas + componentes salvas.
4. Chamar `getEstruturaEtapasTurma` em lote para essas Etapas.
5. Agrupar `result.subetapas` por `etapa_ensino_id` em `subetapasPorEtapa`; agrupar `result.disciplinas` por `etapa_ensino_id` em `disciplinasPorEtapa`.
6. Subetapas cujo `etapa_ensino_id` não pertence ao conjunto permitido (principal em única; componentes em multi) vão para `subetapasOrfas` e geram pendência; disciplinas cuja Etapa não está selecionada vão para `disciplinasOrfas` e geram pendência. Nada é descartado na abertura.
7. O salvamento só é permitido após ajustar pendências; nova validação cliente/servidor se aplica.

### 5.4 Turmas sem Subetapas/legado comum

- `multietapa=false` e sem Subetapas cadastradas: estado idêntico ao atual; nenhum seletor novo, nenhuma exigência nova.
- `multietapa=false` com `multietapa_subetapas_ids` preenchido (legado): agrupa na Etapa principal; se a Etapa não possuir essas Subetapas, pendência.
- `multietapa=true` sem componentes em `turmas_multietapa`, mas com extras em `etapas_ensino_ids`: fallback carrega os extras como componentes; se `etapas_ensino_ids` só contiver a principal, componentes ficam vazias e a UI mostra pendência "Selecione as Etapas componentes" (não infere automaticamente).
- `multietapa=true` com Subetapas legadas: agrupadas pela Etapa dona; se a dona não estiver selecionada como componente, aparecem como pendência e o usuário deve selecioná-la ou removê-las.

---

## 6. Invariantes verificáveis (para smoke/QA)

1. Para todo `turma_id` com `multietapa=true`: `turmas_multietapa` tem ≥ 1 linha, todas distintas, todas com `etapa_ensino_id` ativo na mesma escola/ano e código ∈ `mapa[codigo(principal)]`; nenhuma igual à principal.
2. Para todo `turma_id` com `multietapa=false`: `turmas_multietapa` tem 0 linhas e `etapas_ensino_ids = [principal]`.
3. Para todo `turma_id`: `etapas_ensino_ids` é exatamente `[principal]` (única) ou `[principal, ...componentes]` (multi), sem duplicatas nem IDs fora da escola/ano.
4. Toda Subetapa em `multietapa_subetapas_ids` pertence a uma Etapa permitida (principal em única; alguma componente em multi) e, se a Etapa permitida possui Subetapas cadastradas, há ≥ 1 Subetapa dela.
5. Em turma com card Disciplinas aplicável: todo `matriz_disciplina_id` em `turmas_disciplinas` pertence à matriz ativa de uma Etapa permitida (principal em única; alguma componente em multi), e há ≥ 1 item de cada componente (ou da principal em única).
6. Em turma com card Disciplinas não aplicável: `turmas_disciplinas` vazia para a turma.
7. Nenhuma Subetapa/Disciplina de Etapa removida permanece no payload após salvar (0 seleções órfãs).
8. `getEstruturaEtapasTurma` e validação do servidor usam a mesma noção de matriz ativa/itens (determinística), evitando divergência UI × servidor.

---

## 7. Permissões, auditoria e integrações

- **Leitura** (`getEstruturaEtapasTurma`): exige sessão interna válida; quando `pessoaId` é informado, valida vínculo com a escola (`validarEscolaDaPessoa`); consulta apenas Etapas/Subetapas/matrizes de `school_id` e `ano_letivo_id` informados (pertencentes à escola).
- **Escrita** (`createTurma`/`updateTurma`): mantém `validarPermWrite('gestao-turmas.turmas', 'criar'|'editar', pessoaId)` e `garantirTurmaAberta` no update; validação de composição ocorre após as validações atuais e antes de qualquer insert/update/auditoria.
- **Auditoria**: `registrarTurma('criar'|'editar', 'turmas', ...)` existente registra a turma (incluindo `multietapa_subetapas_ids`, `etapas_ensino_ids`, `multietapa`). As linhas de `turmas_multietapa`/`turmas_disciplinas` resultantes compõem o estado final da turma; nenhum novo módulo de auditoria é criado.
- **Cópia de Turmas**: já copia `turmas_multietapa`, `multietapa_subetapas_ids` e disciplinas (respeitando o checkbox de disciplinas) com remapeamento para o ano destino; nenhuma mudança de schema/lógica prevista.
- **Censo**: sem alteração; Etapa principal e agregada/código permanecem como fonte atual.
