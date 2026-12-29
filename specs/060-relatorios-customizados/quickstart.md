# Quickstart — Validação de Relatórios Customizados

**Feature**: `060-relatorios-customizados` | **Data**: 2026-12-28

## Pré-requisitos

1. Aplicar `supabase-migrations/relatorios_customizados.sql` no SQL Editor do Supabase (cria `relatorios_preferencias`, views `relatorios_vw_*`, índices, grants e RLS).
2. Verificar que as views existem e que `anon`/`authenticated` não conseguem lê-las:
   - `select count(*) from relatorios_vw_matriculas;` via service role/SQL Editor deve funcionar;
   - chamada REST com a chave pública (anon) para `/rest/v1/relatorios_vw_matriculas` deve retornar 401/403.
3. Escola de teste com: ao menos 2 anos letivos, turmas em anos diferentes, alunos matriculados (idealmente com situações variadas e algum campo vazio, ex.: e-mail), responsáveis, profissionais com vínculo, ocorrências, entregas de uniformes e mensalidades (se houver Faturamento).
4. Perfis de teste:
   - **P1**: perfil com `relatorios` visualizar/criar/editar/excluir e acesso aos módulos acadêmicos;
   - **P2**: perfil com `relatorios` somente visualizar (sem criar/editar/excluir);
   - **P3**: perfil sem permissão financeira (`faturamento.*`) com `relatorios` completo;
   - **P4**: superadmin;
   - **P5** (se possível): usuário de outra escola.
5. Comandos de verificação estática:

```bash
npx tsc --noEmit
npx eslint src/lib/relatorios src/lib/actions/relatorios.ts src/components/documentos/relatorios src/components/documentos/relatorios-tab.tsx
npx next build
```

6. Smoke de helpers puros (quando criados): validação de config/filtros, matriz operador×tipo, formatação (data/CPF/moeda/Sim-Não), contagem por grupo, descrição de filtros para PDF. Executar com `node`/`tsx` ou script temporário; registrar resultado no relatório da feature.

## Cenários

### A. Estrutura da aba e remoção dos relatórios fixos

1. Login como P1 em uma escola; abrir Documentos › Relatórios.
2. **Esperado**: cards na ordem Preferências de Relatórios → Tipo de Relatório → Filtros → Colunas e Ordenação (com Ordem das Colunas) → Ordenação e Agrupamento → Pré-visualização; rodapé fixo com Exportar PDF, Salvar Preferência e Cancelar.
3. **Esperado**: não existem mais os cards/botões "Relatório de Matrículas" nem "Relatório de Desempenho"; nenhuma referência a Excel.
4. Buscar no código por `RelatorioMatriculas|RelatorioDesempenho|relatorio-matriculas|relatorio-desempenho`: **0 referências** restantes.

### B. Entidade e descrição leiga

1. Abrir o Select de Entidade.
2. **Esperado (P1)**: 7 entidades — Alunos Matriculados, Turmas, Profissionais, Responsáveis, Ocorrências, Entregas de Uniformes, Mensalidades; seleção única.
3. Selecionar "Alunos Matriculados": descrição em linguagem simples + exemplos; grupos de campos Aluno, Matrícula, Turma, Ano Letivo, Etapa, Escola disponíveis em Colunas.
4. Trocar para "Turmas" e depois para outra entidade: **esperado** que filtros, colunas, ordenação, agrupamento e pré-visualização anteriores sejam limpos.

### C. Filtros dinâmicos

1. Entidade Alunos Matriculados → Adicionar filtro → campo Ano Letivo → operador Igual a → valor 2026 (ano em que há turmas).
2. **Esperado**: pré-visualização restringe ao ano; total atualizado.
3. Adicionar filtro Turma e abrir suas opções: **esperado** apenas turmas de 2026.
4. Trocar o filtro de Ano Letivo para "Diferente de" 2025: **esperado** Turma lista turmas de anos diferentes de 2025 e o valor anterior de Turma é limpo se não existir nesse recorte (com aviso discreto).
5. Com filtro de Turma ativo, adicionar filtro Aluno: **esperado** apenas alunos daquela turma (respeitando o ano filtrado).
6. Sem filtro de Turma, abrir Aluno: lista de alunos da escola no recorte, com busca textual funcionando.
7. Remover o filtro de Ano Letivo: **esperado** opções de Turma/Aluno são recarregadas sem o recorte.
8. Aplicar dois filtros válidos e um filtro incompleto (só campo, sem valor): **esperado** os dois válidos são aplicados (AND) e o incompleto é sinalizado e ignorado.

### D. Operadores de filtro

