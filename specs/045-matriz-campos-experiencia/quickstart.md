# Quickstart — QA Manual

**Feature**: `045-matriz-campos-experiencia` | **Date**: 2026-10-26

Roteiro de validação ponta a ponta. O repositório não possui suíte automatizada; a validação combina QA manual, `tsc`, lint e build.

## Pré-requisitos

1. Aplicar a migration no SQL Editor do Supabase:
   - `supabase-migrations/patch_matriz_campos_experiencia.sql`
2. Ter uma escola com:
   - ano letivo ativo;
   - etapas de Educação Infantil (códigos 1, 2 e/ou 3);
   - uma matriz de Ensino Fundamental para regressão;
   - usuário com o recurso `gestao-academica.estrutura-academica.matrizes`.
3. Iniciar o app:
   ```powershell
   npx next dev -p 3001
   ```
4. Abrir `Estrutura Acadêmica > Matrizes`.

## 0. Sanidade da migration

No SQL Editor:

```sql
-- Tabela existe
select to_regclass('public.academico_campos_experiencia_catalogo');

-- Coluna existe e disciplina_id é nullable
select column_name, is_nullable, data_type
from information_schema.columns
where table_name = 'academico_matriz_disciplinas'
  and column_name in ('disciplina_id', 'campo_experiencia_catalogo_id');

-- Constraints
select conname, pg_get_constraintdef(oid)
from pg_constraint
where conrelid = 'academico_matriz_disciplinas'::regclass
  and conname = 'chk_matriz_item_unico';

-- Índice único parcial
select indexname, indexdef
from pg_indexes
where tablename = 'academico_matriz_disciplinas'
  and indexname = 'uq_matriz_periodo_campo';
```

Esperado:
- tabela existe;
- `disciplina_id` nullable;
- `campo_experiencia_catalogo_id` nullable;
- check exatamente um vínculo;
- índice único parcial presente.

## 1. Catálogo por escola e ano

1. Selecione a escola e o ano letivo ativo.
2. Clique em **Catálogo de Campos** no cabeçalho da listagem.
3. Confirme que aparecem os 5 campos oficiais:
   - Corpo, Gestos e Movimento (CG)
   - Escuta, Fala, Pensamento e Imaginação (EF)
   - Espaços, tempos, quantidades, relações e transformações (ET)
   - O eu, o outro e o nós (EO)
   - Traços, Sons, Cores e Formas (TS)
4. Clique em **Adicionar** no campo CG e confirme que ele fica **Ativo**.
5. Clique em **Adicionar todos os campos** e confirme que os demais ficam **Ativos**.
6. Inative EF e confirme:
   - o campo continua listado como **Inativo**;
   - nenhuma matriz existente perde o vínculo.
7. Troque para outro ano letivo e abra o catálogo:
   - os campos devem estar **Não configurados**;
   - a configuração do ano anterior não foi copiada.
8. Configure o segundo ano com um conjunto diferente.
9. Tente excluir um campo já usado em uma matriz:
   - deve ser bloqueado com mensagem orientando inativar.
10. Tente adicionar o mesmo campo duas vezes:
    - a ação deve ser idempotente ou bloquear a duplicidade.

**Passa se**: cada ano tem configuração independente; exclusão em uso é bloqueada; inativação não remove vínculos.

## 2. Matriz de Educação Infantil

1. Crie uma matriz com etapa **Educação infantil - creche (0 a 3 anos)** (código 1).
2. Configure `tipo_turma` com **Regular** e/ou **Integral**.
3. Salve e expanda um período.
4. Verifique:
   - o botão é **Adicionar Campos de Experiência**;
   - **Adicionar Disciplina** não existe;
   - a contagem usa “campo(s) de experiência”;
   - o vazio diz “Nenhum campo de experiência neste período”.
5. Repita com **Pré-escola** (código 2) e **Infantil unificada** (código 3).
6. Crie uma matriz de **Ensino Fundamental** e confirme que o botão continua **Adicionar Disciplina**.

**Passa se**: a UI ramifica corretamente por etapa e não há controles cruzados.

## 3. Adicionar Campo de Experiência

Com a matriz Infantil e o catálogo configurado:

1. Clique em **Adicionar Campos de Experiência**.
2. Confirme o título **Adicionar Campo de Experiência**.
3. Abra o select e verifique:
   - apenas campos **ativos** do ano da matriz;
   - campos já usados no período não aparecem;
   - o campo em edição aparece ao editar.
4. Sem selecionar campo, confirme a mensagem:
   - “Selecione um campo de experiência para visualizar os objetivos de aprendizagem”.
5. Selecione **Corpo, Gestos e Movimento**.
6. Confirme:
   - o bloco de objetivos carrega;
   - os códigos pertencem ao campo (ex.: `EI01CG...`/`EI02CG...` para creche; `EI03CG...` para pré-escola);
   - não aparecem objetivos de outro campo.
7. Ative **Regular**, informe uma carga > 0 e confirme que o input habilita.
8. Desative **Regular** e confirme que o valor é limpo e o input bloqueia.
9. Reative e informe a carga.
10. Clique em **Selecionar todos** e confirme que todos os objetivos listados ficam marcados.
11. Clique em **Limpar** e confirme que todos são desmarcados.
12. Marque 2 objetivos.
13. Em **Outras Habilidades**, adicione um código + descrição.
14. Salve.
15. Confirme:
    - toast de sucesso;
    - o campo aparece no período com nome/sigla, carga e quantidade de objetivos;
    - reabrir a edição restaura campo, carga, objetivos e habilidade manual.

