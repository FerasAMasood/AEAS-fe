import type { SubsectionRenderer } from '../types';
import type { DocumentSubsection } from '../../api';
import {
  SummaryRenderer,
  IntroductionRenderer,
  AbbreviationsRenderer,
  TariffsRenderer,
  BillsRenderer,
  ElectricityBalanceRenderer,
  DeviceCategoryRenderer,
  ImagesRenderer,
  CategoryRecommendationsRenderer,
  GenericTextRenderer,
  PdfRenderer
} from '../renderers';

/**
 * Factory that creates the appropriate renderer for a subsection
 */
export class SubsectionFactory {
  static create(subsection: DocumentSubsection): SubsectionRenderer {
    // Check by slug first (for fixed subsections)
    if (subsection.slug) {
      switch (subsection.slug) {
        case 'summary':
          return new SummaryRenderer(subsection);
        case 'introduction':
          return new IntroductionRenderer(subsection);
        case 'abbreviations':
          return new AbbreviationsRenderer(subsection);
        case 'tariffs':
          return new TariffsRenderer(subsection);
        case 'bills':
          return new BillsRenderer(subsection);
        case 'electricity_balance':
          return new ElectricityBalanceRenderer(subsection);
        default:
          if (subsection.slug.startsWith('device_category_')) {
            return new DeviceCategoryRenderer(subsection);
          }
          if (subsection.slug.startsWith('category_recommendations_')) {
            return new CategoryRecommendationsRenderer(subsection);
          }
      }
    }

    // Check by subsection_type
    if (subsection.subsection_type === 'images') {
      return new ImagesRenderer(subsection);
    }
    if (subsection.subsection_type === 'pdf') {
      return new PdfRenderer(subsection);
    }

    // Default to generic text renderer
    return new GenericTextRenderer(subsection);
  }
}

