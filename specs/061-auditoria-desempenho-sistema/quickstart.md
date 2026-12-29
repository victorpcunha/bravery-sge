# Quickstart: Validação da Auditoria de Desempenho

**Feature**: `061-auditoria-desempenho-sistema`
**Date**: 2026-12-29

## Pré-requisitos

- Dependências instaladas (`npm install`).
- `.env.local` configurado com as credenciais do Supabase de desenvolvimento (o harness só usa o app local; nenhum script acessa o banco diretamente).
- Acesso de teste do sistema interno: `admin@escola.com` / senha fornecida (superadmin). Passe por variáveis de ambiente, nunca grave nos artefatos:
  - `AUDIT_USER`, `AUDIT_PASS`.
- Para o Portal do Responsável (cenário C): acesso de responsável vinculado a um aluno com dados de exemplo; se disponível, `AUDIT_PORTAL_USER`, `AUDIT_PORTAL_PASS`. Se não houver acesso, registre a limitação no relatório e valide o Portal por análise de código/QA sem bypass de autenticação.
- Chrome/Edge instalado (ex.: `C:\Program Files\Google\Chrome\Application\chrome.exe`) para o harness CDP; Node 20+ (ambiente atual Node 24).
- Nenhuma migration é necessária para iniciar a auditoria. Se alguma migration de índice/RPC for criada na Fase 4b, aplicá-la no SQL Editor antes de re-medir o cenário afetado.

### Preparar build local

```powershell
npx next build
npx next start -p 3001
```

- Deixe o servidor rodando em `http://localhost:3001` durante os testes.
- Para o harness, use um perfil temporário de navegador (não reutilize o navegador pessoal). Opcionalmente, o próprio script inicia o Chrome headless na porta `9222`.

### Harness de auditoria (criado na Fase 0 da implementação)

```powershell
# Baseline completo (antes de qualquer alteração desta feature)
$env:AUDIT_USER = "admin@escola.com"
$env:AUDIT_PASS = "<senha>"
node scripts/audit-desempenho.mjs `
  --base-url http://localhost:3001 `
  --fase baseline `
  --out specs/061-auditoria-desempenho-sistema/auditoria/baseline.json `
  --viewport 1366x900 `
  --rodadas 3 `
  --incluir-ociosidade `
  --salvar-screenshots specs/061-auditoria-desempenho-sistema/auditoria/screenshots-baseline

# Re-medição de um grupo/tela durante as fases
node scripts/audit-desempenho.mjs `
  --base-url http://localhost:3001 `
  --fase depois `
  --only painel-aluno,desempenho,faturamento `
  --out specs/061-auditoria-desempenho-sistema/auditoria/depois-parcial.json

# Matriz completa depois (Fase 6)
node scripts/audit-desempenho.mjs `
  --base-url http://localhost:3001 `
  --fase depois `
  --out specs/061-auditoria-desempenho-sistema/auditoria/depois.json `
  --rodadas 3 `
  --incluir-ociosidade
```

Consulte [contracts/auditoria-medicao.md](./contracts/auditoria-medicao.md) para classificação de requisições, métricas, formato JSON e gates. O modelo dos registros está em [data-model.md](./data-model.md).

## Cenários de validação

### A. Inventário e baseline completos (SC-001)

1. Rodar o harness em `--fase baseline` com a matriz completa (todas as rotas internas e do Portal; abas/modais/expansões marcados).
2. Conferir em `auditoria/baseline.json`:
   - `inventario` cobre todas as rotas de `src/app` (exceto login/demo, se registradas como fora do fluxo) e todas as abas/modais relevantes;
   - cada unidade P1/P2 tem pelo menos uma `medicao` por cenário obrigatório;
   - requisições classificadas em `dados`, `sessao` (`verificarSessaoInterna`, `renovarPresencaInterna`) e `background`;
   - `erros_console` e tempos registrados.
