import { opcoesEstaticasEnum } from './formato'
import {
  OPERADORES_POR_TIPO,
  type CampoPublico,
  type EntidadePublica,
  type FormatoCampo,
  type GrupoPublico,
  type OpcaoFiltro,
  type TipoCampo,
} from './tipos'

export type FonteOpcoesDinamica =
  | 'anos_letivos'
  | 'turmas'
  | 'alunos'
  | 'etapas'
  | 'funcoes'
  | 'responsaveis'
  | 'profissionais_nomes'
  | 'subetapas'

export type CampoCatalogo = CampoPublico & {
  /** Coluna usada para exibição/ordenação/agrupamento. */
  coluna: string
  /** Coluna usada na cláusula WHERE quando difere da coluna de exibição (ex.: referências por id). */
  colunaFiltro?: string
  /** Fonte dinâmica de opções (server-side). */
  fonteOpcoes?: FonteOpcoesDinamica
}

export type EntidadeCatalogo = Omit<EntidadePublica, 'campos' | 'grupos'> & {
  view: string
  grupos: GrupoPublico[]
  campos: CampoCatalogo[]
  recursosExigidos?: string[]
}

type OpcoesCampoBase = {
  filtrar?: boolean
  ordenar?: boolean
  agrupar?: boolean
  formato?: FormatoCampo
}

function campoBase(
  id: string,
  grupo: string,
  rotulo: string,
  tipo: TipoCampo,
  coluna: string,
  opts?: OpcoesCampoBase
): CampoCatalogo {
  return {
    id,
    grupo,
    rotulo,
    tipo,
    coluna,
    formato: opts?.formato ?? 'texto',
    operadores: OPERADORES_POR_TIPO[tipo],
    filtrar: opts?.filtrar ?? tipo !== 'lista',
    ordenar: opts?.ordenar ?? true,
    agrupar: opts?.agrupar ?? true,
  }
}

function campoTexto(
  id: string,
  grupo: string,
  rotulo: string,
  coluna: string,
  opts?: OpcoesCampoBase & { fonteOpcoes?: FonteOpcoesDinamica; dependeDe?: string[] }
): CampoCatalogo {
  const campo = campoBase(id, grupo, rotulo, 'texto', coluna, opts)
  if (opts?.fonteOpcoes) {
    campo.fonteOpcoes = opts.fonteOpcoes
    campo.opcoes = { tipo: 'dinamica', dependeDe: opts.dependeDe || [] }
  }
  return campo
}

function campoData(
  id: string,
  grupo: string,
  rotulo: string,
  coluna: string,
  opts?: OpcoesCampoBase
): CampoCatalogo {
  return campoBase(id, grupo, rotulo, 'data', coluna, { ...opts, formato: 'data' })
}

function campoNumero(
  id: string,
  grupo: string,
  rotulo: string,
  coluna: string,
  opts?: OpcoesCampoBase
): CampoCatalogo {
  return campoBase(id, grupo, rotulo, 'numero', coluna, { ...opts, formato: opts?.formato ?? 'numero' })
}

function campoBooleano(
  id: string,
  grupo: string,
  rotulo: string,
  coluna: string,
  opts?: OpcoesCampoBase
): CampoCatalogo {
  return campoBase(id, grupo, rotulo, 'booleano', coluna, { ...opts, formato: 'sim_nao' })
}

function campoLista(
  id: string,
  grupo: string,
  rotulo: string,
  coluna: string,
  formato: FormatoCampo = 'lista'
): CampoCatalogo {
  return campoBase(id, grupo, rotulo, 'lista', coluna, {
    filtrar: false,
    ordenar: true,
    agrupar: true,
    formato,
  })
}

function campoEnum(
  id: string,
  grupo: string,
  rotulo: string,
  coluna: string,
  chaveEnum: string,
  opts?: OpcoesCampoBase & { estaticas?: OpcaoFiltro[] }
): CampoCatalogo {
  const estaticas = opts?.estaticas ?? opcoesEstaticasEnum(chaveEnum)
  const campo = campoBase(id, grupo, rotulo, 'enum', coluna, { ...opts, formato: 'enum' })
  campo.opcoes = { tipo: 'estatica', estaticas }
  return campo
}

