# Contract — PDF do Relatório Customizado

Arquivo: `src/components/documentos/relatorios/relatorio-customizado-pdf.tsx` (`'use client'`, `@react-pdf/renderer`).

## 1. Entrada

```ts
type DocumentoRelatorioCustomizado = {
  titulo: string                        // "Relatório — {nome da entidade}"
  entidadeNome: string
  escola: IdentidadeEscola              // de getEscolaRelatorio (timbre/rodapé)
  dataEmissao: string                   // dd/mm/aaaa
  localData?: string                    // "Município, dd de mês de aaaa." (padrão dos PDFs)
  colunas: { campo: string; rotulo: string; tipo: TipoCampo }[]
  filtrosAplicados: { rotulo: string; operadorRotulo: string; valorTexto: string }[]
  agrupamentoRotulo?: string | null
  grupos?: { valor: string; rotulo: string; quantidade: number; linhas: number }[]
  linhas: Record<string, string>[]      // já formatadas; chave = id do campo
  totalRegistros: number
  cortado: boolean
  limiteExportacao: number
}
```

- Os dados vêm da configuração vigente no momento do clique (não de uma preferência salva necessariamente).
- `filtrosAplicados` usa rótulos dos campos, rótulo do operador em português e valores por extenso (ex.: "Ano Letivo **Diferente de** 2025"; "Matrícula — Situação **Dentro de** Em andamento, Transferido"; "Data da Matrícula **Entre** 01/01/2026 e 31/03/2026"; "E-mail **Está vazio**").
- `linhas` contêm as colunas selecionadas, na ordem de `colunas`, com `null`/vazio exibido como "—" ou vazio (definir: `—`).

## 2. Estrutura visual

1. **Cabeçalho fixo (todas as páginas)**: mesmo padrão dos relatórios atuais — logo (quando houver), nome de destaque (nome fantasia ou nome da escola), texto de cabeçalho, borda inferior com cor de destaque (paleta `src/lib/pdf-palette.ts` — zero hex solto).
2. **Conteúdo**:
   - Título centralizado em maiúsculas: `Relatório — {Entidade}`;
   - Seção "Filtros Aplicados": lista legível; se não houver filtros, "Nenhum filtro aplicado";
   - Se houver corte: aviso "Exibindo as primeiras 10.000 linhas de {total}. Refine os filtros para o relatório completo.";
   - Seção "Resultado":
     - se `linhas.length === 0`: texto "Nenhum registro foi encontrado para os filtros informados.";
     - senão: tabela com cabeçalho fixo (`fixed`) repetido em quebras de página; cabeçalho com rótulos das colunas; linhas zebradas (alternância de fundo); quando agrupado, linha de grupo (`colspan` visual) com rótulo do grupo + quantidade de linhas do grupo, repetida a cada novo grupo;
   - Data de emissão e linha de local/data.
3. **Rodapé fixo (base da folha)**: endereço/contato da escola e texto de rodapé (config de documentos com fallback), como nos PDFs atuais; numeração "Página X de Y" via `render` fixo.
4. **Orientação e colunas**:
   - `Page size="A4"`, `orientation="portrait"` com até 6 colunas; `"landscape"` com 7 ou mais;
   - larguras proporcionais: peso base por tipo (texto longo = maior peso; data = peso menor; número = menor; booleano = mínimo) ajustado pelo comprimento do rótulo; `flex` para preencher a largura útil;
   - padding/fonte das células reduzem em faixas (>8 e >12 colunas) para caber; texto com quebra (`Text` sem `numberOfLines` fixo, linhas com `wrap`);
   - notas de rodapé quando `cortado` ou quando não há colunas (não ocorre — export exige ≥1 coluna).

## 3. Fluxo de abertura em nova guia

1. No clique de **Exportar PDF** (com `colunas.length > 0`, preview/config válidos):
   - abrir janela sincronamente: `const janela = window.open('', '_blank')`; se `null` → erro "O navegador bloqueou a abertura da nova guia. Permita pop-ups para este site e tente novamente." (FR-038), nada é gerado;
   - `janela.opener = null`; escrever conteúdo provisório simples com a mensagem "Gerando relatório…" (ou `document.title`);
   - buscar `getEscolaRelatorio` e páginas via `getPaginaExportacaoRelatorio` em blocos de 1.000 até `min(total, 10000)`;
   - montar o PDF via `pdf(<RelatorioCustomizadoPdf documento={...} />).toBlob()`;
   - navegar: `janela.location.replace(URL.createObjectURL(blob))` (fallback: atribuir `janela.location.href`); agendar `URL.revokeObjectURL` (ex.: 60 s);
   - se ocorrer erro durante geração: fechar a janela provisória (`janela.close()`), exibir toast de erro e manter a configuração;
   - ao final, `setExportando(false)`.
2. O PDF não deve iniciar download automático.
3. Em `total = 0`: gerar PDF normalmente com a mensagem de "nenhum registro" (§2.2), filtros e colunas presentes.

## 4. Testes visuais/contratuais

- Verificar ordem das colunas idêntica a `config.colunas` no PDF e na pré-visualização.
- Verificar 6 colunas = retrato; 7 = paisagem; 13 colunas = aviso na tela antes de exportar (não bloqueia).
- Verificar que o cabeçalho da tabela se repete em múltiplas páginas e que a numeração aparece em todas.
- Verificar que o timbre respeita `documentos_config` com fallback para `schools` (mesmo resultado da Declaração de Matrícula).
- Verificar PDF sem linhas (filtros sem correspondência) e com corte (total > 10.000 simulado).
