# Contrato — `TimePicker` digitável

**Feature**: `046-quadro-aulas-refinamento`

**Arquivo**: `src/components/ui/time-picker.tsx` (reescrita)

**Referência visual/comportamental**: `src/components/ui/date-picker.tsx`

## API pública (inalterada)

```ts
type TimePickerProps = {
  value: string
  onChange: (v: string) => void
  disabled?: boolean
  placeholder?: string
  ariaLabel?: string
}

export function TimePicker(props: TimePickerProps): JSX.Element
```

## Formato

- Entrada/saída: `HH:MM` (24h), `00:00`–`23:59`.
- `value` vazio é permitido (campo não preenchido).
- Valores parciais (`08`, `08:1`) são apenas texto local; não chamam `onChange`.
- `onChange` só é chamado com valor válido completo.

## Estrutura

```tsx
<Popover open={open} onOpenChange={setOpen}>
  <PopoverTrigger asChild>
    <div className="relative">
      <Input
        value={text}
        onChange={...}
        onFocus={() => setOpen(true)}
        onKeyDown={...}
        aria-label={ariaLabel}
        aria-invalid={invalid}
        placeholder={placeholder}
        disabled={disabled}
        className="pr-9 tabular-nums"
        inputMode="numeric"
      />
      <Clock className="absolute right-3 ..." />
    </div>
  </PopoverTrigger>
  <PopoverContent className="w-[260px] p-2" align="start">
    {/* listas de horas e minutos */}
  </PopoverContent>
</Popover>
```

## Comportamento

| Evento | Resultado |
|---|---|
| Foco/clique no input | Abre o popover, mantém o foco no input |
| Digitar dígitos | Máscara insere `:` após 2 dígitos, máximo 5 caracteres |
| Digitar valor válido | Atualiza `text`; `onChange` pode ser aplicado ao confirmar |
| Digitar valor inválido | `aria-invalid=true`, hint `Use HH:MM (00:00–23:59)`, mantém o último valor válido |
| `Enter` com valor válido | Confirma, chama `onChange`, fecha |
| `Enter` com valor inválido | Não grava; mantém o último valor válido e o hint |
| `Esc` | Fecha sem gravar valor inválido; texto volta ao último valor válido |
| Clique em hora | Atualiza a hora mantendo o minuto (ou `00`), mantém o popover aberto |
| Clique em minuto | Atualiza o minuto, chama `onChange`, fecha |
| Clique fora | Fecha; se o texto for válido, confirma; se inválido, restaura o último válido |
| `Tab` | Segue a ordem normal; o popover não prende o foco |

## Listas

- Horas: `00` a `23`.
- Minutos: `00`, `05`, `10`, ..., `55`; incluir o minuto atual quando não for múltiplo de 5 (ex.: `17`) para representar o valor digitado.
- Item selecionado: `bg-primary text-primary-foreground`; itens usam `rounded-sm`, `text-[13px] tabular-nums`.
- Scroll vertical com `max-h-48`.
- `role="listbox"`/`role="option"` + `aria-selected`, como no componente atual.

## Acessibilidade

- `Input` com `aria-label` (ou `ariaLabel`) e `aria-invalid` quando aplicável.
- Hint de formato com `role="alert"` apenas quando inválido (evitar ruído em digitação parcial).
- `Esc` fecha; foco retorna ao input.
- Listas navegáveis por teclado com setas + `Enter`.
- Alvo de toque mínimo de 44px no input/botões em mobile (herdado dos componentes shadcn).

## Compatibilidade

- Mantém o uso atual em Identificação (intervalos) e Aulas Extras.
- Não altera `Intervalo` (`{ horario_inicial, horario_final }`) nem o payload do quadro.
- Não adiciona dependências npm.
- Não substitui `DatePicker`; são componentes independentes.

## Testes manuais mínimos

1. Digitar `08:15` + `Enter` → valor `08:15`.
2. Digitar `8:5` (parcial) → não grava; hint visível.
3. Digitar `25:00` → não grava; mantém valor anterior.
4. Selecionar `09` na lista de horas e `30` na de minutos → `09:30`.
5. Abrir com valor `10:17` → lista de minutos inclui `17` selecionado.
6. `Esc` após digitar parcial → restaura o último valor válido.
7. Navegação apenas por teclado (Tab/setas/Enter/Esc).
