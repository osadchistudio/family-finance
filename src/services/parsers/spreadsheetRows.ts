export type SpreadsheetRow = readonly unknown[];

const CARD_NUMBER_PATTERNS = [
  /[-–]\s*(\d{4})(?:\s*$)/,
  /כרטיס.*?(\d{4})/,
  /card.*?(\d{4})/i,
  /\*{4,}(\d{4})/,
];

function isEmptyCell(value: unknown): boolean {
  return value == null || (typeof value === 'string' && value.trim() === '');
}

export function spreadsheetCellToString(value: unknown): string {
  if (value == null) return '';
  return String(value).trim();
}

export function findSpreadsheetHeaderRowIndex(
  rows: readonly SpreadsheetRow[]
): number {
  const lastCandidateIndex = Math.min(rows.length - 1, 10);

  for (let rowIndex = 0; rowIndex <= lastCandidateIndex; rowIndex++) {
    const nonEmptyCells = rows[rowIndex].filter((cell) => !isEmptyCell(cell)).length;
    if (nonEmptyCells >= 3) {
      return rowIndex;
    }
  }

  return 0;
}

function buildUniqueHeaders(headerRow: SpreadsheetRow): string[] {
  const occurrences = new Map<string, number>();

  return headerRow.map((value, columnIndex) => {
    const baseHeader = spreadsheetCellToString(value) || `__EMPTY_${columnIndex + 1}`;
    const occurrence = occurrences.get(baseHeader) ?? 0;
    occurrences.set(baseHeader, occurrence + 1);
    return occurrence === 0 ? baseHeader : `${baseHeader}_${occurrence}`;
  });
}

export function spreadsheetRowsToRecords(
  rows: readonly SpreadsheetRow[]
): Record<string, unknown>[] {
  if (rows.length === 0) return [];

  const headerRowIndex = findSpreadsheetHeaderRowIndex(rows);
  const headers = buildUniqueHeaders(rows[headerRowIndex]);

  return rows
    .slice(headerRowIndex + 1)
    .filter((row) => row.some((cell) => !isEmptyCell(cell)))
    .map((row) => Object.fromEntries(
      headers.map((header, columnIndex) => [header, row[columnIndex] ?? ''])
    ));
}

export function findCardNumberInSpreadsheetRows(
  rows: readonly SpreadsheetRow[]
): string | undefined {
  for (const row of rows.slice(0, 11)) {
    for (const cell of row) {
      const value = spreadsheetCellToString(cell);
      for (const pattern of CARD_NUMBER_PATTERNS) {
        const match = value.match(pattern);
        if (match?.[1]) return match[1];
      }
    }
  }

  return undefined;
}

export function spreadsheetRowsToSearchText(
  rows: readonly SpreadsheetRow[]
): string {
  return rows
    .slice(0, 30)
    .flatMap((row) => row.map(spreadsheetCellToString))
    .filter(Boolean)
    .join('\n');
}
