import type { ReportContext } from '../types';
import type { DocumentSection } from '../../api';
import html2canvas from 'html2canvas';
import type { Content, ContentTable } from 'pdfmake/interfaces';
import { hasRobotoFonts } from '../../utils/pdfmakeConfig';

/**
 * Builds the complete ReportContext with all necessary data
 */
export class ReportContextBuilder {
  private ctx: Partial<ReportContext> = {};

  constructor(
    private report: any,
    private doc: any,
    private sections: DocumentSection[],
    private summary: any,
    private introduction: any,
    private abbreviations: any[],
    private tariffs: any[],
    private bills: any[],
    private billsAnalysis: string | null,
    private electricityBalance: Array<{ load_type: string; total_consumption_kwh: number; percentage: number }>,
    private electricityBalanceAnalysis: string | null,
    private deviceCategories: Array<{ id: number; name: string; slug: string }>,
    private deviceCategoryTables: Record<number, { rows: any[]; grandTotal: number }>,
    private refs: {
      billsChartRef: React.RefObject<HTMLDivElement>;
      electricityBalanceChartRef: React.RefObject<HTMLDivElement>;
      electricityBalanceSankeyRef: React.RefObject<HTMLDivElement>;
      deviceCategoryChartRefs: React.RefObject<Map<number, HTMLDivElement | null>>;
      deviceCategorySankeyRefs: React.RefObject<Map<number, HTMLDivElement | null>>;
      viewerRef: React.RefObject<HTMLDivElement>;
    },
    private helpers: {
      loadImageAsDataUrl: (imageUrl?: string | null) => Promise<string | null>;
      formatCurrency: (value: unknown) => string;
      formatEnergy: (value: unknown) => string;
      getBillsPeriodText: (bills: any[]) => string;
      buildAbbreviationsTable: () => ContentTable;
      buildTariffsTable: () => ContentTable;
      buildBillsTable: () => ContentTable;
      buildElectricityBalanceTable: () => ContentTable;
      buildDeviceCategoryTable: (categoryId: number) => ContentTable | null;
      buildDeviceCategorySummaryTable: (categoryId: number) => ContentTable | null;
      formatNumber: (value: number, fractionDigits?: number) => string;
      subsectionStrategyManager?: any;
    }
  ) {}

  async build(): Promise<ReportContext> {
    // Initialize tracking
    this.ctx.figureCounter = 0;
    this.ctx.tableCounter = 0;
    this.ctx.figures = [];
    this.ctx.tables = [];
    this.ctx.imageDataCache = new Map();
    this.ctx.headerImageData = null;

    // Load header image
    await this.loadHeaderImage();

    // Capture all charts
    await this.captureCharts();

    // Build helper functions
    this.buildHelpers();

    // Set basic data
    this.ctx.report = this.report;
    this.ctx.doc = this.doc;
    this.ctx.sections = this.sections;
    this.ctx.summary = this.summary;
    this.ctx.introduction = this.introduction;
    this.ctx.abbreviations = this.abbreviations;
    this.ctx.tariffs = this.tariffs;
    this.ctx.bills = this.bills;
    this.ctx.billsAnalysis = this.billsAnalysis;
    this.ctx.electricityBalance = this.electricityBalance;
    this.ctx.electricityBalanceAnalysis = this.electricityBalanceAnalysis;
    this.ctx.deviceCategories = this.deviceCategories;
    this.ctx.deviceCategoryTables = this.deviceCategoryTables;
    this.ctx.subsectionStrategyManager = this.helpers.subsectionStrategyManager;

    return this.ctx as ReportContext;
  }

  private async loadHeaderImage(): Promise<void> {
    if (!this.report?.cover_image) return;

    try {
      const viewerImg = this.refs.viewerRef.current?.querySelector('img[alt="Report Logo"]') as HTMLImageElement;
      if (viewerImg && viewerImg.complete && viewerImg.naturalWidth > 0) {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = viewerImg.naturalWidth;
          canvas.height = viewerImg.naturalHeight;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(viewerImg, 0, 0);
            this.ctx.headerImageData = canvas.toDataURL('image/png');
            return;
          }
        } catch (domError) {
          console.warn('Failed to extract image from DOM, will fetch from URL:', domError);
        }
      }

