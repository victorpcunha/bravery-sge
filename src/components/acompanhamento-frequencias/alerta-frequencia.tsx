import { AlertTriangle } from 'lucide-react'

export default function AlertaFrequencia() {
  return (
    <span title="Abaixo da frequência mínima" className="inline-flex shrink-0">
      <AlertTriangle className="h-4 w-4 text-destructive" aria-hidden="true" />
      <span className="sr-only">Abaixo da frequência mínima</span>
    </span>
  )
}
