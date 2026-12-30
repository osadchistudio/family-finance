import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findCardNumberInSpreadsheetRows,
  findSpreadsheetHeaderRowIndex,
  spreadsheetRowsToRecords,
} from '../src/services/parsers/spreadsheetRows';

test('finds the first row with at least three populated cells as the header', () => {
  const rows = [
    ['פירוט כרטיס'],
    ['גולד - מסטרקארד - 0000'],
    ['תאריך', 'שם בית העסק', 'סכום חיוב'],
  ];

  assert.equal(findSpreadsheetHeaderRowIndex(rows), 2);
});

test('converts spreadsheet rows to records and skips empty rows', () => {
  const rows = [
    ['דוח תנועות'],
    ['תאריך', 'תיאור', 'סכום', 'תיאור'],
    ['13/08/2026', 'מכולת', 42.5, 'כפול'],
    [null, '', null, ''],
  ];

  assert.deepEqual(spreadsheetRowsToRecords(rows), [
    {
      'תאריך': '13/08/2026',
      'תיאור': 'מכולת',
      'סכום': 42.5,
      'תיאור_1': 'כפול',
    },
  ]);
});

test('extracts the last four card digits from spreadsheet metadata', () => {
  assert.equal(
    findCardNumberInSpreadsheetRows([
      ['פירוט חיובים'],
      ['גולד - מסטרקארד - 0000'],
    ]),
    '0000'
  );
});
