/**
 * Centralized pdfmake font configuration
 *
 * Uses pdfmake's bundled Roboto fonts from vfs_fonts and registers them
 * under the "Roboto" family.
 */

import pdfMake from 'pdfmake/build/pdfmake';
import pdfFonts from 'pdfmake/build/vfs_fonts';

// Attach the virtual file system (VFS) that contains Roboto fonts
// Handle different possible structures of the vfs_fonts module
const fontSource: any = pdfFonts;
const vfs = fontSource?.pdfMake?.vfs || fontSource?.vfs || fontSource?.default?.pdfMake?.vfs || fontSource?.default?.vfs || {};

(pdfMake as any).vfs = {
  ...((pdfMake as any).vfs || {}),
  ...vfs,
};

// Check what font files are actually available in the VFS
const availableFonts = Object.keys(vfs);
const robotoFonts = availableFonts.filter(key => key.includes('Roboto'));
console.log('Available Roboto fonts in VFS:', robotoFonts);

// pdfmake's vfs_fonts typically uses paths like 'Roboto-Regular.ttf' (without '../fonts/' prefix)
// Try to find the correct font keys in the VFS
const findFontKey = (pattern: string): string | null => {
  // Try exact match first
  if (vfs[pattern]) return pattern;
  // Try with '../fonts/' prefix
  if (vfs[`../fonts/${pattern}`]) return `../fonts/${pattern}`;
  // Try case-insensitive search
  const found = availableFonts.find(key => 
    key.toLowerCase().includes(pattern.toLowerCase().replace('.ttf', ''))
  );
  return found || null;
};

const robotoNormal = findFontKey('Roboto-Regular.ttf') || 'Roboto-Regular.ttf';
const robotoBold = findFontKey('Roboto-Medium.ttf') || 'Roboto-Medium.ttf';
const robotoItalic = findFontKey('Roboto-Italic.ttf') || 'Roboto-Italic.ttf';
const robotoBoldItalic = findFontKey('Roboto-MediumItalic.ttf') || 'Roboto-MediumItalic.ttf';

// Only configure Roboto if at least one font is available in VFS
const robotoFontsAvailable = vfs[robotoNormal] || vfs[robotoBold] || vfs[robotoItalic] || vfs[robotoBoldItalic];

if (robotoFontsAvailable) {
  (pdfMake as any).fonts = {
    // Keep any existing fonts if already set
    ...((pdfMake as any).fonts || {}),
    Roboto: {
      normal: robotoNormal,
      bold: robotoBold,
      italics: robotoItalic,
      bolditalics: robotoBoldItalic,
    },
  };
  console.log('Roboto fonts configured:', { robotoNormal, robotoBold, robotoItalic, robotoBoldItalic });
} else {
  console.warn('Roboto fonts not found in VFS, using default fonts. Available keys:', availableFonts.slice(0, 10));
  // Don't set Roboto fonts if they're not available - pdfmake will use default fonts
}

export function getPdfMake() {
  return pdfMake;
}
export const hasRobotoFonts = () => !!robotoFontsAvailable;
export default pdfMake;
