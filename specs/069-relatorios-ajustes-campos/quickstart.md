# Quickstart — Ajustes de Campos, Colunas e Agrupamento nos Relatórios Customizados

**Feature**: `069-relatorios-ajustes-campos`  
**Spec**: [spec.md](./spec.md) · **Plan**: [plan.md](./plan.md) · **Data model**: [data-model.md](./data-model.md) · **Contracts**: [contracts/](./contracts/)

## Pré-requisitos

1. Aplicar a migration via **SQL Editor** do Supabase:
   `supabase-migrations/patch_relatorios_ajustes.sql`
   - Deve ser idempotente (pode reaplicar sem erro).
2. Ambiente local:
   ```bash
   npm install
   npx next dev -p 3001
   ```
3. Escola de teste com:
   - ano letivo ativo, pelo menos 2 turmas: uma **fechada** (`turmas.fechada = true`) e outra **não fechada**;
   - uma turma com turno(s) salvos como objeto (`{ turno: "Manhã", ... }`) e, se possível, registro legado em texto;
   - turma(s) com dias de funcionamento preenchidos (inclusive registro legado em formato curto, se houver);
   - etapa com subetapas cadastradas e aluno matriculado com `subetapa_id` preenchido; turma com `multietapa_subetapas_ids` preenchido;
   - aluno com WhatsApp e telefone secundário; profissional com WhatsApp e telefone secundário; responsável com celular/fixo/WhatsApp;
   - ocorrências cadastradas como Positiva e Negativa;
   - pelo menos uma preferência de relatório salva antes da mudança (para o cenário 11), se possível com campos antigos (`Matrícula Ativa`, `Turma Ativa`, `Telefone Celular`, etc.);
   - turma com `turmas.ativo = false` (legado) para validar o cenário 12 (pode ser ajustado manualmente no SQL Editor apenas na escola de teste).
4. Usuário com acesso a **Documentos → Relatórios** (recurso `relatorios`).

## Comandos de verificação automática

```bash
npx tsc --noEmit
npx eslint src/lib/relatorios/catalogo.ts src/lib/relatorios/formato.ts src/lib/relatorios/tipos.ts src/lib/relatorios/validacao.ts src/lib/relatorios/consulta-server.ts src/lib/relatorios/compatibilidade.ts src/lib/actions/relatorios.ts src/components/documentos/relatorios src/app/\(app\)/gestao-turmas/turmas/page.tsx src/lib/actions/turmas.ts src/lib/actions/dashboard.ts src/lib/actions/censo-regras.ts src/lib/actions/rematriculas.ts
npx next build
```

Smoke Node (sem banco) — executar com `node --experimental-strip-types` ou via `tsx`/transpilação disponível no ambiente, cobrindo:
- `formatarValorCampo` para `turnos` (array de objetos e array de strings) e `dias_funcionamento` (rótulos, chaves e vazio);
- `validarConfigRelatorio` aceitando `agrupamento` fora de `colunas` e rejeitando campo não agrupável;
- `sanitizarConfigRelatorio` com preferências legadas (aliases + descarte + deduplicação + `exibirColunaAgrupamento` default `false`).

**Resultado esperado**: `tsc` e `next build` sem erros; eslint sem novos achados (baseline pré-existente permitido); smoke sem falhas.

---

## Cenários de validação manual

### 1. Migration aplicada

- **Ação**: conferir no SQL Editor que `relatorios_preferencias.exibir_coluna_agrupamento` existe e que as 4 views possuem as novas colunas (`aluno_telefone_secundario`, `turma_situacao`, `subetapa_id`, `subetapa_nome`, `subetapas_nomes`, `pessoa_telefone_secundario`).
- **Esperado**: colunas presentes; reaplicar a migration não gera erro; preferências existentes continuam listadas com `exibir_coluna_agrupamento = false`.

### 2. Alunos Matriculados — campos e situação da turma

