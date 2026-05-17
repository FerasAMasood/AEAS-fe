import { BaseDecorator } from './BaseDecorator';
import type { ReportContext } from '../types';
import type { Content } from 'pdfmake/interfaces';

/**
 * Decorator that tracks tables automatically
 */
export class WithTableTracking extends BaseDecorator {
  protected async beforeRender(ctx: ReportContext, content: Content[]): Promise<void> {
    // Determine if this subsection will have tables
    const willHaveTable = this.willHaveTable(ctx);
    
    if (willHaveTable) {
      // Increment counter before rendering
      ctx.tableCounter++;
      
      // Determine table description based on subsection type
      const tableDescription = this.getTableDescription(ctx);
      const displayedPage = ctx.calculateSubsectionPage(ctx.sectionIndex, ctx.subsectionIndex, ctx.sections);
      
      // Track table (will be added to content by renderer)
      ctx.tables.push({
        tableNumber: ctx.tableCounter,
        description: tableDescription,
        sectionNumber: ctx.sectionNumber,
        subsectionNumber: ctx.subsectionIndex + 1,
        page: displayedPage
      });
    }
  }

  protected async afterRender(ctx: ReportContext, content: Content[]): Promise<void> {
    // Additional tables (like summary tables) are handled directly by renderers
    // No need to track them here since DeviceCategoryRenderer handles it
  }

  private willHaveTable(ctx: ReportContext): boolean {
    const slug = ctx.subsection.slug;
    
    if (slug === 'abbreviations' && ctx.abbreviations.length > 0) return true;
    if (slug === 'tariffs' && ctx.tariffs.length > 0) return true;
    if (slug === 'bills' && ctx.bills.length > 0) return true;
    if (slug === 'electricity_balance' && ctx.electricityBalance.length > 0) return true;
    if (slug && slug.startsWith('device_category_')) {
      const categoryId = parseInt(slug.replace('device_category_', ''), 10);
      const rows = ctx.deviceCategoryTables[categoryId]?.rows.length;
      if (!rows) return false;
      const category = ctx.deviceCategories.find((cat) => cat.id === categoryId);
      const categoryName = category?.name || '';
      if (categoryName.toLowerCase().includes('cooling room')) {
        return false;
      }
      return true;
    }
    
    return false;
  }

  private getTableDescription(ctx: ReportContext): string {
    const slug = ctx.subsection.slug;
    
    switch (slug) {
      case 'abbreviations':
        return 'List of abbreviations and their meanings used throughout this document';
      case 'tariffs':
        return 'Energy source tariffs showing unit costs per source';
      case 'bills': {
        const periodText = ctx.getBillsPeriodText(ctx.bills);
        return `Energy consumption and cost for the last ${periodText}`;
      }
      case 'electricity_balance':
        return 'Percentage of Energy Consumption in Different Systems Consumption';
      default:
        if (slug && slug.startsWith('device_category_')) {
          const categoryId = parseInt(slug.replace('device_category_', ''), 10);
          const category = ctx.deviceCategories.find(cat => cat.id === categoryId);
          const categoryName = category?.name || 'Lighting';
          return `${categoryName} Consumption`;
        }
        return 'Table';
    }
  }

}

