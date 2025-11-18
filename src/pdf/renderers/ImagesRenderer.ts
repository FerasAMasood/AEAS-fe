import { BaseRenderer } from './BaseRenderer';
import type { ReportContext } from '../types';
import type { Content } from 'pdfmake/interfaces';

export class ImagesRenderer extends BaseRenderer {
  async render(ctx: ReportContext, content: Content[]): Promise<void> {
    // Add text content before images if available
    if (ctx.subsection.content_html) {
      ctx.pushHtmlContent(content, ctx.subsection.content_html);
    }

    // Parse images
    let imageData: Array<{ path?: string; base64?: string; caption?: string }> = [];
    
    if (Array.isArray(ctx.subsection.images)) {
      imageData = ctx.subsection.images.map((img: any) => {
        if (typeof img === 'string') {
          if (img.startsWith('data:image/')) {
            return { base64: img };
          }
          return { path: img };
        } else if (img && typeof img === 'object') {
          return {
            base64: img.base64,
            path: img.path,
            caption: img.caption
          };
        } else {
          return { path: String(img) };
        }
      });
    } else if (typeof ctx.subsection.images === 'string') {
      const imagesString: string = ctx.subsection.images;
      try {
        const parsed = JSON.parse(imagesString);
        if (Array.isArray(parsed)) {
          imageData = parsed.map((img: any) => {
            if (typeof img === 'string') {
              if (img.startsWith('data:image/')) {
                return { base64: img };
              }
              return { path: img };
            } else if (img && typeof img === 'object') {
              return {
                base64: img.base64,
                path: img.path,
                caption: img.caption
              };
            } else {
              return { path: String(img) };
            }
          });
        } else {
          if (imagesString.startsWith('data:image/')) {
            imageData = [{ base64: imagesString }];
          } else {
            imageData = [{ path: imagesString }];
          }
        }
      } catch {
        if (imagesString.startsWith('data:image/')) {
          imageData = [{ base64: imagesString }];
        } else {
          imageData = [{ path: imagesString }];
        }
      }
    } else if (ctx.subsection.images) {
      imageData = [{ path: String(ctx.subsection.images) }];
    }

    if (imageData.length === 0) {
      content.push({
        text: 'No images available for this subsection.',
        style: 'infoText',
        margin: [0, 0, 0, 10]
      });
      return;
    }

    // Render images (figure tracking is handled by decorator)
    for (const imageItem of imageData) {
      try {
        let dataUrl: string | null = null;

        if (imageItem.base64) {
          dataUrl = imageItem.base64;
        } else if (imageItem.path) {
          dataUrl = await ctx.resolveImageData(imageItem.path);
        }

        if (dataUrl && dataUrl.startsWith('data:image/')) {
          // Track figure before adding image
          ctx.figureCounter++;
          const imageCaption = imageItem.caption || 'Image';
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
          
          if (!dataUrl.includes(';base64,')) {
            const fixedUrl = dataUrl.replace('data:image/', 'data:image/').replace(',', ';base64,');
            content.push({
              image: fixedUrl,
              width: 420,
              alignment: 'center',
              margin: [0, 10, 0, 10]
            });
          } else {
            content.push({
              image: dataUrl,
              width: 420,
              alignment: 'center',
              margin: [0, 10, 0, 10]
            });
          }
          
          // Add caption under the image
          content.push({
            text: figureLabel,
            alignment: 'center',
            margin: [0, 0, 0, 10],
            fontSize: 10,
            color: '#666666'
          });
        } else {
          content.push({
            text: `[Image could not be loaded: ${imageItem.path}]`,
            style: 'infoText',
            margin: [0, 0, 0, 10],
            color: '#999999'
          });
        }
      } catch (error) {
        console.error('Error loading image for PDF:', imageItem.path, error);
        content.push({
          text: `[Error loading image: ${imageItem.path}]`,
          style: 'infoText',
          margin: [0, 0, 0, 10],
          color: '#ff0000'
        });
      }
    }
  }
}

