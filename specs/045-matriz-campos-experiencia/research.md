# Research — Campos de Experiência em Matrizes de Educação Infantil

**Feature**: `045-matriz-campos-experiencia` | **Date**: 2026-10-26

## Findings

### F-01 — Catálogo oficial já existe

`scripts/bncc-campos-experiencia.sql` cria `bncc_campos_experiencia` com `sigla`, `nome`, `descricao`, `cor` e semeia os 5 campos oficiais:

- CG — Corpo, Gestos e Movimento
- EF — Escuta, Fala, Pensamento e Imaginação
- ET — Espaços, tempos, quantidades, relações e transformações
- EO — O eu, o outro e o nós
- TS — Traços, Sons, Cores e Formas

O catálogo é global e já é consumido por Plano de Ensino (`plano-ensino.ts:821`), Indicadores (`indicadores.ts:499`) e pela tela global `/bncc/campos-experiencia`.

**Implicação**: não duplicar nome/descrição na configuração escolar; a configuração escolar é uma camada de disponibilidade por escola/ano.

### F-02 — Objetivos de Aprendizagem da Infantil são uma tabela plana

`bncc_objetivos` (`supabase-migrations/bncc_objetivos.sql`) possui:

- `tipo_ensino` (`'infantil'`)
- `etapa` (`'creche'` ou `'pre-escola'`)
- `faixa_etaria` (`Bebês...`, `Crianças bem pequenas...`, `Crianças pequenas...`)
- `campo_experiencia` (nome textual)
- `codigo_bncc` (`EI01CG01`, `EI02...`, `EI03...`)
- `descricao`

Não há FK para `bncc_campos_experiencia`; o vínculo é por nome textual. Os dados existentes cobrem Creche (EI01/EI02) e Pré-escola (EI03).

**Implicação**: o filtro por campo precisa ser normalizado em memória; `LIKE` direto é frágil por acentos/caixa e não deve ser usado com entrada do usuário.

### F-03 — Matriz atual é orientada a disciplinas

`academico_matriz_disciplinas`:

- `disciplina_id UUID NOT NULL`
- cargas `carga_horaria_regular_minutos` / `carga_horaria_integral_minutos`
- flags de reprovação
- `tipo_disciplina` (`base_comum`/`parte_diversificada`)
- `UNIQUE(periodo_id, disciplina_id)`

Filhos: `academico_matriz_habilidades_bncc` e `academico_matriz_habilidades_manuais`, ambos com FK para `academico_matriz_disciplinas.id` e `ON DELETE CASCADE`.

**Implicação**: reutilizar a tabela e os filhos mantém o motor de objetivos, exclusão e replicação; é necessário relaxar a FK de disciplina e adicionar o vínculo com o catálogo.

### F-04 — O modal é único e controlado por estado local

`MatrizForm.tsx`:

- estado `discForm` (disciplina, tipo, flags, cargas);
- `openDiscModal` restaura itens para edição;
- `useEffect` carrega BNCC quando `discForm.disciplina_id` muda;
- `handleSaveDisciplina` cria/atualiza item e substitui habilidades;
- listagem por período usa `academico_disciplinas.nome`;
- replicação e exclusão são únicas para disciplinas.

**Implicação**: a ramificação por etapa deve ocorrer no mesmo componente/estado, evitando duplicar o modal. O estado precisa ganhar o vínculo com o catálogo e um modo derivado da etapa.

### F-05 — A busca BNCC atual não filtra etapa no Infantil

`getHabilidadesBNCCPorDisciplinaEtapa` (`matrizes.ts:806`):

- para `infantil`, consulta `bncc_objetivos` com `tipo_ensino='infantil'` e `LIKE '%disciplinaNome%'` em `campo_experiencia`;
- **não** filtra por `etapa`;
- não valida permissão/escopo;
- retorna formato plano (`unidade_tematica`, `objeto_conhecimento`).

**Implicação**: não reutilizar essa função para Campos de Experiência. Criar uma ação específica que filtre etapa e campo oficial e preserve o formato esperado por `bnccAgrupado`.

