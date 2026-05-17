import React, { useState, useEffect } from 'react';
import { DocumentSubsection } from '../../api';
import { getApiUrl } from '../../utils/apiConfig';

// Strategy interface
export interface SubsectionRenderStrategy {
  canHandle(subsection: DocumentSubsection): boolean;
  renderViewer(props: SubsectionRenderProps): React.ReactNode;
  renderPdf?(props: SubsectionPdfProps): Promise<void>;
}

export interface SubsectionRenderProps {
  subsection?: DocumentSubsection; // Optional because manager adds it
  // Add other props as needed
  [key: string]: any;
}

export interface SubsectionPdfProps {
  subsection: DocumentSubsection;
  content: any[];
  tableCounter: number;
  figureCounter: number;
  tables: any[];
  figures: any[];
  sectionNumber: number;
  subsectionIndex: number;
  sectionIndex: number;
  sections: any[];
  displayedPage: number;
  // Add other props as needed
  [key: string]: any;
}

// Device Category Strategy
export class DeviceCategoryStrategy implements SubsectionRenderStrategy {
  constructor(
    private deviceCategoryMap: Map<string, { id: number; name: string }>,
    private deviceCategoryTables: Record<number, any>,
    private renderDeviceCategoryTable: (props: any) => React.ReactNode,
    private openCategoryAnalysisModal?: (subsection: DocumentSubsection, categoryId: number, categoryName: string) => void
  ) {}

  canHandle(subsection: DocumentSubsection): boolean {
    return !!subsection.slug && this.deviceCategoryMap.has(subsection.slug);
  }

  renderViewer(props: SubsectionRenderProps): React.ReactNode {
    const { subsection } = props;
    if (!subsection) return null;
    const deviceCategory = subsection.slug ? this.deviceCategoryMap.get(subsection.slug) : undefined;
    
    if (!deviceCategory) return null;

    return this.renderDeviceCategoryTable({
      categoryId: deviceCategory.id,
      categoryName: deviceCategory.name,
      subsection,
      onOpenAnalysisModal: this.openCategoryAnalysisModal
        ? () => this.openCategoryAnalysisModal!(subsection, deviceCategory.id, deviceCategory.name)
        : undefined,
    });
  }

  async renderPdf(props: SubsectionPdfProps): Promise<void> {
    const {
      subsection,
      content,
      tableCounter: currentTableCounter,
      figureCounter: currentFigureCounter,
      tables,
      figures,
      sectionNumber,
      subsectionIndex,
      displayedPage,
      deviceCategories,
      deviceCategoryTables,
      buildDeviceCategoryTable,
      buildDeviceCategorySummaryTable,
      deviceCategoryChartDataUrls,
      deviceCategorySankeyDataUrls,
    } = props;

    const categoryId = parseInt(subsection.slug!.replace('device_category_', ''), 10);
    const category = deviceCategories.find((cat: any) => cat.id === categoryId);
    const categoryName = category?.name || 'Lighting';
    const isCoolingRoomPdf =
      Boolean(categoryName) && categoryName.toLowerCase().includes('cooling room');
    const tableData = deviceCategoryTables[categoryId];

    if (!tableData || tableData.rows.length === 0) {
      content.push({
        text: `No device data available for ${categoryName}.`,
        style: 'infoText',
        margin: [0, 0, 0, 10]
      });
      return;
    }

    // Add analysis intro if available
    if (subsection.analysis_intro) {
      content.push({
        text: subsection.analysis_intro,
        style: 'bodyText',
        margin: [0, 0, 0, 12],
        alignment: 'left'
      });
    }

    let tableCounter = currentTableCounter;

    if (!isCoolingRoomPdf) {
      tableCounter++;
      const tableDescription = `${categoryName} Consumption`;
      tables.push({
        tableNumber: tableCounter,
        description: tableDescription,
        sectionNumber,
        subsectionNumber: subsectionIndex + 1,
        page: displayedPage
      });

      content.push({
        text: `Table ${tableCounter}: ${tableDescription}`,
        style: 'tableCaption',
        margin: [0, 6, 0, 6],
        fontSize: 12
      });

      const mainTable = buildDeviceCategoryTable(categoryId);
      if (mainTable) {
        content.push(mainTable);
      }
    }

    // Add summary table
    const summaryTable = buildDeviceCategorySummaryTable(categoryId);
    if (summaryTable) {
      tableCounter++;
      const summaryTableDescription = `Total ${categoryName} Consumption`;
      tables.push({
        tableNumber: tableCounter,
        description: summaryTableDescription,
        sectionNumber,
        subsectionNumber: subsectionIndex + 1,
        page: displayedPage
      });

      content.push({
        text: `Table ${tableCounter}: ${summaryTableDescription}`,
        style: 'tableCaption',
        margin: [0, 12, 0, 6],
        fontSize: 12
      });
      content.push(summaryTable);
    }

    // Add chart if available (pie chart for most categories, Sankey for electrical appliances)
    const isElectricalAppliances = categoryName && 
      categoryName.toLowerCase().includes('electrical appliances');
    
    const chartDataUrl = isElectricalAppliances 
      ? deviceCategorySankeyDataUrls.get(categoryId)
      : deviceCategoryChartDataUrls.get(categoryId);
    
    if (chartDataUrl && !isCoolingRoomPdf) {
      let figureCounter = currentFigureCounter;
      figureCounter++;
      const figureCaption = `${categoryName} Consumption`;
      const figureLabel = `Figure ${figureCounter}: ${figureCaption}`;
      
      figures.push({
        figureNumber: figureCounter,
        caption: figureCaption,
        sectionNumber,
        subsectionNumber: subsectionIndex + 1,
        page: displayedPage,
        type: 'chart'
      });
      
      content.push({
        image: chartDataUrl,
        width: 500,
        alignment: 'center',
        margin: [0, 12, 0, 6]
      });
      content.push({
        text: figureLabel,
        style: 'chartCaption',
        alignment: 'center',
        margin: [0, 0, 0, 12]
      });
    }

    // Add analysis outro if available
    if (subsection.analysis_outro) {
      content.push({
        text: subsection.analysis_outro,
        style: 'bodyText',
        margin: [0, 12, 0, 12],
        alignment: 'left'
      });
    }
  }
}

