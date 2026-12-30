'use client'

import { AlertCircle, CalendarClock, Info } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PillToggleGroup } from '@/components/ui/pill-toggle'
import { TimePicker } from '@/components/ui/time-picker'
import {
  DIAS_HORARIO,
  MENSAGENS_HORARIO,
  calcularDuracaoMinutos,
  formatarMinutosHHMM,
  normalizarDiaHorario,
  resolverResumoHorarios,
  validarHorarioHora,
  validarIntervaloHorario,
  type DiaSemanaChave,
  type HorariosPorDia,
} from '@/lib/turma-horarios'

type DiasHorariosFuncionamentoProps = {
  diasSelecionados: string[]
  onToggleDia: (dia: string) => void
  mesmoHorario: boolean
  onChangeMesmoHorario: (valor: boolean) => void
  turno: { inicio: string; fim: string }
  horariosPorDia: HorariosPorDia
  onChangeHorarioDia: (dia: DiaSemanaChave, campo: 'inicio' | 'fim', valor: string) => void
  mostrarErros: boolean
}

export function DiasHorariosFuncionamento({
  diasSelecionados,
  onToggleDia,
  mesmoHorario,
  onChangeMesmoHorario,
  turno,
  horariosPorDia,
  onChangeHorarioDia,
  mostrarErros,
}: DiasHorariosFuncionamentoProps) {
  const chavesSelecionadas = new Set(
    diasSelecionados
      .map(dia => normalizarDiaHorario(dia))
      .filter((chave): chave is DiaSemanaChave => chave !== null),
  )
  const diasCanon = DIAS_HORARIO
    .filter(info => chavesSelecionadas.has(info.chave))
    .map(info => info.rotulo)
  const diasInfoSelecionados = DIAS_HORARIO.filter(info => chavesSelecionadas.has(info.chave))

  const resumo = resolverResumoHorarios({
    mesmoHorario,
    diasSelecionados: diasCanon,
    turno,
    horariosPorDia,
  })

  const erroTurno = validarIntervaloHorario(turno.inicio, turno.fim, {
    campo: 'turno',
    mensagemObrigatorio: MENSAGENS_HORARIO.horarioTurnoObrigatorio,
  })

  const semDias = diasInfoSelecionados.length === 0

  return (
    <div className="rounded-lg border border-border bg-card p-4 space-y-4">
      <h4 className="text-[15px] font-semibold flex items-center gap-2">
        <CalendarClock className="h-4 w-4 text-primary" aria-hidden="true" />
        Dias e Horários de Funcionamento
      </h4>

      <PillToggleGroup
        options={DIAS_HORARIO.map(info => ({ value: info.rotulo, label: info.rotuloCurto }))}
        selectedValues={diasCanon}
        onToggleValue={onToggleDia}
        multiple
      />

      <div className="space-y-2">
        <p id="pergunta-mesmo-horario" className="text-[14px] font-medium text-foreground">
          Todos os dias com mesmo horário?
        </p>
        <div role="group" aria-labelledby="pergunta-mesmo-horario">
          <PillToggleGroup
            options={[
              { value: 'sim', label: 'Sim' },
              { value: 'nao', label: 'Não' },
            ]}
            value={mesmoHorario ? 'sim' : 'nao'}
            onValueChange={valor => onChangeMesmoHorario(valor === 'sim')}
          />
        </div>
      </div>

      {mesmoHorario && (
        <div className="space-y-3">
          {semDias ? (
            <p className="text-[13px] text-muted-foreground">
              Selecione ao menos um dia de funcionamento para definir os horários.
            </p>
          ) : erroTurno || resumo.pendente ? (
            <div className="rounded-lg border border-warning/40 bg-warning/10 p-3 flex items-start gap-2 text-[13px] text-foreground">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
              <p role="status">
                Informe um Horário Inicial e Final válido no Turno para definir o horário de funcionamento dos dias.
              </p>
            </div>
          ) : (
            <div className="rounded-lg border border-primary/20 bg-primary/5 p-4 space-y-3">
              <div className="flex items-start gap-2">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <p className="text-[14px] text-foreground">
                  Todos os dias selecionados terão o mesmo horário de funcionamento:{' '}
                  <span className="font-mono font-semibold tabular-nums">{turno.inicio.trim()}</span> às{' '}
                  <span className="font-mono font-semibold tabular-nums">{turno.fim.trim()}</span>.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <p className="text-[13px] text-muted-foreground">Total por dia</p>
                  <p className="text-[16px] font-semibold font-mono tabular-nums text-foreground">
                    {resumo.duracaoDia}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-[13px] text-muted-foreground">Carga horária semanal</p>
                  <p className="text-[16px] font-semibold font-mono tabular-nums text-foreground">
                    {resumo.cargaSemanal}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {!mesmoHorario && (
        <div className="space-y-4">
          {semDias ? (
            <p className="text-[13px] text-muted-foreground">
              Selecione ao menos um dia de funcionamento para definir os horários.
            </p>
          ) : (
            <div className="space-y-3">
              {diasInfoSelecionados.map(info => {
                const horario = horariosPorDia[info.chave]
                const inicio = horario?.inicio ?? ''
                const fim = horario?.fim ?? ''
                const inicioTrim = inicio.trim()
                const fimTrim = fim.trim()

                let erroDia: string | null = null
                if (!inicioTrim || !fimTrim) {
                  if (mostrarErros) {
                    erroDia = MENSAGENS_HORARIO.horarioDiaObrigatorio(info.rotulo)
                  }
                } else {
                  erroDia = validarIntervaloHorario(inicio, fim, {
                    campo: info.campo,
                    dia: info.chave,
                    mensagemObrigatorio: MENSAGENS_HORARIO.horarioDiaObrigatorio(info.rotulo),
                  })?.mensagem ?? null
                }

                const inicioInvalido =
                  !!erroDia && (mostrarErros || !inicioTrim || !!validarHorarioHora(inicioTrim))
                const fimInvalido =
                  !!erroDia && (mostrarErros || !fimTrim || !!validarHorarioHora(fimTrim))
                const duracaoMinutos = calcularDuracaoMinutos(inicio, fim)
                const duracaoTexto =
                  duracaoMinutos === null ? '—' : formatarMinutosHHMM(duracaoMinutos)
                const erroId = `erro-horario-${info.chave}`

                return (
                  <div
                    key={info.chave}
                    className="rounded-lg border border-border bg-muted/30 p-3 space-y-2 sm:border-0 sm:bg-transparent sm:p-0 sm:space-y-0 sm:grid sm:grid-cols-[minmax(7rem,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(5rem,auto)] sm:items-end sm:gap-3"
                  >
                    <div className="text-[13px] font-medium text-foreground sm:pb-2.5">
                      {info.rotulo} <span className="text-destructive" aria-hidden="true">*</span>
                    </div>

                    <div className="space-y-1.5 min-w-0">
                      <Label className="text-[13px]">
                        Horário Inicial <span className="text-destructive" aria-hidden="true">*</span>
                      </Label>
                      <TimePicker
                        value={inicio}
                        onChange={valor => onChangeHorarioDia(info.chave, 'inicio', valor)}
                        ariaLabel={`Horário inicial de ${info.rotulo}`}
                        placeholder="00:00"
                        invalid={inicioInvalido}
                      />
                    </div>

                    <div className="space-y-1.5 min-w-0">
                      <Label className="text-[13px]">
                        Horário Final <span className="text-destructive" aria-hidden="true">*</span>
                      </Label>
                      <TimePicker
                        value={fim}
                        onChange={valor => onChangeHorarioDia(info.chave, 'fim', valor)}
                        ariaLabel={`Horário final de ${info.rotulo}`}
                        placeholder="00:00"
                        invalid={fimInvalido}
                      />
                    </div>

                    <div className="space-y-1 sm:text-right sm:pb-2.5">
                      <p className="text-[13px] text-muted-foreground">Duração</p>
                      <p className="text-[14px] font-semibold font-mono tabular-nums text-foreground">
                        {duracaoTexto}
                      </p>
                    </div>

                    {erroDia && (
                      <p
                        id={erroId}
                        role="alert"
                        className="text-[13px] text-destructive sm:col-span-4"
                      >
                        {erroDia}
                      </p>
                    )}
                  </div>
                )
              })}
            </div>
          )}

          <div className="max-w-xs space-y-1.5">
            <Label htmlFor="carga-horaria-semanal" className="text-[13px]">
              Carga Horária Semanal
            </Label>
            <Input
              id="carga-horaria-semanal"
              readOnly
              value={resumo.pendente ? '' : (resumo.cargaSemanal ?? '00:00')}
              placeholder="—"
              aria-label="Carga horária semanal"
              className="font-mono tabular-nums bg-muted"
            />
            {resumo.pendente && !semDias && (
              <p className="text-[13px] text-muted-foreground">
                Preencha os horários pendentes para calcular a carga horária semanal.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
