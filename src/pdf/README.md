# PDF Generation Architecture

This directory contains the refactored PDF generation system using Factory, Strategy, and Decorator patterns.

## Architecture Overview

### Folder Structure

```
src/pdf/
├── types/
│   └── index.ts                    # Core interfaces and types
├── context/
│   └── ReportContextBuilder.ts     # Builds complete report context
├── renderers/
│   ├── BaseRenderer.ts            # Base renderer class
│   ├── SummaryRenderer.ts         # Renders summary subsections
│   ├── IntroductionRenderer.ts    # Renders introduction subsections
│   ├── AbbreviationsRenderer.ts   # Renders abbreviations table
│   ├── TariffsRenderer.ts         # Renders tariffs table
│   ├── BillsRenderer.ts           # Renders bills table and chart
│   ├── ElectricityBalanceRenderer.ts # Renders electricity balance
│   ├── DeviceCategoryRenderer.ts  # Renders device category data
│   ├── ImagesRenderer.ts          # Renders image subsections
│   ├── CategoryRecommendationsRenderer.ts # Renders recommendations
│   ├── GenericTextRenderer.ts    # Renders generic text content
│   ├── PdfRenderer.ts            # Handles PDF attachments
│   └── index.ts                  # Exports all renderers
├── factory/
│   └── SubsectionFactory.ts       # Creates appropriate renderer for subsection
├── decorators/
│   ├── BaseDecorator.ts          # Base decorator class
│   ├── WithFigureTracking.ts     # Tracks figures (optional, renderers handle directly)
│   ├── WithTableTracking.ts      # Tracks tables automatically
│   ├── WithAnalysisText.ts       # Adds intro/outro analysis text
│   ├── WithHtmlWrapper.ts        # HTML wrapper (for future use)
│   ├── decorate.ts               # Decorator helper functions
│   └── index.ts                  # Exports all decorators
├── generator/
│   ├── PdfBuilder.ts             # Main PDF content builder
│   ├── PdfDefinitionBuilder.ts   # Builds final pdfMake definition
│   └── index.ts                  # Exports builders
├── prepareReportContext.ts       # Prepares complete context
├── handlePrintPDF.ts             # Refactored main function
└── README.md                     # This file
```

## Usage

### In DocumentStructure.tsx

Replace the existing `handlePrintPDF` function with:

```typescript
import { handlePrintPDF as handlePrintPDFRefactored } from '../../pdf/handlePrintPDF';

const handlePrintPDF = async () => {
  await handlePrintPDFRefactored(
    reportId,
    report,
    doc,
    sections,
    summary,
    introduction,
    abbreviations,
    tariffs,
    bills,
    billsAnalysis,
    electricityBalance,
    electricityBalanceAnalysis,
    deviceCategories,
    deviceCategoryTables,
    {
      billsChartRef,
      electricityBalanceChartRef,
      electricityBalanceSankeyRef,
      deviceCategoryChartRefs,
      deviceCategorySankeyRefs,
      viewerRef
    },
    {
      loadImageAsDataUrl,
      formatCurrency,
      formatEnergy,
      formatNumber,
      getBillsPeriodText,
      buildAbbreviationsTable,
      buildTariffsTable,
      buildBillsTable,
      buildElectricityBalanceTable,
      buildDeviceCategoryTable,
      buildDeviceCategorySummaryTable,
      subsectionStrategyManager
    },
    api,
    showNotification
  );
};
```

## Key Components

### 1. SubsectionRenderer Interface

All renderers implement this interface:

```typescript
interface SubsectionRenderer {
  render(ctx: ReportContext, content: Content[]): Promise<void> | void;
}
```

### 2. SubsectionFactory

Creates the appropriate renderer based on subsection type/slug:

```typescript
const renderer = SubsectionFactory.create(subsection);
```

### 3. Decorators

Apply cross-cutting concerns:

```typescript
const decoratedRenderer = decorate(baseRenderer, {
  trackTables: true,
  addAnalysis: true
});
```

### 4. ReportContext

Contains all data and helpers needed for rendering:

- Report data (report, doc, sections, etc.)
- Pre-captured chart data URLs
- Image cache
- Tracking arrays (figures, tables)
- Helper functions (formatCurrency, buildTables, etc.)

### 5. PdfBuilder

Orchestrates the entire PDF generation:

- Builds cover page
- Builds TOC
- Iterates sections/subsections
- Delegates rendering to renderers
- Builds Table of Figures
- Builds Table of Tables

## Benefits

1. **Modularity**: Each renderer handles one subsection type
2. **Testability**: Each component can be tested independently
3. **Maintainability**: Changes to one subsection type don't affect others
4. **Extensibility**: Easy to add new subsection types
5. **Separation of Concerns**: Rendering logic separated from tracking/decorating logic

## Adding New Subsection Types

1. Create a new renderer in `renderers/` extending `BaseRenderer`
2. Add it to `SubsectionFactory.create()`
3. Update `getDefaultDecoratorOptions()` if needed
4. Done!

## Notes

- Figure tracking is handled directly by renderers (BillsRenderer, ElectricityBalanceRenderer, etc.)
- Table tracking is handled by `WithTableTracking` decorator
- Analysis text is handled by `WithAnalysisText` decorator
- All existing functionality is preserved

