import type { Content, ContentTable } from 'pdfmake/interfaces';
import type { DocumentSubsection, DocumentSection } from '../../api';

/**
 * Core interface for all subsection renderers
 */
export interface SubsectionRenderer {
  render(ctx: ReportContext, content: Content[]): Promise<void> | void;
}

/**
 * Report context containing all data needed for PDF generation
 */
export interface ReportContext {
  // Report data
  report: any;
  doc: any;
  sections: DocumentSection[];
  
  // Content data
  summary: any;
  introduction: any;
  abbreviations: any[];
  tariffs: any[];
  bills: any[];
  billsAnalysis: string | null;
  electricityBalance: Array<{ load_type: string; total_consumption_kwh: number; percentage: number }>;
  electricityBalanceAnalysis: string | null;
  deviceCategories: Array<{ id: number; name: string; slug: string }>;
  deviceCategoryTables: Record<number, { rows: any[]; grandTotal: number }>;
  
  // Chart data URLs (pre-captured)
  billsChartDataUrl: string | null;
  electricityBalanceChartDataUrl: string | null;
  electricityBalanceSankeyDataUrl: string | null;
  deviceCategoryChartDataUrls: Map<number, string>;
  deviceCategorySankeyDataUrls: Map<number, string>;
  
  // Image cache
  imageDataCache: Map<string, string>;
  headerImageData: string | null;
  
  // Tracking
  figureCounter: number;
  tableCounter: number;
  figures: Array<{
    figureNumber: number;
    caption: string;
    sectionNumber: number;
    subsectionNumber: number;
    page: number;
    type: 'chart' | 'image';
  }>;
  tables: Array<{
    tableNumber: number;
    description: string;
    sectionNumber: number;
    subsectionNumber: number;
    page: number;
  }>;
  
  // Helper functions
  resolveImageData: (imagePath?: string | null) => Promise<string | null>;
  pushHtmlContent: (contentArray: Content[], html?: string | null) => void;
  formatCurrency: (value: unknown) => string;
  formatEnergy: (value: unknown) => string;
  getBillsPeriodText: (bills: any[]) => string;
  calculateSubsectionPage: (sectionIndex: number, subsectionIndex: number, sections: DocumentSection[]) => number;
  buildAbbreviationsTable: () => ContentTable;
  buildTariffsTable: () => ContentTable;
  buildBillsTable: () => ContentTable;
  buildElectricityBalanceTable: () => ContentTable;
  buildDeviceCategoryTable: (categoryId: number) => ContentTable | null;
  buildDeviceCategorySummaryTable: (categoryId: number) => ContentTable | null;
  formatNumber: (value: number, fractionDigits?: number) => string;
  
  // Section/subsection context
  sectionIndex: number;
  subsectionIndex: number;
  sectionNumber: number;
  subsectionNumber: string;
  subsection: DocumentSubsection;
  
  // Strategy manager for category recommendations
  subsectionStrategyManager?: any;
}

/**
 * Renderer options passed to decorators
 */
export interface RendererOptions {
  trackFigures?: boolean;
  trackTables?: boolean;
  addAnalysis?: boolean;
  wrapHtml?: boolean;
}

