import { BaseDecorator } from './BaseDecorator';
import type { ReportContext } from '../types';
import type { Content } from 'pdfmake/interfaces';

/**
 * Decorator that adds analysis intro/outro text if present
 */
export class WithAnalysisText extends BaseDecorator {
  protected async beforeRender(ctx: ReportContext, content: Content[]): Promise<void> {
    // Add intro analysis if available
    if (ctx.subsection.analysis_intro) {
      content.push({
        text: ctx.subsection.analysis_intro,
        style: 'bodyText',
        margin: [0, 0, 0, 12],
        alignment: 'left'
      });
    }
  }

  protected async afterRender(ctx: ReportContext, content: Content[]): Promise<void> {
    // Add outro analysis if available
    if (ctx.subsection.analysis_outro) {
      content.push({
        text: ctx.subsection.analysis_outro,
        style: 'bodyText',
        margin: [0, 12, 0, 12],
        alignment: 'left'
      });
    }
  }
}

