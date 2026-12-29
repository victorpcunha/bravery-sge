# Contrato de migração — token `accent`

**Feature**: 059-painel-aluno-financeiro
**Date**: 2026-12-28

## 1. Tokens

```css
/* light */
--accent: #EEF2FF;
--accent-foreground: #1E1B4B;
--chart-5: #7C3AED; /* era #F59E0B */

/* dark */
--accent: #334155;
--accent-foreground: #F1F5F9;
```

Permanecem inalterados:
- `--warning: #F59E0B` (light) / `#FBBF24` (dark)
- `--calendar-recesso: #F59E0B` (light) / `#EF4444` (dark)

## 2. Regra de uso após a mudança

| Papel | Token/classe |
|---|---|
| Destaque de marca (ícones, badges de destaque, “hoje”) | `primary` / `bg-primary/10 text-primary` |
| Superfície de hover/foco/seleção | `accent` / `hover:bg-accent` (sem `/10`) |
| Texto sobre superfície `accent` | `accent-foreground` |
| Badge informativa | `StatusBadge status="info"` → tokens `--info` |
| Aviso | `warning` (âmbar) |
| Gradiente de marca | `from-primary to-primary/80` |

## 3. Inventário de migração (arquivos/ocorrências)

| Arquivo | Ocorrência atual | Ação |
|---|---|---|
| `src/app/globals.css` | `--accent` light/dark, `--chart-5` | Atualizar tokens e comentários |
| `src/components/ui/button.tsx` | variante `accent` | Remover variante; migrar usos para `secondary` |
| `src/app/(app)/(auth)/censo-escolar/page.tsx` e `src/components/censo/situacao-final-painel.tsx` | `variant="accent"` | `variant="secondary"` |
| `src/components/feedback/status-badge.tsx` | `info: bg-accent/10 text-accent border-accent/20` | `bg-info/10 text-info border-info/20` |
| `src/components/faturamento/desconto-antecipacao-dialog.tsx` | caixa `border-accent/50 bg-accent/10`, ícone `text-accent-foreground` | `border-warning/50 bg-warning/10`, ícone `text-warning` |
| `src/components/ui/date-picker.tsx` | hoje `bg-accent/20 text-accent` | `bg-primary/10 text-primary` |
| `src/components/ui/modern-tabs.tsx`, `documentos-tabs.tsx`, `painel-tabs.tsx`, `agenda-filtros.tsx`, `time-picker.tsx`, `clickable-pill.tsx`, `copy-chip.tsx`, `historico-entregas.tsx`, `aba-geral-etapas.tsx`, `plano-aula-diario.tsx`, `celula-aula-popover.tsx`, `PessoaForm.tsx`, `escola-form.tsx`, `plano-ensino/[id]/page.tsx` | `hover:bg-accent/10` / `/15` / `/5` | `hover:bg-accent` |
| `src/components/layout/topbar.tsx`, `src/app/login/page.tsx`, `src/app/portal/[slug]/login/page.tsx`, `src/components/portal/portal-topbar.tsx`, `src/components/portal/portal-sidebar.tsx` | `from-primary to-accent` | `from-primary to-primary/80` |
| `src/app/login/page.tsx`, `src/app/portal/[slug]/login/page.tsx` | `focus:border-accent focus:ring-accent/20` | `focus:border-primary focus:ring-primary/20` |
| `src/app/(app)/gestao-pedagogica/diario-classe/page.tsx` e `[turmaId]/page.tsx` | turno Noturno com `accent` | `bg-info/10 text-info border-info/20` |
| `src/components/painel-pessoa/card-historico.tsx` | `bg-accent/10 text-accent`, `text-accent` | `bg-primary/10 text-primary`, `text-primary` |
| `src/components/painel-pessoa/card-evolucao.tsx`, `card-desempenho-disciplina.tsx`, `card-identificacao.tsx` | `text-accent` / `bg-accent/10 text-accent` | `text-primary` / `text-primary` sem fundo (avatar removido) |
| `src/app/(app)/(auth)/design-system-demo/page.tsx`, `detail-page.tsx` | `bg-accent/10 text-accent`, `text-accent` | `bg-primary/10 text-primary`, `text-primary` |
| `DESIGN.md`, `.impeccable/design.json`, `AGENTS.md`, `specs/002-design-system/catalog.md` | descrições/hex do `accent` âmbar, `chart-5` e regras de gradiente/foco | Atualizar para o novo papel/tokens |

## 4. Critérios de aceite do token

- Nenhuma classe `text-accent`, `bg-accent/10` (como cor de marca), `from-primary to-accent` ou `focus:border-accent` remanescente no código.
- `accent` usado somente como superfície de interação (`hover:bg-accent`, `focus:bg-accent`, `bg-accent`, `accent-foreground`).
- Contrastes:
  - `#1E1B4B` sobre `#EEF2FF` (texto em accent) ≥ 12:1;
  - `#4F46E5` sobre `#FAFAFA` = 6.02:1 (inalterado);
  - `#F1F5F9` sobre `#334155` (dark) ≥ 7:1.
- Nenhum âmbar fora de `--warning` e `--calendar-recesso` no tema claro (incluindo `--chart-5`).
