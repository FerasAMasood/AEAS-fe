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

// Define the fonts mapping. These keys MUST match entries in vfs.
(pdfMake as any).fonts = {
  // Keep any existing fonts if already set
  ...((pdfMake as any).fonts || {}),
  Roboto: {
    normal: 'Roboto-Regular.ttf',
    bold: 'Roboto-Medium.ttf',
    italics: 'Roboto-Italic.ttf',
    bolditalics: 'Roboto-MediumItalic.ttf',
  },
};

export function getPdfMake() {
  return pdfMake;
}
export const hasRobotoFonts = ()=>true;
export default pdfMake;