- **Ação**: selecionar entidade **Alunos Matriculados** e abrir "Colunas e Ordenação".
- **Esperado**:
  - Grupo **Aluno**: existe "WhatsApp" (preenchido com `whatsapp`) e "Telefone Secundário" (preenchido com `telefone_secundario`); **não** existe "Telefone Celular".
  - Grupo **Matrícula**: **não** existe "Matrícula Ativa"; existe "Situação da Matrícula".
  - Grupo **Turma**: **não** existe "Turma Ativa"; existe **"Situação da Turma"** com filtro oferecendo somente **Ativa** e **Fechada**.
  - Grupo **Etapa**: existe **"Subetapa"**.
- **Ação**: filtrar "Situação da Turma" = Fechada e depois Ativa; selecionar Subetapa, Turma, Aluno, Telefone Secundário; conferir pré-visualização e PDF.
- **Esperado**: linhas das turmas fechadas exibem "Fechada" e das não fechadas "Ativa"; Subetapa mostra o nome correto (ou `—` quando vazio); telefone secundário preenchido; filtro "Ativa" não retorna turmas fechadas.

### 3. Subetapa com cascata

- **Ação** (Matrículas ou Responsáveis): adicionar filtro de **Etapa** (ou **Ano Letivo**) e abrir o filtro **Subetapa**.
- **Esperado**: são oferecidas apenas subetapas da(s) etapa(s) compatíveis com os filtros aplicados; ao trocar a Etapa para outra incompatível, o valor anterior de Subetapa é limpo com o comportamento/aviso existente de filtros dependentes.
- **Ação**: entidade **Responsáveis** → conferir grupo Etapa com "Subetapa" preenchida pela matrícula de referência; conferir que WhatsApp, Telefone Celular e Telefone Fixo do responsável continuam disponíveis.

### 4. Turmas — campos e Subetapas

- **Ação**: selecionar entidade **Turmas**.
- **Esperado**:
  - Existe **um único** campo "Situação da Turma" (Ativa/Fechada); **não** existem "Turma Ativa" nem "Turma Fechada".
  - Existe "Subetapas" no grupo Etapa, com os nomes das subetapas vinculadas à turma (ou `—` quando não houver).
  - Coluna "Turnos" exibe nomes legíveis (ex.: "Manhã, Tarde" ou "Manhã"), **nunca** `[object Object]`, tanto para turnos em objeto quanto para registro legado em texto.
  - Coluna "Dias de Funcionamento" exibe nomes canônicos (ex.: "Segunda-feira, Terça-feira"), sem chaves/códigos crus; vazio exibe `—`.

### 5. Profissionais

- **Ação**: selecionar entidade **Profissionais** e abrir grupo Pessoa.
- **Esperado**: existem "WhatsApp" e "Telefone Secundário" (com valores do cadastro do profissional); **não** existem "Telefone Celular" nem "Telefone Fixo".

### 6. Ocorrências

- **Ação**: selecionar entidade **Ocorrências** e abrir filtro e coluna "Tipo de Ocorrência".
- **Esperado**: opções e valores exibidos são exclusivamente **Positiva** e **Negativa**; "Disciplinar" e "Pedagógica" não aparecem em nenhum lugar.

### 7. Entregas de Uniformes e Mensalidades (regressão)

- **Ação**: selecionar cada entidade e conferir catálogo/pré-visualização/PDF básicos.
- **Esperado**: campos existentes funcionam como antes, sem campos "ativo" redundantes; entidade Mensalidades continua condicionada à permissão de faturamento.

### 8. Agrupamento sem coluna duplicada no detalhe

- **Ação** (Alunos Matriculados): marcar apenas as colunas **Aluno** e **Data de Nascimento**; em "Ordenação e Agrupamento", escolher "Agrupar por: **Turma**" (Turma **não** está marcada como coluna).
- **Esperado**:
  - Agrupamento aceito sem erro.
  - Pré-visualização: cabeçalhos de grupo por turma com contagem correta; linhas exibem apenas Aluno e Data de Nascimento (sem coluna Turma repetida).
  - PDF: blocos por turma com cabeçalho + contagem; linhas somente com as colunas de detalhe.
