import type { SubsectionRenderer, ReportContext } from '../types';
import type { Content } from 'pdfmake/interfaces';

/**
 * Base decorator implementing the renderer interface
 */
export abstract class BaseDecorator implements SubsectionRenderer {
  constructor(protected renderer: SubsectionRenderer) {}

  async render(ctx: ReportContext, content: Content[]): Promise<void> {
    await this.beforeRender(ctx, content);
    const result = this.renderer.render(ctx, content);
    if (result instanceof Promise) {
      await result;
    }
    await this.afterRender(ctx, content);
  }

  protected async beforeRender(ctx: ReportContext, content: Content[]): Promise<void> {
    // Override in subclasses
  }

  protected async afterRender(ctx: ReportContext, content: Content[]): Promise<void> {
    // Override in subclasses
  }
}

