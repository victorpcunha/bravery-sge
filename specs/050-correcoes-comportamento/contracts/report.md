# Contract — Relatório da Entrega

**Feature**: `050-correcoes-comportamento`
**Artifact**: `specs/050-correcoes-comportamento/relatorio.md`

---

## 1. Estrutura obrigatória

```text
1. Resumo executivo
2. Método e ambiente de reprodução
3. Problema 1 — Lançamentos
   3.1 Reprodução (passos, latência, resultado)
   3.2 Causa raiz (com referência arquivo:linha)
   3.3 Correção aplicada e invariantes
   3.4 Evidência depois
4. Problema 2 — Sessão e acesso
   4.1 Reprodução
   4.2 Causa raiz
   4.3 Correção aplicada
   4.4 Matriz rota × perfil (resultado)
5. Problema 3 — Listagens
   5.1 Reprodução
   5.2 Causa raiz
   5.3 Correção aplicada
   5.4 Tabela de telas auditadas
6. Dívida de segurança (prioridade alta)
7. Evidências e comandos
8. Pendências e próximos passos
```

---

## 2. Regras de conteúdo

| Regra | Verificação |
|---|---|
| Cada problema tem causa **e** evidência, não só a correção | Seção 3.2/4.2/5.2 preenchida |
| Reprodução antes e depois | Tabelas "antes/depois" por problema |
| Telas de listagem auditadas | Campo `resultado`: `corrigido` \| `pendente` \| `nao_ocorreu` |
| Teste de URL por módulo restrito | Ao menos 1 rota por módulo, com perfil e resultado |
| Dívida P1 com proposta | `isSetup` e identidade no servidor, com plano e spec futura |
| Sintoma não reproduzido | Registrado como `nao_ocorreu` com ambiente |

---

## 3. Matriz mínima de acesso (rota × perfil)

| Módulo | Rota testada | Perfil sem permissão | Superadmin |
|---|---|---|---|
| Gestão de Turmas | `/gestao-turmas/turmas` | bloqueado | liberado |
| Gestão de Usuários | `/gestao-usuarios/perfis` | bloqueado | liberado |
| Gestão Acadêmica | `/gestao-academica/matriculas` | bloqueado | liberado |
| Gestão Pedagógica | `/gestao-pedagogica/diario-classe` | bloqueado | liberado |
| Documentos | `/documentos` | bloqueado | liberado |
| Auditoria | `/auditoria` | bloqueado | liberado |
| Faturamento | `/faturamento/cobrancas` | bloqueado | liberado |
| BNCC | `/bncc/consulta` | bloqueado | liberado |

> A matriz final deve refletir os módulos existentes no momento da execução.

---

## 4. Tabela de telas auditadas (modelo)

| Tela | Busca dupla | Esqueleto ao voltar | Busca por tecla | Situação |
|---|---|---|---|---|
| Turmas | sim | sim | sim | corrigida |
| Alunos Matriculados | sim | sim | não | corrigida |
| Quadro de Aulas | sim | sim | não | corrigida |
| Usuários | sim | não | sim | corrigida |
| Faturamento | sim | sim | não | corrigida |
| ... | ... | ... | ... | ... |

---

## 5. Dívida de segurança

| Item | Prioridade | Proposta | Spec futura |
|---|---|---|---|
| Usuário sem perfil recebe acesso amplo | Alta | negar por padrão; configuração inicial via superadmin/concessão auditada | `specs/051-autorizacao-servidor` (proposta) |
| Identidade informada pela interface + conexão administrativa | Alta | derivar identidade da sessão no servidor; validar permissão em toda ação; negar sem sessão | idem |

**Regra**: estes itens não podem ser descritos como "risco residual aceito". Devem aparecer como pendência de prioridade alta com plano.
