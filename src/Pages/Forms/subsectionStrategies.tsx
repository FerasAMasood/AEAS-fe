import React from 'react';
import { DocumentSubsection } from '../../api';
import { ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import Plot from 'react-plotly.js';

// Strategy interface
export interface SubsectionRenderStrategy {
  canHandle(subsection: DocumentSubsection): boolean;
  renderViewer(props: SubsectionRenderProps): React.ReactNode;
  renderPdf?(props: SubsectionPdfProps): Promise<void>;
}

export interface SubsectionRenderProps {
  subsection?: DocumentSubsection; // Optional because manager adds it
  // Add other props as needed
  [key: string]: any;
}

export interface SubsectionPdfProps {
  subsection: DocumentSubsection;
  content: any[];
  tableCounter: number;
  figureCounter: number;
  tables: any[];
  figures: any[];
  sectionNumber: number;
  subsectionIndex: number;
  sectionIndex: number;
  sections: any[];
  displayedPage: number;
  // Add other props as needed
  [key: string]: any;
}

// Device Category Strategy
export class DeviceCategoryStrategy implements SubsectionRenderStrategy {
  constructor(
    private deviceCategoryMap: Map<string, { id: number; name: string }>,
    private deviceCategoryTables: Record<number, any>,
    private renderDeviceCategoryTable: (props: any) => React.ReactNode,
    private openCategoryAnalysisModal?: (subsection: DocumentSubsection, categoryId: number, categoryName: string) => void
  ) {}

  canHandle(subsection: DocumentSubsection): boolean {
    return !!subsection.slug && this.deviceCategoryMap.has(subsection.slug);
  }

  renderViewer(props: SubsectionRenderProps): React.ReactNode {
    const { subsection } = props;
    if (!subsection) return null;
    const deviceCategory = subsection.slug ? this.deviceCategoryMap.get(subsection.slug) : undefined;
    
    if (!deviceCategory) return null;

    return this.renderDeviceCategoryTable({
      categoryId: deviceCategory.id,
      categoryName: deviceCategory.name,
      subsection,
      onOpenAnalysisModal: this.openCategoryAnalysisModal
        ? () => this.openCategoryAnalysisModal!(subsection, deviceCategory.id, deviceCategory.name)
        : undefined,
    });
  }

  async renderPdf(props: SubsectionPdfProps): Promise<void> {
    const {
      subsection,
      content,
      tableCounter: currentTableCounter,
      figureCounter: currentFigureCounter,
      tables,
      figures,
      sectionNumber,
      subsectionIndex,
      sectionIndex,
      sections,
      displayedPage,
      deviceCategories,
      deviceCategoryTables,
      buildDeviceCategoryTable,
      buildDeviceCategorySummaryTable,
      deviceCategoryChartDataUrls,
      deviceCategorySankeyDataUrls,
      calculateSubsectionPage,
    } = props;

    const categoryId = parseInt(subsection.slug!.replace('device_category_', ''), 10);
    const category = deviceCategories.find((cat: any) => cat.id === categoryId);
    const categoryName = category?.name || 'Lighting';
    const tableData = deviceCategoryTables[categoryId];

    if (!tableData || tableData.rows.length === 0) {
      content.push({
        text: `No device data available for ${categoryName}.`,
        style: 'infoText',
        margin: [0, 0, 0, 10]
      });
      return;
    }

    // Add analysis intro if available
    if (subsection.analysis_intro) {
      content.push({
        text: subsection.analysis_intro,
        style: 'bodyText',
        margin: [0, 0, 0, 12],
        alignment: 'left'
      });
    }

    // Calculate table number
    let tableCounter = currentTableCounter;
    tableCounter++;
    const tableDescription = `${categoryName} Consumption`;
    tables.push({
      tableNumber: tableCounter,
      description: tableDescription,
      sectionNumber,
      subsectionNumber: subsectionIndex + 1,
      page: displayedPage
    });

    // Add table caption
    content.push({
      text: `Table ${tableCounter}: ${tableDescription}`,
      style: 'tableCaption',
      margin: [0, 6, 0, 6],
      fontSize: 12
    });

    // Add main device category table
    const mainTable = buildDeviceCategoryTable(categoryId);
    if (mainTable) {
      content.push(mainTable);
    }

    // Add summary table
    const summaryTable = buildDeviceCategorySummaryTable(categoryId);
    if (summaryTable) {
      tableCounter++;
      const summaryTableDescription = `Total ${categoryName} Consumption`;
      tables.push({
        tableNumber: tableCounter,
        description: summaryTableDescription,
        sectionNumber,
        subsectionNumber: subsectionIndex + 1,
        page: displayedPage
      });

      content.push({
        text: `Table ${tableCounter}: ${summaryTableDescription}`,
        style: 'tableCaption',
        margin: [0, 12, 0, 6],
        fontSize: 12
      });
      content.push(summaryTable);
    }

    // Add chart if available (pie chart for most categories, Sankey for electrical appliances)
    const isElectricalAppliances = categoryName && 
      categoryName.toLowerCase().includes('electrical appliances');
    
    const chartDataUrl = isElectricalAppliances 
      ? deviceCategorySankeyDataUrls.get(categoryId)
      : deviceCategoryChartDataUrls.get(categoryId);
    
    if (chartDataUrl) {
      let figureCounter = currentFigureCounter;
      figureCounter++;
      const figureCaption = `${categoryName} Consumption`;
      const figureLabel = `Figure ${figureCounter}: ${figureCaption}`;
      
      figures.push({
        figureNumber: figureCounter,
        caption: figureCaption,
        sectionNumber,
        subsectionNumber: subsectionIndex + 1,
        page: displayedPage,
        type: 'chart'
      });
      
      content.push({
        image: chartDataUrl,
        width: 500,
        alignment: 'center',
        margin: [0, 12, 0, 6]
      });
      content.push({
        text: figureLabel,
        style: 'chartCaption',
        alignment: 'center',
        margin: [0, 0, 0, 12]
      });
    }

    // Add analysis outro if available
    if (subsection.analysis_outro) {
      content.push({
        text: subsection.analysis_outro,
        style: 'bodyText',
        margin: [0, 12, 0, 12],
        alignment: 'left'
      });
    }
  }
}

// HTML Content Strategy
export class HtmlContentStrategy implements SubsectionRenderStrategy {
  canHandle(subsection: DocumentSubsection): boolean {
    return !!subsection.content_html;
  }

  renderViewer(props: SubsectionRenderProps): React.ReactNode {
    const { subsection } = props;
    if (!subsection || !subsection.content_html) return null;
    return <div dangerouslySetInnerHTML={{ __html: subsection.content_html }} />;
  }

  async renderPdf(props: SubsectionPdfProps): Promise<void> {
    const { subsection, content, pushHtmlContent } = props;
    if (subsection.content_html) {
      pushHtmlContent(content, subsection.content_html);
    }
  }
}

// Image Subsection Strategy
export class ImageSubsectionStrategy implements SubsectionRenderStrategy {
  canHandle(subsection: DocumentSubsection): boolean {
    return subsection.subsection_type === 'images';
  }

  renderViewer(props: SubsectionRenderProps): React.ReactNode {
    // This will be handled by existing image rendering logic
    return null;
  }

  async renderPdf(props: SubsectionPdfProps): Promise<void> {
    // This will be handled by existing PDF image rendering logic
  }
}

// PDF Subsection Strategy
export class PdfSubsectionStrategy implements SubsectionRenderStrategy {
  canHandle(subsection: DocumentSubsection): boolean {
    return subsection.subsection_type === 'pdf';
  }

  renderViewer(props: SubsectionRenderProps): React.ReactNode {
    return (
      <div style={{ padding: '12px', border: '1px solid #e5e7eb', borderRadius: '6px' }}>
        PDF attachments are available in the web application.
      </div>
    );
  }

  async renderPdf(props: SubsectionPdfProps): Promise<void> {
    const { content } = props;
    content.push({
      text: 'PDF attachments are available in the web application.',
      style: 'infoText',
      margin: [0, 0, 0, 10]
    });
  }
}

// Strategy Manager - Factory pattern to get the right strategy
export class SubsectionStrategyManager {
  private strategies: SubsectionRenderStrategy[] = [];

  constructor(strategies: SubsectionRenderStrategy[]) {
    // Order matters - more specific strategies should come first
    this.strategies = strategies;
  }

  getStrategy(subsection: DocumentSubsection): SubsectionRenderStrategy | null {
    // Find the first strategy that can handle this subsection
    return this.strategies.find(strategy => strategy.canHandle(subsection)) || null;
  }

  renderViewer(subsection: DocumentSubsection, props: SubsectionRenderProps): React.ReactNode {
    const strategy = this.getStrategy(subsection);
    if (strategy) {
      const result = strategy.renderViewer({ ...props, subsection });
      return result;
    }
    return <div>No content available</div>;
  }

  async renderPdf(subsection: DocumentSubsection, props: SubsectionPdfProps): Promise<void> {
    const strategy = this.getStrategy(subsection);
    if (strategy && strategy.renderPdf) {
      await strategy.renderPdf({ ...props, subsection });
    }
  }

  // Helper to create a manager with default strategies
  static createDefault(
    deviceCategoryMap: Map<string, { id: number; name: string }>,
    deviceCategoryTables: Record<number, any>,
    renderDeviceCategoryTable: (props: any) => React.ReactNode,
    openCategoryAnalysisModal?: (subsection: DocumentSubsection, categoryId: number, categoryName: string) => void
  ): SubsectionStrategyManager {
    const strategies: SubsectionRenderStrategy[] = [
      // Device categories should be checked before HTML content
      new DeviceCategoryStrategy(
        deviceCategoryMap,
        deviceCategoryTables,
        renderDeviceCategoryTable,
        openCategoryAnalysisModal
      ),
      new HtmlContentStrategy(),
      new PdfSubsectionStrategy(),
      new ImageSubsectionStrategy(),
    ];
    return new SubsectionStrategyManager(strategies);
  }
}

