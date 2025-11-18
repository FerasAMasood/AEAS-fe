import { BaseRenderer } from './BaseRenderer';
import type { ReportContext } from '../types';
import type { Content } from 'pdfmake/interfaces';

export class CategoryRecommendationsRenderer extends BaseRenderer {
  async render(ctx: ReportContext, content: Content[]): Promise<void> {
    if (!ctx.subsectionStrategyManager) {
      content.push({
        text: 'Recommendations are not available.',
        style: 'infoText',
        margin: [0, 0, 0, 10]
      });
      return;
    }

    const initialTableCount = ctx.tables.length;
    await ctx.subsectionStrategyManager.renderPdf(ctx.subsection, {
      subsection: ctx.subsection,
      content,
      tableCounter: ctx.tableCounter,
      figureCounter: ctx.figureCounter,
      tables: ctx.tables,
      figures: ctx.figures,
      sectionNumber: ctx.sectionNumber,
      subsectionIndex: ctx.subsectionIndex,
      sectionIndex: ctx.sectionIndex,
      sections: ctx.sections,
      displayedPage: ctx.calculateSubsectionPage(ctx.sectionIndex, ctx.subsectionIndex, ctx.sections),
      propertyId: ctx.report?.property_id,
    });

    // Update counters based on what was added
    const tablesAdded = ctx.tables.length - initialTableCount;
    ctx.tableCounter += tablesAdded;
  }
}