### F-06 — Etapas Infantis são códigos 1, 2 e 3

`src/data/censo/etapas-ensino.ts` e `TabEtapas.tsx`:

- 1 — Creche (0 a 3 anos)
- 2 — Pré-escola (4 e 5 anos)
- 3 — Infantil unificada (0 a 5 anos)
- 56 — Infantil + Fundamental multietapa é `fundamental_outros` e **não** entra no escopo

`academico_etapas_ensino` guarda `etapa_codigo`, `etapa_nome`, `etapa_tipo` e `school_id`.

**Implicação**: detectar Infantil por `etapa_tipo === 'infantil'` e códigos 1/2/3. Unificada consulta objetivos de ambas as etapas BNCC.

### F-07 — Permissões e auditoria já têm infraestrutura

- Recurso de matrizes: `gestao-academica.estrutura-academica.matrizes`.
- `validarPermissaoEstrita` (`perfis.ts:480`) exige perfil com permissão; superadmin passa; `pessoaId` vazio é tratado como setup.
- `registrarAuditoria` (`src/lib/auditoria.ts`) faz diff automático.
- `matrizes.ts` já registra criar/editar/excluir de matrizes, períodos, itens e habilidades.

**Implicação**: reutilizar o recurso e o helper de auditoria. A lacuna é o escopo da escola-alvo: `validarPermissaoEstrita` valida a permissão na escola do usuário, mas não compara com a escola do registro. O plano adiciona essa comparação.

### F-08 — A tela global de campos deve permanecer

`/bncc/campos-experiencia` é um CRUD global client-side. Alterá-la para ser por escola/ano quebraria Plano de Ensino, Indicadores e a própria consulta oficial.

**Implicação**: manter a tela global intacta; a configuração escolar vive no diálogo de Matrizes e em tabela própria.

## Decisions

### R-01 — Catálogo escolar/ano como tabela de junção

**Decision**: criar `academico_campos_experiencia_catalogo` com `school_id`, `ano_letivo_id`, `campo_experiencia_id`, `ativo`, timestamps e unique triplo.

**Rationale**:
- atende FR-006/FR-009 e o esclarecimento de que a configuração é por ano;
- evita duplicar nome/descrição e mantém uma única fonte oficial;
- permite ativar/inativar sem apagar o vínculo histórico;
- `ON DELETE RESTRICT` no campo oficial impede remoção de um campo em uso.

**Alternatives rejected**:
- Adicionar `school_id`/`ano_letivo_id` em `bncc_campos_experiencia`: transformaria o catálogo global em multi-tenant e quebraria consumidores existentes.
- Criar uma tabela com nomes próprios: violaria a premissa de usar apenas os campos oficiais da BNCC.

### R-02 — Item de matriz polimórfico com XOR

**Decision**: em `academico_matriz_disciplinas`, tornar `disciplina_id` nulo e adicionar `campo_experiencia_catalogo_id`, com check de exatamente um preenchido e unique parcial por período/campo.

**Rationale**:
- reutiliza as tabelas filhas de objetivos e habilidades manuais;
- mantém auditoria, replicação e consultas existentes;
- a constraint de banco impede estado inválido mesmo se a UI falhar;
- `UNIQUE(periodo_id, disciplina_id)` continua protegendo disciplinas; o unique parcial protege campos.

**Alternatives rejected**:
- Duas tabelas (`academico_matriz_disciplinas` e `academico_matriz_campos`): duplicaria toda a lógica de filhos, replicação e contagens, além de exigir união em todas as queries.
- Tabela genérica de “itens curriculares” com `tipo`/`referencia_id`: perderia FKs e permitiria referências inválidas.

### R-03 — Detecção Infantil centralizada

**Decision**: helper `ehEtapaInfantil` baseado em `etapa_tipo === 'infantil'` e códigos 1/2/3; `etapasBnccDaMatriz` mapeia 1→creche, 2→pré-escola, 3→ambas.

**Rationale**: uma única regra para UI e servidor; o código 56 permanece fora por decisão de escopo; fallback por nome cobre bases legadas.

