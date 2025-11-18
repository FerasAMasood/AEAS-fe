import { BaseDecorator } from './BaseDecorator';
import type { ReportContext } from '../types';
import type { Content } from 'pdfmake/interfaces';

/**
 * Decorator that tracks figures (charts and images) automatically
 */
export class WithFigureTracking extends BaseDecorator {
  protected async afterRender(ctx: ReportContext, content: Content[]): Promise<void> {
    // Find images added to content and track them
    // This is called after the base renderer has added content
    
    // We need to scan the content array for images and add captions
    // The actual tracking happens by scanning content after render
    this.trackImagesInContent(ctx, content);
    this.trackChartsInContent(ctx, content);
  }

  private trackImagesInContent(ctx: ReportContext, content: Content[]): void {
    // Scan for images in content
    for (let i = 0; i < content.length; i++) {
      const item = content[i];
      if (this.isImageContent(item)) {
        // Check if this image already has a caption (added by renderer)
        // If not, we need to add one
        const hasCaption = i + 1 < content.length && 
          this.isCaptionContent(content[i + 1]);
        
        if (!hasCaption) {
          ctx.figureCounter++;
          const imageCaption = this.extractImageCaption(ctx, item);
          const figureLabel = `Figure ${ctx.figureCounter}: ${imageCaption}`;
          const displayedPage = ctx.calculateSubsectionPage(ctx.sectionIndex, ctx.subsectionIndex, ctx.sections);
          
          ctx.figures.push({
            figureNumber: ctx.figureCounter,
            caption: imageCaption,
            sectionNumber: ctx.sectionNumber,
            subsectionNumber: ctx.subsectionIndex + 1,
            page: displayedPage,
            type: 'image'
          });
          
          // Add caption after image
          content.splice(i + 1, 0, {
            text: figureLabel,
            alignment: 'center',
            margin: [0, 0, 0, 10],
            fontSize: 10,
            color: '#666666'
          });
        }
      }
    }
  }

  private trackChartsInContent(ctx: ReportContext, content: Content[]): void {
    // Charts are typically added by specific renderers (Bills, ElectricityBalance, DeviceCategory)
    // They should already have captions, but we verify and track them
    for (let i = 0; i < content.length; i++) {
      const item = content[i];
      if (this.isImageContent(item) && this.isChartImage(ctx, item)) {
        // Check if caption exists
        const hasCaption = i + 1 < content.length && 
          this.isCaptionContent(content[i + 1]);
        
        if (hasCaption) {
          // Extract figure number from caption
          const captionText = (content[i + 1] as any).text || '';
          const match = captionText.match(/Figure (\d+):/);
          if (match) {
            const figureNumber = parseInt(match[1], 10);
            const caption = captionText.replace(/Figure \d+: /, '');
            const displayedPage = ctx.calculateSubsectionPage(ctx.sectionIndex, ctx.subsectionIndex, ctx.sections);
            
            // Check if already tracked
            const alreadyTracked = ctx.figures.some(f => f.figureNumber === figureNumber);
            if (!alreadyTracked) {
              ctx.figures.push({
                figureNumber,
                caption,
                sectionNumber: ctx.sectionNumber,
                subsectionNumber: ctx.subsectionIndex + 1,
                page: displayedPage,
                type: 'chart'
              });
            }
          }
        }
      }
    }
  }

  private isImageContent(item: any): boolean {
    return item && typeof item === 'object' && 'image' in item;
  }

  private isCaptionContent(item: any): boolean {
    return item && typeof item === 'object' && 
      'text' in item && 
      typeof item.text === 'string' &&
      item.text.startsWith('Figure ');
  }

  private isChartImage(ctx: ReportContext, item: any): boolean {
    // Check if this image is one of our chart data URLs
    const imageUrl = item.image;
    return imageUrl === ctx.billsChartDataUrl ||
      imageUrl === ctx.electricityBalanceChartDataUrl ||
      imageUrl === ctx.electricityBalanceSankeyDataUrl ||
      Array.from(ctx.deviceCategoryChartDataUrls.values()).includes(imageUrl) ||
      Array.from(ctx.deviceCategorySankeyDataUrls.values()).includes(imageUrl);
  }

  private extractImageCaption(ctx: ReportContext, item: any): string {
    // Try to get caption from subsection or default
    if (ctx.subsection.subsection_type === 'images') {
      // For images subsection, try to get caption from image data
      return 'Image';
    }
    return 'Chart';
  }
}

