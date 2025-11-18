import type { ReportContext } from '../types';
import type { Content, ContentTable } from 'pdfmake/interfaces';
import { SubsectionFactory } from '../factory/SubsectionFactory';
import { decorate, getDefaultDecoratorOptions } from '../decorators';
import type { DocumentSection } from '../../api';

/**
 * Central orchestrator for building PDF documents
 */
export class PdfBuilder {
  constructor(private ctx: ReportContext) {}

  async build(): Promise<Content[]> {
    const content: Content[] = [];

    // Build cover page
    this.buildCoverPage(content);

    // Build TOC
    const tocEndIndex = this.buildTOC(content);

    // Build sections and subsections
    await this.buildSections(content);

    // Insert Table of Figures and Table of Tables
    this.insertTableOfFigures(content, tocEndIndex);
    this.insertTableOfTables(content, tocEndIndex);

    return content;
  }

  private buildCoverPage(content: Content[]): void {
    if (!this.ctx.report) return;

    const coverStack: Content[] = [];

    coverStack.push({
      text: this.ctx.report.report_title || this.ctx.doc?.title || 'Energy Audit Report',
      style: 'coverTitle',
      alignment: 'center',
      margin: [0, 0, 0, 20]
    });

    if (this.ctx.report.property?.property_name) {
      coverStack.push({
        text: `Property: ${this.ctx.report.property.property_name}`,
        style: 'coverSubtitle',
        alignment: 'center',
        margin: [0, 0, 0, 10]
      });
    }

    if (this.ctx.report.auditor_name) {
      coverStack.push({
        text: `Auditor: ${this.ctx.report.auditor_name}`,
        style: 'coverSubtitle',
        alignment: 'center',
        margin: [0, 0, 0, 10]
      });
    }

    coverStack.push({
      text: `Date: ${this.ctx.report.created_at ? new Date(this.ctx.report.created_at).toLocaleDateString() : new Date().toLocaleDateString()}`,
      style: 'coverSubtitle',
      alignment: 'center',
      margin: [0, 0, 0, 10]
    });

    content.push({ stack: coverStack, margin: [0, 20, 0, 0], pageBreak: 'after' });
  }

  private buildTOC(content: Content[]): number {
    if (!this.ctx.report || !this.ctx.sections || this.ctx.sections.length === 0) {
      return -1;
    }

    const willHaveFigures = this.willHaveFigures();
    const willHaveTables = this.willHaveTables();
    const tableOfFiguresOffset = willHaveFigures ? 1 : 0;
    const tableOfTablesOffset = willHaveTables ? 1 : 0;
    const totalOffset = tableOfFiguresOffset + tableOfTablesOffset;

    const tocBody: any[] = [];
    let totalPagesBefore = 0;

    this.ctx.sections.forEach((section, sectionIndex) => {
      const sectionNumber = sectionIndex + 1;
      const sectionStartPage = sectionIndex === 0 ? (1 + totalOffset) : (totalPagesBefore + 1 + totalOffset);

      // Add section row
      tocBody.push([
        {
          text: `${sectionNumber}. ${section.title}`,
          style: 'tocSection',
          margin: [0, 4, 0, 4]
        },
        {
          text: `${sectionStartPage}`,
          style: 'tocPage',
          alignment: 'right',
          margin: [0, 4, 0, 4]
        }
      ]);

      // Add subsections
      if (section.subsections && section.subsections.length > 0) {
        section.subsections.forEach((subsection, subsectionIndex) => {
          const subsectionNumber = `${sectionNumber}.${subsectionIndex + 1}`;
          const subsectionTitle = subsection.title || `Subsection ${subsectionNumber}`;

          let subsectionStartPage: number;
          if (sectionIndex === 0 && subsectionIndex === 0) {
            subsectionStartPage = sectionStartPage;
          } else {
            if (subsectionIndex === 0) {
              subsectionStartPage = sectionStartPage;
            } else {
              subsectionStartPage = sectionStartPage + subsectionIndex;
            }
          }

          tocBody.push([
            {
              text: `${subsectionNumber}. ${subsectionTitle}`,
              style: 'tocSubsection',
              margin: [20, 2, 0, 2]
            },
            {
              text: `${subsectionStartPage}`,
              style: 'tocPage',
              alignment: 'right',
              margin: [0, 2, 0, 2]
            }
          ]);
        });

        totalPagesBefore += section.subsections.length;
      } else {
        totalPagesBefore += 1;
      }
    });

    // Add "Table of Figures" entry to TOC if figures will exist
    let tableOfTablesPage = 1;
    if (willHaveFigures) {
      tocBody.push([
        {
          text: 'Table of Figures',
          style: 'tocSection',
          margin: [0, 4, 0, 4]
        },
        {
          text: '1',
          style: 'tocPage',
          alignment: 'right',
          margin: [0, 4, 0, 4]
        }
      ]);
      tableOfTablesPage = 2;
    }

    // Add "Table of Tables" entry to TOC if tables will exist
    if (willHaveTables) {
      tocBody.push([
        {
          text: 'Table of Tables',
          style: 'tocSection',
          margin: [0, 4, 0, 4]
        },
        {
          text: `${tableOfTablesPage}`,
          style: 'tocPage',
          alignment: 'right',
          margin: [0, 4, 0, 4]
        }
      ]);
    }

    const tocTable: ContentTable = {
      table: {
        headerRows: 0,
        widths: ['*', 'auto'],
        body: tocBody
      },
      layout: 'noBorders',
      margin: [0, 20, 0, 0]
    };

    content.push({
      text: 'Table of Contents',
      style: 'sectionHeader',
      alignment: 'center',
      margin: [0, 40, 0, 30]
    });
    content.push(tocTable);
    content.push({ text: '', pageBreak: 'after' });

    return content.length;
  }