**Alternatives rejected**: repetir `etapaTipoAtual === 'infantil'` em cada componente (divergência) e detectar apenas por substring de nome (ambíguo para “infantil e fundamental”).

### R-04 — Objetivos filtrados por campo oficial + etapa

**Decision**: nova action `getObjetivosAprendizagemInfantil(campoOficialId, etapaEnsinoId, schoolId, pessoaId?)` que resolve a etapa da matriz e filtra `bncc_objetivos` por `tipo_ensino='infantil'`, `etapa IN (...)`, e nome oficial normalizado.

**Rationale**: atende FR-028 e SC-005; evita o bug atual de listar objetivos de outra faixa; mantém o formato plano consumido pelo `bnccAgrupado`.

**Alternatives rejected**:
- Reutilizar `getHabilidadesBNCCPorDisciplinaEtapa`: não filtra etapa e usa LIKE frágil.
- Filtrar no cliente após carregar tudo: mais rede e risco de vazamento de objetivos de outra etapa.

### R-05 — Reutilizar habilidades existentes

**Decision**: objetivos BNCC continuam em `academico_matriz_habilidades_bncc`; habilidades manuais em `academico_matriz_habilidades_manuais`.

**Rationale**: zero migração de dados; mesmas regras de unicidade e cascade; replicação existente só precisa copiar o novo vínculo.

**Alternatives rejected**: tabela separada de objetivos de campo, que duplicaria unicidade e lógica de exibição.

### R-06 — Permissões existentes

**Decision**: usar `gestao-academica.estrutura-academica.matrizes` para catálogo e itens; sem recurso novo.

**Rationale**: o catálogo é parte da configuração curricular; a spec assume reutilização de permissões; evita migration de recursos e ajuste de perfis.

**Alternatives rejected**: recurso `matrizes.campos-experiencia` separado, que exigiria seed, concessão em todos os perfis e mais uma tela de permissões.

### R-07 — Replicação copia o vínculo polimórfico

**Decision**: `replicarDisciplinas` copia `disciplina_id` ou `campo_experiencia_catalogo_id` e os filhos; em Infantil copia apenas campos; disciplinas legadas não são replicadas.

**Rationale**: mantém a promessa de “replicar para os demais períodos” e o comportamento de substituição; evita que uma disciplina legada volte a aparecer em períodos de uma matriz Infantil.

**Alternatives rejected**: replicar apenas disciplinas e ignorar campos (quebraria US4) ou criar uma action separada (duplicaria validações).

### R-08 — Preservar semântica atual das cargas

**Decision**: usar as colunas `carga_horaria_*_minutos` exatamente como hoje; a UI continua exibindo “horas” e gravando o número digitado.

**Rationale**: converter para minutos reais exigiria migração de dados de disciplinas e mudaria relatórios/fechamento. A spec pede o mesmo comportamento de carga do modal de disciplinas; a dívida de nomenclatura fica documentada.

**Alternatives rejected**: conversão `horas × 60` agora, que causaria regressão em dados existentes e ampliaria o escopo.

## Open Questions

Nenhuma. As clarificações de 2026-10-26 resolveram catálogo por ano, filtro por etapa e replicação de campos. As decisões acima cobrem os casos restantes (legado, código 56, permissões e semântica de carga).

## References

- `specs/045-matriz-campos-experiencia/spec.md`
- `scripts/bncc-campos-experiencia.sql`
- `supabase-migrations/bncc_objetivos.sql`
- `supabase-migrations/bncc_adicionar_mais_dados.sql`
- `supabase-migrations/academico_matrizes_curriculares.sql`
- `src/lib/actions/matrizes.ts`
- `src/app/(app)/gestao-academica/estrutura-academica/MatrizForm.tsx`
- `src/app/(app)/gestao-academica/estrutura-academica/TabMatrizes.tsx`
- `src/lib/actions/perfis.ts`
- `src/lib/auditoria.ts`
- `src/data/censo/etapas-ensino.ts`
