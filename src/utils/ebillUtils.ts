// Utility functions for ebill formatting

/**
 * Format a date string (YYYY-MM) to a readable format
 * @param dateString - Date in format "YYYY-MM"
 * @returns Formatted string like "January 2024"
 */
export const formatEbillDate = (dateString: string): string => {
  try {
    const [year, month] = dateString.split('-');
    const date = new Date(parseInt(year), parseInt(month) - 1);
    return date.toLocaleDateString('en-US', { year: 'numeric', month: 'long' });
  } catch (error) {
    return dateString;
  }
};

/**
 * Format a date string (YYYY-MM) to short format
 * @param dateString - Date in format "YYYY-MM"
 * @returns Formatted string like "Jan 2024"
 */
export const formatEbillDateShort = (dateString: string): string => {
  try {
    const [year, month] = dateString.split('-');
    const date = new Date(parseInt(year), parseInt(month) - 1);
    return date.toLocaleDateString('en-US', { year: 'numeric', month: 'short' });
  } catch (error) {
    return dateString;
  }
};

/**
 * Format a number as currency
 * @param value - Number to format
 * @returns Formatted string like "1,500.50"
 */
export const formatCurrency = (value: number): string => {
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
};

/**
 * Validate date format (YYYY-MM)
 * @param dateString - Date string to validate
 * @returns true if valid, false otherwise
 */
export const validateDateFormat = (dateString: string): boolean => {
  const regex = /^\d{4}-\d{2}$/;
  if (!regex.test(dateString)) return false;
  
  const [year, month] = dateString.split('-').map(Number);
  if (month < 1 || month > 12) return false;
  if (year < 2000 || year > 2100) return false; // Reasonable range
  
  return true;
};

/**
 * Get current month in YYYY-MM format
 */
export const getCurrentMonth = (): string => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
};

