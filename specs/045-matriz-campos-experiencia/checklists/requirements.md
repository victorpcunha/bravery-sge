# Requirements Quality Checklist: Campos de Experiência em Matrizes de Educação Infantil

**Purpose**: Validar completude, clareza, consistência e testabilidade da especificação antes do planejamento técnico.
**Created**: 2026-10-26
**Feature**: [spec.md](../spec.md)

## Completude da Especificação

- [x] CHK001 O problema, o valor para o usuário e o resultado esperado da funcionalidade estão descritos.
- [x] CHK002 As histórias de usuário cobrem catálogo, matriz de Infantil, modal, replicação, edição/exclusão e regressão das demais etapas.
- [x] CHK003 Todas as histórias possuem teste independente e critérios de aceite verificáveis.
- [x] CHK004 Os requisitos funcionais estão numerados e cobrem todos os comportamentos descritos nas histórias.
- [x] CHK005 As entidades-chave estão identificadas e relacionadas aos requisitos.
- [x] CHK006 Os critérios de sucesso são mensuráveis e verificáveis.
- [x] CHK007 As suposições e o escopo fora da entrega estão explícitos.
- [x] CHK008 Não há marcadores `[NEEDS CLARIFICATION]` ou decisões de negócio pendentes.

## Clareza e Consistência

- [x] CHK009 O termo "Educação Infantil" está delimitado como Creche e Pré-escola.
- [x] CHK010 "Campo de Experiência", "campo do catálogo" e "campo da matriz" são usados sem ambiguidade.
- [x] CHK011 Os rótulos "Adicionar Campo de Experiência" e "Adicionar Disciplina" estão diferenciados por etapa.
- [x] CHK012 As regras de carga horária Regular e Integral descrevem ativação independente, limpeza e bloqueio.
- [x] CHK013 A mensagem do bloco de objetivos sem campo selecionado está registrada literalmente.
- [x] CHK014 As regras de duplicidade distinguem catálogo e período da matriz.
- [x] CHK015 A troca de campo com limpeza dos objetivos anteriores está descrita nos requisitos e critérios de aceite.
- [x] CHK016 A especificação não prescreve tabelas, colunas, endpoints, componentes ou outras decisões de implementação.

## Regras de Negócio e Casos de Borda

- [x] CHK017 O catálogo é isolado por escola e por ano letivo, sem alteração cruzada entre anos.
- [x] CHK018 Apenas campos ativos da escola e do ano letivo da matriz são oferecidos.
- [x] CHK019 A ausência de campos ativos impede a inclusão com mensagem explicativa.
- [x] CHK020 A ausência de Regular/Integral configurados impede o salvamento com mensagem explicativa.
- [x] CHK021 A exclusão de campo em uso é bloqueada e orientada para inativação.
- [x] CHK022 Campos inativados após uso permanecem visíveis em vínculos existentes, mas não são oferecidos para novos.
- [x] CHK023 Objetivos são filtrados exclusivamente pelo campo selecionado e pela etapa da matriz.
- [x] CHK024 A ausência de objetivos mantém as Outras Habilidades disponíveis e exibe estado vazio.
- [x] CHK025 A replicação copia campos, cargas, objetivos da BNCC e outras habilidades.
- [x] CHK026 A replicação substitui o conteúdo dos períodos de destino e não altera o catálogo.
- [x] CHK027 O mesmo campo pode existir em períodos diferentes, mas não duas vezes no mesmo período.
- [x] CHK028 Matrizes de Infantil legadas com disciplinas não aceitam novas disciplinas e permanecem tratadas como legado.

## Segurança, Permissões e Auditoria

- [x] CHK029 O acesso ao catálogo e à matriz exige autorização validada na operação.
- [x] CHK030 O sistema impede acesso a campos de outra escola ou de outro ano letivo.
- [x] CHK031 O contexto do superadministrador usa a escola da matriz, não a escola do filtro.
- [x] CHK032 Inclusão, edição e exclusão de campo na matriz são auditadas.
- [x] CHK033 Alterações no catálogo são auditadas com usuário, escola, ano letivo e operação.
- [x] CHK034 As validações ocorrem na gravação, independentemente da validação da interface.

## Escopo e Regressão

- [x] CHK035 Matrizes de etapas não Infantis mantêm integralmente o fluxo de disciplinas.
- [x] CHK036 O catálogo de Campos de Experiência não afeta matrizes de outras etapas.
- [x] CHK037 Diário de Classe, Indicadores, Plano de Ensino, Relatórios e documentos oficiais estão declarados fora do escopo.
- [x] CHK038 Censo Escolar e documentos oficiais não são alterados por esta entrega.
- [x] CHK039 A criação de campos fora da BNCC está declarada fora do escopo.

## Experiência e Acessibilidade

- [x] CHK040 A seção "Product Experience Principles Applied" referencia apenas princípios existentes no documento de Product Experience.
- [x] CHK041 O bloco de objetivos usa divulgação progressiva e comunica o motivo do bloqueio.
- [x] CHK042 O carregamento dos objetivos e o feedback de salvamento estão previstos.
- [x] CHK043 A interface não depende exclusivamente de cor para comunicar situações.
- [x] CHK044 O modal e a lista permanecem utilizáveis em telas menores.
- [x] CHK045 Mensagens de erro orientam a correção e usam linguagem simples.

## Notes

- Validação concluída em 2026-10-26: todos os itens atendidos.
- As três decisões de esclarecimento registradas na spec (catálogo por escola/ano, filtro por etapa, replicação de campos) foram incorporadas aos requisitos.
- Nenhuma pendência bloqueante para `/speckit.plan`.