      // If not found in DOM, fetch from URL
      this.ctx.headerImageData = await this.helpers.loadImageAsDataUrl(this.report.cover_image);
    } catch (error) {
      console.error('Failed to load cover image for PDF:', error);
    }
  }

  private async captureCharts(): Promise<void> {
    // Capture bills chart
    if (this.refs.billsChartRef.current && this.bills.length > 0) {
      try {
        const canvas = await html2canvas(this.refs.billsChartRef.current, {
          backgroundColor: '#ffffff',
          scale: window.devicePixelRatio > 1 ? window.devicePixelRatio : 2,
          useCORS: true,
          logging: false
        });
        this.ctx.billsChartDataUrl = canvas.toDataURL('image/png');
      } catch (chartError) {
        console.warn('Failed to capture bills chart for PDF:', chartError);
      }
    }

    // Capture electricity balance charts
    if (this.refs.electricityBalanceChartRef.current && this.electricityBalance.length > 0) {
      try {
        const canvas = await html2canvas(this.refs.electricityBalanceChartRef.current, {
          backgroundColor: '#ffffff',
          scale: window.devicePixelRatio > 1 ? window.devicePixelRatio : 2,
          useCORS: true,
          logging: false
        });
        this.ctx.electricityBalanceChartDataUrl = canvas.toDataURL('image/png');
      } catch (chartError) {
        console.warn('Failed to capture electricity balance chart for PDF:', chartError);
      }
    }

    if (this.refs.electricityBalanceSankeyRef.current && this.electricityBalance.length > 0) {
      try {
        const canvas = await html2canvas(this.refs.electricityBalanceSankeyRef.current, {
          backgroundColor: '#ffffff',
          scale: window.devicePixelRatio > 1 ? window.devicePixelRatio : 2,
          useCORS: true,
          logging: false
        });
        this.ctx.electricityBalanceSankeyDataUrl = canvas.toDataURL('image/png');
      } catch (chartError) {
        console.warn('Failed to capture electricity balance Sankey chart for PDF:', chartError);
      }
    }

    // Capture device category charts
    this.ctx.deviceCategoryChartDataUrls = new Map();
    this.ctx.deviceCategorySankeyDataUrls = new Map();

    const chartCapturePromises = Array.from((this.refs.deviceCategoryChartRefs.current || new Map()).entries()).map(async ([categoryId, chartRef]) => {
      if (chartRef && this.deviceCategoryTables[categoryId]?.rows.length > 0) {
        try {
          const canvas = await html2canvas(chartRef, {
            backgroundColor: '#ffffff',
            scale: window.devicePixelRatio > 1 ? window.devicePixelRatio : 2,
            useCORS: true,
            logging: false
          });
          return { categoryId, dataUrl: canvas.toDataURL('image/png') };
        } catch (chartError) {
          console.warn(`Failed to capture device category chart for category ${categoryId}:`, chartError);
          return null;
        }
      }
      return null;
    });

    const chartResults = await Promise.all(chartCapturePromises);
    chartResults.forEach(result => {
      if (result) {
        this.ctx.deviceCategoryChartDataUrls!.set(result.categoryId, result.dataUrl);
      }
    });

    // Capture Sankey charts
    const sankeyCapturePromises = Array.from((this.refs.deviceCategorySankeyRefs.current || new Map()).entries()).map(async ([categoryId, chartRef]) => {
      if (chartRef && this.deviceCategoryTables[categoryId]?.rows.length > 0) {
        try {
          const canvas = await html2canvas(chartRef, {
            backgroundColor: '#ffffff',
            scale: window.devicePixelRatio > 1 ? window.devicePixelRatio : 2,
            useCORS: true,
            logging: false
          });
          return { categoryId, dataUrl: canvas.toDataURL('image/png') };
        } catch (chartError) {
          console.warn(`Failed to capture device category Sankey chart for category ${categoryId}:`, chartError);
          return null;
        }
      }
      return null;
    });

    const sankeyResults = await Promise.all(sankeyCapturePromises);
    sankeyResults.forEach(result => {
      if (result) {
        this.ctx.deviceCategorySankeyDataUrls!.set(result.categoryId, result.dataUrl);
      }
    });
  }

  private buildHelpers(): void {
    // Image resolver
    this.ctx.resolveImageData = async (imagePath?: string | null): Promise<string | null> => {
      if (!imagePath) return null;
      if (this.ctx.imageDataCache!.has(imagePath)) {
        return this.ctx.imageDataCache!.get(imagePath) ?? null;
      }
      const dataUrl = await this.helpers.loadImageAsDataUrl(imagePath);
      if (dataUrl) {
        this.ctx.imageDataCache!.set(imagePath, dataUrl);
      }
      return dataUrl ?? null;
    };

    // HTML content pusher
    this.ctx.pushHtmlContent = (contentArray: Content[], html?: string | null) => {
      if (!html) return;
      
      const defaultStylesConfig: any = {
        p: { margin: [0, 6, 0, 6] },
        strong: { fontSize: 12 },
        b: { fontSize: 12 },
        em: { fontSize: 11 },
        i: { fontSize: 11 }
      };

      const parsed = htmlToPdfmake(html, { defaultStyles: defaultStylesConfig });
      const cleaned = hasRobotoFonts() ? parsed : this.removeFontReferences(parsed);
      
      if (cleaned && Array.isArray(cleaned) && cleaned.length > 0) {
        contentArray.push({ stack: cleaned, margin: [0, 0, 0, 10] });
      }
    };

    // Format helpers
    this.ctx.formatCurrency = this.helpers.formatCurrency;
    this.ctx.formatEnergy = this.helpers.formatEnergy;
    this.ctx.getBillsPeriodText = this.helpers.getBillsPeriodText;

    // Table builders
    this.ctx.buildAbbreviationsTable = this.helpers.buildAbbreviationsTable;
    this.ctx.buildTariffsTable = this.helpers.buildTariffsTable;
    this.ctx.buildBillsTable = this.helpers.buildBillsTable;
    this.ctx.buildElectricityBalanceTable = this.helpers.buildElectricityBalanceTable;
    this.ctx.buildDeviceCategoryTable = this.helpers.buildDeviceCategoryTable;
    this.ctx.buildDeviceCategorySummaryTable = this.helpers.buildDeviceCategorySummaryTable;
    
    // Format number helper (for device category tables)
    this.ctx.formatNumber = this.helpers.formatNumber;

    // Page calculator
    this.ctx.calculateSubsectionPage = (sectionIndex: number, subsectionIndex: number, sections: DocumentSection[]): number => {
      const willHaveFigures = this.willHaveFigures();
      const willHaveTables = this.willHaveTables();
      const tableOfFiguresOffset = willHaveFigures ? 1 : 0;
      const tableOfTablesOffset = willHaveTables ? 1 : 0;
      const totalOffset = tableOfFiguresOffset + tableOfTablesOffset;
      let totalPagesBefore = 0;
      
      for (let i = 0; i < sectionIndex; i++) {
        const section = sections[i];
        if (section && section.subsections && section.subsections.length > 0) {
          totalPagesBefore += section.subsections.length;
        } else {
          totalPagesBefore += 1;
        }
      }
      
      const sectionStartPage = sectionIndex === 0 ? (1 + totalOffset) : (totalPagesBefore + 1 + totalOffset);
      
      if (sectionIndex === 0 && subsectionIndex === 0) {
        return sectionStartPage;
      } else {
        if (subsectionIndex === 0) {
          return sectionStartPage;
        } else {
          return sectionStartPage + subsectionIndex;
        }
      }
    };
  }

  private willHaveFigures(): boolean {
    return !!(this.ctx.billsChartDataUrl && this.bills.length > 0) ||
      !!(this.ctx.electricityBalanceChartDataUrl && this.electricityBalance.length > 0) ||
      !!(this.ctx.electricityBalanceSankeyDataUrl && this.electricityBalance.length > 0) ||
      this.sections?.some(section =>
        section.subsections?.some(subsection =>
          (subsection.subsection_type === 'images' && subsection.images &&
            (Array.isArray(subsection.images) ? subsection.images.length > 0 : true)) ||
          (subsection.slug && subsection.slug.startsWith('device_category_') &&
            this.deviceCategoryTables[parseInt(subsection.slug.replace('device_category_', ''), 10)]?.rows.length > 0)
        )
      ) || false;
  }

  private willHaveTables(): boolean {
    return this.sections?.some(section =>
      section.subsections?.some(subsection =>
        (subsection.slug === 'abbreviations' && this.abbreviations.length > 0) ||
        (subsection.slug === 'tariffs' && this.tariffs.length > 0) ||
        (subsection.slug === 'bills' && this.bills.length > 0) ||
        (subsection.slug && subsection.slug.startsWith('device_category_') &&
          this.deviceCategoryTables[parseInt(subsection.slug.replace('device_category_', ''), 10)]?.rows.length > 0)
      )
    ) || false;
  }

  private removeFontReferences(content: any): any {
    if (typeof content !== 'object' || content === null) {
      return content;
    }

    if (Array.isArray(content)) {
      return content.map(item => this.removeFontReferences(item));
    }

    const cleaned: any = {};
    for (const key in content) {
      if (key === 'font' && (content[key] === 'Roboto' || content[key] === 'Arial')) {
        continue; // Skip font references
      }
      cleaned[key] = this.removeFontReferences(content[key]);
    }
    return cleaned;
  }
}

// Import htmlToPdfmake at the top
import htmlToPdfmake from 'html-to-pdfmake';

