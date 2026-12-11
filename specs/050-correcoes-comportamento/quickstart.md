# Quickstart — Validação das Correções de Comportamento

**Feature**: `050-correcoes-comportamento`
**Objetivo**: provar, de ponta a ponta, que os três sintomas foram eliminados e que nenhuma regra de negócio regrediu.

---

## 1. Pré-requisitos

| Item | Valor |
|---|---|
| Repositório | `C:\Victor\Projetos\bravery-sge` |
| Dev server | já em execução em `http://localhost:3000` (não reiniciar durante a Fase 0) |
| Node | versão usada pelo projeto (`node -v`) |
| Acesso ao banco | SQL Editor do Supabase para conferir valores persistidos |
| Perfis de teste | (a) superadmin; (b) perfil com permissão parcial; (c) perfil sem permissão no módulo testado |
| Navegador | janela normal + janela anônima (cache limpo) |

> **Atenção**: o perfil (c) deve ter **vínculo de perfil** e simplesmente não possuir o recurso. Não usar usuário sem perfil: ele mantém acesso amplo nesta entrega por decisão de escopo.

---

## 2. Comandos de verificação estática

```bash
npx tsc --noEmit
npx next build
npx eslint src --max-warnings=0   # comparar com a linha de base; não deve haver novos achados
```

**Esperado**: `tsc` limpo; build verde com o mesmo conjunto de rotas (ou superior); nenhum novo achado de lint nos arquivos alterados.

---

## 3. Fase 0 — Reprodução (executar antes de codificar)

### 3.1 Lançamentos

1. Abrir Diário de Classe → turma → Avaliações Numéricas → disciplina.
2. DevTools → Network → throttling **Slow 3G**.
3. Digitar `4` em uma nota e aguardar o estado "Salvando…".
4. Apagar e digitar `5`.
5. Registrar: valor exibido a cada passo, requisições disparadas e ordem das respostas.

**Antes da correção (esperado reproduzir)**: o campo volta a `4` e depois mostra `5`.
**Depois da correção (esperado)**: o campo nunca regride; a última linha no banco é `5`.

Conferência no banco (ajustar a matrícula/período/descrição do teste):

```sql
select aluno_id, periodo, descricao, valor, updated_at
from academico_avaliacoes_numericas
where aluno_id = '<aluno>' and periodo = <periodo> and descricao = '<avaliacao>'
order by updated_at desc;
```

### 3.2 Sessão

1. Abrir janela anônima.
2. Acessar `http://localhost:3000` com o cache limpo.
3. Observar os primeiros 3 segundos (gravação de tela ou Network).

**Antes**: sidebar/topbar aparecem antes do login.
**Depois**: primeiro conteúdo é o login; nenhum elemento do shell é exibido.

4. Autenticar com perfil restrito e observar a sidebar durante o carregamento.
**Depois**: esqueleto e, em seguida, apenas os módulos permitidos.

### 3.3 Listagens

1. Abrir DevTools → Network (filtrar por chamadas da tela).
2. Abrir Turmas.
3. Contar requisições ao montar e observar o card de listagem.
4. Aguardar 5 s sem interagir.
5. Trocar o filtro Tipo.
6. Sair da aba (abrir outro módulo) e voltar.

**Antes**: 2 buscas ao montar; esqueleto entre elas; possível nova busca ao voltar.
**Depois**: 1 busca; esqueleto apenas no primeiro acesso; filtro atualiza só a lista; retorno mostra dados anteriores com atualização discreta.

---

## 4. Fase 2 — Portão do primitivo (piloto)

Executar em `avaliacoes-numericas.tsx` **antes** de aplicar aos demais componentes. Todos os seis precisam passar:

| # | Cenário | Procedimento | Esperado |
|---|---|---|---|
| F1 | Digitar → apagar → digitar | Slow 3G, `4` → apagar → `5` | campo nunca volta a `4` |
| F2 | Última escrita vence | pausar após `4`, digitar `5`, aguardar | banco termina em `5` |
| F3 | Células independentes | editar duas notas em paralelo | sem interferência |
| F4 | Falha de rede | offline durante o save, depois online | rascunho mantido + retry salva |
| F5 | Troca de contexto | alterar nota e trocar de período imediatamente | escrita no período original; nada vaza |
| F6 | Recarga tardia | recarregar a tela logo após selecionar a disciplina | digitação não é perdida |