function campoReferencia(
  id: string,
  grupo: string,
  rotulo: string,
  colunaExibicao: string,
  colunaFiltro: string,
  fonteOpcoes: FonteOpcoesDinamica,
  dependeDe: string[] = []
): CampoCatalogo {
  const campo = campoBase(id, grupo, rotulo, 'referencia', colunaExibicao, {
    formato: 'texto',
  })
  campo.colunaFiltro = colunaFiltro
  campo.fonteOpcoes = fonteOpcoes
  campo.opcoes = { tipo: 'dinamica', dependeDe }
  return campo
}

// ─── Campos reutilizáveis ───

function camposEscola(comExtras = false): CampoCatalogo[] {
  return [
    campoTexto('escola_nome', 'escola', 'Nome da Escola', 'escola_nome'),
    ...(comExtras
      ? [
          campoTexto('escola_cnpj', 'escola', 'CNPJ', 'escola_cnpj'),
          campoTexto('escola_telefone', 'escola', 'Telefone', 'escola_telefone'),
          campoTexto('escola_email', 'escola', 'E-mail', 'escola_email'),
        ]
      : []),
  ]
}

function camposAnoLetivo(): CampoCatalogo[] {
  return [
    campoReferencia(
      'ano_letivo',
      'ano_letivo',
      'Ano Letivo',
      'ano_letivo_descricao',
      'ano_letivo_id',
      'anos_letivos'
    ),
    campoEnum(
      'ano_letivo_status',
      'ano_letivo',
      'Situação do Ano Letivo',
      'ano_letivo_status',
      'ano_letivo_status',
      {
        estaticas: [
          { valor: 'ativo', rotulo: 'Ativo' },
          { valor: 'inativo', rotulo: 'Inativo' },
          { valor: 'planejamento', rotulo: 'Planejamento' },
          { valor: 'encerrado', rotulo: 'Encerrado' },
        ],
      }
    ),
    campoData('ano_letivo_data_inicio', 'ano_letivo', 'Início do Ano Letivo', 'ano_letivo_data_inicio'),
    campoData('ano_letivo_data_fim', 'ano_letivo', 'Término do Ano Letivo', 'ano_letivo_data_fim'),
  ]
}

function campoEtapa(): CampoCatalogo {
  return campoReferencia(
    'etapa',
    'etapa',
    'Etapa',
    'etapa_nome',
    'etapa_id',
    'etapas',
    ['ano_letivo']
  )
}

function campoSubetapa(): CampoCatalogo {
  return campoReferencia(
    'subetapa',
    'etapa',
    'Subetapa',
    'subetapa_nome',
    'subetapa_id',
    'subetapas',
    ['ano_letivo', 'etapa']
  )
}

function campoTurma(rotulo = 'Turma'): CampoCatalogo {
  return campoReferencia(
    'turma',
    'turma',
    rotulo,
    'turma_nome',
    'turma_id',
    'turmas',
    ['ano_letivo', 'aluno']
  )
}

function campoAluno(rotulo = 'Aluno'): CampoCatalogo {
  return campoReferencia(
    'aluno',
    'aluno',
    rotulo,
    'aluno_nome',
    'aluno_id',
    'alunos',
    ['ano_letivo', 'turma']
  )
}

function campoResponsavel(rotulo = 'Responsável'): CampoCatalogo {
  return campoReferencia(
    'responsavel',
    'responsavel',
    rotulo,
    'responsavel_nome',
    'responsavel_id',
    'responsaveis',
    ['ano_letivo', 'turma', 'aluno']
  )
}

// ─── Entidades ───

