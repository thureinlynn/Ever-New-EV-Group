import test from 'node:test';
import assert from 'node:assert/strict';
import { ADMIN_PAGE_SIZE, clampPage, getTotalPages, paginateItems } from './pagination';

test('default admin page size is 20 rows per page', () => {
  assert.equal(ADMIN_PAGE_SIZE, 20);
});

test('getTotalPages computes exact page counts for boundary totals', () => {
  assert.equal(getTotalPages(0), 1);
  assert.equal(getTotalPages(1), 1);
  assert.equal(getTotalPages(20), 1);
  assert.equal(getTotalPages(21), 2);
  assert.equal(getTotalPages(40), 2);
  assert.equal(getTotalPages(41), 3);
});

test('paginateItems slices 20 rows per page and exposes Next/Prev flags', () => {
  const rows = Array.from({ length: 45 }, (_, i) => ({ id: i + 1 }));

  const page1 = paginateItems(rows, 1);
  assert.equal(page1.page, 1);
  assert.equal(page1.totalPages, 3);
  assert.equal(page1.totalItems, 45);
  assert.equal(page1.items.length, 20);
  assert.equal(page1.items[0].id, 1);
  assert.equal(page1.items[19].id, 20);
  assert.equal(page1.startIndex, 1);
  assert.equal(page1.endIndex, 20);
  assert.equal(page1.hasPrev, false);
  assert.equal(page1.hasNext, true);

  const page2 = paginateItems(rows, 2);
  assert.equal(page2.page, 2);
  assert.equal(page2.items.length, 20);
  assert.equal(page2.items[0].id, 21);
  assert.equal(page2.items[19].id, 40);
  assert.equal(page2.startIndex, 21);
  assert.equal(page2.endIndex, 40);
  assert.equal(page2.hasPrev, true);
  assert.equal(page2.hasNext, true);

  const page3 = paginateItems(rows, 3);
  assert.equal(page3.page, 3);
  assert.equal(page3.items.length, 5);
  assert.equal(page3.items[0].id, 41);
  assert.equal(page3.items[4].id, 45);
  assert.equal(page3.startIndex, 41);
  assert.equal(page3.endIndex, 45);
  assert.equal(page3.hasPrev, true);
  assert.equal(page3.hasNext, false);
});

test('clampPage and paginateItems clamp out-of-range page numbers safely', () => {
  const rows = Array.from({ length: 12 }, (_, i) => i + 1);
  assert.equal(clampPage(0, rows.length), 1);
  assert.equal(clampPage(-5, rows.length), 1);
  assert.equal(clampPage(99, rows.length), 1);
  assert.equal(clampPage(Number.NaN, rows.length), 1);

  const empty = paginateItems([], 3);
  assert.equal(empty.page, 1);
  assert.equal(empty.totalPages, 1);
  assert.equal(empty.startIndex, 0);
  assert.equal(empty.endIndex, 0);
  assert.equal(empty.items.length, 0);
});
