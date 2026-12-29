# Contract: Auditoria e Medição de Desempenho

**Feature**: `061-auditoria-desempenho-sistema`
**Date**: 2026-12-29

## 1. Objetivo

Definir o protocolo reproduzível de inventário, medição, classificação de requisições e aceite usado pelo harness `scripts/audit-desempenho.mjs`, garantindo comparação justa baseline × depois para todas as telas, abas, drawers, diálogos e modais do sistema interno e do Portal do Responsável.

## 2. Inventário

- Fonte: varredura de `src/app/**/page.tsx` (rotas) + abas internas (`TabProvider`/`tab-routes`, `PainelTabs`, `ModernTabs`, `Tabs` internas) + modais/drawers/expansões relevantes por módulo.
- Cada unidade tem `id`, `modulo`, `rota`, `tipo`, `perfis`, `contexto_necessario`, `permissoes`, `interacoes`, `prioridade` e `status` conforme [data-model.md](../data-model.md) §1.
- **Cobertura mínima**: todas as rotas do sistema interno e do Portal listadas em `src/app` (exceto `/login` e `design-system-demo`, que podem ser registrados como "fora do fluxo de negócio"), todas as abas internas principais e todos os modais que carregam dados ao abrir.
- O relatório final deve listar a matriz completa (incluindo unidades sem achados), comprovando SC-001.

## 3. Classificação de requisições

| Categoria | Definição | Conta como requisição de dados? |
|---|---|---|
| `dados` | `POST` same-origin cujo request header contém `Next-Action`/`next-action` (Server Action), exceto nomes da lista abaixo | **Sim** |
| `sessao` | Ações de controle de sessão: `verificarSessaoInterna`, `renovarPresencaInterna` e equivalentes de sessão do Portal | Não (mas devem continuar ocorrendo) |
| `background` | Chamadas a `/api/asaas/fila`, `/api/cron/asaas`, webhooks e rotinas de fundo equivalentes | Não (mas não podem bloquear a UI) |
| `asset` | GETs de HTML, JS/CSS, fontes, imagens, ícones, prefetch de rota | Não |

- Mapeamento de nomes: hash do header `Next-Action` → `exportedName` via `.next/server/server-reference-manifest.json` (`manifest.node`).
- Se um hash não for encontrado no manifest, registrar como `desconhecida:<hash>` e investigar.

## 4. Harness `scripts/audit-desempenho.mjs`

### 4.1 Pré-requisitos
- Build de produção local (`npx next build`) e servidor `npx next start -p 3001` (ou URL via argumento).
- Chrome/Edge com CDP (`--remote-debugging-port=9222 --headless=new --user-data-dir=<perfil temporário>`), ou o script inicia o navegador headless.
- Credenciais via variáveis de ambiente (`AUDIT_USER`, `AUDIT_PASS`; opcionalmente `AUDIT_PORTAL_USER`, `AUDIT_PORTAL_PASS`) ou argumentos — **nunca gravadas nos arquivos de saída**.

### 4.2 Interface de linha de comando (contrato)

```text
node scripts/audit-desempenho.mjs \
  --base-url http://localhost:3001 \
  --fase baseline|depois \
  --out specs/061-auditoria-desempenho-sistema/auditoria/<fase>.json \
  [--only <slug-ou-rota>[,<...>]] \
  [--viewport 1366x900|360x800] \
  [--rodadas 3] \
  [--incluir-ociosidade] \
  [--salvar-screenshots <dir>]
```

- Sem `--only`, executa a matriz completa aplicável à fase (P1/P2/P3 em ordem de prioridade).
- `--rodadas` padrão `3`; usar mediana para comparação.
- `--incluir-ociosidade`: executa janela sem interação (padrão 30 s) e registra qualquer requisição de dados (deve ser zero; heartbeats de sessão listados separadamente).
- `--salvar-screenshots`: grava PNG por unidade/cenário para inspeção visual (360px e desktop).

