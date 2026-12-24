# Quickstart — Sessão Segura, Financeiro por Período e Expiração do Portal

**Feature**: 058-sessao-segura-financeiro-portal
**Date**: 2026-12-23

## Pré-requisitos

- Projeto rodando em build de produção (`npm run build` e `npm start`) ou ambiente de homologação equivalente, para medir desempenho sem compilação do `next dev`.
- As três migrations aplicadas no Supabase de teste/homologação via SQL Editor:
  - `supabase-migrations/sessao_interna.sql`
  - `supabase-migrations/sessao_portal_inatividade.sql`
  - `supabase-migrations/dashboard_financeiro_periodo.sql`
- Pelo menos dois navegadores/perfis independentes (ex.: Chrome normal + janela anônima, ou Chrome + Edge) para testar sessão única.
- Um usuário interno com credencial conhecida e permissão financeira.
- Um responsável com credencial do Portal do Responsável (`portal_only = true`) e vínculo ativo.
- Massa de teste financeira com pelo menos 500 matrículas e 6.000 mensalidades em um ano letivo de teste, incluindo os casos do §3.
- `npx tsc --noEmit` e `npx next build` verdes antes do QA.

## 1. Sessão do sistema interno

### 1.1 Login e recarregamento

1. Abra o sistema no navegador A e faça login.
2. Recarregue a página (F5) várias vezes.
   - **Esperado:** continua autenticado, sem confirmação de substituição.
3. Feche a guia.
4. Abra o sistema novamente no mesmo navegador.
   - **Esperado:** tela de login, sem sessão herdada.
5. Faça login. Feche o navegador inteiro (com “continuar de onde parou” habilitado, se possível) e reabra.
   - **Esperado:** a guia restaurada não está autenticada; pede login.
6. Opcional: no navegador A, mate o processo do navegador (gerenciador de tarefas) com a sessão aberta, reabra e aguarde pelo menos 2 minutos antes de tentar entrar.
   - **Esperado:** a sessão antiga não é reconhecida; pede login. Se tentar entrar antes dos 2 minutos, a confirmação de substituição deve aparecer e encerrar a antiga ao confirmar.

### 1.2 Nova guia no mesmo navegador

1. Com a guia A autenticada, abra uma segunda guia B no mesmo navegador e acesse o sistema.
   - **Esperado:** B não entra automaticamente; mostra login.
2. Informe as credenciais válidas na guia B.
   - **Esperado:** aparece a confirmação de substituição, explicando que a sessão anterior será encerrada e que alterações não salvas podem ser perdidas.
3. Clique em **Cancelar**.
   - **Esperado:** B volta ao login; A continua funcionando normalmente em todas as operações.
4. Repita o login em B e clique em **Continuar**.
   - **Esperado:** B entra; A é bloqueada com aviso de sessão encerrada e não consegue mais consultar nem salvar; qualquer ação em A é recusada.

### 1.3 Dois dispositivos/perfis

1. Faça login no navegador A. Em um navegador/perfil diferente (B), tente entrar com a mesma credencial.
   - **Esperado:** B mostra a confirmação de substituição após credenciais válidas.
2. Cancele em B: A continua ativa.
3. Confirme em B: A é encerrada; B é a única sessão ativa.
4. Em A, tente salvar um formulário aberto antes da substituição.
   - **Esperado:** operação recusada e redirecionamento para login/aviso de sessão substituída.

### 1.4 Fechamento e presença

1. Com a guia A autenticada, mantenha-a aberta por alguns minutos e monitore a aba Network.
   - **Esperado:** há verificações periódicas leves e heartbeats de presença coerentes; a sessão não cai.
2. Feche a guia A e reabra imediatamente o sistema.
   - **Esperado:** login (o fechamento normal encerra a sessão; não há carência de reabertura).
3. Verifique no banco (ambiente de teste) que a sessão encerrada não está com `status = 'ativa'`.

### 1.5 Logout e sessão encerrada

1. Faça login e use “Sair da Conta”.
   - **Esperado:** sessão interna encerrada no banco, cookie removido, redirecionamento ao login.
2. Volte pelo histórico do navegador para uma página interna.
   - **Esperado:** não acessa o shell; gate leva ao login.

## 2. Financeiro: período, KPIs e escopo

### 2.1 Massa de teste sugerida (escola/ano letivo de homologação)

Criar entre os planos do ano letivo:

- 1 parcela **paga** com vencimento no mês M e `pago_em` no mês M;
- 1 parcela **paga** com vencimento no mês M-1 e `pago_em` no mês M (baixa retroativa);
- 1 parcela **pendente** com vencimento no mês M e data já passada (vencida no mês);
- 1 parcela **pendente** com vencimento no mês M-1 e data já passada (vencida em mês anterior);
- 1 parcela **pendente** com vencimento no mês M futuro (em aberto no mês);
- 1 parcela **pendente** com vencimento em mês futuro distante (em aberto no ano);
- 1 parcela **cancelada**;
- 1 parcela **isenta**;
- 1 parcela com **desconto** aplicado (valor final menor que o original);
- 1 cobrança de turma **AEE/complementar**;
- 1 parcela de plano do ano letivo com vencimento em **ano civil seguinte** (ex.: primeira parcela em janeiro do ano seguinte).

Anote os valores esperados por mês e para o ano inteiro antes de abrir a tela.

### 2.2 Conferência de filtros e KPIs

1. Abra Dashboard → Financeiro.
   - **Esperado:** filtro “Período de referência” com meses + “O ano inteiro”; mês atual selecionado; Tipo “Todas”; ano ativo selecionado.
2. Selecione o mês M e confira Previsto, Recebido, Em aberto, Vencido e Inadimplência contra a massa.
   - Previsto = pagas + pendentes com vencimento em M (sem canceladas/isentas).
   - Recebido = pagas com `pago_em` em M (inclui a baixa retroativa).
   - Em aberto = pendentes de M com vencimento ≥ hoje.
   - Vencido = pendentes de M com vencimento < hoje.
   - Inadimplência = Vencido ÷ Previsto do mês (ou “—” se Previsto = 0).
3. Selecione “O ano inteiro”.
   - **Esperado:** rótulos passam a “no ano”; os cinco KPIs usam janeiro–dezembro; a parcela que vence no ano seguinte não entra em nenhum dos cincos; Vencidas passa a listar até 5 vencidas de qualquer mês do ano, ordenadas pelas mais atrasadas.
4. Selecione o ano letivo anterior e o atual, alternando meses.
   - **Esperado:** ano/período alteram o conjunto de dados e nenhum valor antigo fica sob o filtro novo.
5. Troque o Tipo para “Curricular” e depois “AEE e Complementares”.
   - **Esperado:** KPIs, gráfico, Vencidas e Próximos mudam; Visão global e Pendência permanecem iguais.
6. Na Visão global, confira:
   - linhas Curricular, AEE e Complementares e Total;
   - Total = soma das duas linhas em Previsto, Recebido e Vencido;
   - Previsto/Recebido/Vencido usam o período selecionado;
   - o card informa que não muda com o Tipo.
7. No gráfico:
   - mostra os 12 meses do ano, filtrados por Tipo;
   - ao trocar o mês, só o destaque muda (as barras não mudam);
   - em “O ano inteiro”, nenhum mês fica destacado.
8. Em Próximos vencimentos:
   - continuam listando pendentes entre hoje e hoje + 6 dias;
   - mudar o período de referência não altera a lista;
   - mudar o Tipo altera.
9. Em Vencidas em destaque:
   - no mês M, só vencidas de M;
   - no ano inteiro, vencidas de qualquer mês do ano;
   - até 5, mais atrasadas primeiro, filtradas por Tipo.
10. Confira os totais contra Cobranças com filtros equivalentes (ano letivo, situação/vencimento e tipo). Os números devem bater para os mesmos recortes.
11. Repita a conferência com um mês futuro e com um mês passado:
    - mês futuro: Em aberto pode ter valor; Vencido e Inadimplência ficam zerados (ou “—” se Previsto = 0);
    - mês passado: Em aberto fica zerado; Vencido concentra as pendências do mês.

### 2.3 Escopos explícitos

1. Sem alterar filtros, percorra KPIs, gráfico, Visão global, Vencidas, Próximos e Pendência.
   - **Esperado:** é possível identificar na própria tela quais blocos mudam com Período, quais mudam com Tipo e quais não mudam; a Visão global diz que não muda com Tipo; o gráfico diz que mostra os 12 meses.
2. Peça a alguém que não participou da implementação para apontar, sem ajuda, o que muda ao trocar o Tipo e ao trocar o Período.
   - **Esperado:** acerta os blocos principais (critério SC-009).

### 2.4 Skeletons e concorrência

1. Abra o Financeiro pela primeira vez.
   - **Esperado:** skeletons nos blocos; nenhum spinner de página inteira; a aba Network mostra uma única consulta inicial para o Financeiro (sem segunda consulta automática do ano resolvido).
2. Troque o período de um mês para outro.
   - **Esperado:** entram em skeleton os 5 KPIs, Vencidas e Visão global; gráfico (só o destaque muda), Próximos e Pendência permanecem estáveis.
3. Troque o Tipo.
   - **Esperado:** skeleton em KPIs, gráfico, Vencidas e Próximos; Visão global e Pendência estáveis.
4. Troque o ano letivo.
   - **Esperado:** todos os blocos dependentes entram em skeleton e atualizam.