3. Resultado esperado: baseline salvo e matriz de achados iniciais (`ACH-xxx`) priorizada por impacto (tempo/requisições) e frequência de uso.
4. Se alguma unidade não puder ser medida por falta de acesso (ex.: Portal), anotar em `observacoes`/relatório e cobrir por análise estática.

### B. Telas P1 do sistema interno (SC-002, SC-003, SC-004, SC-005, SC-006, SC-007)

Para cada tela — **Dashboard**, **Painel do Aluno**, **Diário de Classe**, **Matrículas**, **Faturamento**, **Documentos/Relatórios** e **Gestão de Usuários** — repetir os cenários abaixo com o harness e/ou QA assistido:

1. **Abrir tela/aba**: registrar nº de solicitações de dados e tempo até conteúdo útil; confirmar que os blocos do mesmo contexto vêm de uma única ação consolidada (ou no máximo duas quando houver dois contextos independentes) e sem duplicidade.
2. **Trocar entre abas e voltar à primeira**: confirmar que filtros/rolagem/paginação permanecem e que **não há nova solicitação de dados** na volta; conteúdo visível em ≤300 ms.
3. **Abrir/fechar modal ou expansão**: confirmar que a busca ocorre apenas ao abrir; fechar/reabrir sem mudanças não repete a busca.
4. **Filtro/busca rápida**: alternar filtros/termos rapidamente; confirmar que apenas a seleção atual aparece (sem oscilação/sobrescrita) e que buscas têm debounce (não uma por tecla).
5. **Paginação**: mudar de página e confirmar que apenas os dados necessários são carregados (ou reutilizados quando a paginação é local), preservando filtros.
6. **Erro/retry**: simular falha (ou usar cenário de erro controlado) e confirmar que apenas o bloco afetado mostra erro e "Tentar novamente", sem derrubar os demais nem limpar filtros.
7. **Troca de escola (superadmin)**: mudar a unidade escolar e confirmar que dados da escola anterior são limpos e a nova carga ocorre uma vez.
8. Critérios de aceite: sem duplicidades; SC-003/SC-004/SC-005/SC-006/SC-007 atendidos; zero erros técnicos no navegador; regras de negócio inalteradas (comparar resultados com o baseline).

### C. Portal do Responsável (SC-001, SC-002, SC-005, SC-007, SC-008)

1. Autenticar no Portal com responsável/aluno de teste.
2. Percorrer **Início, Boletim, Documentos, Financeiro, Frequência, Horários, Comunicados e Ocorrências** medindo solicitações de dados/tempo por tela.
3. Navegar entre módulos e voltar a um já visitado: confirmar que não há refetch desnecessário e que o estado é preservado.
4. Trocar o aluno vinculado (se houver mais de um): confirmar limpeza dos dados do aluno anterior e carga única do novo.
5. Verificar um módulo oculto pela visibilidade da escola: o bloqueio deve permanecer e nenhum dado do módulo deve ser solicitado.
6. Confirmar que o preparo de fatura/consultas do Financeiro só ocorre sob demanda e que não há polling em ociosidade.
7. Critérios: SC-002/SC-005/SC-007 atendidos; permissões e módulos visíveis preservados; sessão do Portal continua expirando/avisando como antes (spec 058).

### D. Módulos de gestão e cadastros (SC-002..SC-007, SC-009)

Percorrer (com harness e/ou QA) os módulos P2: **Escolas/Censo**, **Turmas**, **Quadro de Aulas** (lista/cadastro), **Plano de Ensino** (lista/turma/plano), **Estrutura Acadêmica/Matrizes**, **Métodos**, **Indicadores**, **Rendimento**, **Acompanhamento de Frequências**, **Ocorrências**, **Comunicados**, **Perfis**, **Auditoria**, **BNCC**, **Configurações/Justificativas de Falta**, **Uniformes**, **Faltas Justificadas**, **Rematrículas**.