### 4.3 Coleta por cenário
1. Iniciar captura de `Network`/`Runtime`/`Console` antes da ação.
2. Executar os passos definidos no `CenarioMedicao` (via CDP: clique/teclado/scroll reais; seletores por papel/`aria-label`/texto).
3. Medir:
   - `solicitacoes_dados[]`: `{ ordem, acao, inicio_ms, duracao_ms, status, duplicada, origem }` (tempos relativos ao início do cenário);
   - `heartbeats_sessao[]` e `tarefas_fundo[]`;
   - `tempo_primeiro_conteudo_ms`: do início da ação/navegação até o bloco primário conter conteúdo útil (sem skeleton/`aria-busy`); polling de DOM a cada 50 ms, timeout 10.000 ms;
   - `tempo_estabilizacao_ms`: até a última resposta de dados do cenário e ausência de `aria-busy`/skeleton nos blocos esperados (timeout 10.000 ms);
   - `erros_console[]`: `Runtime.exceptionThrown` e `console.error`;
   - screenshot (se solicitado).
4. Registrar uma `Medicao` por rodada.

### 4.4 Definição de duplicidade
- `duplicada = true` quando a mesma `acao` (nome exportado + argumentos/contexto equivalente) ocorre mais de uma vez no mesmo cenário, sem que entre as duas ocorra ação do usuário ou mudança de contexto que justifique nova carga.
- Reenvio após clique de salvar (duplo clique) não deve ocorrer; se ocorrer, é duplicidade/achado de ação.
- Duas ações diferentes que buscam os mesmos dados para cards distintos no mesmo carregamento também contam como redundância (`acao_por_card` / `duplicidade_mesmo_contexto`), ainda que os nomes exportados sejam diferentes.

### 4.5 Formato de saída (JSON)

```json
{
  "meta": {
    "fase": "baseline",
    "base_url": "http://localhost:3001",
    "commit": "e55b82c",
    "navegador": "Chrome/<versao>",
    "iniciado_em": "2026-12-29T12:00:00.000Z",
    "viewport_principal": "1366x900",
    "rodadas": 3
  },
  "inventario": [
    {
      "id": "painel-aluno.visao-geral",
      "modulo": "Gestão de Usuários",
      "rota": "/gestao-usuarios/painel-aluno",
      "tipo": "aba",
      "perfis": ["superadmin"],
      "prioridade": "P1",
      "status": "medido"
    }
  ],
  "medicoes": [
    {
      "id": "baseline.painel-aluno.visao-geral.1",
      "cenario_id": "baseline.painel-aluno.visao-geral",
      "fase": "baseline",
      "rodada": 1,
      "timestamp": "2026-12-29T12:00:01.000Z",
      "ambiente": { "base_url": "http://localhost:3001", "viewport": "1366x900", "commit": "e55b82c", "navegador": "Chrome/..." },
      "solicitacoes_dados": [
        { "ordem": 1, "acao": "getPainelAlunoOverview", "inicio_ms": 120, "duracao_ms": 540, "status": 200, "duplicada": false, "origem": "client_react" }
      ],
      "heartbeats_sessao": [],
      "tarefas_fundo": [],
      "tempo_primeiro_conteudo_ms": 680,
      "tempo_estabilizacao_ms": 700,
      "erros_console": [],
      "screenshot": null,
      "observacoes": ""
    }
  ],
  "ociosidade": [
    { "unidade_id": "dashboard.visao-geral", "duracao_ms": 30000, "solicitacoes_dados": [], "heartbeats_sessao": [{ "nome": "verificarSessaoInterna", "ocorrencias": 6 }] }
  ]
}
```

- `inventario` é a lista completa de unidades cobertas (podendo ser derivada do catálogo do harness).
- O relatório consolidado (`auditoria/relatorio.md`) calcula medianas e compara baseline × depois; o JSON contém os dados brutos.

## 5. Protocolo de execução e comparabilidade