const MATRICULAS: EntidadeCatalogo = {
  id: 'alunos_matriculados',
  nome: 'Alunos Matriculados',
  descricaoLeiga:
    'Mostra uma linha para cada matrícula de aluno na escola. É útil para listar quem está matriculado, em qual turma, ano letivo, etapa e situação da matrícula.',
  exemplos: [
    'Alunos matriculados em 2026 por turma',
    'Matrículas com situação diferente de "Em andamento"',
    'Alunos com e-mail não preenchido',
  ],
  view: 'relatorios_vw_matriculas',
  grupos: [
    { id: 'aluno', nome: 'Aluno' },
    { id: 'matricula', nome: 'Matrícula' },
    { id: 'turma', nome: 'Turma' },
    { id: 'ano_letivo', nome: 'Ano Letivo' },
    { id: 'etapa', nome: 'Etapa' },
    { id: 'escola', nome: 'Escola' },
  ],
  campos: [
    campoAluno('Aluno'),
    campoTexto('aluno_cpf', 'aluno', 'CPF do Aluno', 'aluno_cpf', { formato: 'cpf' }),
    campoData('aluno_data_nascimento', 'aluno', 'Data de Nascimento', 'aluno_data_nascimento'),
    campoEnum('aluno_sexo', 'aluno', 'Sexo', 'aluno_sexo', 'sexo'),
    campoEnum('aluno_cor_raca', 'aluno', 'Cor/Raça', 'aluno_cor_raca', 'cor_raca'),
    campoTexto('aluno_nacionalidade', 'aluno', 'Nacionalidade', 'aluno_nacionalidade'),
    campoTexto('aluno_inep_id', 'aluno', 'Código INEP do Aluno', 'aluno_inep_id'),
    campoTexto('aluno_filiacao_1', 'aluno', 'Filiação 1', 'aluno_filiacao_1', { formato: 'texto_titulo' }),
    campoTexto('aluno_filiacao_2', 'aluno', 'Filiação 2', 'aluno_filiacao_2', { formato: 'texto_titulo' }),
    campoTexto('aluno_email', 'aluno', 'E-mail', 'aluno_email'),
    campoTexto('aluno_whatsapp', 'aluno', 'WhatsApp', 'aluno_whatsapp'),
    campoTexto('aluno_telefone_secundario', 'aluno', 'Telefone Secundário', 'aluno_telefone_secundario'),
    campoTexto('aluno_logradouro', 'aluno', 'Logradouro', 'aluno_logradouro'),
    campoTexto('aluno_numero', 'aluno', 'Número do Endereço', 'aluno_numero'),
    campoTexto('aluno_bairro', 'aluno', 'Bairro', 'aluno_bairro'),
    campoTexto('aluno_complemento', 'aluno', 'Complemento', 'aluno_complemento'),
    campoEnum('matricula_situacao', 'matricula', 'Situação da Matrícula', 'matricula_situacao', 'matricula_situacao'),
    campoData('matricula_data', 'matricula', 'Data da Matrícula', 'matricula_data'),
    campoData('matricula_data_saida', 'matricula', 'Data de Saída', 'matricula_data_saida'),
    campoEnum('matricula_forma_ingresso', 'matricula', 'Forma de Ingresso', 'matricula_forma_ingresso', 'forma_ingresso'),
    campoTexto('matricula_codigo_inep', 'matricula', 'Código INEP da Matrícula', 'matricula_codigo_inep'),
    campoTexto('matricula_codigo', 'matricula', 'Código da Matrícula', 'matricula_codigo'),
    campoNumero('matricula_numero_chamada', 'matricula', 'Número de Chamada', 'matricula_numero_chamada'),
    campoTurma('Turma'),
    campoTexto('turma_codigo_inep', 'turma', 'Código INEP da Turma', 'turma_codigo_inep'),
    campoLista('turma_turnos', 'turma', 'Turnos', 'turma_turnos', 'turnos'),
    campoEnum('turma_situacao', 'turma', 'Situação da Turma', 'turma_situacao', 'turma_situacao'),
    ...camposAnoLetivo(),
    campoEtapa(),
    campoSubetapa(),
    ...camposEscola(true),
  ],
}

