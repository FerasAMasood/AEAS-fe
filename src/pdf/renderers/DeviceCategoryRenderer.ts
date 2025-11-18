import { BaseRenderer } from './BaseRenderer';
import type { ReportContext } from '../types';
import type { Content } from 'pdfmake/interfaces';

export class DeviceCategoryRenderer extends BaseRenderer {
  render(ctx: ReportContext, content: Content[]): void {
    if (!ctx.subsection.slug || !ctx.subsection.slug.startsWith('device_category_')) {
      content.push({
        text: 'Invalid device category subsection.',
        style: 'infoText',
        margin: [0, 0, 0, 10]
      });
      return;
    }

    const categoryId = parseInt(ctx.subsection.slug.replace('device_category_', ''), 10);
    const category = ctx.deviceCategories.find(cat => cat.id === categoryId);
    const categoryName = category?.name || 'Lighting';
    const tableData = ctx.deviceCategoryTables[categoryId];

    if (!tableData || tableData.rows.length === 0) {
      content.push({
        text: `No device data available for ${categoryName}.`,
        style: 'infoText',
        margin: [0, 0, 0, 10]
      });
      return;
    }

    // Analysis intro is handled by decorator
    const tableDescription = `${categoryName} Consumption`;

    // Table tracking is handled by decorator
    content.push({
      text: `Table ${ctx.tableCounter}: ${tableDescription}`,
      style: 'tableCaption',
      margin: [0, 6, 0, 6],
      fontSize: 12
    });

    // Add main device category table
    const mainTable = ctx.buildDeviceCategoryTable(categoryId);
    if (mainTable) {
      content.push(mainTable);
    }

    // Add summary table
    const summaryTable = ctx.buildDeviceCategorySummaryTable(categoryId);
    if (summaryTable) {
      // Increment counter for summary table
      ctx.tableCounter++;
      const summaryTableDescription = `Total ${categoryName} Consumption`;
      const displayedPage = ctx.calculateSubsectionPage(ctx.sectionIndex, ctx.subsectionIndex, ctx.sections);
      
      // Track summary table
      ctx.tables.push({
        tableNumber: ctx.tableCounter,
        description: summaryTableDescription,
        sectionNumber: ctx.sectionNumber,
        subsectionNumber: ctx.subsectionIndex + 1,
        page: displayedPage
      });
      
      content.push({
        text: `Table ${ctx.tableCounter}: ${summaryTableDescription}`,
        style: 'tableCaption',
        margin: [0, 12, 0, 6],
        fontSize: 12
      });
      content.push(summaryTable);
    }

    // Chart with figure tracking
    const isElectricalAppliances = categoryName &&
      categoryName.toLowerCase().includes('electrical appliances');

    const chartDataUrl = isElectricalAppliances
      ? ctx.deviceCategorySankeyDataUrls.get(categoryId)
      : ctx.deviceCategoryChartDataUrls.get(categoryId);

    if (chartDataUrl) {
      ctx.figureCounter++;
      const figureCaption = `${categoryName} Consumption`;
      const figureLabel = `Figure ${ctx.figureCounter}: ${figureCaption}`;
      const displayedPage = ctx.calculateSubsectionPage(ctx.sectionIndex, ctx.subsectionIndex, ctx.sections);
      
      ctx.figures.push({
        figureNumber: ctx.figureCounter,
        caption: figureCaption,
        sectionNumber: ctx.sectionNumber,
        subsectionNumber: ctx.subsectionIndex + 1,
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

    // Analysis outro is handled by decorator
  }
}

