import { BaseRenderer } from './BaseRenderer';
import type { ReportContext } from '../types';
import type { Content } from 'pdfmake/interfaces';

export class IntroductionRenderer extends BaseRenderer {
  render(ctx: ReportContext, content: Content[]): void {
    if (ctx.introduction) {
      ctx.pushHtmlContent(content, ctx.introduction.content_html || ctx.introduction.content);
    }
  }
}

