import type { SubsectionRenderer, ReportContext } from '../types';
import type { Content } from 'pdfmake/interfaces';

/**
 * Base renderer with common functionality
 */
export abstract class BaseRenderer implements SubsectionRenderer {
  constructor(protected subsection: any) {}

  abstract render(ctx: ReportContext, content: Content[]): Promise<void> | void;

  protected addSubsectionHeader(ctx: ReportContext, content: Content[]): void {
    content.push({
      text: ctx.subsectionNumber,
      style: 'subsectionHeader',
      margin: [0, 12, 0, 6]
    });
  }
}