const TURMAS: EntidadeCatalogo = {
  id: 'turmas',
  nome: 'Turmas',
  descricaoLeiga:
    'Mostra uma linha para cada turma cadastrada na escola, com dados da turma, do ano letivo, da etapa e dos profissionais vinculados.',
  exemplos: [
    'Turmas ativas de 2026 por etapa',
    'Turmas com capacidade maior que 30 alunos',
    'Turmas de um turno específico',
  ],
  view: 'relatorios_vw_turmas',
  grupos: [
    { id: 'turma', nome: 'Turma' },
    { id: 'ano_letivo', nome: 'Ano Letivo' },
    { id: 'etapa', nome: 'Etapa' },
    { id: 'escola', nome: 'Escola' },
    { id: 'profissionais', nome: 'Profissionais' },
  ],
  campos: [
    campoTexto('turma_nome', 'turma', 'Nome da Turma', 'turma_nome'),
    campoTexto('turma_codigo_inep', 'turma', 'Código INEP', 'turma_codigo_inep'),
    campoEnum('turma_situacao', 'turma', 'Situação da Turma', 'turma_situacao', 'turma_situacao'),
    campoNumero('turma_capacidade', 'turma', 'Capacidade de Alunos', 'turma_capacidade'),
    campoLista('turma_turnos', 'turma', 'Turnos', 'turma_turnos', 'turnos'),
    campoLista('turma_dias_funcionamento', 'turma', 'Dias de Funcionamento', 'turma_dias_funcionamento', 'dias_funcionamento'),
    campoLista('turma_tipos', 'turma', 'Tipos de Turma', 'turma_tipos'),
    campoData('turma_criada_em', 'turma', 'Data de Cadastro', 'turma_criada_em'),
    ...camposAnoLetivo(),
    campoEtapa(),
    campoTexto('subetapas_nomes', 'etapa', 'Subetapas', 'subetapas_nomes'),
    ...camposEscola(),
    campoTexto('profissionais_nomes', 'profissionais', 'Profissionais da Turma', 'profissionais_nomes'),
  ],
}

const PROFISSIONAIS: EntidadeCatalogo = {
  id: 'profissionais',
  nome: 'Profissionais',
  descricaoLeiga:
    'Mostra uma linha para cada vínculo profissional da escola (por exemplo, um professor vinculado a uma função). Uma mesma pessoa pode aparecer mais de uma vez se tiver mais de um vínculo.',
  exemplos: [
    'Profissionais ativos por função',
    'Vínculos encerrados em determinado período',
    'Profissionais com carga horária maior que 20 horas',
  ],
  view: 'relatorios_vw_profissionais',
  grupos: [
    { id: 'pessoa', nome: 'Pessoa' },
    { id: 'vinculo', nome: 'Vínculo' },
    { id: 'escola', nome: 'Escola' },
  ],
  campos: [
    campoTexto('pessoa_nome', 'pessoa', 'Nome', 'pessoa_nome', { formato: 'texto_titulo' }),
    campoTexto('pessoa_cpf', 'pessoa', 'CPF', 'pessoa_cpf', { formato: 'cpf' }),
    campoData('pessoa_data_nascimento', 'pessoa', 'Data de Nascimento', 'pessoa_data_nascimento'),
    campoEnum('pessoa_sexo', 'pessoa', 'Sexo', 'pessoa_sexo', 'sexo'),
    campoTexto('pessoa_email', 'pessoa', 'E-mail', 'pessoa_email'),
    campoTexto('pessoa_whatsapp', 'pessoa', 'WhatsApp', 'pessoa_whatsapp'),
    campoTexto('pessoa_telefone_secundario', 'pessoa', 'Telefone Secundário', 'pessoa_telefone_secundario'),
    campoReferencia('funcao', 'vinculo', 'Função', 'funcao_nome', 'funcao_id', 'funcoes'),
    campoEnum('vinculo_regime', 'vinculo', 'Regime de Contratação', 'vinculo_regime', 'regime'),
    campoEnum('vinculo_situacao', 'vinculo', 'Situação do Vínculo', 'vinculo_situacao', 'situacao_vinculo'),
    campoData('vinculo_data_inicio', 'vinculo', 'Data de Início', 'vinculo_data_inicio'),
    campoData('vinculo_data_termino', 'vinculo', 'Data de Término', 'vinculo_data_termino'),
    campoNumero('vinculo_carga_horaria', 'vinculo', 'Carga Horária', 'vinculo_carga_horaria'),
    campoTexto('vinculo_observacoes', 'vinculo', 'Observações', 'vinculo_observacoes'),
    ...camposEscola(),
  ],
}