5. Faça 4 trocas rápidas de mês/tipo.
   - **Esperado:** ao final, os valores exibidos correspondem exatamente ao último filtro selecionado; nenhum valor de filtro anterior sobrescreve o atual.
6. Simule falha de rede (offline no DevTools) durante uma troca.
   - **Esperado:** mensagem com “Tentar novamente”; blocos não afetados que já estavam carregados permanecem; ao voltar online e tentar novamente, atualiza.

### 2.5 Desempenho (500 ms)

1. Com a massa representativa (≥500 matrículas, ≥6.000 mensalidades) e build de produção aquecido, abra o DevTools → Network.
2. Execute 5 vezes cada ação e anote o tempo de resposta:
   - trocar a escola no Dashboard;
   - abrir a aba Financeiro a partir de outra aba;
   - trocar o mês;
   - alternar mês ↔ ano inteiro;
   - trocar o Tipo.
3. Calcule o p95 de cada conjunto.
   - **Esperado:** p95 ≤ 500 ms; uma RPC por atualização financeira; sem request duplicado; abas não visíveis não consultam dados.
4. Se o p95 ficar acima da meta, registre separadamente tempo de rede/RTT até o Supabase e tempo da RPC; avalie região do deploy/banco antes de qualquer cache.

## 3. Portal do Responsável: inatividade de 60 minutos

### 3.1 Contador e pop-up aos 30 restantes

Para não aguardar 30 minutos reais, em ambiente de teste ajuste `ultima_atividade_em`/`expira_em` da sessão do portal para deixar exatamente 30 minutos restantes e recarregue o portal.

1. Faça login no Portal do Responsável.
   - **Esperado:** nenhum contador visível enquanto faltarem mais de 30 minutos.
2. Ajuste no banco de teste para ~30 min restantes e recarregue.
   - **Esperado:** aparece `Sessão: 29m 59s` (ou próximo) no header e o pop-up com o mesmo tempo restante e os botões “Continuar conectado” e “Sair agora”.
3. Clique em “Continuar conectado”.
   - **Esperado:** pop-up fecha, contador some, sessão fica com ~60 min no servidor.
4. Ajuste novamente para ~10 min restantes e recarregue.
   - **Esperado:** contador e pop-up aparecem imediatamente com ~10 min.
5. Feche o pop-up sem confirmar e use o portal.
   - **Esperado:** o contador continua; a sessão não é renovada; ao chegar a zero, o portal vai ao login com “Sessão encerrada por inatividade”.
6. Tente salvar/executar uma ação após a expiração (com a tela antiga aberta).
   - **Esperado:** recusada; redireciona ao login.

### 3.2 Tempo real, aba em segundo plano e relógio

1. Com uma sessão nova, deixe o portal aberto sem interagir e coloque a aba em segundo plano por alguns minutos.
   - **Esperado:** ao voltar, o tempo restante diminuiu pelo tempo real decorrido (não congelou nem reiniciou).
2. Recarregue o portal com 10 min restantes.
   - **Esperado:** o contador continua de ~10 min, não volta a 60.
3. Altere o relógio do sistema operacional em alguns minutos e recarregue.
   - **Esperado:** o tempo restante continua coerente com o servidor (offset), sem ganhar/perder minutos indevidos.
4. Feche o navegador e reabra antes de 60 min sem atividade.
   - **Esperado:** continua autenticado; se a faixa de aviso estiver ativa, contador/pop-up aparecem com o tempo restante.
5. Ajuste a sessão para expirada (ou espere 60 min) e reabra.
   - **Esperado:** login obrigatório.

### 3.3 Múltiplas guias do portal

1. Abra o portal em duas guias.
2. Deixe ~30 min restantes em uma e recarregue as duas.
   - **Esperado:** ambas exibem contador/pop-up.
3. Confirme “Continuar conectado” em uma.
   - **Esperado:** a outra reflete a renovação (contador some / tempo volta a ~60 min).
4. Feche uma guia; a outra continua normalmente.

### 3.4 Independência do sistema interno

1. Faça login no sistema interno e no portal no mesmo navegador.
2. Faça logout no sistema interno.
   - **Esperado:** o portal continua autenticado.
3. Faça logout no portal.
   - **Esperado:** o sistema interno não é afetado (se ainda autenticado).

## 4. Verificações finais

```bash
npx tsc --noEmit
npx eslint
npx next build
```

- `tsc` sem erros; `eslint` sem novos achados além do baseline; build verde.
- Conferir que nenhuma rota/ação protegida ficou sem guard de sessão.
- Conferir que os dados financeiros retornam iguais aos de Cobranças e que não houve alteração de permissões.
- Aplicar as migrations em produção antes do deploy do código, conforme padrão do projeto.
