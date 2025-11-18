import { BaseRenderer } from './BaseRenderer';
import type { ReportContext } from '../types';
import type { Content } from 'pdfmake/interfaces';

export class ElectricityBalanceRenderer extends BaseRenderer {
  render(ctx: ReportContext, content: Content[]): void {
    if (ctx.electricityBalance.length === 0) return;

    // Calculate table number for reference in intro text
    let introTableNum = ctx.tableCounter + 1;
    for (let sIdx = ctx.sectionIndex; sIdx < ctx.sections.length; sIdx++) {
      const sec = ctx.sections[sIdx];
      if (sec.subsections) {
        for (let ssIdx = (sIdx === ctx.sectionIndex ? ctx.subsectionIndex + 1 : 0); ssIdx < sec.subsections.length; ssIdx++) {
          const ss = sec.subsections[ssIdx];
          if (sIdx === ctx.sectionIndex && ssIdx === ctx.subsectionIndex) break;
          if ((ss.slug === 'abbreviations' && ctx.abbreviations.length > 0) ||
            (ss.slug === 'tariffs' && ctx.tariffs.length > 0) ||
            (ss.slug === 'bills' && ctx.bills.length > 0) ||
            (ss.slug === 'electricity_balance' && ctx.electricityBalance.length > 0) ||
            (ss.slug && ss.slug.startsWith('device_category_') &&
              ctx.deviceCategoryTables[parseInt(ss.slug.replace('device_category_', ''), 10)]?.rows.length > 0)) {
            introTableNum++;
          }
        }
      }
    }

    // Add introductory text
    content.push({
      text: `Energy balance is used to know where energy is being used; table (${introTableNum}) shows all the systems and equipment that consumed electricity and its percentage from the total of electricity consumption and illustrated in the figures below.`,
      style: 'bodyText',
      margin: [0, 0, 0, 12]
    });

    // Table tracking is handled by decorator
    const tableDescription = 'Percentage of Energy Consumption in Different Systems Consumption';

    content.push({
      text: `Table ${ctx.tableCounter}: ${tableDescription}`,
      style: 'tableCaption',
      margin: [0, 6, 0, 6],
      fontSize: 12
    });
    
    content.push(ctx.buildElectricityBalanceTable());

    // Charts with figure tracking
    if (ctx.electricityBalanceChartDataUrl) {
      ctx.figureCounter++;
      const figureCaption = 'Electricity Balance';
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
        image: ctx.electricityBalanceChartDataUrl,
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

    if (ctx.electricityBalanceSankeyDataUrl) {
      ctx.figureCounter++;
      const figureCaption = 'Load Type Usage Percentage';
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
        image: ctx.electricityBalanceSankeyDataUrl,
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

    // Add analysis text if available
    if (ctx.electricityBalanceAnalysis) {
      content.push({
        text: ctx.electricityBalanceAnalysis,
        style: 'bodyText',
        margin: [0, 0, 0, 12],
        alignment: 'left'
      });
    }
  }
}