const RESPONSAVEIS: EntidadeCatalogo = {
  id: 'responsaveis',
  nome: 'Responsáveis',
  descricaoLeiga:
    'Mostra uma linha para cada vínculo entre um responsável e um aluno. Inclui os dados do responsável, do aluno, do responsável financeiro e da turma/ano letivo de referência do aluno.',
  exemplos: [
    'Responsáveis financeiros dos alunos de 2026',
    'Alunos sem responsável com WhatsApp preenchido',
    'Responsáveis autorizados a retirar o aluno',
  ],
  view: 'relatorios_vw_responsaveis',
  grupos: [
    { id: 'responsavel', nome: 'Responsável' },
    { id: 'aluno', nome: 'Aluno' },
    { id: 'turma', nome: 'Turma' },
    { id: 'ano_letivo', nome: 'Ano Letivo' },
    { id: 'etapa', nome: 'Etapa' },
    { id: 'escola', nome: 'Escola' },
  ],
  campos: [
    campoResponsavel('Responsável'),
    campoTexto('responsavel_cpf', 'responsavel', 'CPF do Responsável', 'responsavel_cpf', { formato: 'cpf' }),
    campoTexto('responsavel_email', 'responsavel', 'E-mail do Responsável', 'responsavel_email'),
    campoTexto('responsavel_whatsapp', 'responsavel', 'WhatsApp do Responsável', 'responsavel_whatsapp'),
    campoTexto('responsavel_telefone_celular', 'responsavel', 'Telefone Celular do Responsável', 'responsavel_telefone_celular'),
    campoTexto('responsavel_telefone_fixo', 'responsavel', 'Telefone Fixo do Responsável', 'responsavel_telefone_fixo'),
    campoBooleano('responsavel_financeiro', 'responsavel', 'Responsável Financeiro', 'responsavel_financeiro'),
    campoEnum('vinculo_tipo', 'responsavel', 'Tipo de Vínculo', 'vinculo_tipo', 'tipo_vinculo'),
    campoBooleano('vinculo_principal', 'responsavel', 'Responsável Principal', 'vinculo_principal'),
    campoBooleano('autorizado_retirar', 'responsavel', 'Autorizado a Retirar', 'autorizado_retirar'),
    campoBooleano('autorizado_boleto', 'responsavel', 'Autorizado para Boleto', 'autorizado_boleto'),
    campoAluno('Aluno'),
    campoTexto('aluno_cpf', 'aluno', 'CPF do Aluno', 'aluno_cpf', { formato: 'cpf' }),
    campoData('aluno_data_nascimento', 'aluno', 'Data de Nascimento do Aluno', 'aluno_data_nascimento'),
    campoTurma('Turma'),
    ...camposAnoLetivo(),
    campoEtapa(),
    campoSubetapa(),
    ...camposEscola(),
  ],
}

const OCORRENCIAS: EntidadeCatalogo = {
  id: 'ocorrencias',
  nome: 'Ocorrências',
  descricaoLeiga:
    'Mostra uma linha para cada ocorrência registrada para um aluno. Quando uma ocorrência envolve mais de um aluno, ela aparece uma vez para cada aluno.',
  exemplos: [
    'Ocorrências negativas do ano por turma',
    'Ocorrências registradas por um profissional',
    'Ocorrências que serão exibidas no portal do responsável',
  ],
  view: 'relatorios_vw_ocorrencias',
  grupos: [
    { id: 'ocorrencia', nome: 'Ocorrência' },
    { id: 'aluno', nome: 'Aluno' },
    { id: 'profissional', nome: 'Profissional' },
    { id: 'turma', nome: 'Turma' },
    { id: 'escola', nome: 'Escola' },
  ],
  campos: [
    campoTexto('ocorrencia_titulo', 'ocorrencia', 'Título', 'ocorrencia_titulo'),
    campoEnum('ocorrencia_tipo', 'ocorrencia', 'Tipo de Ocorrência', 'ocorrencia_tipo', 'tipo_ocorrencia'),
    campoData('ocorrencia_data', 'ocorrencia', 'Data da Ocorrência', 'ocorrencia_data'),
    campoTexto('ocorrencia_detalhes', 'ocorrencia', 'Detalhes', 'ocorrencia_detalhes'),
    campoBooleano('ocorrencia_apresentar_portal', 'ocorrencia', 'Apresentar no Portal', 'ocorrencia_apresentar_portal'),
    campoAluno('Aluno'),
    campoTexto('aluno_cpf', 'aluno', 'CPF do Aluno', 'aluno_cpf', { formato: 'cpf' }),
    campoTexto('profissionais_nomes', 'profissional', 'Profissionais Envolvidos', 'profissionais_nomes'),
    campoTexto('registrado_por_nome', 'profissional', 'Registrado por', 'registrado_por_nome', {
      formato: 'texto_titulo',
    }),
    campoTurma('Turma'),
    ...camposEscola(),
  ],
}

