import type { SubsectionRenderer } from '../types';
import { WithFigureTracking } from './WithFigureTracking';
import { WithTableTracking } from './WithTableTracking';
import { WithAnalysisText } from './WithAnalysisText';
import { WithHtmlWrapper } from './WithHtmlWrapper';

/**
 * Helper function to apply decorators to a renderer
 */
export function decorate(
  baseRenderer: SubsectionRenderer,
  options: {
    trackFigures?: boolean;
    trackTables?: boolean;
    addAnalysis?: boolean;
    wrapHtml?: boolean;
  } = {}
): SubsectionRenderer {
  let renderer: SubsectionRenderer = baseRenderer;

  // Apply decorators in order (outermost to innermost)
  // Analysis should be applied first (before tracking)
  if (options.addAnalysis) {
    renderer = new WithAnalysisText(renderer);
  }

  if (options.trackTables) {
    renderer = new WithTableTracking(renderer);
  }

  if (options.trackFigures) {
    renderer = new WithFigureTracking(renderer);
  }

  if (options.wrapHtml) {
    renderer = new WithHtmlWrapper(renderer);
  }

  return renderer;
}

/**
 * Get default decorator options for a subsection type
 */
export function getDefaultDecoratorOptions(subsection: any): {
  trackFigures: boolean;
  trackTables: boolean;
  addAnalysis: boolean;
  wrapHtml: boolean;
} {
  const slug = subsection.slug || '';
  const type = subsection.subsection_type || '';

  return {
    // Figures are tracked directly by renderers, but decorator can be used for additional processing
    trackFigures: false, // Renderers handle figure tracking directly
    trackTables:
      slug === 'abbreviations' ||
      slug === 'tariffs' ||
      slug === 'bills' ||
      slug === 'electricity_balance' ||
      slug.startsWith('device_category_'),
    addAnalysis:
      slug.startsWith('device_category_') ||
      slug.startsWith('category_recommendations_'),
    wrapHtml: false // Most renderers handle HTML directly
  };
}

