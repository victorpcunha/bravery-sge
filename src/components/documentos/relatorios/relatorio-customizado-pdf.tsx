'use client'

import { Document, Page, View, Text, Image, StyleSheet } from '@react-pdf/renderer'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { enderecoCompleto } from '@/lib/documentos-pdf'
import { PDF_PALETTE as PDF } from '@/lib/pdf-palette'
import { agruparLinhasPorGrupo, type FiltroDescrito } from '@/lib/relatorios/formato'
import {
  MAX_COLUNAS_RETRATO,
  type ColunaResolvida,
  type LinhaRelatorio,
  type TipoCampo,
} from '@/lib/relatorios/tipos'

export type EscolaRelatorioPdf = {
  nome_escola: string
  nome_fantasia: string
  cnpj: string
  logradouro: string
  numero: string
  bairro: string
  municipio: string
  cep: string
  telefone: string
  email: string
  site: string
  mantenedora: string
  cabecalho: string
  rodape: string
  responsavel_nome: string
  responsavel_cargo: string
  logo: string | null
}

export type DocumentoRelatorioCustomizado = {
  titulo: string
  entidadeNome: string
  escola: EscolaRelatorioPdf
  dataEmissao: string
  localData?: string | null
  colunas: ColunaResolvida[]
  filtrosAplicados: FiltroDescrito[]
  agrupamento: { campo: string; rotulo: string } | null
  linhas: LinhaRelatorio[]
  totalRegistros: number
  cortado: boolean
  limiteExportacao: number
}

const styles = StyleSheet.create({
  page: {
    flexDirection: 'column',
    paddingTop: 32,
    paddingBottom: 44,
    fontSize: 10,
    fontFamily: 'Helvetica',
    color: PDF.ink,
    backgroundColor: PDF.paper,
  },
  topo: {
    borderBottomWidth: 2,
    borderBottomColor: PDF.accent,
    paddingBottom: 10,
    marginBottom: 12,
  },
  header: { flexDirection: 'row', alignItems: 'center' },
  logo: { width: 48, height: 48, objectFit: 'contain', marginRight: 12 },
  headerTexts: { flex: 1 },
  nomeDestaque: { fontSize: 14, fontFamily: 'Helvetica-Bold', color: PDF.accent },
  cabecalho: { fontSize: 8.5, color: PDF.muted, marginTop: 5, lineHeight: 1.4 },
  conteudo: { flexGrow: 1 },
  title: {
    fontSize: 14,
    fontFamily: 'Helvetica-Bold',
    textAlign: 'center',
    textTransform: 'uppercase',
    marginBottom: 12,
  },
  section: { marginBottom: 10 },
  sectionTitle: {
    fontSize: 10,
    fontFamily: 'Helvetica-Bold',
    textTransform: 'uppercase',
    color: PDF.accent,
    borderBottomWidth: 1,
    borderBottomColor: PDF.border,
    paddingBottom: 2,
    marginBottom: 5,
  },
  filtroItem: { fontSize: 9, color: PDF.ink, lineHeight: 1.45, marginBottom: 1.5 },
  filtroLabel: { fontFamily: 'Helvetica-Bold' },
  semResultado: { fontSize: 9, color: PDF.muted, fontStyle: 'italic' },
  alerta: {
    borderWidth: 1,
    borderColor: PDF.accent,
    backgroundColor: PDF.mutedFill,
    padding: 6,
    marginBottom: 8,
    borderRadius: 3,
  },
  alertaTexto: { fontSize: 8.5, color: PDF.ink, lineHeight: 1.4 },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: PDF.mutedFill,
    borderBottomWidth: 1,
    borderBottomColor: PDF.border,
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: PDF.border,
  },
  zebra: { backgroundColor: PDF.surface },
  grupoRow: {
    flexDirection: 'row',
    backgroundColor: PDF.mutedFill,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: PDF.border,
    paddingVertical: 3,
    paddingHorizontal: 4,
  },
  grupoTexto: {
    fontSize: 8.5,
    fontFamily: 'Helvetica-Bold',
    color: PDF.ink,
  },
  thText: {
    fontFamily: 'Helvetica-Bold',
    color: PDF.muted,
  },
  tdText: { color: PDF.ink },
  emissao: { fontSize: 9, marginTop: 8, color: PDF.ink },
  base: {
    borderTopWidth: 1,
    borderTopColor: PDF.border,
    paddingTop: 5,
    marginTop: 10,
  },
  rodapeDados: {
    fontSize: 7,
    color: PDF.muted,
    lineHeight: 1.35,
    textAlign: 'center',
  },
  rodape: {
    fontSize: 7.5,
    color: PDF.muted,
    lineHeight: 1.35,
    marginTop: 2,
    textAlign: 'center',
  },
  pagina: {
    fontSize: 7.5,
    color: PDF.muted,
    textAlign: 'right',
    marginTop: 2,
  },
})