**Passa se**: todos os dados persistem e o vínculo é reaberto corretamente.

## 4. Filtro por etapa da BNCC

### Creche (código 1)

1. Selecione o campo **Escuta, Fala, Pensamento e Imaginação**.
2. Confirme que os códigos retornados são `EI01...` e/ou `EI02...`.
3. Confirme que não há `EI03...`.

### Pré-escola (código 2)

1. Selecione o mesmo campo.
2. Confirme que os códigos retornados são `EI03...`.
3. Confirme que não há `EI01...`/`EI02...`.

### Infantil unificada (código 3)

1. Selecione o mesmo campo.
2. Confirme que há códigos de Creche **e** de Pré-escola.

### Sem correspondência

1. Use um campo cuja combinação etapa/campo não tenha objetivos (se disponível no ambiente).
2. Confirme:
   - estado vazio textual;
   - **Outras Habilidades** continua habilitado.

**Passa se**: nenhum objetivo de outra etapa/campo aparece.

## 5. Editar, trocar campo e remover

1. Edite um item e altere a carga Regular.
2. Salve e confirme a atualização.
3. Edite novamente e troque o campo selecionado.
4. Confirme que:
   - os objetivos do campo anterior foram limpos;
   - as habilidades manuais anteriores foram limpas;
   - o novo campo carrega seus objetivos.
5. Salve e confirme o novo vínculo.
6. Clique em excluir o item.
7. Confirme o `ConfirmDialog` **Remover Campo de Experiência**.
8. Confirme que o item e seus objetivos saem do período, sem afetar outros campos/períodos.

**Passa se**: troca não mistura objetivos e exclusão é isolada por item.

## 6. Replicação

1. Tenha uma matriz Infantil com pelo menos 2 períodos.
2. No primeiro período, adicione 2 campos com cargas e objetivos diferentes.
3. Clique em **Replicar para os demais períodos**.
4. Confirme que a mensagem cita campos, cargas, objetivos e outras habilidades.
5. Confirme a replicação.
6. Verifique em cada período de destino:
   - mesmos campos;
   - mesmas cargas;
   - mesmos objetivos BNCC;
   - mesmas habilidades manuais.
7. Abra o catálogo e confirme que ele não foi alterado.

**Passa se**: os destinos ficam idênticos à origem e o catálogo permanece intacto.

## 7. Regressão — etapas não Infantis

Em uma matriz de Ensino Fundamental:

1. Adicione uma disciplina com carga e objetivos.
2. Edite a disciplina e altere a carga.
3. Replique para os demais períodos.
4. Exclua uma disciplina.
5. Confirme que:
   - o modal continua “Adicionar/Editar Disciplina”;
   - o bloco “Tipo” e “Desconsiderar para reprovação” continuam;
   - as cargas, objetivos e Outras Habilidades funcionam como antes;
   - nenhum controle de Campo de Experiência aparece.

**Passa se**: o fluxo existente não regride.

## 8. Casos de borda

| Cenário | Resultado esperado |
|---------|--------------------|
| Nenhum campo ativo no ano | Modal informa ausência e oferece configurar catálogo; não salva |
| Nenhum `tipo_turma` configurado | Aviso e botão Adicionar desabilitado |
| Carga Regular/Integral desativada | Valor limpo e input bloqueado |
| Nenhuma carga > 0 | Servidor e cliente bloqueiam com mensagem |
| Campo duplicado no mesmo período | Bloqueado por constraint + mensagem |
| Mesmo campo em períodos diferentes | Permitido |
| Campo inativado após uso | Continua visível/editável na matriz; não aparece para novas inclusões |
| Troca de campo após marcar objetivos | Objetivos e manuais são limpos |
| Superadmin com filtro de escola | Catálogo usado é o da escola da matriz, não o do filtro |
| Matriz Infantil com disciplina legada | Disciplina não é exibida; aviso de legado; novas disciplinas bloqueadas no servidor |
| Objetivos sem correspondência | Estado vazio + Outras Habilidades habilitado |
| Nome/descrição longos | Layout não quebra; ações continuam acessíveis |

## 9. Auditoria

Em `Auditoria` (superadmin), confira registros para:

1. adicionar/ativar/inativar/excluir campo do catálogo;
2. criar/editar/excluir item de matriz de Infantil;
3. substituir objetivos;
4. replicar campos.

Cada registro deve conter:
- usuário;
- escola;
- data/hora;
- módulo `Matrizes Curriculares`;
- operação;
- nome do campo ou da matriz;
- diff/resumo coerente.

## 10. Validação técnica

```powershell
npx tsc --noEmit
npx next build
npx eslint "src/lib/campos-experiencia.ts" "src/lib/actions/matrizes.ts" "src/components/matrizes/catalogo-campos-experiencia-dialog.tsx" "src/app/(app)/gestao-academica/estrutura-academica/MatrizForm.tsx" "src/app/(app)/gestao-academica/estrutura-academica/TabMatrizes.tsx"
```

Critérios de aceite:
- `tsc` limpo;
- build verde;
- lint sem novos achados (comparar com o baseline do projeto);
- todos os cenários acima aprovados;
- nenhum erro no console do navegador/Supabase.