const UNIFORMES: EntidadeCatalogo = {
  id: 'entregas_uniformes',
  nome: 'Entregas de Uniformes',
  descricaoLeiga:
    'Mostra uma linha para cada entrega de uniforme registrada para um aluno em um ano letivo, com os tamanhos e quantidades de camisa e calça.',
  exemplos: [
    'Entregas de camisa tamanho M em 2026',
    'Alunos de uma turma que receberam uniforme',
    'Entregas com quantidade de calça maior que zero',
  ],
  view: 'relatorios_vw_uniformes',
  grupos: [
    { id: 'entrega', nome: 'Entrega' },
    { id: 'aluno', nome: 'Aluno' },
    { id: 'turma', nome: 'Turma' },
    { id: 'ano_letivo', nome: 'Ano Letivo' },
    { id: 'escola', nome: 'Escola' },
  ],
  campos: [
    campoTexto('entrega_camisa_tamanho', 'entrega', 'Tamanho da Camisa', 'entrega_camisa_tamanho'),
    campoNumero('entrega_camisa_quantidade', 'entrega', 'Quantidade de Camisas', 'entrega_camisa_quantidade'),
    campoTexto('entrega_calca_tamanho', 'entrega', 'Tamanho da Calça', 'entrega_calca_tamanho'),
    campoNumero('entrega_calca_quantidade', 'entrega', 'Quantidade de Calças', 'entrega_calca_quantidade'),
    campoData('entrega_data', 'entrega', 'Data da Entrega', 'entrega_data'),
    campoTexto('entrega_registrado_por', 'entrega', 'Registrado por', 'entrega_registrado_por', {
      formato: 'texto_titulo',
    }),
    campoAluno('Aluno'),
    campoTexto('aluno_cpf', 'aluno', 'CPF do Aluno', 'aluno_cpf', { formato: 'cpf' }),
    campoTurma('Turma'),
    ...camposAnoLetivo(),
    ...camposEscola(),
  ],
}