  private async buildSections(content: Content[]): Promise<void> {
    if (!this.ctx.sections || this.ctx.sections.length === 0) {
      content.push({
        text: 'No sections available in this document.',
        style: 'infoText'
      });
      return;
    }

    for (let sectionIndex = 0; sectionIndex < this.ctx.sections.length; sectionIndex++) {
      const section = this.ctx.sections[sectionIndex];
      const sectionNumber = sectionIndex + 1;

      // Add page break before each section (except the first one)
      if (sectionIndex > 0) {
        content.push({ text: '', pageBreak: 'before' });
      }

      content.push({
        text: `${sectionNumber}. ${section.title}`,
        style: 'sectionHeader',
        margin: [0, sectionIndex === 0 && this.ctx.report ? 0 : 20, 0, 8]
      });

      if (section.subsections && section.subsections.length > 0) {
        for (let subsectionIndex = 0; subsectionIndex < section.subsections.length; subsectionIndex++) {
          const subsection = section.subsections[subsectionIndex];
          const subsectionNumber = `${sectionNumber}.${subsectionIndex + 1}`;
          const subsectionTitle = subsection.title
            ? `${subsectionNumber}. ${subsection.title}`
            : `${subsectionNumber}.`;

          const isFirstSubsectionInSection = subsectionIndex === 0;

          // Add page break before subsections, but not for the first subsection of a section
          if (!isFirstSubsectionInSection) {
            content.push({ text: '', pageBreak: 'before' });
          }

          content.push({
            text: subsectionTitle,
            style: 'subsectionHeader',
            margin: [0, 12, 0, 6]
          });

          // Create renderer with decorators
          const baseRenderer = SubsectionFactory.create(subsection);
          const decoratorOptions = getDefaultDecoratorOptions(subsection);
          const decoratedRenderer = decorate(baseRenderer, decoratorOptions);

          // Set subsection context
          const originalCtx = { ...this.ctx };
          this.ctx.sectionIndex = sectionIndex;
          this.ctx.subsectionIndex = subsectionIndex;
          this.ctx.sectionNumber = sectionNumber;
          this.ctx.subsectionNumber = subsectionNumber;
          this.ctx.subsection = subsection;

          // Render subsection
          await decoratedRenderer.render(this.ctx, content);

          // Restore context (though we don't need to since we're not mutating)
          this.ctx = originalCtx;
        }
      } else {
        content.push({
          text: 'No subsections available.',
          style: 'infoText',
          margin: [0, 0, 0, 10]
        });
      }
    }
  }

