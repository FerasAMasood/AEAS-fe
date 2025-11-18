# Integration Guide

## Step-by-Step Integration

### 1. Import the refactored function

In `src/Pages/Forms/DocumentStructure.tsx`, add this import at the top:

```typescript
import { handlePrintPDF as handlePrintPDFRefactored } from '../../pdf/handlePrintPDF';
```

### 2. Replace the existing handlePrintPDF function

Find the existing `handlePrintPDF` function (starts around line 1373) and replace it with:

```typescript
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

### 3. Remove old code (optional)

After verifying the new implementation works, you can remove:
- The old `handlePrintPDF` implementation (lines ~1373-2706)
- Any helper functions that are now only used by the old implementation

**Note**: Keep the helper functions (`formatCurrency`, `formatEnergy`, `formatNumber`, `getBillsPeriodText`, `build*Table` functions) as they are still needed and passed to the refactored function.

## Verification Checklist

- [ ] PDF generates successfully
- [ ] Cover page appears correctly
- [ ] TOC has correct page numbers
- [ ] All subsections render correctly
- [ ] Tables are numbered and tracked
- [ ] Figures (charts/images) are numbered and tracked
- [ ] Table of Figures appears correctly
- [ ] Table of Tables appears correctly
- [ ] Page numbering is correct
- [ ] All styles match the original

## Troubleshooting

### If PDF generation fails:

1. Check browser console for errors
2. Verify all helper functions are passed correctly
3. Ensure all refs are properly initialized
4. Check that all required data (report, sections, etc.) is available

### If tables/figures are missing:

1. Verify table tracking decorator is applied
2. Check that renderers are adding content correctly
3. Ensure context is properly initialized

### If page numbers are wrong:

1. Check `calculateSubsectionPage` function
2. Verify TOC calculation logic
3. Ensure page breaks are added correctly

## Architecture Benefits

The refactored code provides:

1. **Modularity**: Each subsection type has its own renderer
2. **Testability**: Components can be tested independently
3. **Maintainability**: Changes to one type don't affect others
4. **Extensibility**: Easy to add new subsection types
5. **Clean Code**: No more 1300+ line function!

## Next Steps

After integration:

1. Test thoroughly with various document configurations
2. Consider adding unit tests for renderers
3. Document any custom subsection types
4. Consider extracting more helpers if needed