Para cada um, verificar:
1. Abertura da lista/tela: dados essenciais primeiro; listas grandes paginadas/limitadas.
2. Busca com digitação contínua: debounce e guarda de corrida.
3. Filtros/ano/turma: sem recarga de dados não afetados e sem respostas antigas sobrescrevendo.
4. Troca de escola/ano (superadmin): contexto limpo e carga única.
5. Abrir modal/expansão: consulta somente ao abrir; reabrir sem mudança não repete.
6. Voltar à aba já visitada: zero solicitações de dados e estado preservado.
7. Exceções: se a Fase 4b criar índice/RPC, rodar o cenário antes/depois da migration e registrar o ganho.

### E. Escritas, feedback e duplo envio (SC-011, SC-007, SC-008)

1. Em um formulário de cadastro/edição e em uma ação em lote (ex.: Faturamento/matrículas/comunicados):
   - clicar duas vezes no botão principal enquanto processa: a ação ocorre uma única vez e o botão indica andamento;
   - provocar erro de validação/rede: mensagem clara, dados preservados e possibilidade de tentar novamente sem recarregar a página;
   - concluir com sucesso: apenas os blocos afetados são atualizados; filtros/seleção/posição permanecem; auditoria continua sendo registrada.
2. Confirmar que ações em background (ex.: fila Asaas) não bloqueiam a abertura/carregamento das telas e são classificadas como `background` no JSON.

### F. Ociosidade e sessão (SC-010, FR-015)

1. Abrir uma tela carregada (ex.: Dashboard ou Painel do Aluno) e aguardar 30 s sem interagir.
2. Resultado esperado: `ociosidade.solicitacoes_dados` vazio; somente heartbeats de sessão (`verificarSessaoInterna` a cada ~5 s e `renovarPresencaInterna` a cada ~25 s) e, se houver, chamadas classificadas como `background`.
3. Testar substituição/expiração de sessão (outro login) e confirmar que o bloqueio/redirecionamento da spec 058 continua funcionando sem reaproveitar dados não autorizados.

### G. Responsividade, visual e regressão funcional (SC-008, SC-009)

1. Verificar em **360×800** e **1366×900** as telas-chave (Painel do Aluno, Dashboard, Financeiro, Documentos/Relatórios, Diário de Classe, Usuários, Portal):
   - sem rolagem lateral involuntária, cortes ou sobreposição;
   - gráficos/tabelas continuam adaptados (ex.: 360 px sem scroll lateral nos gráficos do Painel do Aluno);
   - dark mode preservado (sem cores fixas/ilegíveis).
2. Revisar permissões: usuário sem permissão continua sem acesso; superadmin continua escopado pela escola selecionada; portal respeita módulos ocultos.
3. Nenhuma mudança visual/Design System além de estados de carregamento/erro já previstos.

### H. Fechamento e relatório final (todos os SCs)

1. Rodar a matriz completa `--fase depois` em 1366×900 (e checagens 360×800).
2. Rodar `npx tsc --noEmit`, `npx eslint` nos arquivos alterados e `npx next build` — todos verdes.
3. Gerar `specs/061-auditoria-desempenho-sistema/auditoria/relatorio.md` com:
   - resumo executivo e tabela baseline × depois por unidade;
   - achados/estratégias e evidências;
   - resultado SC-001..SC-011;
   - limitações/pendências ambientais (ex.: acesso ao Portal, migration aplicada no SQL Editor).
4. Atualizar `AGENTS.md` com o resumo da feature/resultados e pendências.
5. Encerrar o servidor local (`next start`) e o Chrome headless usados na medição; remover perfil temporário de navegador, se criado.

## Comandos úteis

```powershell
npx tsc --noEmit
npx eslint <arquivos alterados>
npx next build
# limpeza de portas de teste (PowerShell)
Get-NetTCPConnection -LocalPort 3001,9222 -State Listen -ErrorAction SilentlyContinue |
  Select-Object -ExpandProperty OwningProcess -Unique |
  ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }
```

> Observação: o harness `scripts/audit-desempenho.mjs` e os artefatos em `specs/061-auditoria-desempenho-sistema/auditoria/` são entregas da implementação (Fase 0/Fase 6), não deste planejamento.