// HTML Content Strategy
export class HtmlContentStrategy implements SubsectionRenderStrategy {
  canHandle(subsection: DocumentSubsection): boolean {
    return !!subsection.content_html;
  }

  renderViewer(props: SubsectionRenderProps): React.ReactNode {
    const { subsection } = props;
    if (!subsection || !subsection.content_html) return null;
    return <div dangerouslySetInnerHTML={{ __html: subsection.content_html }} />;
  }

  async renderPdf(props: SubsectionPdfProps): Promise<void> {
    const { subsection, content, pushHtmlContent } = props;
    if (subsection.content_html) {
      pushHtmlContent(content, subsection.content_html);
    }
  }
}

// Image Subsection Strategy
export class ImageSubsectionStrategy implements SubsectionRenderStrategy {
  canHandle(subsection: DocumentSubsection): boolean {
    return subsection.subsection_type === 'images';
  }

  renderViewer(props: SubsectionRenderProps): React.ReactNode {
    // This will be handled by existing image rendering logic
    return null;
  }

  async renderPdf(props: SubsectionPdfProps): Promise<void> {
    // This will be handled by existing PDF image rendering logic
  }
}

// PDF Subsection Strategy
export class PdfSubsectionStrategy implements SubsectionRenderStrategy {
  canHandle(subsection: DocumentSubsection): boolean {
    return subsection.subsection_type === 'pdf';
  }

  renderViewer(props: SubsectionRenderProps): React.ReactNode {
    return (
      <div style={{ padding: '12px', border: '1px solid #e5e7eb', borderRadius: '6px' }}>
        PDF attachments are available in the web application.
      </div>
    );
  }

  async renderPdf(props: SubsectionPdfProps): Promise<void> {
    const { content } = props;
    content.push({
      text: 'PDF attachments are available in the web application.',
      style: 'infoText',
      margin: [0, 0, 0, 10]
    });
  }
}

// Category Recommendations Strategy
export class CategoryRecommendationsStrategy implements SubsectionRenderStrategy {
  constructor(
    private propertyId?: number,
    private deviceCategoryMap?: Map<string, { id: number; name: string }>
  ) {}

  canHandle(subsection: DocumentSubsection): boolean {
    return !!subsection.slug && subsection.slug.startsWith('category_recommendations_');
  }

  renderViewer(props: SubsectionRenderProps): React.ReactNode {
    const { subsection } = props;
    if (!subsection || !subsection.slug) return null;
    
    const categoryId = parseInt(subsection.slug.replace('category_recommendations_', ''), 10);
    const category = this.deviceCategoryMap?.get(`device_category_${categoryId}`);
    
    if (!category) return <div>Category not found</div>;
    
    // Use a component that fetches and displays recommendations
    return <CategoryRecommendationsViewer 
      categoryId={categoryId} 
      categoryName={category.name} 
      propertyId={this.propertyId} 
    />;
  }