const PESO_BASE: Record<TipoCampo, number> = {
  texto: 18,
  numero: 10,
  data: 12,
  booleano: 9,
  enum: 14,
  referencia: 20,
  lista: 16,
}

function pesoColuna(coluna: ColunaResolvida): number {
  const base = PESO_BASE[coluna.tipo] || 14
  const doRotulo = Math.min(26, Math.max(9, coluna.rotulo.length * 0.9))
  return Math.max(base, doRotulo)
}

function dimensoesTabela(totalColunas: number) {
  if (totalColunas <= 6) {
    return { headerFont: 8.5, cellFont: 8, paddingV: 4, paddingH: 5 }
  }
  if (totalColunas <= 8) {
    return { headerFont: 8, cellFont: 7.5, paddingV: 3.5, paddingH: 4.5 }
  }
  if (totalColunas <= 12) {
    return { headerFont: 7.2, cellFont: 6.8, paddingV: 3, paddingH: 3.5 }
  }
  return { headerFont: 6.2, cellFont: 5.8, paddingV: 2.2, paddingH: 2.5 }
}

export function RelatorioCustomizadoPdf({
  documento,
}: {
  documento: DocumentoRelatorioCustomizado
}) {
  const {
    escola,
    colunas,
    filtrosAplicados,
    agrupamento,
    linhas,
    totalRegistros,
    cortado,
    limiteExportacao,
  } = documento

  const paisagem = colunas.length > MAX_COLUNAS_RETRATO
  const dim = dimensoesTabela(colunas.length)
  const pesos = colunas.map(pesoColuna)
  const totalPesos = pesos.reduce((acc, p) => acc + p, 0) || 1

  const agora = new Date()
  const hoje = format(agora, "dd 'de' MMMM 'de' yyyy", { locale: ptBR })
  const emissao = `${String(agora.getDate()).padStart(2, '0')}/${String(agora.getMonth() + 1).padStart(2, '0')}/${agora.getFullYear()}`
  const dataEmissao = documento.dataEmissao || emissao
  const localData =
    documento.localData ?? (escola.municipio ? `${escola.municipio}, ${hoje}.` : hoje)

  const nomeDestaque = escola.nome_fantasia || escola.nome_escola
  const endereco = enderecoCompleto(escola)
  const contato = [escola.telefone, escola.email, escola.site].filter(Boolean).join(' · ')
  const linhaDadosRodape = [endereco, contato].filter(Boolean).join(' · ')

  const grupos = agrupamento ? agruparLinhasPorGrupo(linhas, agrupamento.campo) : null

  return (
    <Document
      title={documento.titulo}
      author={escola.nome_escola}
      subject={documento.titulo}
    >
      <Page
        size="A4"
        orientation={paisagem ? 'landscape' : 'portrait'}
        style={[
          styles.page,
          { paddingHorizontal: paisagem ? 28 : 36 },
        ]}
      >
        <View fixed style={styles.topo}>
          <View style={styles.header}>
            {escola.logo && (
              // eslint-disable-next-line jsx-a11y/alt-text
              <Image src={escola.logo} style={styles.logo} />
            )}
            <View style={styles.headerTexts}>
              <Text style={styles.nomeDestaque}>{nomeDestaque}</Text>
              {escola.cabecalho && <Text style={styles.cabecalho}>{escola.cabecalho}</Text>}
            </View>
          </View>
        </View>

        <View style={styles.conteudo}>
          <Text style={styles.title}>{documento.titulo}</Text>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Filtros Aplicados</Text>
            {filtrosAplicados.length === 0 ? (
              <Text style={styles.semResultado}>Nenhum filtro aplicado.</Text>
            ) : (
              filtrosAplicados.map((filtro, i) => (
                <Text key={`${i}-${filtro.rotulo}`} style={styles.filtroItem}>
                  • <Text style={styles.filtroLabel}>{filtro.rotulo}:</Text>{' '}
                  {filtro.operadorRotulo}
                  {filtro.valorTexto ? ` ${filtro.valorTexto}` : ''}
                </Text>
              ))
            )}
          </View>

          {cortado && (
            <View style={styles.alerta}>
              <Text style={styles.alertaTexto}>
                Exibindo as primeiras {limiteExportacao.toLocaleString('pt-BR')} linhas de{' '}
                {totalRegistros.toLocaleString('pt-BR')}. Refine os filtros para gerar o
                relatório completo.
              </Text>
            </View>
          )}

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Resultado</Text>
            {linhas.length === 0 ? (
              <Text style={styles.semResultado}>
                Nenhum registro foi encontrado para os filtros informados.
              </Text>
            ) : (
              <View>
                {colunas.length > 0 && (
                  <View fixed style={styles.tableHeader}>
                    {colunas.map((coluna, i) => (
                      <Text
                        key={coluna.campo}
                        style={[
                          styles.thText,
                          {
                            flexGrow: pesos[i] / totalPesos,
                            flexBasis: 0,
                            fontSize: dim.headerFont,
                            paddingVertical: dim.paddingV,
                            paddingHorizontal: dim.paddingH,
                          },
                        ]}
                      >
                        {coluna.rotulo}
                      </Text>
                    ))}
                  </View>
                )}

                {grupos ? (
                  grupos.map(grupo => (
                    <View key={grupo.valor}>
                      <View style={styles.grupoRow} wrap={false}>
                        <Text style={[styles.grupoTexto, { fontSize: dim.headerFont + 0.5 }]}>
                          {agrupamento?.rotulo}: {grupo.valor} ({grupo.linhas.length}{' '}
                          registro{grupo.linhas.length === 1 ? '' : 's'})
                        </Text>
                      </View>
                      {colunas.length > 0 &&
                        grupo.linhas.map((linha, index) => (
                          <LinhaPdf
                            key={index}
                            linha={linha}
                            colunas={colunas}
                            pesos={pesos}
                            totalPesos={totalPesos}
                            dim={dim}
                            zebra={index % 2 === 1}
                          />
                        ))}
                    </View>
                  ))
                ) : colunas.length > 0 ? (
                  linhas.map((linha, index) => (
                    <LinhaPdf
                      key={index}
                      linha={linha}
                      colunas={colunas}
                      pesos={pesos}
                      totalPesos={totalPesos}
                      dim={dim}
                      zebra={index % 2 === 1}
                    />
                  ))
                ) : null}
              </View>
            )}
          </View>

          <Text style={styles.emissao}>Data de emissão: {dataEmissao}</Text>
          {localData && <Text style={styles.emissao}>{localData}</Text>}
        </View>

        <View fixed style={styles.base}>
          {linhaDadosRodape && <Text style={styles.rodapeDados}>{linhaDadosRodape}</Text>}
          {escola.rodape && <Text style={styles.rodape}>{escola.rodape}</Text>}
          <Text
            fixed
            style={styles.pagina}
            render={({ pageNumber, totalPages }) =>
              `Página ${pageNumber} de ${totalPages}`
            }
          />
        </View>
      </Page>
    </Document>
  )
}

function LinhaPdf({
  linha,
  colunas,
  pesos,
  totalPesos,
  dim,
  zebra,
}: {
  linha: LinhaRelatorio
  colunas: ColunaResolvida[]
  pesos: number[]
  totalPesos: number
  dim: { headerFont: number; cellFont: number; paddingV: number; paddingH: number }
  zebra: boolean
}) {
  return (
    <View style={zebra ? [styles.tableRow, styles.zebra] : styles.tableRow}>
      {colunas.map((coluna, i) => (
        <Text
          key={coluna.campo}
          style={[
            styles.tdText,
            {
              flexGrow: pesos[i] / totalPesos,
              flexBasis: 0,
              fontSize: dim.cellFont,
              paddingVertical: dim.paddingV,
              paddingHorizontal: dim.paddingH,
            },
          ]}
        >
          {linha[coluna.campo] ?? '—'}
        </Text>
      ))}
    </View>
  )
}