1. Campo texto (Aluno › Nome) com "Contém" + trecho do nome: retorna apenas nomes que contêm o trecho (independente de caixa; caracteres `%`/`_` tratados como literais).
2. Campo data (Matrícula › Data da Matrícula) com "Entre" datas A e B: retorna registros com data entre A e B inclusive; A > B exibe erro inline e não aplica.
3. Campo numérico (Mensalidade › Valor) com "Maior ou igual a" e "Entre" (valores): resultado coerente; valor não numérico exibe erro e não aplica.
4. Campo `Matrícula › Situação` com "Dentro de" e seleção múltipla (Em andamento + Transferido): retorna registros com qualquer uma das situações.
5. Campo com nulos (Aluno › E-mail) com "Está vazio" e "Não está vazio": listas coerentes; controle de valor não é exigido.
6. "Diferente de" em campo com valores nulos: registros nulos não aparecem (devem ser obtidos com "Está vazio").

### E. Colunas, ordem, ordenação e agrupamento

1. Em Alunos Matriculados, marcar Nome do Aluno, Turma, Situação da Matrícula, CPF e Data da Matrícula.
2. **Esperado**: campos agrupados por entidade relacionada; "Ordem das Colunas" lista os 5 na ordem de seleção; setas ↑/↓ reordenam sem desmarcar; remover item retira só ele.
3. Reordenar para Turma → Nome do Aluno → CPF → Situação → Data.
4. "Ordenar por": somente as 5 colunas; escolher Nome do Aluno + Crescente.
5. "Agrupar por": "Nenhum" + as 5 colunas; escolher Turma.
6. **Esperado na pré-visualização**: blocos por Turma com cabeçalho e contagem, linhas ordenadas por Nome dentro de cada grupo; colunas na ordem manual; data dd/mm/aaaa; CPF formatado; situação com rótulo legível.
7. Remover a coluna Turma: **esperado** agrupamento volta a "Nenhum" e preview atualiza; remover a coluna ordenada faz a ordenação voltar ao padrão.
8. Sem colunas selecionadas: pré-visualização mostra orientação "Selecione ao menos uma coluna"; Exportar PDF desabilitado.

### F. Pré-visualização em tempo real e paginação

1. Alterar filtro/coluna/ordem/agrupamento e observar a pré-visualização: **esperado** atualização automática em até ~2 s, sem botão "Gerar", carregamento apenas no card de pré-visualização.
2. Fazer alterações rápidas em sequência: **esperado** apenas o resultado da última configuração permanece (sem flicker de resposta antiga).
3. Recorte com mais de 20 registros: paginação de 20/página, contador total correto; mudar qualquer filtro volta para a página 1.
4. Filtro sem correspondência: mensagem de "nenhum registro" (distinta do estado sem preferências/entidade); exportar PDF ainda gera o documento com a mensagem de nenhum resultado.
5. Erro simulado de rede/consulta: alerta no card com "Tentar novamente", seleção preservada.

### G. Exportação em PDF

1. Com relatório válido (ex.: Alunos Matriculados, filtros, 5 colunas, agrupamento por Turma), clicar **Exportar PDF**.
2. **Esperado**: nova guia do navegador abre (com "Gerando relatório…" e depois o PDF); nenhum download automático é disparado.
3. **Esperado no PDF**: timbre da escola (logo/nome/cabeçalho), título "Relatório — Alunos Matriculados", data de emissão, filtros por extenso na ordem aplicada, cabeçalho da tabela na ordem das colunas, linhas formatadas, blocos por Turma com contagem, rodapé com endereço/contato/rodapé da escola e "Página X de Y".
4. Testar com 6 colunas (retrato) e 7+ colunas (paisagem); com 13+ colunas deve aparecer aviso na tela antes de exportar, sem bloquear.
5. Gerar com um conjunto > 10.000 linhas (ou simular via helper): PDF exibe as primeiras 10.000 + aviso de corte informando o total; a tela também informa o corte.
6. Bloquear pop-ups no navegador e clicar Exportar PDF: **esperado** mensagem orientando permitir pop-ups e tentar novamente; configuração intacta.
7. PDF de outra entidade (Turmas, Profissionais, Responsáveis, Ocorrências, Entregas de Uniformes, Mensalidades): colunas/filtros correspondentes e timbre corretos.

### H. Preferências — estado vazio e salvar

1. Em escola sem preferências, abrir Relatórios: card de Preferências informa que não há preferências salvas e orienta selecionar campos e salvar como preferência.
2. Montar relatório (entidade + filtros + colunas + ordem + ordenação + agrupamento) e clicar "Salvar Preferência".
3. **Esperado**: modal com campo Nome obrigatório e botões "Salvar Preferência"/"Cancelar"; confirmar com nome vazio → erro inline; confirmar com nome existente na mesma escola (variação de maiúsculas/espaços) → erro de duplicidade.
4. Salvar como "Matrículas por turma" (P1): **esperado** toast de sucesso, preferência aparece no card com nome, entidade, autor e última atualização.
5. Login como P2 (outro usuário da mesma escola com visualizar Relatórios): **esperado** a preferência criada por P1 aparece no card; botões Salvar/Editar/Excluir não são oferecidos (sem permissões).
6. Login como P5 (outra escola): **esperado** a preferência não aparece.