  private insertTableOfFigures(content: Content[], tocEndIndex: number): void {
    if (this.ctx.figures.length === 0 || tocEndIndex === -1) return;

    const figuresTocBody: any[] = [];

    this.ctx.figures.forEach((figure) => {
      figuresTocBody.push([
        {
          text: `Figure ${figure.figureNumber}: ${figure.caption}`,
          style: 'tocSection',
          margin: [0, 4, 0, 4]
        },
        {
          text: `${figure.page}`,
          style: 'tocPage',
          alignment: 'right',
          margin: [0, 4, 0, 4]
        }
      ]);
    });

    const figuresTocTable: ContentTable = {
      table: {
        headerRows: 0,
        widths: ['*', 'auto'],
        body: figuresTocBody
      },
      layout: 'noBorders',
      margin: [0, 20, 0, 0]
    };

    const tableOfFiguresContent: Content[] = [
      {
        text: 'Table of Figures',
        style: 'sectionHeader',
        alignment: 'center',
        margin: [0, 40, 0, 30]
      },
      figuresTocTable,
      { text: '', pageBreak: 'after' }
    ];

    content.splice(tocEndIndex, 0, ...tableOfFiguresContent);
  }

  private insertTableOfTables(content: Content[], tocEndIndex: number): void {
    if (this.ctx.tables.length === 0 || tocEndIndex === -1) return;

    const tablesTocBody: any[] = [];

    this.ctx.tables.forEach((table) => {
      tablesTocBody.push([
        {
          text: `Table ${table.tableNumber}: ${table.description}`,
          style: 'tocSection',
          margin: [0, 4, 0, 4]
        },
        {
          text: `${table.page}`,
          style: 'tocPage',
          alignment: 'right',
          margin: [0, 4, 0, 4]
        }
      ]);
    });

    const tablesTocTable: ContentTable = {
      table: {
        headerRows: 0,
        widths: ['*', 'auto'],
        body: tablesTocBody
      },
      layout: 'noBorders',
      margin: [0, 20, 0, 0]
    };

    const tableOfTablesContent: Content[] = [
      {
        text: 'Table of Tables',
        style: 'sectionHeader',
        alignment: 'center',
        margin: [0, 40, 0, 30]
      },
      tablesTocTable,
      { text: '', pageBreak: 'after' }
    ];

    content.splice(tocEndIndex, 0, ...tableOfTablesContent);
  }

  private willHaveFigures(): boolean {
    return !!(this.ctx.billsChartDataUrl && this.ctx.bills.length > 0) ||
      !!(this.ctx.electricityBalanceChartDataUrl && this.ctx.electricityBalance.length > 0) ||
      !!(this.ctx.electricityBalanceSankeyDataUrl && this.ctx.electricityBalance.length > 0) ||
      this.ctx.sections?.some(section =>
        section.subsections?.some(subsection =>
          (subsection.subsection_type === 'images' && subsection.images &&
            (Array.isArray(subsection.images) ? subsection.images.length > 0 : true)) ||
          (subsection.slug && subsection.slug.startsWith('device_category_') &&
            this.ctx.deviceCategoryTables[parseInt(subsection.slug.replace('device_category_', ''), 10)]?.rows.length > 0)
        )
      ) || false;
  }

  private willHaveTables(): boolean {
    return this.ctx.sections?.some(section =>
      section.subsections?.some(subsection =>
        (subsection.slug === 'abbreviations' && this.ctx.abbreviations.length > 0) ||
        (subsection.slug === 'tariffs' && this.ctx.tariffs.length > 0) ||
        (subsection.slug === 'bills' && this.ctx.bills.length > 0) ||
        (subsection.slug && subsection.slug.startsWith('device_category_') &&
          this.ctx.deviceCategoryTables[parseInt(subsection.slug.replace('device_category_', ''), 10)]?.rows.length > 0)
      )
    ) || false;
  }
}

