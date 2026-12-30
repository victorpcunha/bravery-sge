'use client'

import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Copy, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ConfirmDialog } from '@/components/feedback/confirm-dialog'
import {
  MENSAGEM_PREREQUISITO_COPIA,
  MENSAGEM_SELECIONAR_UNIDADE,
  montarPerguntaConfirmacao,
  type AnoLetivoCopia,
  type PreRequisitosCopiaTurmas,
  type ResultadoCopiaTurmas,
  type TurmaCopiaLista,
} from '@/lib/turmas-copia'
import {
  copiarTurmas,
  listarTurmasCopia,
  verificarPreRequisitosCopiaTurmas,
} from '@/lib/actions/turmas-copia'
import { CopiaTurmasDialog, type EtapaCopiaTurmas } from './copia-turmas-dialog'

type AlertaCopia = 'nenhum' | 'prerequisito' | 'continuar' | 'selecionar_unidade'

type CopiaTurmasButtonProps = {
  schoolId: string | null
  pessoaId: string | null
  visaoAgregada?: boolean
  onCompleted: () => void
}

function mensagemDeErro(erro: unknown): string {
  if (erro instanceof Error && erro.message) return erro.message
  if (typeof erro === 'string' && erro) return erro
  return 'Não foi possível concluir a operação. Tente novamente.'
}