const MENSALIDADES: EntidadeCatalogo = {
  id: 'mensalidades',
  nome: 'Mensalidades',
  descricaoLeiga:
    'Mostra uma linha para cada mensalidade gerada no Faturamento, com dados do plano, do aluno, da turma, do ano letivo e do responsável financeiro. Requer permissão de acesso ao Faturamento.',
  exemplos: [
    'Mensalidades vencidas e ainda pendentes',
    'Mensalidades pagas em 2026 por turma',
    'Mensalidades com desconto aplicado',
  ],
  view: 'relatorios_vw_mensalidades',
  recursosExigidos: ['faturamento.visao-geral', 'faturamento.cobrancas'],
  grupos: [
    { id: 'mensalidade', nome: 'Mensalidade' },
    { id: 'plano', nome: 'Plano' },
    { id: 'aluno', nome: 'Aluno' },
    { id: 'turma', nome: 'Turma' },
    { id: 'ano_letivo', nome: 'Ano Letivo' },
    { id: 'responsavel', nome: 'Responsável' },
    { id: 'escola', nome: 'Escola' },
  ],
  campos: [
    campoData('mensalidade_competencia', 'mensalidade', 'Competência', 'mensalidade_competencia'),
    campoNumero('mensalidade_numero_parcela', 'mensalidade', 'Número da Parcela', 'mensalidade_numero_parcela'),
    campoNumero('mensalidade_valor', 'mensalidade', 'Valor', 'mensalidade_valor', { formato: 'moeda' }),
    campoNumero('mensalidade_valor_original', 'mensalidade', 'Valor Original', 'mensalidade_valor_original', { formato: 'moeda' }),
    campoNumero('mensalidade_desconto_valor', 'mensalidade', 'Valor do Desconto', 'mensalidade_desconto_valor', { formato: 'moeda' }),
    campoNumero('mensalidade_desconto_percentual', 'mensalidade', 'Desconto (%)', 'mensalidade_desconto_percentual'),
    campoData('mensalidade_vencimento', 'mensalidade', 'Vencimento', 'mensalidade_vencimento'),
    campoEnum('mensalidade_situacao', 'mensalidade', 'Situação', 'mensalidade_situacao', 'situacao_mensalidade'),
    campoData('mensalidade_pago_em', 'mensalidade', 'Data do Pagamento', 'mensalidade_pago_em'),
    campoTexto('mensalidade_forma_baixa', 'mensalidade', 'Forma de Baixa', 'mensalidade_forma_baixa'),
    campoBooleano('mensalidade_vencida', 'mensalidade', 'Vencida', 'mensalidade_vencida'),
    campoNumero('plano_valor_mensalidade', 'plano', 'Valor do Plano', 'plano_valor_mensalidade', { formato: 'moeda' }),
    campoNumero('plano_dia_vencimento', 'plano', 'Dia de Vencimento do Plano', 'plano_dia_vencimento'),
    campoEnum('plano_situacao', 'plano', 'Situação do Plano', 'plano_situacao', 'situacao_plano'),
    campoNumero('plano_mes_inicial', 'plano', 'Mês Inicial do Plano', 'plano_mes_inicial'),
    campoNumero('plano_mes_final', 'plano', 'Mês Final do Plano', 'plano_mes_final'),
    campoAluno('Aluno'),
    campoTexto('aluno_cpf', 'aluno', 'CPF do Aluno', 'aluno_cpf', { formato: 'cpf' }),
    campoTurma('Turma'),
    ...camposAnoLetivo(),
    campoResponsavel('Responsável Financeiro'),
    campoTexto('responsavel_cpf', 'responsavel', 'CPF do Responsável', 'responsavel_cpf', { formato: 'cpf' }),
    ...camposEscola(),
  ],
}

export const CATALOGO_RELATORIOS: EntidadeCatalogo[] = [
  MATRICULAS,
  TURMAS,
  PROFISSIONAIS,
  RESPONSAVEIS,
  OCORRENCIAS,
  UNIFORMES,
  MENSALIDADES,
]

const MAPA_ENTIDADES = new Map(CATALOGO_RELATORIOS.map(e => [e.id, e]))

export function getEntidadeCatalogo(id: string): EntidadeCatalogo | undefined {
  return MAPA_ENTIDADES.get(id)
}

export function paraCampoPublico(campo: CampoCatalogo): CampoPublico {
  return {
    id: campo.id,
    grupo: campo.grupo,
    rotulo: campo.rotulo,
    tipo: campo.tipo,
    formato: campo.formato,
    operadores: campo.operadores,
    filtrar: campo.filtrar,
    ordenar: campo.ordenar,
    agrupar: campo.agrupar,
    opcoes: campo.opcoes
      ? {
          tipo: campo.opcoes.tipo,
          estaticas: campo.opcoes.tipo === 'estatica' ? campo.opcoes.estaticas : undefined,
          dependeDe: campo.opcoes.dependeDe,
        }
      : undefined,
  }
}

export function paraEntidadePublica(entidade: EntidadeCatalogo): EntidadePublica {
  return {
    id: entidade.id,
    nome: entidade.nome,
    descricaoLeiga: entidade.descricaoLeiga,
    exemplos: entidade.exemplos,
    grupos: entidade.grupos,
    campos: entidade.campos.map(paraCampoPublico),
  }
}

export function entidadePermitida(
  entidade: EntidadeCatalogo,
  permissoes: Record<string, boolean>
): boolean {
  if (!entidade.recursosExigidos || entidade.recursosExigidos.length === 0) return true
  return entidade.recursosExigidos.some(recurso => permissoes[recurso] === true)
}
