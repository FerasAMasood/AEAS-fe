import { BaseRenderer } from './BaseRenderer';
import type { ReportContext } from '../types';
import type { Content } from 'pdfmake/interfaces';

export class PdfRenderer extends BaseRenderer {
  render(ctx: ReportContext, content: Content[]): void {
    content.push({
      text: 'PDF attachments are available in the web application.',
      style: 'infoText',
      margin: [0, 0, 0, 10]
    });
  }
}