1. **Baseline**: rodar em `main` (commit atual da spec 060/059) antes de qualquer alteração de código desta feature; salvar `auditoria/baseline.json`.
2. **Depois**: rodar em cada fase concluída (amostra/grupo alterado) e ao final em matriz completa (`auditoria/depois.json`).
3. **Mesmo ambiente**: mesmo build local (`next build` + `next start -p 3001`), mesma máquina/rede, mesmo viewport e dados de teste; registrar commit no `meta`.
4. **Rodadas**: 3 por cenário; usar mediana; descartar rodadas com falha de infraestrutura (registrar motivo).
5. **Perfis**:
   - Sistema interno: superadmin `admin@escola.com` (escola de desenvolvimento) para cobrir todas as telas; checar permissões por código para perfis restritos.
   - Portal do Responsável: acesso de responsável vinculado ao aluno de teste (quando disponível); se indisponível, registrar como bloqueio de ambiente e não simular bypass.
6. **Sessão única**: usar um único navegador/perfil por execução; tratar diálogo "Sessão já ativa" quando aparecer; não executar medições em paralelo com outro login no mesmo usuário.
7. **Ociosidade**: na tela carregada, aguardar 30 s sem interação e confirmar zero `solicitacoes_dados`; heartbeats de sessão são esperados (`verificarSessaoInterna` ~5 s; `renovarPresencaInterna` ~25 s).

## 6. Gates e mapeamento com Success Criteria

| Critério | Medição/condição de aceite |
|---|---|
| SC-001 | `inventario` cobre 100% das rotas/abas/modais aplicáveis; baseline registrado. |
| SC-002 | 0 ocorrências de duplicidade/redudância (`duplicada=true` ou duas ações para o mesmo contexto) nos cenários aplicáveis. |
| SC-003 | `tempo_primeiro_conteudo_ms` ≤ 1000 ms para telas com baseline > 2000 ms; telas P1 ≤ 2000 ms (mediana). |
| SC-004 | Soma de `solicitacoes_dados` das jornadas P1 reduzida ≥ 50% vs baseline. |
| SC-005 | Retorno a aba visitada / reabertura de modal sem mudança: 0 `solicitacoes_dados` em ≥ 90% dos fluxos; conteúdo ≤ 300 ms. |
| SC-006 | Alternância rápida de filtros/busca/abas sem resposta antiga sobrescrevendo a atual (verificação funcional/visual + rede). |
| SC-007 | `erros_console` vazio e nenhuma falha de carregamento não tratada nos cenários. |
| SC-008 | QA funcional mostra resultados/regras/permissões/auditoria/isolamento iguais ao baseline. |
| SC-009 | Checagem 360×800 e 1366×900 sem overflow lateral involuntário/corte; funcionalidades preservadas. |
| SC-010 | Ociosidade: 0 `solicitacoes_dados`; apenas heartbeats/background esperados. |
| SC-011 | Cenários de escrita/feedback sem duplo envio e com retry funcional; tarefas diárias sem espera em cascata por bloco. |

- Uma fase só é considerada concluída quando os cenários obrigatórios da fase passam nos gates acima e `npx tsc --noEmit`, `npx eslint` (arquivos alterados) e `npx next build` estão verdes.
- Exceções (ex.: acesso indisponível) devem ser registradas em `observacoes`/relatório com impacto e plano.

## 7. Relatório consolidado (`auditoria/relatorio.md`)

Deve conter:
1. Resumo executivo (o que foi encontrado, o que foi corrigido, ganhos gerais por fase).
2. Tabela por tela/unidade: `rota/aba/modal`, `baseline (reqs, duplicadas, tempo)`, `depois (reqs, duplicadas, tempo)`, `delta`, `achados/estratégias`, `status`.
3. Lista de achados (`ACH-xxx`) com prioridade, causa, estratégia e evidência (link para baseline).
4. Resultado dos gates SC-001..SC-011.
5. Limitações de ambiente / exceções / migrations aplicadas (se houver) e passos pendentes.
6. Lista de comandos executados (`tsc`, `eslint`, `build`, harness) e resultados.
