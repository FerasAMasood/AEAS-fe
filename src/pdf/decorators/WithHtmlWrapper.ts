import { BaseDecorator } from './BaseDecorator';
import type { ReportContext } from '../types';
import type { Content } from 'pdfmake/interfaces';

/**
 * Decorator that handles HTML/wysiwyg rendering
 * This is mainly for generic text renderers that need HTML conversion
 */
export class WithHtmlWrapper extends BaseDecorator {
  // HTML wrapping is already handled by pushHtmlContent in the context
  // This decorator is mainly for consistency and future extensions
  // Most renderers that need HTML already use ctx.pushHtmlContent directly
}

