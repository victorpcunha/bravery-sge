'use client'

import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import { Clock } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

const HORAS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'))
const MINUTOS_BASE = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'))

function parseHora(value: string): { hora: string; minuto: string } | null {
  const match = value.match(/^(\d{2}):(\d{2})$/)
  if (!match) return null
  const hora = Number(match[1])
  const minuto = Number(match[2])
  if (hora > 23 || minuto > 59) return null
  return { hora: match[1], minuto: match[2] }
}

function formatarEntrada(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 4)
  if (digits.length <= 2) return digits
  return `${digits.slice(0, 2)}:${digits.slice(2)}`
}

function navegarLista(event: KeyboardEvent<HTMLDivElement>, ref: RefObject<HTMLDivElement | null>) {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
  event.preventDefault()
  const items = Array.from(ref.current?.querySelectorAll<HTMLButtonElement>('[role="option"]') || [])
  if (items.length === 0) return
  const index = items.indexOf(document.activeElement as HTMLButtonElement)
  const nextIndex = event.key === 'ArrowDown'
    ? Math.min(items.length - 1, index + 1)
    : Math.max(0, index - 1)
  items[nextIndex]?.focus()
}

type TimePickerProps = {
  value: string
  onChange: (v: string) => void
  disabled?: boolean
  placeholder?: string
  ariaLabel?: string
  invalid?: boolean
}

export function TimePicker({ value, onChange, disabled, placeholder = 'Selecionar', ariaLabel, invalid: invalidProp }: TimePickerProps) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState(value || '')
  const [invalid, setInvalid] = useState(false)
  const lastValidRef = useRef(value || '')
  const horaRef = useRef<HTMLDivElement>(null)
  const minutoRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (open) return
    const parsed = parseHora(value)
    const normalized = parsed ? `${parsed.hora}:${parsed.minuto}` : ''
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setText(normalized)
    lastValidRef.current = normalized
    setInvalid(false)
  }, [value, open])

  useEffect(() => {
    if (!open) return
    for (const ref of [horaRef, minutoRef]) {
      ref.current
        ?.querySelector('[data-selected="true"]')
        ?.scrollIntoView({ block: 'center' })
    }
  }, [open])

  const parsedText = parseHora(text)
  const horaSelecionada = /^\d{2}$/.test(text.slice(0, 2)) ? text.slice(0, 2) : ''
  const minutoSelecionado = parsedText?.minuto || ''
  const minutos = minutoSelecionado && !MINUTOS_BASE.includes(minutoSelecionado)
    ? [...MINUTOS_BASE, minutoSelecionado].sort()
    : MINUTOS_BASE

  const confirmar = () => {
    const parsed = parseHora(text)
    if (!parsed) {
      setText(lastValidRef.current)
      setInvalid(true)
      return false
    }
    const normalized = `${parsed.hora}:${parsed.minuto}`
    lastValidRef.current = normalized
    setText(normalized)
    setInvalid(false)
    onChange(normalized)
    setOpen(false)
    return true
  }

  const handleOpenChange = (next: boolean) => {
    if (next) {
      setOpen(true)
      return
    }

    const parsed = parseHora(text)
    if (parsed) {
      const normalized = `${parsed.hora}:${parsed.minuto}`
      lastValidRef.current = normalized
      setText(normalized)
      setInvalid(false)
      onChange(normalized)
    } else {
      setText(lastValidRef.current)
      setInvalid(false)
    }
    setOpen(false)
  }

  const handleInput = (raw: string) => {
    const next = formatarEntrada(raw)
    setText(next)
    const digits = next.replace(/\D/g, '')
    setInvalid(digits.length === 4 && !parseHora(next))
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      confirmar()
      return
    }

    if (event.key === 'Escape') {
      event.preventDefault()
      setText(lastValidRef.current)
      setInvalid(false)
      setOpen(false)
      return
    }

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const selected = horaRef.current?.querySelector<HTMLButtonElement>('[data-selected="true"]')
      const first = horaRef.current?.querySelector<HTMLButtonElement>('[role="option"]')
      ;(selected || first)?.focus()
    }
  }

  const escolherHora = (hora: string) => {
    const minutoAtual = text.includes(':') ? text.slice(3, 5) : ''
    const minuto = /^\d{2}$/.test(minutoAtual) ? minutoAtual : '00'
    setText(`${hora}:${minuto}`)
    setInvalid(false)
  }

  const escolherMinuto = (minuto: string) => {
    const hora = /^\d{2}$/.test(text.slice(0, 2)) ? text.slice(0, 2) : '00'
    const normalized = `${hora}:${minuto}`
    lastValidRef.current = normalized
    setText(normalized)
    setInvalid(false)
    onChange(normalized)
    setOpen(false)
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <div className="relative">
          <Input
            value={text}
            onChange={event => handleInput(event.target.value)}
            onClick={event => {
              event.stopPropagation()
              setOpen(true)
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={handleKeyDown}
            aria-label={ariaLabel}
            aria-invalid={invalid || invalidProp || undefined}
            placeholder={placeholder}
            disabled={disabled}
            autoComplete="off"
            inputMode="numeric"
            maxLength={5}
            className="pr-9 tabular-nums"
          />
          <Clock className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        </div>
      </PopoverTrigger>
      <PopoverContent
        className="w-[260px] p-2"
        align="start"
        onOpenAutoFocus={event => event.preventDefault()}
      >
        <div className="flex gap-2">
          <div
            ref={horaRef}
            className="max-h-48 flex-1 overflow-y-auto pr-1"
            role="listbox"
            aria-label="Hora"
            onKeyDown={event => navegarLista(event, horaRef)}
          >
            {HORAS.map(hora => (
              <button
                key={hora}
                type="button"
                role="option"
                aria-selected={hora === horaSelecionada}
                data-selected={hora === horaSelecionada}
                onClick={() => escolherHora(hora)}
                className={cn(
                  'flex h-9 w-full items-center justify-center rounded-sm text-[13px] tabular-nums transition-colors',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  hora === horaSelecionada
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-foreground hover:bg-accent'
                )}
              >
                {hora}
              </button>
            ))}
          </div>
          <div className="w-px bg-border" aria-hidden="true" />
          <div
            ref={minutoRef}
            className="max-h-48 flex-1 overflow-y-auto pr-1"
            role="listbox"
            aria-label="Minuto"
            onKeyDown={event => navegarLista(event, minutoRef)}
          >
            {minutos.map(minuto => (
              <button
                key={minuto}
                type="button"
                role="option"
                aria-selected={minuto === minutoSelecionado}
                data-selected={minuto === minutoSelecionado}
                onClick={() => escolherMinuto(minuto)}
                className={cn(
                  'flex h-9 w-full items-center justify-center rounded-sm text-[13px] tabular-nums transition-colors',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  minuto === minutoSelecionado
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-foreground hover:bg-accent'
                )}
              >
                {minuto}
              </button>
            ))}
          </div>
        </div>
        {invalid && (
          <p role="alert" className="mt-2 text-[12px] text-destructive">
            Use HH:MM (00:00–23:59)
          </p>
        )}
      </PopoverContent>
    </Popover>
  )
}