  async renderPdf(props: SubsectionPdfProps): Promise<void> {
    const {
      subsection,
      content,
      tableCounter: currentTableCounter,
      tables,
      sectionNumber,
      subsectionIndex,
      displayedPage,
      propertyId,
    } = props;

    if (!subsection.slug || !propertyId) {
      content.push({
        text: 'Recommendations data not available.',
        style: 'infoText',
        margin: [0, 0, 0, 10]
      });
      return;
    }

    const categoryId = parseInt(subsection.slug.replace('category_recommendations_', ''), 10);
    
    // Fetch saved recommendations
    let recommendationsData: any = null;
    try {
      const response = await fetch(`${getApiUrl()}/properties/${propertyId}/categories/${categoryId}/recommendations/saved`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`,
          'Content-Type': 'application/json',
        },
      });
      if (response.ok) {
        const data = await response.json();
        recommendationsData = data.recommendations_data;
      }
    } catch (error) {
      console.error('Error fetching recommendations:', error);
    }

    if (!recommendationsData) {
      content.push({
        text: 'No recommendations available for this category.',
        style: 'infoText',
        margin: [0, 0, 0, 10]
      });
      return;
    }

    let tableCounter = currentTableCounter;

    // 1. Summary
    if (recommendationsData.summary_paragraph) {
      content.push({
        text: 'Summary',
        style: 'subsectionTitle',
        margin: [0, 0, 0, 8],
        fontSize: 14,
        bold: true
      });
      content.push({
        text: recommendationsData.summary_paragraph,
        style: 'bodyText',
        margin: [0, 0, 0, 12],
        alignment: 'left'
      });
    }

    // 2. Replacements
    if (recommendationsData.efficient_replacements && recommendationsData.efficient_replacements.length > 0) {
      content.push({
        text: 'Efficient Replacements',
        style: 'subsectionTitle',
        margin: [0, 12, 0, 8],
        fontSize: 14,
        bold: true
      });

      recommendationsData.efficient_replacements.forEach((replacement: any, idx: number) => {
        if (replacement.summary) {
          content.push({
            text: replacement.summary,
            style: 'bodyText',
            margin: [0, 0, 0, 8],
            alignment: 'left'
          });
        }

        // Add replacement table
        tableCounter++;
        tables.push({
          tableNumber: tableCounter,
          description: `${replacement.old_type} Replacement Analysis`,
          sectionNumber,
          subsectionNumber: subsectionIndex + 1,
          page: displayedPage
        });

        content.push({
          text: `Table ${tableCounter}: ${replacement.old_type} Replacement Analysis`,
          style: 'tableCaption',
          margin: [0, 8, 0, 6],
          fontSize: 12
        });

        const replacementTable = {
          table: {
            widths: ['*', '*', '*', '*'],
            body: [
              [
                { text: 'Value', style: 'tableHeader', bold: true },
                { text: 'Unit', style: 'tableHeader', bold: true },
                { text: replacement.old_type, style: 'tableHeader', bold: true },
                { text: replacement.new_type, style: 'tableHeader', bold: true }
              ],
              [
                { text: 'Consumption', rowSpan: 2 },
                { text: 'kWh/year' },
                { text: replacement.old_consumption_kwh?.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) || '0' },
                { text: replacement.new_consumption_kwh?.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) || '0' }
              ],
              [
                {},
                { text: 'NIS/year' },
                { text: replacement.old_cost_nis?.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || '0' },
                { text: replacement.new_cost_nis?.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || '0' }
              ],
              [
                { text: 'Saving', rowSpan: 2 },
                { text: 'kWh/year' },
                { text: replacement.savings_kwh?.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) || '0' },
                { text: '' }
              ],
              [
                {},
                { text: 'NIS/year' },
                { text: replacement.savings_nis?.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || '0' },
                { text: '' }
              ]
            ]
          },
          layout: 'lightHorizontalLines',
          margin: [0, 0, 0, 12]
        };

        // Add investment row if available
        const investments = recommendationsData.replacement_investments || {};
        const investment = investments[idx];
        if (investment && investment > 0) {
          const annualSavings = replacement.savings_nis || 0;
          const spbp = investment / annualSavings;
          const ror = (annualSavings / investment) * 100;
          const discountRate = 0.05;
          const projectLifetime = 10;
          const presentWorthFactor = (1 - Math.pow(1 + discountRate, -projectLifetime)) / discountRate;
          const pw = (annualSavings * presentWorthFactor) - investment;

          replacementTable.table.body.push(
            [
              { text: 'Investment', colSpan: 2 } as any,
              {},
              { text: investment.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) },
              { text: '' }
            ],
            [
              { text: 'SPBP', colSpan: 2 } as any,
              {},
              { text: spbp.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' Year' },
              { text: '' }
            ],
            [
              { text: 'PW', colSpan: 2 } as any,
              {},
              { text: pw.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' NIS' },
              { text: '' }
            ],
            [
              { text: 'RoR', colSpan: 2 } as any,
              {},
              { text: ror.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%' },
              { text: '' }
            ]
          );
        }

        content.push(replacementTable);
      });
    }

    // 3. Reductions (Delamping)
    if (recommendationsData.unnecessary_devices && recommendationsData.unnecessary_devices.length > 0) {
      content.push({
        text: 'Device Reductions',
        style: 'subsectionTitle',
        margin: [0, 12, 0, 8],
        fontSize: 14,
        bold: true
      });

      recommendationsData.unnecessary_devices.forEach((item: any, itemIdx: number) => {
        if (item.summary) {
          content.push({
            text: item.summary,
            style: 'bodyText',
            margin: [0, 0, 0, 8],
            alignment: 'left'
          });
        }

        if (item.delamping_data && item.delamping_data.length > 0) {
          tableCounter++;
          tables.push({
            tableNumber: tableCounter,
            description: 'List of rooms to be delamped with delamping percentage',
            sectionNumber,
            subsectionNumber: subsectionIndex + 1,
            page: displayedPage
          });

          content.push({
            text: `Table ${tableCounter}: List of rooms to be delamped with delamping percentage`,
            style: 'tableCaption',
            margin: [0, 8, 0, 6],
            fontSize: 12
          });

          const totalConsumption = item.delamping_data.reduce((sum: number, r: any) => sum + (r.consumption_kwh_year || 0), 0);
          const totalSaving = item.delamping_data.reduce((sum: number, r: any) => sum + (r.delamping_saving_kwh || 0), 0);

          const delampingTableBody: any[] = [
            [
              { text: 'Room Name', style: 'tableHeader', bold: true },
              { text: 'Lux', style: 'tableHeader', bold: true, alignment: 'center' },
              { text: 'Target Lux', style: 'tableHeader', bold: true, alignment: 'center' },
              { text: 'LED', style: 'tableHeader', bold: true, alignment: 'center' },
              { text: 'Fluorescent', style: 'tableHeader', bold: true, alignment: 'center' },
              { text: 'LED Watt', style: 'tableHeader', bold: true, alignment: 'center' },
              { text: 'Fluorescent Watt', style: 'tableHeader', bold: true, alignment: 'center' },
              { text: 'Operation Time (h/year)', style: 'tableHeader', bold: true, alignment: 'center' },
              { text: 'Consumption (KWh/Year)', style: 'tableHeader', bold: true, alignment: 'center' },
              { text: 'Delamping Fix%', style: 'tableHeader', bold: true, alignment: 'center' },
              { text: 'Delamping Saving', style: 'tableHeader', bold: true, alignment: 'center' }
            ]
          ];

          item.delamping_data.forEach((room: any) => {
            delampingTableBody.push([
              { text: room.room_name || '-' },
              { text: room.lux !== null && room.lux !== undefined ? room.lux.toString() : '-', alignment: 'center' },
              { text: room.target_lux !== null && room.target_lux !== undefined ? room.target_lux.toString() : '-', alignment: 'center' },
              { text: room.led_count?.toString() || '0', alignment: 'center' },
              { text: room.fluorescent_count?.toString() || '0', alignment: 'center' },
              { text: room.led_watt?.toString() || '-', alignment: 'center' },
              { text: room.fluorescent_watt?.toString() || '-', alignment: 'center' },
              { text: room.operation_time?.toString() || '-', alignment: 'center' },
              { text: room.consumption_kwh_year?.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || '0', alignment: 'center' },
              { text: room.delamping_fix_percent ? `${room.delamping_fix_percent}%` : '-', alignment: 'center' },
              { text: room.delamping_saving_kwh?.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || '0', alignment: 'center' }
            ]);
          });

          // Add total row
          delampingTableBody.push([
            { text: 'Total', colSpan: 8, bold: true } as any,
            {},
            {},
            {},
            {},
            {},
            {},
            {},
            { text: totalConsumption.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), alignment: 'center', bold: true },
            { text: '', alignment: 'center' },
            { text: totalSaving.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), alignment: 'center', bold: true }
          ]);

          content.push({
            table: {
              widths: ['*', 40, 50, 40, 50, 50, 60, 60, 70, 50, 60],
              body: delampingTableBody
            },
            layout: 'lightHorizontalLines',
            margin: [0, 0, 0, 12],
            fontSize: 9
          });
        }
      });
    }

    // 4. Fixes
    if (recommendationsData.necessary_fixes && recommendationsData.necessary_fixes.length > 0) {
      content.push({
        text: 'Necessary Fixes',
        style: 'subsectionTitle',
        margin: [0, 12, 0, 8],
        fontSize: 14,
        bold: true
      });

      recommendationsData.necessary_fixes.forEach((fixGroup: any, groupIdx: number) => {
        if (fixGroup.summary) {
          content.push({
            text: fixGroup.summary,
            style: 'bodyText',
            margin: [0, 0, 0, 8],
            alignment: 'left'
          });
        }

        if (fixGroup.fixes_data && fixGroup.fixes_data.length > 0) {
          tableCounter++;
          tables.push({
            tableNumber: tableCounter,
            description: 'Necessary fixes grouped by description',
            sectionNumber,
            subsectionNumber: subsectionIndex + 1,
            page: displayedPage
          });

          content.push({
            text: `Table ${tableCounter}: Necessary fixes grouped by description`,
            style: 'tableCaption',
            margin: [0, 8, 0, 6],
            fontSize: 12
          });

          const fixesTableBody: any[] = [
            [
              { text: 'Description', style: 'tableHeader', bold: true },
              { text: 'Device Name', style: 'tableHeader', bold: true },
              { text: 'Issue', style: 'tableHeader', bold: true, alignment: 'center' },
              { text: 'Quantity', style: 'tableHeader', bold: true, alignment: 'center' },
              { text: 'Power (W)', style: 'tableHeader', bold: true, alignment: 'center' },
              { text: 'Notes', style: 'tableHeader', bold: true }
            ]
          ];

          fixGroup.fixes_data.forEach((fix: any) => {
            fixesTableBody.push([
              { text: fix.description || '-' },
              { text: fix.device_name || '-' },
              { text: fix.issue || '-', alignment: 'center' },
              { text: fix.quantity?.toString() || '-', alignment: 'center' },
              { text: fix.power?.toString() || '-', alignment: 'center' },
              { text: fix.notes || '-' }
            ]);
          });

          content.push({
            table: {
              widths: ['*', '*', '*', 60, 60, '*'],
              body: fixesTableBody
            },
            layout: 'lightHorizontalLines',
            margin: [0, 0, 0, 12],
            fontSize: 10
          });
        }
      });
    }
  }
}

// Category Recommendations Viewer Component
interface CategoryRecommendationsViewerProps {
  categoryId: number;
  categoryName: string;
  propertyId?: number;
}

const CategoryRecommendationsViewer: React.FC<CategoryRecommendationsViewerProps> = ({ 
  categoryId, 
  categoryName, 
  propertyId 
}) => {
  const [recommendationsData, setRecommendationsData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!propertyId) {
      setLoading(false);
      return;
    }

    const fetchRecommendations = async () => {
      try {
        const response = await fetch(`${getApiUrl()}/properties/${propertyId}/categories/${categoryId}/recommendations/saved`, {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('auth_token')}`,
            'Content-Type': 'application/json',
          },
        });
        
