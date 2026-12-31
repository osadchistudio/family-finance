import test from 'node:test';
import assert from 'node:assert/strict';
import { activityMonths, countActivity } from '../src/lib/account-activity';

test('activity uses the calendar in Israel including year rollover', () => {
  const months = activityMonths(new Date('2026-12-31T22:05:00Z'));
  assert.equal(months.length, 12);
  assert.equal(months[0], '2027-01');
  assert.equal(months[11], '2026-02');
});

test('activity separates empty months and ignores dates outside the displayed year', () => {
  const months = activityMonths(new Date('2026-12-30T16:00:00Z'));
  const rows = ['2025-12-31T22:15:00Z', '2026-01-31T21:00:00Z',
    '2026-06-30T21:15:00Z', '2025-04-01T10:00:00Z', '2027-02-01T10:00:00Z'];
  const result = countActivity(months, rows.map(date => ({ date: new Date(date) })));
  assert.deepEqual(result.map(row => row.count), [0,0,0,0,0,1,0,0,0,0,0,2]);
  assert.equal(countActivity(months, []).every(item => item.count === 0), true);
});
