import { ReportContextBuilder } from './context/ReportContextBuilder';
import type { ReportContext } from './types';
import type { DocumentSection } from '../api';

/**
 * Prepares the complete report context for PDF generation
 */
export async function prepareReportContext(
  reportId: number | null,
  report: any,
  doc: any,
  sections: DocumentSection[],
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
  api: any
): Promise<ReportContext> {
  // Fetch latest report data if needed
  let currentReport = report;
  if (reportId) {
    try {
      const reportResponse = await api.get(`/reports/${reportId}`);
      currentReport = reportResponse.data;
    } catch (error) {
      console.warn('Failed to fetch latest report data, using cached report:', error);
    }
  }

  // Build context
  const builder = new ReportContextBuilder(
    currentReport,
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
    helpers
  );

  return await builder.build();
}

