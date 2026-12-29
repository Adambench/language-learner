import assert from 'node:assert/strict';
import { test } from 'node:test';
import { missed } from '../src/lib/compare.ts';

test('marks only the words that were missed', () => {
  assert.deepEqual(missed('قَالَ الطَّالِبُ نَعَمْ', 'قال الطالب نعم'), [false, false, false]);
  assert.deepEqual(missed('قَالَ الطَّالِبُ نَعَمْ', 'قال نعم'), [false, true, false]);
  assert.deepEqual(missed('أَنَا هُنَا.', ''), [true, true]);
});
