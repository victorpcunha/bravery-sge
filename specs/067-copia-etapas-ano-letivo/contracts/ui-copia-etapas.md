# Contract: UI — Cópia de Etapas e Subetapas ao Criar Novo Ano Letivo

**Feature**: `specs/067-copia-etapas-ano-letivo`

## 1. Tela de criação de ano letivo (`TabCalendarios.tsx`)

O formulário **Novo Ano Letivo** (modal existente) não ganha campos, seleção de etapas nem passo adicional (FR-006, US2 cenário 5). Ao salvar:

1. Chama `createAnoLetivo(...)` e recebe `{ ano, copiaEtapas }`.
2. Atualiza a lista/seleção de anos com `ano` e fecha o modal como hoje.
3. Exibe **toast de sucesso** (`toast.success`) com o texto de `mensagemCriacaoAnoComCopiaEtapas(ano.descricao, copiaEtapas)`:
   - Com etapas e subetapas: `Ano letivo criado! 3 etapas e 2 subetapas copiadas de 2026.`
   - Com etapas e sem subetapas: `Ano letivo criado! 3 etapas copiadas de 2026.`
   - Sem origem/etapas: `Ano letivo criado! Nenhuma etapa de ensino foi copiada (não há etapas configuradas em anos anteriores).`
4. Em exceção (incluindo falha atômica da cópia), exibe `toast.error` com `error.message` (mensagem atômica: `Não foi possível criar o ano letivo e copiar as etapas de ensino. Nenhuma alteração foi salva. Tente novamente.`). O modal permanece aberto para nova tentativa e a lista não recebe o ano.

**Nenhuma outra alteração visual** no modal, cartões, seletores ou ações de ano letivo.

## 2. Tela de Etapas (`TabEtapas.tsx`)

**Sem alteração de código.** Comportamento esperado após a cópia:

- Ao selecionar o novo ano letivo no filtro **Ano Letivo**, `getTodasEtapasEnsino(schoolId, anoLetivoId)` já retorna as etapas copiadas e `getSubetapas(etapa.id)` retorna as subetapas copiadas; a tela exibe os mesmos nomes, códigos INEP, situação (Ativo/Inativo) e subetapas do ano de origem.
- Desativar/ativar uma etapa no novo ano usa `upsertEtapaEnsino`, que filtra por `(school_id, ano_letivo_id, etapa_codigo)` → altera somente o registro do novo ano.
- Editar/excluir/adicionar subetapa no novo ano usa os IDs próprios do novo ano → não afeta o ano de origem.
- A remoção do que não interessa no novo ano é feita pelos controles existentes (switch da etapa; editar/excluir subetapa), sem confirmação ou fluxo novo.
- Sem etapas copiadas (escola sem origem), a tela permanece como hoje (todas as etapas do catálogo desativadas; o usuário configura manualmente).

## 3. Responsividade, acessibilidade e dark mode

- Nenhum componente visual novo; o toast usa o Sonner já configurado (tokens do Design System, legível em Light/Dark Mode).
- Textos do toast são curtos e quebram linha em telas de 320 px sem rolagem horizontal.
- A informação é transmitida por texto (quantidades/origem), não apenas por cor (PE-901).
- Nenhuma ação depende de hover; o fluxo de criação continua operável por teclado como hoje.

## 4. Fluxos preservados

- Editar, ativar, encerrar, reativar ou excluir ano letivo **não** dispara cópia de etapas.
- Calendários, eventos, regras da spec 066 (unicidade de ativo, encerramento com turmas fechadas, data de término informativa), permissões e demais telas permanecem inalterados.
- Exclusão de ano letivo segue a regra existente de dependências (um ano com etapas copiadas aparece com a dependência "Etapas de ensino" no diálogo de bloqueio, sem mudança de comportamento).
