import { BaseRenderer } from './BaseRenderer';
import type { ReportContext } from '../types';
import type { Content } from 'pdfmake/interfaces';

export class SummaryRenderer extends BaseRenderer {
  render(ctx: ReportContext, content: Content[]): void {
    if (ctx.summary) {
      ctx.pushHtmlContent(content, ctx.summary.content_html || ctx.summary.content);
    }
  }
}

