import { BaseRenderer } from './BaseRenderer';
import type { ReportContext } from '../types';
import type { Content } from 'pdfmake/interfaces';

export class TariffsRenderer extends BaseRenderer {
  render(ctx: ReportContext, content: Content[]): void {
    if (ctx.tariffs.length === 0) return;

    // Table tracking is handled by decorator
    const tableDescription = 'Energy source tariffs showing unit costs per source';
    
    content.push({
      text: `Table ${ctx.tableCounter}: ${tableDescription}`,
      style: 'tableCaption',
      margin: [0, 6, 0, 6],
      fontSize: 12
    });
    
    content.push(ctx.buildTariffsTable());
  }
}

