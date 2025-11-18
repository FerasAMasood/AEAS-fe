import { prepareReportContext } from './prepareReportContext';
import { PdfBuilder } from './generator/PdfBuilder';
import { PdfDefinitionBuilder } from './generator/PdfDefinitionBuilder';
import pdfMake from '../utils/pdfmakeConfig';
import type { ReportContext } from './types';

/**
 * Refactored handlePrintPDF function - clean and modular
 */
export async function handlePrintPDF(
  reportId: number | null,
  report: any,
  doc: any,
  sections: any[],
  summary: any,
  introduction: any,
  abbreviations: any[],
  tariffs: any[],
  bills: any[],
  billsAnalysis: string | null,
  electricityBalance: Array<{ load_type: string; total_consumption_kwh: number; percentage: number }>,
  electricityBalanceAnalysis: string | null,
  deviceCategories: Array<{ id: number; name: string; slug: string }>,
  deviceCategoryTables: Record<number, { rows: any[]; grandTotal: number }>,
  refs: {
    billsChartRef: React.RefObject<HTMLDivElement>;
    electricityBalanceChartRef: React.RefObject<HTMLDivElement>;
    electricityBalanceSankeyRef: React.RefObject<HTMLDivElement>;
    deviceCategoryChartRefs: React.RefObject<Map<number, HTMLDivElement | null>>;
    deviceCategorySankeyRefs: React.RefObject<Map<number, HTMLDivElement | null>>;
    viewerRef: React.RefObject<HTMLDivElement>;
  },
  helpers: {
    loadImageAsDataUrl: (imageUrl?: string | null) => Promise<string | null>;
    formatCurrency: (value: unknown) => string;
    formatEnergy: (value: unknown) => string;
    formatNumber: (value: number, fractionDigits?: number) => string;
    getBillsPeriodText: (bills: any[]) => string;
    buildAbbreviationsTable: () => any;
    buildTariffsTable: () => any;
    buildBillsTable: () => any;
    buildElectricityBalanceTable: () => any;
    buildDeviceCategoryTable: (categoryId: number) => any;
    buildDeviceCategorySummaryTable: (categoryId: number) => any;
    subsectionStrategyManager?: any;
  },
  api: any,
  showNotification: (message: string, type: 'info' | 'success' | 'error') => void
): Promise<void> {
  try {
    showNotification('Generating PDF...', 'info');

    // Prepare context (encapsulates chart loading, image loading, report fetch)
    const ctx = await prepareReportContext(
      reportId,
      report,
      doc,
      sections,
      summary,
      introduction,
      abbreviations,
      tariffs,
      bills,
      billsAnalysis,
      electricityBalance,
      electricityBalanceAnalysis,
      deviceCategories,
      deviceCategoryTables,
      refs,
      helpers,
      api
    );

    // Build PDF content
    const pdfBuilder = new PdfBuilder(ctx);
    const content = await pdfBuilder.build();

    // Build PDF definition
    const definitionBuilder = new PdfDefinitionBuilder(ctx, content);
    const pdfDefinition = definitionBuilder.build();

    // Generate and download PDF
    const documentTitle = ctx.report?.report_title || ctx.doc?.title || 'Energy Audit Report';
    const pdfDoc = pdfMake.createPdf(pdfDefinition);
    pdfDoc.download(`${documentTitle.replace(/\s+/g, '_')}.pdf`);

    showNotification('PDF generated successfully!', 'success');
  } catch (error) {
    console.error('PDF generation error:', error);
    showNotification(error instanceof Error ? error.message : 'Failed to generate PDF', 'error');
  }
}