        if (response.ok) {
          const data = await response.json();
          setRecommendationsData(data.recommendations_data);
        } else {
          setError('No recommendations available');
        }
      } catch (err) {
        console.error('Error fetching recommendations:', err);
        setError('Failed to load recommendations');
      } finally {
        setLoading(false);
      }
    };

    fetchRecommendations();
  }, [propertyId, categoryId]);

  if (loading) {
    return (
      <div style={{ padding: '12px', border: '1px solid #e5e7eb', borderRadius: '6px' }}>
        <p><strong>{categoryName} Recommendations</strong></p>
        <p style={{ color: '#666', fontSize: '14px', marginTop: '8px' }}>Loading recommendations...</p>
      </div>
    );
  }

  if (error || !recommendationsData) {
    return (
      <div style={{ padding: '12px', border: '1px solid #e5e7eb', borderRadius: '6px' }}>
        <p><strong>{categoryName} Recommendations</strong></p>
        <p style={{ color: '#666', fontSize: '14px', marginTop: '8px' }}>
          {error || 'No recommendations available. Use the "Generate Recommendations" button in the property view to create recommendations.'}
        </p>
      </div>
    );
  }

  return (
    <div style={{ padding: '20px', fontSize: '14px', lineHeight: '1.6' }}>
      <h3 style={{ marginBottom: '16px', fontSize: '16px', fontWeight: 'bold' }}>
        {categoryName} Recommendations
      </h3>

      {/* Summary */}
      {recommendationsData.summary_paragraph && (
        <div style={{ marginBottom: '20px' }}>
          <h4 style={{ marginBottom: '8px', fontSize: '15px', fontWeight: 'bold' }}>Summary</h4>
          <p style={{ textAlign: 'left', margin: 0 }}>{recommendationsData.summary_paragraph}</p>
        </div>
      )}

      {/* Efficient Replacements */}
      {recommendationsData.efficient_replacements && recommendationsData.efficient_replacements.length > 0 && (
        <div style={{ marginBottom: '20px' }}>
          <h4 style={{ marginBottom: '12px', fontSize: '15px', fontWeight: 'bold' }}>Efficient Replacements</h4>
          {recommendationsData.efficient_replacements.map((replacement: any, idx: number) => (
            <div key={idx} style={{ marginBottom: '16px' }}>
              {replacement.summary && (
                <p style={{ marginBottom: '12px', textAlign: 'left' }}>{replacement.summary}</p>
              )}
              
              <div style={{ overflowX: 'auto', marginBottom: '12px' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid #000', minWidth: '500px' }}>
                  <thead>
                    <tr>
                      <th style={{ backgroundColor: '#228B22', color: '#fff', padding: '8px', border: '1px solid #000', textAlign: 'left' }}>Value</th>
                      <th style={{ backgroundColor: '#228B22', color: '#fff', padding: '8px', border: '1px solid #000', textAlign: 'center' }}>Unit</th>
                      <th style={{ backgroundColor: '#228B22', color: '#fff', padding: '8px', border: '1px solid #000', textAlign: 'center' }}>{replacement.old_type}</th>
                      <th style={{ backgroundColor: '#228B22', color: '#fff', padding: '8px', border: '1px solid #000', textAlign: 'center' }}>{replacement.new_type}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td rowSpan={2} style={{ padding: '8px', border: '1px solid #000', verticalAlign: 'middle' }}>Consumption</td>
                      <td style={{ padding: '8px', border: '1px solid #000', textAlign: 'center' }}>kWh/year</td>
                      <td style={{ padding: '8px', border: '1px solid #000', textAlign: 'right' }}>
                        {replacement.old_consumption_kwh?.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) || '0'}
                      </td>
                      <td style={{ padding: '8px', border: '1px solid #000', textAlign: 'right' }}>
                        {replacement.new_consumption_kwh?.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) || '0'}
                      </td>
                    </tr>
                    <tr>
                      <td style={{ padding: '8px', border: '1px solid #000', textAlign: 'center' }}>NIS/year</td>
                      <td style={{ padding: '8px', border: '1px solid #000', textAlign: 'right' }}>
                        {replacement.old_cost_nis?.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || '0'}
                      </td>
                      <td style={{ padding: '8px', border: '1px solid #000', textAlign: 'right' }}>
                        {replacement.new_cost_nis?.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || '0'}
                      </td>
                    </tr>
                    <tr>
                      <td rowSpan={2} style={{ padding: '8px', border: '1px solid #000', verticalAlign: 'middle' }}>Saving</td>
                      <td style={{ padding: '8px', border: '1px solid #000', textAlign: 'center' }}>kWh/year</td>
                      <td style={{ padding: '8px', border: '1px solid #000', textAlign: 'right' }}>
                        {replacement.savings_kwh?.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) || '0'}
                      </td>
                      <td style={{ padding: '8px', border: '1px solid #000' }}></td>
                    </tr>
                    <tr>
                      <td style={{ padding: '8px', border: '1px solid #000', textAlign: 'center' }}>NIS/year</td>
                      <td style={{ padding: '8px', border: '1px solid #000', textAlign: 'right' }}>
                        {replacement.savings_nis?.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || '0'}
                      </td>
                      <td style={{ padding: '8px', border: '1px solid #000' }}></td>
                    </tr>
                    {(() => {
                      const investments = recommendationsData.replacement_investments || {};
                      const investment = investments[idx];
                      if (investment && investment > 0) {
                        const annualSavings = replacement.savings_nis || 0;
                        const spbp = investment / annualSavings;
                        const ror = (annualSavings / investment) * 100;
                        const discountRate = 0.05;
                        const projectLifetime = 10;
                        const presentWorthFactor = (1 - Math.pow(1 + discountRate, -projectLifetime)) / discountRate;
                        const pw = (annualSavings * presentWorthFactor) - investment;
                        
                        return (
                          <>
                            <tr>
                              <td colSpan={2} style={{ padding: '8px', border: '1px solid #000' }}>Investment</td>
                              <td style={{ padding: '8px', border: '1px solid #000', textAlign: 'right' }}>
                                {investment.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </td>
                              <td style={{ padding: '8px', border: '1px solid #000' }}></td>
                            </tr>
                            <tr>
                              <td colSpan={2} style={{ padding: '8px', border: '1px solid #000' }}>SPBP</td>
                              <td style={{ padding: '8px', border: '1px solid #000', textAlign: 'right' }}>
                                {spbp.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} Year
                              </td>
                              <td style={{ padding: '8px', border: '1px solid #000' }}></td>
                            </tr>
                            <tr>
                              <td colSpan={2} style={{ padding: '8px', border: '1px solid #000' }}>PW</td>
                              <td style={{ padding: '8px', border: '1px solid #000', textAlign: 'right' }}>
                                {pw.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} NIS
                              </td>
                              <td style={{ padding: '8px', border: '1px solid #000' }}></td>
                            </tr>
                            <tr>
                              <td colSpan={2} style={{ padding: '8px', border: '1px solid #000' }}>RoR</td>
                              <td style={{ padding: '8px', border: '1px solid #000', textAlign: 'right' }}>
                                {ror.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%
                              </td>
                              <td style={{ padding: '8px', border: '1px solid #000' }}></td>
                            </tr>
                          </>
                        );
                      }
                      return null;
                    })()}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Device Reductions */}
      {recommendationsData.unnecessary_devices && recommendationsData.unnecessary_devices.length > 0 && (
        <div style={{ marginBottom: '20px' }}>
          <h4 style={{ marginBottom: '12px', fontSize: '15px', fontWeight: 'bold' }}>Device Reductions</h4>
          {recommendationsData.unnecessary_devices.map((item: any, itemIdx: number) => (
            <div key={itemIdx} style={{ marginBottom: '16px' }}>
              {item.summary && (
                <p style={{ marginBottom: '12px', textAlign: 'left' }}>{item.summary}</p>
              )}
              
              {item.delamping_data && item.delamping_data.length > 0 && (
                <div style={{ overflowX: 'auto', marginBottom: '12px' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid #000', fontSize: '11px', minWidth: '800px' }}>
                    <thead>
                      <tr>
                        <th style={{ backgroundColor: '#228B22', color: '#fff', padding: '6px', border: '1px solid #000', textAlign: 'left' }}>Room Name</th>
                        <th style={{ backgroundColor: '#228B22', color: '#fff', padding: '6px', border: '1px solid #000', textAlign: 'center' }}>Lux</th>
                        <th style={{ backgroundColor: '#228B22', color: '#fff', padding: '6px', border: '1px solid #000', textAlign: 'center' }}>Target Lux</th>
                        <th style={{ backgroundColor: '#228B22', color: '#fff', padding: '6px', border: '1px solid #000', textAlign: 'center' }}>LED</th>
                        <th style={{ backgroundColor: '#228B22', color: '#fff', padding: '6px', border: '1px solid #000', textAlign: 'center' }}>Fluorescent</th>
                        <th style={{ backgroundColor: '#228B22', color: '#fff', padding: '6px', border: '1px solid #000', textAlign: 'center' }}>LED Watt</th>
                        <th style={{ backgroundColor: '#228B22', color: '#fff', padding: '6px', border: '1px solid #000', textAlign: 'center' }}>Fluorescent Watt</th>
                        <th style={{ backgroundColor: '#228B22', color: '#fff', padding: '6px', border: '1px solid #000', textAlign: 'center' }}>Operation Time (h/year)</th>
                        <th style={{ backgroundColor: '#228B22', color: '#fff', padding: '6px', border: '1px solid #000', textAlign: 'center' }}>Consumption (KWh/Year)</th>
                        <th style={{ backgroundColor: '#228B22', color: '#fff', padding: '6px', border: '1px solid #000', textAlign: 'center' }}>Delamping Fix%</th>
                        <th style={{ backgroundColor: '#228B22', color: '#fff', padding: '6px', border: '1px solid #000', textAlign: 'center' }}>Delamping Saving</th>
                      </tr>
                    </thead>
                    <tbody>
                      {item.delamping_data.map((room: any, roomIdx: number) => (
                        <tr key={roomIdx}>
                          <td style={{ padding: '6px', border: '1px solid #000' }}>{room.room_name || '-'}</td>
                          <td style={{ padding: '6px', border: '1px solid #000', textAlign: 'center' }}>
                            {room.lux !== null && room.lux !== undefined ? room.lux.toString() : '-'}
                          </td>
                          <td style={{ padding: '6px', border: '1px solid #000', textAlign: 'center' }}>
                            {room.target_lux !== null && room.target_lux !== undefined ? room.target_lux.toString() : '-'}
                          </td>
                          <td style={{ padding: '6px', border: '1px solid #000', textAlign: 'center' }}>{room.led_count?.toString() || '0'}</td>
                          <td style={{ padding: '6px', border: '1px solid #000', textAlign: 'center' }}>{room.fluorescent_count?.toString() || '0'}</td>
                          <td style={{ padding: '6px', border: '1px solid #000', textAlign: 'center' }}>{room.led_watt?.toString() || '-'}</td>
                          <td style={{ padding: '6px', border: '1px solid #000', textAlign: 'center' }}>{room.fluorescent_watt?.toString() || '-'}</td>
                          <td style={{ padding: '6px', border: '1px solid #000', textAlign: 'center' }}>{room.operation_time?.toString() || '-'}</td>
                          <td style={{ padding: '6px', border: '1px solid #000', textAlign: 'center' }}>
                            {room.consumption_kwh_year?.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || '0'}
                          </td>
                          <td style={{ padding: '6px', border: '1px solid #000', textAlign: 'center' }}>
                            {room.delamping_fix_percent ? `${room.delamping_fix_percent}%` : '-'}
                          </td>
                          <td style={{ padding: '6px', border: '1px solid #000', textAlign: 'center' }}>
                            {room.delamping_saving_kwh?.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || '0'}
                          </td>
                        </tr>
                      ))}
                      {(() => {
                        const totalConsumption = item.delamping_data.reduce((sum: number, r: any) => sum + (r.consumption_kwh_year || 0), 0);
                        const totalSaving = item.delamping_data.reduce((sum: number, r: any) => sum + (r.delamping_saving_kwh || 0), 0);
                        return (
                          <tr>
                            <td colSpan={8} style={{ padding: '6px', border: '1px solid #000', fontWeight: 'bold' }}>Total</td>
                            <td style={{ padding: '6px', border: '1px solid #000', textAlign: 'center', fontWeight: 'bold' }}>
                              {totalConsumption.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </td>
                            <td style={{ padding: '6px', border: '1px solid #000', textAlign: 'center' }}></td>
                            <td style={{ padding: '6px', border: '1px solid #000', textAlign: 'center', fontWeight: 'bold' }}>
                              {totalSaving.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </td>
                          </tr>
                        );
                      })()}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Necessary Fixes */}
      {recommendationsData.necessary_fixes && recommendationsData.necessary_fixes.length > 0 && (
        <div style={{ marginBottom: '20px' }}>
          <h4 style={{ marginBottom: '12px', fontSize: '15px', fontWeight: 'bold' }}>Necessary Fixes</h4>
          {recommendationsData.necessary_fixes.map((fixGroup: any, groupIdx: number) => (
            <div key={groupIdx} style={{ marginBottom: '16px' }}>
              {fixGroup.summary && (
                <p style={{ marginBottom: '12px', textAlign: 'left' }}>{fixGroup.summary}</p>
              )}
              
              {fixGroup.fixes_data && fixGroup.fixes_data.length > 0 && (
                <div style={{ overflowX: 'auto', marginBottom: '12px' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid #000', minWidth: '600px' }}>
                    <thead>
                      <tr>
                        <th style={{ backgroundColor: '#228B22', color: '#fff', padding: '8px', border: '1px solid #000', textAlign: 'left' }}>Description</th>
                        <th style={{ backgroundColor: '#228B22', color: '#fff', padding: '8px', border: '1px solid #000', textAlign: 'left' }}>Device Name</th>
                        <th style={{ backgroundColor: '#228B22', color: '#fff', padding: '8px', border: '1px solid #000', textAlign: 'center' }}>Issue</th>
                        <th style={{ backgroundColor: '#228B22', color: '#fff', padding: '8px', border: '1px solid #000', textAlign: 'center' }}>Quantity</th>
                        <th style={{ backgroundColor: '#228B22', color: '#fff', padding: '8px', border: '1px solid #000', textAlign: 'center' }}>Power (W)</th>
                        <th style={{ backgroundColor: '#228B22', color: '#fff', padding: '8px', border: '1px solid #000', textAlign: 'left' }}>Notes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {fixGroup.fixes_data.map((fix: any, fixIdx: number) => (
                        <tr key={fixIdx}>
                          <td style={{ padding: '8px', border: '1px solid #000' }}>{fix.description || '-'}</td>
                          <td style={{ padding: '8px', border: '1px solid #000' }}>{fix.device_name || '-'}</td>
                          <td style={{ padding: '8px', border: '1px solid #000', textAlign: 'center' }}>{fix.issue || '-'}</td>
                          <td style={{ padding: '8px', border: '1px solid #000', textAlign: 'center' }}>{fix.quantity?.toString() || '-'}</td>
                          <td style={{ padding: '8px', border: '1px solid #000', textAlign: 'center' }}>{fix.power?.toString() || '-'}</td>
                          <td style={{ padding: '8px', border: '1px solid #000' }}>{fix.notes || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// Strategy Manager - Factory pattern to get the right strategy
export class SubsectionStrategyManager {
  private strategies: SubsectionRenderStrategy[] = [];

  constructor(strategies: SubsectionRenderStrategy[]) {
    // Order matters - more specific strategies should come first
    this.strategies = strategies;
  }

  getStrategy(subsection: DocumentSubsection): SubsectionRenderStrategy | null {
    // Find the first strategy that can handle this subsection
    return this.strategies.find(strategy => strategy.canHandle(subsection)) || null;
  }

  renderViewer(subsection: DocumentSubsection, props: SubsectionRenderProps): React.ReactNode {
    const strategy = this.getStrategy(subsection);
    if (strategy) {
      const result = strategy.renderViewer({ ...props, subsection });
      return result;
    }
    return <div>No content available</div>;
  }

  async renderPdf(subsection: DocumentSubsection, props: SubsectionPdfProps): Promise<void> {
    const strategy = this.getStrategy(subsection);
    if (strategy && strategy.renderPdf) {
      await strategy.renderPdf({ ...props, subsection });
    }
  }

  // Helper to create a manager with default strategies
  static createDefault(
    deviceCategoryMap: Map<string, { id: number; name: string }>,
    deviceCategoryTables: Record<number, any>,
    renderDeviceCategoryTable: (props: any) => React.ReactNode,
    openCategoryAnalysisModal?: (subsection: DocumentSubsection, categoryId: number, categoryName: string) => void,
    propertyId?: number
  ): SubsectionStrategyManager {
    const strategies: SubsectionRenderStrategy[] = [
      // Device categories should be checked before HTML content
      new DeviceCategoryStrategy(
        deviceCategoryMap,
        deviceCategoryTables,
        renderDeviceCategoryTable,
        openCategoryAnalysisModal
      ),
      new CategoryRecommendationsStrategy(propertyId, deviceCategoryMap),
      new HtmlContentStrategy(),
      new PdfSubsectionStrategy(),
      new ImageSubsectionStrategy(),
    ];
    return new SubsectionStrategyManager(strategies);
  }
}

