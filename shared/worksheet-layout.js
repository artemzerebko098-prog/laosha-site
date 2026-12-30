/**
 * Shared A4 worksheet layout. Print CSS and the promised sheet count
 * must use these same millimetre constants so the PDF matches the UI.
 */

export const WORKSHEET_LAYOUT = {
  pageWidthMm: 210,
  pageHeightMm: 297,
  marginMm: 8,
  headerMm: 16,
  headerGapMm: 3,
  rowHeadMm: 3.6,
  cellMm: 15.6,
  cellGapMm: 1.2,
  rowGapMm: 1.5,
  rowsPerPage: 12,
  cellsPerRow: 10,
};

export function worksheetUsableHeightMm(layout = WORKSHEET_LAYOUT) {
  return layout.pageHeightMm - layout.marginMm * 2;
}

export function worksheetRowHeightMm(layout = WORKSHEET_LAYOUT) {
  return layout.rowHeadMm + layout.cellMm;
}

export function worksheetRowsBlockMm(rows, layout = WORKSHEET_LAYOUT) {
  if (rows <= 0) return 0;
  return rows * worksheetRowHeightMm(layout) + (rows - 1) * layout.rowGapMm;
}

export function worksheetSheetContentMm(rows, layout = WORKSHEET_LAYOUT) {
  return layout.headerMm + layout.headerGapMm + worksheetRowsBlockMm(rows, layout);
}

export function worksheetFitsOnPage(rows = WORKSHEET_LAYOUT.rowsPerPage, layout = WORKSHEET_LAYOUT) {
  return worksheetSheetContentMm(rows, layout) <= worksheetUsableHeightMm(layout) + 0.05;
}

export function worksheetPageCountFromRows(rowCount, rowsPerPage = WORKSHEET_LAYOUT.rowsPerPage) {
  const n = Number(rowCount) || 0;
  if (n <= 0) return 0;
  return Math.ceil(n / rowsPerPage);
}