**Se qualquer item falhar**: não avançar para os demais componentes.

---

## 5. Rollout dos lançamentos

Repetir o cenário "editar, aguardar salvamento, editar de novo" em:

- [ ] Recuperação por avaliação
- [ ] Recuperação por período
- [ ] Recuperação final
- [ ] Nível/conceito (chips) + observação do indicador
- [ ] Parecer descritivo (salvar e trocar de período)
- [ ] Frequência por dia
- [ ] Frequência por aula
- [ ] Conselho de Classe — nota
- [ ] Conselho de Classe — parecer

**Esperado em todos**: valor exibido = última ação do usuário; estado final persistido = último valor confirmado; falha não reverte.

---

## 6. Matriz de acesso por URL

Para cada linha: entrar com o perfil indicado e digitar a URL diretamente.

| Rota | Perfil sem permissão | Superadmin |
|---|---|---|
| `/gestao-turmas/turmas` | "Sem permissão", sem dados | liberado |
| `/gestao-turmas/quadro-aulas` | "Sem permissão" | liberado |
| `/gestao-usuarios/perfis` | "Sem permissão" | liberado |
| `/gestao-usuarios/perfis/<id>` | "Sem permissão" | liberado |
| `/gestao-academica/matriculas` | "Sem permissão" | liberado |
| `/gestao-pedagogica/diario-classe` | "Sem permissão" | liberado |
| `/gestao-pedagogica/diario-classe/<turma>` | "Sem permissão" | liberado |
| `/gestao-pedagogica/plano-ensino` | "Sem permissão" | liberado |
| `/documentos` | "Sem permissão" | liberado |
| `/auditoria` | "Sem permissão" | liberado |
| `/faturamento/cobrancas` | "Sem permissão" | liberado |
| `/bncc/consulta` | "Sem permissão" | liberado |
| `/docentes` | "Sem permissão" | liberado (rota oculta) |

**Adicionais**:

- Recarregar a página em uma rota permitida → conteúdo carrega normalmente.
- Recarregar em rota negada → permanece "Sem permissão".
- Trocar escola com superadmin → o menu reflete o novo contexto.

---

## 7. Listagens prioritárias

Para cada tela abaixo, validar L1–L4 do contrato de listagens:

| Tela | 1 busca ao abrir | Esqueleto só no 1º | Filtro só na lista | Retorno silencioso |
|---|---|---|---|---|
| Turmas | [ ] | [ ] | [ ] | [ ] |
| Alunos Matriculados | [ ] | [ ] | [ ] | [ ] |
| Quadro de Aulas | [ ] | [ ] | [ ] | [ ] |
| Usuários | [ ] | [ ] | [ ] | [ ] |
| Faturamento — Visão Geral | [ ] | [ ] | [ ] | [ ] |
| Faturamento — Cobranças | [ ] | [ ] | [ ] | [ ] |
| Faturamento — Configuração | [ ] | [ ] | [ ] | [ ] |

**Busca por texto**: digitar 5 caracteres rapidamente e confirmar uma única consulta após a pausa (300 ms), com resultado correspondente ao último termo.

**Falha de atualização**: desligar a rede, trocar um filtro, religar → dados anteriores permanecem e o erro é informado.

---

## 8. Regressões a observar

- [ ] Filtros e ano letivo continuam corretos após a primeira carga.
- [ ] Paginação, ordenação e totais inalterados.
- [ ] Contadores/KPIs de Usuários continuam corretos.
- [ ] Nenhum lançamento existente foi alterado pela mudança de persistência.
- [ ] Auditoria continua registrando as operações.
- [ ] Dark mode e acentos visuais dos estados novos (esqueleto, acesso negado) corretos.
- [ ] Navegação por teclado funcionando em campos, filtros e menu.

---

## 9. Encerramento

- [ ] Relatório publicado em `specs/050-correcoes-comportamento/relatorio.md` com todas as seções do contrato.
- [ ] Matriz de URL preenchida com perfis reais.
- [ ] Tabela de telas auditadas completa (corrigidas e pendentes).
- [ ] Dívida de segurança registrada como prioridade alta, com proposta e spec futura.
- [ ] `tsc`, `build` e `eslint` verdes.
