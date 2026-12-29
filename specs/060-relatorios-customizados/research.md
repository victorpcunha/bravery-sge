# Research — Relatórios Customizados em Documentos

**Feature**: `060-relatorios-customizados` | **Data**: 2026-12-28

## 1. Modelo de execução das consultas

- **Decisão**: uma view SQL por entidade (`relatorios_vw_*`) com todos os joins/rótulos resolvidos, consultada via PostgREST (Supabase admin/service role) a partir de Server Actions. Filtros, ordenação, contagem e paginação são aplicados no banco; o servidor valida campo/operador contra o allowlist do catálogo antes de montar a consulta.
- **Racional**: o Supabase JS já oferece filtros nativos (`eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `in`, `is`, `ilike`, `range`, `order`, `count`), com paginação e contagem sem carregar tudo; evita SQL dinâmico e RPCs com strings montadas a partir de entrada do usuário; adicionar entidade = adicionar view + metadados no catálogo. As views garantem uma linha por registro sem fan-out (agregações multi-valor são feitas por subquery escalar).
- **Alternativas**:
  - *RPC genérica com SQL dinâmico*: mais flexível, porém exigiria montar/validar SQL no banco e replicar o allowlist; risco de injeção e manutenção maior.
  - *Buscar todos os dados e filtrar no cliente*: simples, mas inseguro (dados de mais linhas trafegam) e inviável para milhares de registros.
- **Segurança das views**: `REVOKE ALL` de `anon`/`authenticated` e `GRANT SELECT` apenas para `service_role`; `security_invoker = true` como defesa adicional. Assim, mesmo que alguém use a chave pública no PostgREST, as views não ficam expostas.

## 2. Catálogo de entidades e campos

- **Decisão**: catálogo único no servidor (`src/lib/relatorios/catalogo.ts`) descrevendo entidades, grupos, campos (id estável, rótulo, tipo, formatação, coluna de exibição/filtro, operadores permitidos, fonte de opções, dependências, permissões exigidas) e descrições leigas. A UI recebe apenas o **catálogo público** (sem nomes de colunas SQL) via Server Action; tipos compartilhados ficam em módulos neutros.
- **Racional**: fonte única mantém filtros, colunas, opções e validações consistentes; IDs estáveis evitam quebrar preferências quando um rótulo muda; o servidor nunca aceita campo/operador/coluna fora do catálogo.
- **Formatação**: reutilizar helpers de `src/lib/documentos-pdf.ts` (`formatarData`, `formatarCpf`, `nomeTitulo`, `parseDataLocal`), `nomesTurnos`/`listaDias` de `matriculas-regras.ts`, mapas de rótulo existentes (situação de matrícula, regime/situação de vínculo, tipo de ocorrência, situação de mensalidade) e Intl pt-BR para moeda/números. Formatadores neutros em `src/lib/relatorios/formato.ts`.

## 3. Representação dos filtros e operadores

- **Decisão**: filtro normalizado `{ campo, operador, valor?, valorAte? }`:
  - `dentro`: `valor` é lista de strings (valores brutos);
  - `entre`: `valor` e `valorAte` preenchidos (datas ISO `YYYY-MM-DD` ou números em string decimal);
  - `esta_vazio` / `nao_esta_vazio`: sem valor;
  - demais: `valor` escalar em string (referências = UUID; enum = valor bruto; booleano = `'true'|'false'`; número = string numérica; data = ISO).
  - Mapeamento PostgREST: `igual→eq`, `diferente→neq`, `maior→gt`, `maior_ou_igual→gte`, `menor→lt`, `menor_ou_igual→lte`, `entre→gte+lte`, `dentro→in`, `esta_vazio→is null`, `nao_esta_vazio→not.is.null`, `contem→ilike %valor%`.
  - Todos os filtros ativos são encadeados com `AND`; filtros incompletos são descartados da consulta e sinalizados na UI.
  - Valores são validados por tipo no servidor (UUID, data real, número finito, booleano, opção do enum). `contem` escapa `%`, `_` e `\` para busca literal.
- **Racional**: estrutura única para estado, persistência e validação; fácil de serializar em JSONB.
- **Alternativas**: operadores como expressões SQL livres (rejeitado); "diferente" incluindo nulos via `OR is null` (rejeitado — usar os operadores de vazio para isso e manter semântica previsível).

## 4. Filtros dinâmicos (opções dependentes)

- **Decisão**: cada campo com opções declara uma `fonteOpcoes` (enum estático ou fonte dinâmica: anos letivos, turmas, alunos, etapas, funções, responsáveis, profissionais) e `dependeDe` (ids de campos). A Server Action `getOpcoesFiltroRelatorio` recebe entidade + campo + filtros ativos, valida tudo contra o catálogo e resolve a lista já filtrada pela escola e pelas condições aplicadas. No cliente, ao mudar um filtro, valores dos campos dependentes que dependem dele são limpos imediatamente e as opções são recarregadas (com debounce e guarda de corrida por campo).
- **Dependências do pacote**:
  - `turma` depende de `ano_letivo` (turmas do ano) e, em entidades com aluno, também do aluno se aplicável;
  - `aluno` depende de `turma` e `ano_letivo` (alunos matriculados no recorte);
  - `etapa` depende de `ano_letivo`;
  - `funcao`, `responsavel`, `profissional`, `turma` (em Responsáveis/Uniformes/Mensalidades) resolvem a partir de fontes próprias, aplicando filtros de ano/turma/aluno quando existirem na entidade.
  - A consulta de opções usa os mesmos predicados dos filtros (mesma validação/operadores), garantindo coerência entre opções e resultado.
- **Racional**: atende ao caso "Ano Letivo 2026 → Turmas de 2026" sem embutir regras no cliente; qualquer entidade futura herda o mecanismo.
- **Alternativas**: filtrar opções no cliente a partir de lista completa (simples, mas exige carregar todos os alunos/turmas e não cobre combinações complexas).

## 5. Contagem total e contagem por grupo

- **Decisão**: total de registros via `count: 'exact'` com `head: true` na view filtrada. Contagem por grupo (quando há agrupamento) via consulta de projeção contendo apenas a coluna de grupo, paginada em blocos de 1.000 (limite PostgREST) até o teto de 10.000 linhas, agregada no servidor e devolvida junto da pré-visualização; no PDF, as contagens são calculadas sobre as linhas completas já carregadas (até o teto).
- **Racional**: evita RPC de agregação (não habilitada por padrão no PostgREST do Supabase) e mantém o allowlist apenas em TS; na maioria das escolas o recorte tem poucas centenas/milhares de linhas.
- **Alternativas**: carregar todas as linhas para contar (desperdício); omitir contagem (viola FR-028/FR-034).

## 6. Pré-visualização e exportação em blocos

- **Decisão**: pré-visualização com debounce de 400 ms, paginação de 20 linhas, reset de página ao mudar a configuração, guarda de corrida por número de sequência (só a última resposta é aplicada) e carregamento somente no card de pré-visualização. Exportação busca blocos de 1.000 linhas via action paginada até o teto de 10.000; se o total exceder, corta no teto e informa corte no PDF e na tela.
- **Racional**: alinhado ao padrão de listagens do projeto (spec 050) e evita payloads grandes em uma única resposta.
- **Alternativas**: retornar tudo em uma chamada (arriscado para memória/tamanho); renderizar PDF no servidor (exigiria rota/streaming, fora do padrão de Server Actions e do motor react-pdf já usado no cliente).

## 7. Geração de PDF em nova guia

- **Decisão**: gerar no cliente com `@react-pdf/renderer` (`pdf(<RelatorioCustomizadoPdf/>).toBlob()`), abrindo a aba **sincronamente no clique** (`window.open('', '_blank')`, `opener = null`) com mensagem provisória; após gerar, navegar a aba para o `blob:` URL e revogar a URL após some time/toque. Se a aba for bloqueada, exibir mensagem orientando permitir pop-ups. Layout com timbre da escola (reuso de `IdentidadeEscola` de `montarEscola` e do padrão de cabeçalho/rodapé fixos dos PDFs atuais), título, data de emissão, lista legível de filtros, cabeçalho fixo da tabela, linhas zebradas, blocos de grupo com contagem, paginação no rodapé, orientação retrato até 6 colunas e paisagem acima disso.
- **Racional**: atende ao comportamento pedido (abrir o PDF em nova guia, sem download automático) sem nova rota e reutilizando o pipeline já instalado; abrir a aba antes do trabalho assíncrono evita bloqueador de pop-up.
- **Alternativas**: download via `<a download>` (não atende ao pedido); rota de PDF no servidor (novo padrão e mais carga no servidor).
- **Largura/colunas**: larguras proporcionais ao tipo do campo e ao rótulo, com quebra de texto; a partir de 13 colunas a UI avisa que o PDF ficará denso, sem bloquear.

## 8. Preferências por escola e permissões

- **Decisão**: tabela `relatorios_preferencias` (escopo `school_id`, nome único por escola via índice `lower(btrim(nome))`), com `filtros`, `colunas` (ordem), `ordenacao` e `agrupamento` em JSONB/colunas. Ações distintas: listar (visualizar), criar (criar), atualizar/renomear (editar), excluir (excluir) no recurso `relatorios`, com `validarPermissoesComEscola`, `validarEscolaDaPessoa` e auditoria. Modos da UI: **Usar** (cópia de trabalho) e **Editar** (atualiza a preferência existente); no modo Usar, "Salvar Preferência" sempre cria nova. Excluir/cancelar seguem `ConfirmDialog`.
- **Racional**: preferência compartilhada da escola; permissões granulares já existentes no recurso Relatórios; auditoria pelo framework (`registrarAuditoria`, módulo `Documentos — Relatórios`).
- **Alternativas**: preferências por usuário (não atende ao pedido); nova tabela de permissões (desnecessária).

## 9. Permissões de dados sensíveis e multi-tenant

- **Decisão**: toda action valida sessão + `relatorios` (visualizar/ação correspondente) + escola (`validarEscolaDaPessoa` / `validarPermissoesComEscola`), e força `school_id = schoolId` em toda consulta. O catálogo público só inclui entidades cujos `recursosExigidos` o ator satisfaz — Mensalidades exige `faturamento.visao-geral` ou `faturamento.cobrancas` (visualizar), obtido via `obterPermissoesAtor`. O servidor revalida a entidade em toda execução; campos de saúde e pedagógicos calculados não existem no catálogo.
- **Racional**: atende à Constituição (Security First, Multi-Tenant) e evita vazamento via manipulação de payload.
- **Alternativas**: filtrar só no cliente (inaceitável).

## 10. Remoção dos relatórios fixos

- **Decisão**: remover `relatorio-matriculas.tsx`, `relatorio-matriculas-pdf.tsx`, `relatorio-desempenho.tsx`, `relatorio-desempenho-pdf.tsx`, `src/lib/actions/relatorio-matriculas.ts` e `src/lib/actions/relatorio-desempenho.ts`; reescrever `relatorios-tab.tsx` para o builder; manter `relatorios` e a flag `podeRelatorios` na página/tabs. Conferido por busca: esses arquivos só são referenciados entre si e por `relatorios-tab.tsx`.
- **Racional**: evita código morto e remove a exportação Excel antiga (fora do escopo).

## 11. Riscos e mitigação

| Risco | Mitigação |
|---|---|
| Views pesadas em escolas com muitos anos/dados | Índices por `school_id`/ano/turma; filtros no banco; paginação; teto de exportação |
| PDF com muitas colunas ficar ilegível | Aviso acima de 12 colunas; paisagem acima de 6; fonte/padding adaptativos; quebra de texto |
| Valores de filtro órfãos ao carregar preferência | Revalidar opções ao carregar; limpar inválidos e exibir aviso para revisão |
| Bloqueio de pop-up | Abrir aba no clique; mensagem de orientação quando bloqueada |
| Acesso indevido às views via API pública | `REVOKE` de `anon`/`authenticated` + grants apenas para `service_role` |
| Dados de outra escola | `school_id` sempre imposto no servidor e validado nas preferências |
