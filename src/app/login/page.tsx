'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { School, Lock, User, Loader2 } from 'lucide-react'
import { consumirMotivoSessao } from '@/lib/sessao-cliente'
import { SessaoSubstituidaDialog } from '@/components/sessoes/sessao-substituida-dialog'
import { SessaoEncerradaAviso } from '@/components/sessoes/sessao-encerrada'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form'
import { useAuth } from '@/components/providers/auth-provider'

const loginSchema = z.object({
  email: z.string().min(1, 'Informe CPF ou e-mail'),
  password: z.string().min(1, 'Informe a senha'),
})

type LoginFormValues = z.infer<typeof loginSchema>

export default function LoginPage() {
  const router = useRouter()
  const { signIn, confirmarSubstituicao, cancelarSubstituicao } = useAuth()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [motivoSessao, setMotivoSessao] = useState<string | null>(null)
  const [confirmacao, setConfirmacao] = useState<{
    token: string
    expiraEm: string
    mensagem: string
  } | null>(null)
  const [confirmando, setConfirmando] = useState(false)

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lê motivo salvo na troca de sessão no cliente
    setMotivoSessao(consumirMotivoSessao())
  }, [])

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  })

  async function onSubmit(data: LoginFormValues) {
    setIsSubmitting(true)
    setError(null)
    setMotivoSessao(null)

    try {
      const { error: authError, confirmacao: confirmacaoResultado } = await signIn(
        data.email,
        data.password
      )

      if (authError) {
        setError('Usuário ou senha inválidos')
        setIsSubmitting(false)
        return
      }

      if (confirmacaoResultado) {
        setConfirmacao(confirmacaoResultado)
        setIsSubmitting(false)
        return
      }

      router.push('/')
    } catch {
      setError('Erro interno ao fazer login')
      setIsSubmitting(false)
    }
  }

  async function handleConfirmarSubstituicao() {
    if (!confirmacao) return
    setConfirmando(true)
    const { error: authError } = await confirmarSubstituicao(confirmacao.token)
    if (authError) {
      setError(authError.message)
      setConfirmacao(null)
      setConfirmando(false)
      return
    }
    try {
      const canal = new BroadcastChannel('sge-sessao')
      canal.postMessage({ tipo: 'substituida' })
      canal.close()
    } catch {
      /* noop */
    }
    setConfirmacao(null)
    setConfirmando(false)
    router.push('/')
  }

  async function handleCancelarSubstituicao() {
    if (!confirmacao) return
    setConfirmando(true)
    await cancelarSubstituicao(confirmacao.token)
    setConfirmacao(null)
    setConfirmando(false)
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <div className="w-full max-w-md animate-scale-in">
        <div className="text-center mb-8">
          <div className="flex items-center justify-center gap-2 mb-4">
            <div className="w-14 h-14 bg-gradient-to-br from-primary to-primary/80 rounded-2xl flex items-center justify-center shadow-md">
              <School className="w-8 h-8 text-primary-foreground" />
            </div>
          </div>
          <h1 className="text-2xl font-bold text-foreground">Bravery SGE</h1>
          <p className="text-muted-foreground">Sistema de Gestão Escolar</p>
        </div>

        <Card className="border border-border shadow-lg">
          <div className="h-1.5 bg-gradient-to-r from-primary to-primary/80 rounded-t-lg" />
          <CardHeader className="pb-2">
            <CardTitle className="text-xl font-semibold text-foreground">Acessar Sistema</CardTitle>
            <CardDescription className="text-muted-foreground">
              Informe suas credenciais para entrar
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <SessaoEncerradaAviso motivo={motivoSessao} />
                {error && (
                  <div className="p-3 text-sm text-destructive bg-destructive/5 border border-destructive/20 rounded-lg">
                    {error}
                  </div>
                )}

                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-foreground">CPF ou E-mail</FormLabel>
                      <FormControl>
                        <div className="relative">
                          <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                          <Input
                            placeholder="000.000.000-00 ou email@exemplo.com"
                            className="pl-10 bg-card border-border focus:border-primary focus:ring-primary/20"
                            {...field}
                          />
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-foreground">Senha</FormLabel>
                      <FormControl>
                        <div className="relative">
                          <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                          <Input
                            type="password"
                            placeholder="••••••"
                            className="pl-10 bg-card border-border focus:border-primary focus:ring-primary/20"
                            {...field}
                          />
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <Button
                  type="submit"
                  className="w-full transition-all duration-200"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Entrando...
                    </>
                  ) : (
                    'Entrar'
                  )}
                </Button>
              </form>
            </Form>
          </CardContent>
        </Card>

        <p className="text-center text-sm text-muted-foreground mt-6">
          Acesso restrito a usuários autorizados
        </p>
      </div>

      <SessaoSubstituidaDialog
        open={Boolean(confirmacao)}
        mensagem={confirmacao?.mensagem || ''}
        expiraEm={confirmacao?.expiraEm || new Date().toISOString()}
        processando={confirmando}
        onConfirmar={handleConfirmarSubstituicao}
        onCancelar={handleCancelarSubstituicao}
      />
    </div>
  )
}