export function CopiaTurmasButton({
  schoolId,
  pessoaId,
  visaoAgregada = false,
  onCompleted,
}: CopiaTurmasButtonProps) {
  const [verificando, setVerificando] = useState(false)
  const [alerta, setAlerta] = useState<AlertaCopia>('nenhum')
  const [preRequisitos, setPreRequisitos] = useState<PreRequisitosCopiaTurmas | null>(null)
  const [modalAberto, setModalAberto] = useState(false)
  const [anoOrigemId, setAnoOrigemId] = useState('')
  const [copiarDisciplinas, setCopiarDisciplinas] = useState(true)
  const [copiarProfissionais, setCopiarProfissionais] = useState(true)
  const [turmas, setTurmas] = useState<TurmaCopiaLista[]>([])
  const [carregandoTurmas, setCarregandoTurmas] = useState(false)
  const [erroTurmas, setErroTurmas] = useState<string | null>(null)
  const [removidas, setRemovidas] = useState<Set<string>>(new Set())
  const [reloadTurmas, setReloadTurmas] = useState(0)
  const [etapa, setEtapa] = useState<EtapaCopiaTurmas>('configuracao')
  const [confirmacaoAberta, setConfirmacaoAberta] = useState(false)
  const [executando, setExecutando] = useState(false)
  const [resultado, setResultado] = useState<ResultadoCopiaTurmas | null>(null)
  const [erroOperacao, setErroOperacao] = useState<string | null>(null)
  const requisicaoRef = useRef(0)
  const executandoRef = useRef(false)

  const anoAtivo: AnoLetivoCopia | null = preRequisitos?.anoAtivo ?? null
  const totalSelecionadas = turmas.reduce(
    (total, turma) => total + (removidas.has(turma.id) ? 0 : 1),
    0
  )

  useEffect(() => {
    if (!modalAberto || !schoolId || !pessoaId || !anoOrigemId || etapa !== 'configuracao') return
    const reqId = ++requisicaoRef.current
    let cancelado = false
    listarTurmasCopia(schoolId, anoOrigemId, pessoaId)
      .then(lista => {
        if (cancelado || reqId !== requisicaoRef.current) return
        setTurmas(lista)
        setErroTurmas(null)
      })
      .catch(erro => {
        if (cancelado || reqId !== requisicaoRef.current) return
        setTurmas([])
        setErroTurmas(mensagemDeErro(erro))
      })
      .finally(() => {
        if (cancelado || reqId !== requisicaoRef.current) return
        setCarregandoTurmas(false)
      })
    return () => {
      cancelado = true
    }
  }, [modalAberto, schoolId, pessoaId, anoOrigemId, etapa, reloadTurmas])

  const abrirModal = (pre: PreRequisitosCopiaTurmas) => {
    const primeiroAno = pre.anosEncerrados[0]?.id ?? ''
    setAnoOrigemId(primeiroAno)
    setCopiarDisciplinas(true)
    setCopiarProfissionais(true)
    setTurmas([])
    setErroTurmas(null)
    setRemovidas(new Set())
    setEtapa('configuracao')
    setConfirmacaoAberta(false)
    setExecutando(false)
    setResultado(null)
    setErroOperacao(null)
    setCarregandoTurmas(Boolean(primeiroAno))
    setAlerta('nenhum')
    setModalAberto(true)
  }

  const fecharFluxo = (notificarConclusao: boolean) => {
    requisicaoRef.current += 1
    setModalAberto(false)
    setAlerta('nenhum')
    setConfirmacaoAberta(false)
    setExecutando(false)
    setEtapa('configuracao')
    setResultado(null)
    setErroOperacao(null)
    setTurmas([])
    setErroTurmas(null)
    setRemovidas(new Set())
    setCarregandoTurmas(false)
    setAnoOrigemId('')
    setPreRequisitos(null)
    if (notificarConclusao) onCompleted()
  }

  const handleClick = async () => {
    if (verificando) return
    if (visaoAgregada || !schoolId) {
      setAlerta('selecionar_unidade')
      return
    }
    if (!pessoaId) {
      toast.error('Acesso negado: permissão insuficiente')
      return
    }
    setVerificando(true)
    try {
      const pre = await verificarPreRequisitosCopiaTurmas(schoolId, pessoaId)
      setPreRequisitos(pre)
      setAlerta(pre.podeCopiar ? 'continuar' : 'prerequisito')
    } catch (erro) {
      toast.error(mensagemDeErro(erro))
    } finally {
      setVerificando(false)
    }
  }

  const handleContinuar = () => {
    if (!preRequisitos) return
    abrirModal(preRequisitos)
  }

  const handleAnoOrigemChange = (id: string) => {
    if (id === anoOrigemId) return
    setAnoOrigemId(id)
    setRemovidas(new Set())
    setTurmas([])
    setErroTurmas(null)
    setCarregandoTurmas(true)
  }

  const handleRemoverTurma = (id: string) => {
    setRemovidas(anterior => {
      const proximo = new Set(anterior)
      proximo.add(id)
      return proximo
    })
  }

  const handleRestaurarTurmas = () => {
    setRemovidas(new Set())
  }

  const handleTentarCarregarTurmas = () => {
    setErroTurmas(null)
    setCarregandoTurmas(true)
    setReloadTurmas(valor => valor + 1)
  }

  const handleSolicitarConfirmacao = () => {
    if (!anoAtivo || totalSelecionadas === 0) return
    setConfirmacaoAberta(true)
  }

  const executarCopia = async () => {
    if (!schoolId || !pessoaId || !anoAtivo || !anoOrigemId || executandoRef.current) return
    const turmaIds = turmas.filter(turma => !removidas.has(turma.id)).map(turma => turma.id)
    if (turmaIds.length === 0) return
    executandoRef.current = true
    setExecutando(true)
    setErroOperacao(null)
    setEtapa('processando')
    try {
      const resposta = await copiarTurmas({
        schoolId,
        anoLetivoOrigemId: anoOrigemId,
        anoLetivoDestinoId: anoAtivo.id,
        turmaIds,
        copiarDisciplinas,
        copiarProfissionais,
        pessoaId,
      })
      setResultado(resposta)
      setConfirmacaoAberta(false)
      setEtapa('resultado')
    } catch (erro) {
      setErroOperacao(mensagemDeErro(erro))
      setConfirmacaoAberta(false)
      setEtapa('erro')
    } finally {
      executandoRef.current = false
      setExecutando(false)
    }
  }

  const handleModalOpenChange = (open: boolean) => {
    if (open) return
    if (executando || etapa === 'processando') return
    if (etapa === 'resultado') {
      fecharFluxo(true)
      return
    }
    fecharFluxo(false)
  }

  const handleFecharResultadoOuErro = () => {
    fecharFluxo(etapa === 'resultado' && resultado !== null)
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => {
          void handleClick()
        }}
        disabled={verificando}
        className="min-h-[44px] sm:min-h-[36px]"
      >
        {verificando ? (
          <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          <Copy className="mr-2 h-4 w-4" aria-hidden="true" />
        )}
        Copiar Turmas
      </Button>

      <Dialog
        open={alerta !== 'nenhum'}
        onOpenChange={open => {
          if (!open) setAlerta('nenhum')
        }}
      >
        <DialogContent className="max-w-md">
          {alerta === 'prerequisito' && (
            <>
              <DialogHeader>
                <DialogTitle className="font-display text-[20px] font-semibold">
                  Não é possível copiar turmas
                </DialogTitle>
                <DialogDescription className="text-[15px] text-muted-foreground">
                  {MENSAGEM_PREREQUISITO_COPIA}
                </DialogDescription>
              </DialogHeader>
              <div className="flex justify-end">
                <Button
                  type="button"
                  onClick={() => setAlerta('nenhum')}
                  className="min-h-[44px] sm:min-h-[36px]"
                >
                  Entendi
                </Button>
              </div>
            </>
          )}

          {alerta === 'selecionar_unidade' && (
            <>
              <DialogHeader>
                <DialogTitle className="font-display text-[20px] font-semibold">
                  Copiar Turmas
                </DialogTitle>
                <DialogDescription className="text-[15px] text-muted-foreground">
                  {MENSAGEM_SELECIONAR_UNIDADE}
                </DialogDescription>
              </DialogHeader>
              <div className="flex justify-end">
                <Button
                  type="button"
                  onClick={() => setAlerta('nenhum')}
                  className="min-h-[44px] sm:min-h-[36px]"
                >
                  Entendi
                </Button>
              </div>
            </>
          )}

          {alerta === 'continuar' && (
            <>
              <DialogHeader>
                <DialogTitle className="font-display text-[20px] font-semibold">
                  Copiar Turmas
                </DialogTitle>
                <DialogDescription className="text-[15px] text-muted-foreground">
                  As turmas de um ano letivo encerrado serão copiadas para o ano letivo ativo
                  {anoAtivo?.descricao ? ` (${anoAtivo.descricao})` : ''}. Deseja continuar?
                </DialogDescription>
              </DialogHeader>
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setAlerta('nenhum')}
                  className="min-h-[44px] sm:min-h-[36px]"
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  onClick={handleContinuar}
                  className="min-h-[44px] sm:min-h-[36px]"
                >
                  Continuar
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <CopiaTurmasDialog
        open={modalAberto}
        onOpenChange={handleModalOpenChange}
        anoAtivo={anoAtivo}
        anosEncerrados={preRequisitos?.anosEncerrados ?? []}
        anoOrigemId={anoOrigemId}
        onAnoOrigemChange={handleAnoOrigemChange}
        copiarDisciplinas={copiarDisciplinas}
        onToggleDisciplinas={() => setCopiarDisciplinas(valor => !valor)}
        copiarProfissionais={copiarProfissionais}
        onToggleProfissionais={() => setCopiarProfissionais(valor => !valor)}
        turmas={turmas}
        carregandoTurmas={carregandoTurmas}
        erroTurmas={erroTurmas}
        onTentarCarregarTurmas={handleTentarCarregarTurmas}
        removidas={removidas}
        onRemoverTurma={handleRemoverTurma}
        onRestaurarTurmas={handleRestaurarTurmas}
        onCancelar={() => fecharFluxo(false)}
        onSolicitarConfirmacao={handleSolicitarConfirmacao}
        etapa={etapa}
        resultado={resultado}
        erroOperacao={erroOperacao}
        onFecharResultado={handleFecharResultadoOuErro}
        onTentarNovamente={() => {
          void executarCopia()
        }}
      />

      <ConfirmDialog
        open={confirmacaoAberta}
        onOpenChange={open => {
          if (!executando) setConfirmacaoAberta(open)
        }}
        title="Copiar Turmas"
        description={montarPerguntaConfirmacao(totalSelecionadas, anoAtivo?.descricao ?? '')}
        confirmLabel="Confirmar"
        cancelLabel="Cancelar"
        variant="warning"
        loading={executando}
        onConfirm={() => {
          void executarCopia()
        }}
      />
    </>
  )
}
