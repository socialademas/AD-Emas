import { formatDate, formatDateTime } from './format';

export interface StudentExportRow {
  nome: string;
  email: string;
  telefone: string;
  modalidade?: string;
  nascimento: string;
  escolaridade: string;
  informatica: string;
  membroIgreja: string;
  privilegio?: string;
  status?: string;
  cursosProgresso: string;
  objetivo: string;
  cadastro?: string;
}

export interface ReportMetadata {
  title: string;
  subtitle?: string;
  fileBaseName: string;
  includeRoleAndStatus?: boolean;
}

function buildRowsForTable(rows: StudentExportRow[], includeRoleAndStatus: boolean) {
  if (includeRoleAndStatus) {
    return {
      headers: [
        'Nome completo',
        'E-mail',
        'Telefone / WhatsApp',
        'Modalidade',
        'Nascimento',
        'Escolaridade',
        'Informática',
        'Membro da igreja',
        'Privilégio',
        'Status',
        'Cursos e Progresso',
        'Objetivo com o curso',
        'Cadastro',
      ],
      body: rows.map((r) => [
        r.nome,
        r.email,
        r.telefone,
        r.modalidade ?? 'Sem modalidade',
        r.nascimento,
        r.escolaridade,
        r.informatica,
        r.membroIgreja,
        r.privilegio ?? 'Aluno',
        r.status ?? 'Ativo',
        r.cursosProgresso,
        r.objetivo,
        r.cadastro ?? '—',
      ]),
    };
  }

  return {
    headers: [
      'Nome completo',
      'E-mail',
      'Telefone / WhatsApp',
      'Modalidade',
      'Nascimento',
      'Escolaridade',
      'Informática',
      'Membro da igreja',
      'Progresso no curso',
      'Objetivo com o curso',
    ],
    body: rows.map((r) => [
      r.nome,
      r.email,
      r.telefone,
      r.modalidade ?? 'Sem modalidade',
      r.nascimento,
      r.escolaridade,
      r.informatica,
      r.membroIgreja,
      r.cursosProgresso,
      r.objetivo,
    ]),
  };
}

/** Exporta os alunos em planilha Excel real (.xlsx) com largura automática das colunas. */
export async function exportStudentsExcel(rows: StudentExportRow[], meta: ReportMetadata): Promise<void> {
  const XLSX = await import('xlsx');
  const includeRole = Boolean(meta.includeRoleAndStatus);
  const { headers, body } = buildRowsForTable(rows, includeRole);

  const sheetData = [
    ['Assembleia de Deus — Emas - PB'],
    [meta.title],
    [meta.subtitle ? `${meta.subtitle} · Gerado em ${formatDateTime(new Date().toISOString())}` : `Gerado em ${formatDateTime(new Date().toISOString())}`],
    [],
    headers,
    ...body,
  ];

  const ws = XLSX.utils.aoa_to_sheet(sheetData);

  // Largura automática das colunas para leitura confortável no Excel
  ws['!cols'] = headers.map((h, colIdx) => {
    const maxLen = Math.max(
      h.length,
      ...body.map((r) => String(r[colIdx] ?? '').length),
    );
    return { wch: Math.min(Math.max(maxLen + 3, 12), 42) };
  });

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Alunos');

  const stamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `${meta.fileBaseName}-${stamp}.xlsx`);
}

/** Exporta relatório institucional em PDF paisagem (A4 landscape) com cabeçalho, tabela formatada e rodapé. */
export async function exportStudentsPdf(rows: StudentExportRow[], meta: ReportMetadata): Promise<void> {
  const [{ jsPDF }, autoTableMod] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const autoTable = autoTableMod.default;
  const includeRole = Boolean(meta.includeRoleAndStatus);
  const { headers, body } = buildRowsForTable(rows, includeRole);

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const generatedAt = formatDateTime(new Date().toISOString());

  // Cabeçalho institucional azul-marinho
  doc.setFillColor(7, 20, 43);
  doc.rect(0, 0, pageWidth, 26, 'F');
  doc.setFillColor(0, 184, 255);
  doc.rect(0, 26, pageWidth, 1.2, 'F');

  doc.setTextColor(0, 184, 255);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.text('ASSEMBLEIA DE DEUS — EMAS - PB · PLATAFORMA DE CURSOS', 14, 9.5);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.text(meta.title, 14, 17);

  doc.setTextColor(203, 213, 225);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  const rightMeta = `${rows.length} registro(s) · ${generatedAt}`;
  doc.text(rightMeta, pageWidth - 14, 17, { align: 'right' });

  if (meta.subtitle) {
    doc.setTextColor(148, 163, 184);
    doc.text(meta.subtitle, 14, 22.5);
  }

  autoTable(doc, {
    startY: 32,
    head: [headers],
    body,
    margin: { left: 10, right: 10, bottom: 18 },
    styles: {
      fontSize: includeRole ? 7.2 : 8,
      cellPadding: 2.2,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.15,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [11, 29, 58],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: includeRole ? 7.5 : 8.2,
    },
    alternateRowStyles: {
      fillColor: [241, 245, 249],
    },
    didDrawPage: (data) => {
      const pageCount = doc.getNumberOfPages();
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(
        'Templo Central da Assembleia de Deus — Emas - PB · "Tudo o que fizerem, façam de todo o coração, como para o Senhor." — Colossenses 3:23',
        10,
        pageHeight - 7,
      );
      doc.text(`Página ${data.pageNumber} de ${pageCount}`, pageWidth - 10, pageHeight - 7, { align: 'right' });
    },
  });

  const stamp = new Date().toISOString().slice(0, 10);
  doc.save(`${meta.fileBaseName}-${stamp}.pdf`);
}

export function formatShortDateForReport(iso: string | null | undefined): string {
  return iso ? formatDate(iso) : '—';
}