### I. Preferências — usar, ajustar sem alterar, salvar como nova

1. Com "Matrículas por turma" salva, clicar **Usar**: **esperado** entidade, filtros, colunas/ordem, ordenação e agrupamento carregados; pré-visualização atualizada.
2. Alterar o filtro de Ano Letivo (ex.: para o ano seguinte) e gerar/exportar: PDF reflete o ajuste.
3. Clicar "Salvar Preferência" e salvar como "Matrículas 2027": **esperado** nova preferência criada; "Matrículas por turma" permanece exatamente como estava (conferir reabrindo com Usar).
4. Se a preferência tinha filtro cuja opção não existe mais (ex.: turma removida), ao usar: **esperado** carregar sem erro, filtro inválido limpo e aviso para revisão.

### J. Preferências — editar, renomear e excluir

1. Com permissão de editar (P1), clicar **Editar** em uma preferência: **esperado** modo de edição; rodapé mostra "Atualizar preferência"; nome editável.
2. Alterar um filtro/coluna, alterar o nome e confirmar "Atualizar preferência": **esperado** preferência atualizada (nome e config), toast de sucesso, card reflete a mudança; `atualizado_por` passa a ser o autor.
3. Entrar em Editar, alterar algo e clicar Cancelar → confirmar Cancelar: **esperado** alterações descartadas, preferência original intacta.
4. Clicar **Excluir**: `ConfirmDialog` com nome; confirmar → preferência removida do card; dados do sistema intactos. Se era a preferência carregada, o builder volta ao estado inicial.
5. Como P2 (sem editar/excluir): ações não aparecem; tentativa direta das actions de atualizar/excluir é recusada no servidor.

### K. Cancelar o relatório

1. Montar um relatório novo; clicar Cancelar: modal com **Voltar** e **Cancelar**, mensagem explícita de que cancelar limpa os campos.
2. Clicar Voltar: só o modal fecha; campos e preview permanecem.
3. Clicar Cancelar e confirmar Cancelar: todos os campos e a pré-visualização são limpos (estado inicial).
4. Carregar preferência com **Usar**, alterar algo e clicar Cancelar → modal deve dizer explicitamente que a preferência salva **não** será excluída nem alterada; confirmar Cancelar: campos limpos, e a preferência continua no card, idêntica.
5. Em **Editar**, clicar Cancelar → modal informa que alterações não salvas serão descartadas e a preferência permanece como estava; confirmar: preferência original intacta.

### L. Permissões, escola e auditoria

1. P3 (sem permissão financeira) abre Relatórios: entidade Mensalidades não aparece; chamada direta (`getCatalogoRelatorios`/`previsualizarRelatorio` com `entidade: 'mensalidades'`) é recusada no servidor.
2. P5 (outra escola) não consegue listar/alterar/excluir preferência da escola de teste (chamada direta com `schoolId` alheio → negado). P1 não recebe dados de outra escola em nenhuma consulta.
3. Superadmin (P4): sem unidade selecionada vê o estado "Selecione uma unidade escolar"; ao selecionar escola X, catálogo/preferências/relatórios são apenas de X; trocar para Y recarrega tudo e limpa o builder.
4. Usuário sem `relatorios` visualizar não acessa a aba (comportamento existente preservado).
5. Auditoria (Superadmin): criar/editar/excluir preferência gera registros no módulo `Documentos — Relatórios`, com autor, escola, data e diffs; nenhuma auditoria em leitura/exportação.
6. Verificar que nenhuma resposta de action/rota contém campos de saúde ou dados pedagógicos calculados (entidades fora do escopo).

### M. Responsividade e acessibilidade (360 px e 1366 px)

1. Em 360 px: cards empilham; rodapé fixo com botões alcançáveis (área de toque ≥ 40 px); selects/filtros utilizáveis; pré-visualização com rolagem horizontal interna na tabela, sem overflow da página.
2. Navegação por teclado: todos os controles focáveis; setas de reordenação com `aria-label`; modais prendem foco; mensagens de erro acessíveis.
3. Light/dark mode: apenas tokens oficiais (nenhum hex em TSX novo).

## Critério de saída

- Todos os cenários A–M executados e registrados (passou / falhou + evidência).
- `npx tsc --noEmit` limpo, `npx next build` verde, eslint sem novos achados nos arquivos novos/alterados.
- Migration aplicada no ambiente de teste; pendência de aplicação em produção registrada.
