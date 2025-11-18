import { BaseRenderer } from './BaseRenderer';
import type { ReportContext } from '../types';
import type { Content } from 'pdfmake/interfaces';

export class BillsRenderer extends BaseRenderer {
  render(ctx: ReportContext, content: Content[]): void {
    if (ctx.bills.length === 0) return;

    // Table tracking is handled by decorator
    const periodText = ctx.getBillsPeriodText(ctx.bills);
    const tableDescription = `Energy consumption and cost for the last ${periodText}`;

    // Calculate totals
    const totalEnergy = ctx.bills.reduce((sum, bill) => {
      const energy = typeof bill.energy_consumption_kwh === 'number'
        ? bill.energy_consumption_kwh
        : parseFloat(bill.energy_consumption_kwh ?? '0');
      return sum + (Number.isFinite(energy) ? energy : 0);
    }, 0);

    const totalCost = ctx.bills.reduce((sum, bill) => {
      const cost = typeof bill.value === 'number' ? bill.value : parseFloat(bill.value ?? '0');
      return sum + (Number.isFinite(cost) ? cost : 0);
    }, 0);

    // Calculate figure number (will be figureCounter + 1 if chart exists)
    const figureNum = ctx.billsChartDataUrl ? ctx.figureCounter + 1 : ctx.figureCounter;

    // Add paragraph before table
    content.push({
      text: `The total annual electricity consumption is ${ctx.formatEnergy(totalEnergy)} kWh/${periodText}, which is equivalent to ${ctx.formatCurrency(totalCost)} NIS/${periodText}, table(${ctx.tableCounter}) shows the electricity consumption for the last ${periodText} and illustrated in figure (${figureNum}).`,
      style: 'bodyText',
      margin: [0, 0, 0, 12]
    });

    // Add table description
    content.push({
      text: `Table ${ctx.tableCounter}: ${tableDescription}`,
      style: 'tableCaption',
      margin: [0, 6, 0, 6],
      fontSize: 12
    });
    
    content.push(ctx.buildBillsTable());

    // Chart with figure tracking
    if (ctx.billsChartDataUrl) {
      ctx.figureCounter++;
      const figureCaption = tableDescription;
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
        image: ctx.billsChartDataUrl,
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
    } else {
      content.push({
        text: 'Bills overview chart is available in the document viewer.',
        style: 'infoText',
        margin: [0, 0, 0, 12]
      });
    }

    // Add bills analysis if available
    if (ctx.billsAnalysis) {
      content.push({
        text: ctx.billsAnalysis,
        style: 'bodyText',
        margin: [0, 0, 0, 12],
        alignment: 'left'
      });
    }
  }
}

