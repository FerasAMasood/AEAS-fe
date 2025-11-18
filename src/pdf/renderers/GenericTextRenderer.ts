import { BaseRenderer } from './BaseRenderer';
import type { ReportContext } from '../types';
import type { Content } from 'pdfmake/interfaces';

export class GenericTextRenderer extends BaseRenderer {
  render(ctx: ReportContext, content: Content[]): void {
    if (ctx.subsection.content_html) {
      ctx.pushHtmlContent(content, ctx.subsection.content_html);
    } else {
      const subsectionAny = ctx.subsection as unknown as Record<string, unknown>;
      const rawContent =
        (subsectionAny?.content_text as string | undefined) ??
        (subsectionAny?.content_plain as string | undefined) ??
        (subsectionAny?.content as string | undefined) ??
        null;

      if (rawContent) {
        content.push({
          text: rawContent,
          style: 'bodyText',
          margin: [0, 0, 0, 10]
        });
      } else {
        content.push({
          text: 'No content available for this subsection.',
          style: 'infoText',
          margin: [0, 0, 0, 10]
        });
      }
    }
  }
}

