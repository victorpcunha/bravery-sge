'use client'

import {
  School,
  Users,
  GraduationCap,
  BookOpen,
  LayoutDashboard,
  Calendar,
  FileText,
  FileUp,
  ScrollText,
  Wallet,
  Settings2,
  Shirt,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { TAB_MODULES, type TabModuleId } from '@/lib/tab-routes'

export type RequisitoAcesso =
  | { tipo: 'anyOf'; recursos: string[] }
  | { tipo: 'superadmin' }
  | { tipo: 'publico' }
  | { tipo: 'negado' }

export type ItemNavegacao = {
  module: TabModuleId
  titulo: string
  icon?: LucideIcon
  href?: string
  acesso: RequisitoAcesso
  oculto?: boolean
  submenu?: EntradaSubmenu[]
}

export type GrupoSubmenu = {
  grupo: string
  items: ItemNavegacao[]
}

export type EntradaSubmenu = ItemNavegacao | GrupoSubmenu

export const NAVEGACAO: ItemNavegacao[] = [
  {
    module: TAB_MODULES.dashboard,
    titulo: 'Dashboard',
    href: '/',
    icon: LayoutDashboard,
    acesso: { tipo: 'publico' },
  },
  {
    module: TAB_MODULES.escolas,
    titulo: 'Escolas',
    icon: School,
    acesso: { tipo: 'anyOf', recursos: ['escolas'] },
    submenu: [
      {
        module: TAB_MODULES.escolas,
        titulo: 'Unidade Escolar',
        href: '/escolas',
        acesso: { tipo: 'anyOf', recursos: ['escolas'] },
      },
    ],
  },
  {
    module: TAB_MODULES.usuarios,
    titulo: 'Gestão de Usuários',
    icon: Users,
    acesso: {
      tipo: 'anyOf',
      recursos: [
        'gestao-usuarios.usuarios',
        'gestao-usuarios.funcoes',
        'gestao-usuarios.perfis',
        'gestao-usuarios.painel-aluno',
      ],
    },
    submenu: [
      {
        module: TAB_MODULES.usuarios,
        titulo: 'Usuários',
        href: '/gestao-usuarios/usuarios',
        acesso: { tipo: 'anyOf', recursos: ['gestao-usuarios.usuarios'] },
      },
      {
        module: TAB_MODULES.funcoes,
        titulo: 'Funções',
        href: '/gestao-usuarios/funcoes',
        acesso: { tipo: 'anyOf', recursos: ['gestao-usuarios.funcoes'] },
      },
      {
        module: TAB_MODULES.perfis,
        titulo: 'Perfis e Permissões',
        href: '/gestao-usuarios/perfis',
        acesso: { tipo: 'anyOf', recursos: ['gestao-usuarios.perfis'] },
      },
      {
        module: TAB_MODULES['painel-aluno'],
        titulo: 'Painel do Aluno',
        href: '/gestao-usuarios/painel-aluno',
        acesso: { tipo: 'anyOf', recursos: ['gestao-usuarios.painel-aluno'] },
      },
    ],
  },
  {
    module: TAB_MODULES.turmas,
    titulo: 'Gestão de Turmas',
    icon: GraduationCap,
    acesso: {
      tipo: 'anyOf',
      recursos: ['gestao-turmas.turmas', 'gestao-turmas.quadro-aulas'],
    },
    submenu: [
      {
        module: TAB_MODULES.turmas,
        titulo: 'Turmas',
        href: '/gestao-turmas/turmas',
        acesso: { tipo: 'anyOf', recursos: ['gestao-turmas.turmas'] },
      },
      {
        module: TAB_MODULES['quadro-aulas'],
        titulo: 'Quadro de Aulas',
        href: '/gestao-turmas/quadro-aulas',
        acesso: { tipo: 'anyOf', recursos: ['gestao-turmas.quadro-aulas'] },
      },
    ],
  },
  {
    module: TAB_MODULES['estrutura-academica'],
    titulo: 'Gestão Acadêmica',
    icon: Calendar,
    acesso: {
      tipo: 'anyOf',
      recursos: [
        'gestao-academica.estrutura-academica',
        'gestao-academica.metodos',
        'gestao-academica.matriculas',
        'gestao-academica.rematriculas',
        'portal.comunicados',
        'gestao-academica.ocorrencias',
        'gestao-academica.acompanhamento-frequencias',
        'gestao-academica.entrega-uniformes',
      ],
    },
    submenu: [
      {
        module: TAB_MODULES['estrutura-academica'],
        titulo: 'Estrutura Acadêmica',
        href: '/gestao-academica/estrutura-academica',
        acesso: { tipo: 'anyOf', recursos: ['gestao-academica.estrutura-academica'] },
      },
      {
        module: TAB_MODULES.metodos,
        titulo: 'Métodos de Avaliação',
        href: '/gestao-academica/metodos',
        acesso: { tipo: 'anyOf', recursos: ['gestao-academica.metodos'] },
      },
      {
        module: TAB_MODULES.matriculas,
        titulo: 'Alunos Matriculados',
        href: '/gestao-academica/matriculas',
        acesso: { tipo: 'anyOf', recursos: ['gestao-academica.matriculas'] },
      },
      {
        module: TAB_MODULES.rematriculas,
        titulo: 'Rematrículas',
        href: '/gestao-academica/rematriculas',
        acesso: { tipo: 'anyOf', recursos: ['gestao-academica.rematriculas'] },
      },
      {
        module: TAB_MODULES['faltas-justificadas'],
        titulo: 'Faltas Justificadas',
        href: '/gestao-academica/faltas-justificadas',
        acesso: { tipo: 'anyOf', recursos: ['gestao-academica.faltas-justificadas'] },
      },
      {
        module: TAB_MODULES['acompanhamento-frequencias'],
        titulo: 'Acompanhamento de Frequências',
        href: '/gestao-academica/acompanhamento-frequencias',
        acesso: { tipo: 'anyOf', recursos: ['gestao-academica.acompanhamento-frequencias'] },
      },
      {
        module: TAB_MODULES['entrega-uniformes'],
        titulo: 'Entrega de Uniformes',
        href: '/gestao-academica/entrega-uniformes',
        icon: Shirt,
        acesso: { tipo: 'anyOf', recursos: ['gestao-academica.entrega-uniformes'] },
      },
      {
        module: TAB_MODULES.comunicados,
        titulo: 'Comunicados',
        href: '/comunicados',
        acesso: { tipo: 'anyOf', recursos: ['portal.comunicados'] },
      },
      {
        module: TAB_MODULES.ocorrencias,
        titulo: 'Ocorrências',
        href: '/ocorrencias',
        acesso: { tipo: 'anyOf', recursos: ['gestao-academica.ocorrencias'] },
      },
    ],
  },
  {
    module: TAB_MODULES.indicadores,
    titulo: 'Gestão Pedagógica',
    icon: BookOpen,
    acesso: {
      tipo: 'anyOf',
      recursos: [
        'gestao-pedagogica.indicadores',
        'gestao-pedagogica.disciplinas',
        'gestao-pedagogica.diario-classe',
        'gestao-pedagogica.plano-ensino',
        'gestao-pedagogica.conselho-classe',
        'gestao-pedagogica.rendimento',
      ],
    },
    submenu: [
      {
        module: TAB_MODULES.indicadores,
        titulo: 'Indicadores de Avaliação',
        href: '/gestao-pedagogica/indicadores',
        acesso: { tipo: 'anyOf', recursos: ['gestao-pedagogica.indicadores'] },
      },
      {
        module: TAB_MODULES.disciplinas,
        titulo: 'Disciplinas',
        href: '/gestao-pedagogica/disciplinas',
        acesso: { tipo: 'anyOf', recursos: ['gestao-pedagogica.disciplinas'] },
      },
      {
        module: TAB_MODULES['diario-classe'],
        titulo: 'Diário de Classe',
        href: '/gestao-pedagogica/diario-classe',
        acesso: { tipo: 'anyOf', recursos: ['gestao-pedagogica.diario-classe'] },
      },
      {
        module: TAB_MODULES['plano-ensino'],
        titulo: 'Plano de Ensino',
        href: '/gestao-pedagogica/plano-ensino',
        acesso: { tipo: 'anyOf', recursos: ['gestao-pedagogica.plano-ensino'] },
      },
      {
        module: TAB_MODULES['conselho-classe'],
        titulo: 'Conselho de Classe',
        href: '/gestao-pedagogica/conselho-classe',
        acesso: { tipo: 'anyOf', recursos: ['gestao-pedagogica.conselho-classe'] },
      },
      {
        module: TAB_MODULES.rendimento,
        titulo: 'Rendimento Escolar',
        href: '/gestao-pedagogica/rendimento',
        acesso: { tipo: 'anyOf', recursos: ['gestao-pedagogica.rendimento'] },
      },
    ],
  },
  {
    module: TAB_MODULES['bncc-consulta'],
    titulo: 'BNCC',
    icon: BookOpen,
    acesso: {
      tipo: 'anyOf',
      recursos: [
        'bncc.consulta',
        'bncc.direitos-aprendizagem',
        'bncc.campos-experiencia',
        'bncc.objetivos',
        'bncc.habilidades',
        'bncc.objetos-conhecimento',
        'bncc.unidades-tematicas',
        'bncc.areas-conhecimento',
        'bncc.competencias-habilidades',
      ],
    },
    submenu: [
      {
        module: TAB_MODULES['bncc-consulta'],
        titulo: 'Consulta da BNCC',
        href: '/bncc/consulta',
        acesso: { tipo: 'anyOf', recursos: ['bncc.consulta'] },
      },
      {
        grupo: 'Educação Infantil',
        items: [
          {
            module: TAB_MODULES['bncc-direitos'],
            titulo: 'Direitos de Aprendizagem',
            href: '/bncc/direitos-aprendizagem',
            acesso: { tipo: 'anyOf', recursos: ['bncc.direitos-aprendizagem'] },
          },
          {
            module: TAB_MODULES['bncc-campos'],
            titulo: 'Campos de Experiência',
            href: '/bncc/campos-experiencia',
            acesso: { tipo: 'anyOf', recursos: ['bncc.campos-experiencia'] },
          },
          {
            module: TAB_MODULES['bncc-objetivos'],
            titulo: 'Objetivos de Aprendizagem',
            href: '/bncc/objetivos',
            acesso: { tipo: 'anyOf', recursos: ['bncc.objetivos'] },
          },
        ],
      },
      {
        grupo: 'Ensino Fundamental',
        items: [
          {
            module: TAB_MODULES['bncc-habilidades'],
            titulo: 'Habilidades',
            href: '/bncc/habilidades',
            acesso: { tipo: 'anyOf', recursos: ['bncc.habilidades'] },
          },
          {
            module: TAB_MODULES['bncc-objetos'],
            titulo: 'Objetos de Conhecimento',
            href: '/bncc/objetos-conhecimento',
            acesso: { tipo: 'anyOf', recursos: ['bncc.objetos-conhecimento'] },
          },
          {
            module: TAB_MODULES['bncc-unidades'],
            titulo: 'Unidades Temáticas',
            href: '/bncc/unidades-tematicas',
            acesso: { tipo: 'anyOf', recursos: ['bncc.unidades-tematicas'] },
          },
        ],
      },
      {
        grupo: 'Ensino Médio',
        items: [
          {
            module: TAB_MODULES['bncc-areas'],
            titulo: 'Áreas do Conhecimento',
            href: '/bncc/areas-conhecimento',
            acesso: { tipo: 'anyOf', recursos: ['bncc.areas-conhecimento'] },
          },
          {
            module: TAB_MODULES['bncc-competencias'],
            titulo: 'Competências e Habilidades',
            href: '/bncc/competencias-habilidades',
            acesso: { tipo: 'anyOf', recursos: ['bncc.competencias-habilidades'] },
          },
        ],
      },
    ],
  },
  {
    module: TAB_MODULES.faturamento,
    titulo: 'Faturamento',
    icon: Wallet,
    acesso: {
      tipo: 'anyOf',
      recursos: [
        'faturamento.visao-geral',
        'faturamento.cobrancas',
        'faturamento.configuracao',
      ],
    },
    submenu: [
      {
        module: TAB_MODULES.faturamento,
        titulo: 'Visão Geral',
        href: '/faturamento',
        acesso: { tipo: 'anyOf', recursos: ['faturamento.visao-geral'] },
      },
      {
        module: TAB_MODULES['faturamento-cobrancas'],
        titulo: 'Cobranças',
        href: '/faturamento/cobrancas',
        acesso: { tipo: 'anyOf', recursos: ['faturamento.cobrancas'] },
      },
      {
        module: TAB_MODULES['faturamento-configuracao'],
        titulo: 'Configuração',
        href: '/faturamento/configuracao',
        acesso: { tipo: 'anyOf', recursos: ['faturamento.configuracao'] },
      },
    ],
  },
  {
    module: TAB_MODULES['importacao-exportacao'],
    titulo: 'Importação e Exportação',
    icon: FileUp,
    acesso: {
      tipo: 'anyOf',
      recursos: ['censo-escolar', 'importacao-exportacao.importacao-inicial'],
    },
    submenu: [
      {
        module: TAB_MODULES['censo-escolar'],
        titulo: 'Censo Escolar',
        href: '/censo-escolar',
        acesso: { tipo: 'anyOf', recursos: ['censo-escolar'] },
      },
      {
        module: TAB_MODULES['importacao-exportacao'],
        titulo: 'Importação Inicial',
        href: '/importacao-inicial',
        acesso: { tipo: 'anyOf', recursos: ['importacao-exportacao.importacao-inicial'] },
      },
    ],
  },
  {
    module: TAB_MODULES.documentos,
    titulo: 'Documentos',
    href: '/documentos',
    icon: FileText,
    acesso: {
      tipo: 'anyOf',
      recursos: ['documentos.oficiais', 'documentos.preencher', 'relatorios'],
    },
  },
  {
    module: TAB_MODULES['justificativas-falta'],
    titulo: 'Configurações',
    icon: Settings2,
    acesso: { tipo: 'anyOf', recursos: ['configuracoes.justificativas-falta'] },
    submenu: [
      {
        module: TAB_MODULES['justificativas-falta'],
        titulo: 'Justificativas de Falta',
        href: '/configuracoes/justificativas-falta',
        acesso: { tipo: 'anyOf', recursos: ['configuracoes.justificativas-falta'] },
      },
    ],
  },
  {
    module: TAB_MODULES.auditoria,
    titulo: 'Auditoria',
    href: '/auditoria',
    icon: ScrollText,
    acesso: { tipo: 'superadmin' },
  },
  {
    module: TAB_MODULES.docentes,
    titulo: 'Docentes',
    href: '/docentes',
    acesso: { tipo: 'superadmin' },
    oculto: true,
  },
]

export function ehGrupoSubmenu(entrada: EntradaSubmenu): entrada is GrupoSubmenu {
  return 'grupo' in entrada && Array.isArray((entrada as GrupoSubmenu).items)
}

type ContextoAcesso = {
  isSuperAdmin: boolean
  isSetup: boolean
  podeVisualizar: (recurso: string) => boolean
}

export function podeAcessar(acesso: RequisitoAcesso, contexto: ContextoAcesso): boolean {
  if (contexto.isSuperAdmin) return true
  switch (acesso.tipo) {
    case 'publico':
      return true
    case 'superadmin':
    case 'negado':
      return false
    case 'anyOf':
      return contexto.isSetup || acesso.recursos.some(recurso => contexto.podeVisualizar(recurso))
    default:
      return false
  }
}