- **Ação**: marcar o checkbox **"Exibir a coluna do agrupamento nos detalhes"**.
- **Esperado**: a coluna Turma passa a aparecer também nas linhas (pré-visualização e PDF), além do cabeçalho do grupo. Desmarcar volta a ocultá-la.
- **Ação**: com a opção desmarcada, marcar Turma também como coluna e depois desmarcar Turma em "Colunas e Ordenação".
- **Esperado**: o agrupamento por Turma permanece ativo; a coluna Turma não aparece no detalhe; preview/PDF continuam agrupados.
- **Ação**: definir "Ordenar por: Aluno (Crescente)" e conferir.
- **Esperado**: ordenação aplicada dentro de cada grupo; select "Ordenar por" lista apenas colunas selecionadas.
- **Ação**: selecionar apenas a coluna **Turma**, agrupar por Turma e manter a opção de exibição desmarcada.
- **Esperado**: preview/PDF exibem apenas o resumo por grupo (cabeçalho + contagem), sem cabeçalho/linhas de detalhe e sem erro.
- **Ação**: salvar preferência com agrupamento + flag de exibição marcada; recarregar a aba; usar a preferência.
- **Esperado**: agrupamento e flag restaurados exatamente; auditoria da preferência contém `exibir_coluna_agrupamento`.

### 9. Reordenação por arrastar e soltar

- **Ação**: com 5 colunas selecionadas, arrastar a 4ª (penúltima) pela alça e soltar na 2ª posição, em um único gesto (mouse).
- **Esperado**: a coluna vai direto para a 2ª posição; nenhuma coluna é desmarcada; indicador visual de inserção aparece durante o arraste; preview e PDF refletem a nova ordem.
- **Ação**: repetir em viewport mobile (ex.: 360px) usando toque na alça.
- **Esperado**: reordenação funciona sem rolar a página durante o arraste; áreas de toque adequadas.
- **Ação**: usar setas ↑/↓ pelo teclado (Tab + Enter/Espaço) e remover uma coluna pelo X.
- **Esperado**: setas movem uma posição por acionamento com foco visível; X remove apenas a coluna escolhida; ordem relativa das demais mantida.
- **Ação**: iniciar exportação de PDF (botão em processando) e tentar reordenar.
- **Esperado**: controles de colunas ficam desabilitados como os demais.

### 10. Situação da Turma em 2 estados (sistema)

- **Ação**: abrir **Turmas** (listagem).
- **Esperado**: turma fechada exibe badge **Fechada**; turma não fechada exibe **Ativa** (inclusive a turma de teste com `ativo = false` legado); não existe badge/ação "Inativa" nem botão de ativar/inativar turma.
- **Ação**: rodar Censo/Dashboard/Rematrícula em escola com a turma legada `ativo = false`.
- **Esperado**: a turma continua sendo considerada normalmente nesses fluxos (não é mais filtrada por `turmas.ativo`); regras existentes de fechamento permanecem.

### 11. Preferências legadas

- **Ação**: abrir uma preferência salva antes da feature (com campos antigos). Usar/Editar.
- **Esperado**:
  - Abre sem erro; campos válidos preservados;
  - `aluno_telefone_celular` vira Telefone Secundário; `turma_ativa`/`turma_fechada` viram Situação da Turma; `matricula_ativa` e `pessoa_telefone_fixo` são descartados; duplicatas removidas;
  - Ordenação/agrupamento em campo removido voltam a "Nenhuma/Nenhum";
  - `exibirColunaAgrupamento` assume desmarcado;
  - Atualizar a preferência salva com sucesso e gera auditoria com o novo snapshot (incluindo o flag).

### 12. Regressão e acessibilidade

- **Ação**: conferir permissões (usuário sem `relatorios`, escola diferente, Mensalidades sem permissão financeira), paginação da preview, aviso de >12 colunas exibidas, limite de 10.000 linhas no PDF, dark mode e viewport 360px.
- **Esperado**: comportamentos preservados; nenhum overflow horizontal na página; contraste/estados legíveis em dark mode; aviso de densidade considera apenas colunas exibidas.

## Critérios de aceite da entrega

- Todos os cenários acima passam.
- `spec.md` FR-001 a FR-032 atendidos e SC-001 a SC-010 verificáveis.
- Migration aplicada no ambiente de teste; nenhum erro de console durante os fluxos.
