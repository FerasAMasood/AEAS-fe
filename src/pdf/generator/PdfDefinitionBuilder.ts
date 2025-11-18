import type { ReportContext } from '../types';
import type { Content } from 'pdfmake/interfaces';
import { hasRobotoFonts } from '../../utils/pdfmakeConfig';

/**
 * Builds the final pdfMake document definition
 */
export class PdfDefinitionBuilder {
  constructor(
    private ctx: ReportContext,
    private content: Content[]
  ) {}

  build(): any {
    const documentTitle = this.ctx.report?.report_title || this.ctx.doc?.title || 'Energy Audit Report';
    const hasCoverPage = !!this.ctx.report;
    const hasTOC = hasCoverPage && this.ctx.sections && this.ctx.sections.length > 0;

    const docDefinition: any = {
      info: {
        title: documentTitle
      },
      pageSize: 'A4',
      pageMargins: [40, 120, 40, 60],
      header: (currentPage: number) => {
        if (!this.ctx.headerImageData) {
          return { text: '' };
        }

        const headerWidth = 450;
        const headerX = (595 - headerWidth) / 2;
        const headerY = 40;

        return {
          stack: [
            {
              image: this.ctx.headerImageData,
              width: headerWidth,
              alignment: 'center',
              margin: [0, 0, 0, 0]
            }
          ],
          absolutePosition: { x: headerX, y: headerY },
          margin: [0, 0, 0, 0]
        };
      },
      footer: (currentPage: number, pageCount: number) => {
        if (hasCoverPage && currentPage === 1) {
          return {
            text: '',
            alignment: 'center',
            margin: [0, 0, 0, 20],
            fontSize: 9,
            color: '#555555'
          };
        }

        if (hasTOC && currentPage === 2) {
          return {
            text: '',
            alignment: 'center',
            margin: [0, 0, 0, 20],
            fontSize: 9,
            color: '#555555'
          };
        }

        const displayPage = hasTOC ? currentPage - 2 : (hasCoverPage ? currentPage - 1 : currentPage);

        return {
          text: `${displayPage}`,
          alignment: 'center',
          margin: [0, 0, 0, 20],
          fontSize: 9,
          color: '#555555'
        };
      },
      content: this.content,
      styles: {
        coverTitle: { fontSize: 28, color: '#228B22' },
        coverSubtitle: { fontSize: 14, color: '#555555' },
        sectionHeader: { fontSize: 20, color: '#228B22' },
        subsectionHeader: { fontSize: 15, color: '#4a4a4a' },
        bodyText: { fontSize: 11, lineHeight: 1.4 },
        infoText: { fontSize: 11, color: '#666666' },
        tableHeader: {
          fontSize: 11,
          fillColor: '#228B22',
          color: '#ffffff',
          alignment: 'left',
          margin: [4, 6, 4, 6]
        },
        tableCell: { margin: [4, 6, 4, 6], fontSize: 10 },
        tableCaption: {
          fontSize: 12,
          color: '#333333',
          margin: [0, 6, 0, 6]
        },
        tocHeader: {
          fontSize: 13,
          color: '#228B22',
          margin: [0, 8, 0, 8]
        },
        tocSection: {
          fontSize: 12,
          color: '#333333',
          margin: [0, 4, 0, 4]
        },
        tocSubsection: {
          fontSize: 10,
          color: '#555555',
          margin: [20, 2, 0, 2]
        },
        tocPage: {
          fontSize: 11,
          color: '#333333',
          margin: [0, 4, 0, 4]
        },
        tocDots: {
          fontSize: 6,
          color: '#999999'
        },
        chartCaption: {
          fontSize: 10,
          color: '#666666'
        }
      },
      defaultStyle: {
        fontSize: 11,
        lineHeight: 1.4,
        color: '#333333',
        font: 'Roboto'
      }
    };

    // Clean font references if Roboto is not available
    return hasRobotoFonts() ? docDefinition : this.removeFontReferences(docDefinition);
  }

  private removeFontReferences(content: any): any {
    if (typeof content !== 'object' || content === null) {
      return content;
    }

    if (Array.isArray(content)) {
      return content.map(item => this.removeFontReferences(item));
    }

    const cleaned: any = {};
    for (const key in content) {
      if (key === 'font' && (content[key] === 'Roboto' || content[key] === 'Arial')) {
        continue;
      }
      cleaned[key] = this.removeFontReferences(content[key]);
    }
    return cleaned;
  }
}

