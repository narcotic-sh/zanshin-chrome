// Unit tests for the segments bar's pure parts. Run with `node --test tests/`.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  FULL_WINDOW, MIN_SPAN, isFull, locate, pan, place, positionAt, reveal, span,
} from '../extension/bar/zoom-window.js';
import {
  chapterAt, formatTime, indexSegments, normalizeChapters, speakerPaths, splitAt,
} from '../extension/bar/timeline.js';

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} ≈ ${expected}`);

/** As the bar zooms: the span scaled by `factor`, with `anchor` kept where it is on screen. */
const zoom = (view, factor, anchor) => place(span(view) * factor, anchor, locate(view, anchor));

test('zoom keeps the anchor where it is on screen', () => {
  const window = { start: 0.2, end: 0.6 };
  const anchor = 0.3; // a quarter of the way across
  const zoomed = zoom(window, 0.5, anchor);
  close(span(zoomed), 0.2);
  close(locate(zoomed, anchor), 0.25);
});

test('zoom never goes below the minimum span, at an edge or in the middle', () => {
  let window = FULL_WINDOW;
  for (let step = 0; step < 100; step += 1) window = zoom(window, 0.7, 0.5);
  close(span(window), MIN_SPAN);
  close(locate(window, 0.5), 0.5);
  close(span(zoom({ start: 0.4, end: 0.46 }, 0.2, 0.43)), MIN_SPAN);
});

test('zoom out stops at the whole recording, exactly', () => {
  const window = zoom({ start: 0.7, end: 0.9 }, 50, 0.8);
  assert.deepEqual(window, { start: 0, end: 1 });
  assert.ok(isFull(window));
});

test('zoom near an edge stays inside the recording', () => {
  const window = zoom({ start: 0, end: 0.2 }, 2, 0.19);
  close(window.start, 0);
  close(window.end, 0.4);
  const right = zoom({ start: 0.8, end: 1 }, 2, 0.81);
  close(right.end, 1);
  close(right.start, 0.6);
});

test('pan keeps the span and stops at either end', () => {
  const window = { start: 0.3, end: 0.5 };
  assert.deepEqual(pan(window, -1), { start: 0, end: 0.2 });
  close(pan(window, 1).start, 0.8);
  close(pan(window, 1).end, 1);
  close(span(pan(window, 0.07)), 0.2);
  close(pan(window, 0.07).start, 0.37);
});

test('reveal puts a position a tenth of the way across', () => {
  const window = { start: 0.5, end: 0.7 };
  close(locate(reveal(window, 0.3), 0.3), 0.1);
  close(reveal(window, 0.01).start, 0); // cannot start before the recording
  close(reveal(window, 0.99).end, 1);   // or end after it
  assert.deepEqual(reveal(FULL_WINDOW, 0.6), { start: 0, end: 1 });
});

test('positionAt and locate are inverses', () => {
  const window = { start: 0.25, end: 0.75 };
  close(positionAt(window, 0.5), 0.5);
  close(locate(window, positionAt(window, 0.3)), 0.3);
});

test('place puts an anchor a given way across a window of a given width', () => {
  const window = place(0.2, 0.5, 0.25);
  close(window.start, 0.45);
  close(window.end, 0.65);
  assert.deepEqual(place(3, 0.5, 0.5), { start: 0, end: 1 });   // no wider than the recording
  close(span(place(0.001, 0.5, 0.5)), MIN_SPAN);                // no narrower than the minimum
  close(place(0.2, 0.01, 0.5).start, 0);                        // and inside it
});

const SEGMENTS = [
  { start: 0, end: 10, speaker: 'A' },
  { start: 10, end: 12, speaker: 'B' },
  { start: 15, end: 30, speaker: 'A' },
  { start: 30, end: 31, speaker: 'C' },
];

test('indexSegments finds the segment under a time', () => {
  const index = indexSegments(SEGMENTS);
  assert.equal(index.at(0).speaker, 'A');
  assert.equal(index.at(9.999).speaker, 'A');
  assert.equal(index.at(10).speaker, 'B');   // starts are inclusive, ends exclusive
  assert.equal(index.at(12), null);
  assert.equal(index.at(13), null);          // a gap
  assert.equal(index.at(30.5).speaker, 'C');
  assert.equal(index.at(31), null);
  assert.equal(index.at(-1), null);
  assert.equal(indexSegments([]).at(5), null);
});

test('indexSegments orders its input and prefers the earliest segment where they overlap', () => {
  const index = indexSegments([
    { start: 20, end: 25, speaker: 'late' },
    { start: 0, end: 22, speaker: 'long' },
    { start: 5, end: 6, speaker: 'inside' },
  ]);
  assert.deepEqual(index.segments.map(segment => segment.speaker), ['long', 'inside', 'late']);
  assert.equal(index.at(5.5).speaker, 'long');
  assert.equal(index.at(21).speaker, 'long');
  assert.equal(index.at(23).speaker, 'late');
});

test('indexSegments matches a linear search on random recordings', () => {
  let state = 7;
  const random = () => ((state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 2 ** 32);
  for (let round = 0; round < 20; round += 1) {
    const segments = Array.from({ length: 60 }, () => {
      const start = random() * 100;
      return { start, end: start + random() * 8, speaker: String(Math.floor(random() * 4)) };
    });
    const index = indexSegments(segments);
    for (let probe = 0; probe < 200; probe += 1) {
      const time = random() * 110 - 5;
      const expected = index.segments.find(segment => time >= segment.start && time < segment.end) ?? null;
      assert.equal(index.at(time), expected);
    }
  }
});

test('chapters get ends and are looked up by time', () => {
  const chapters = normalizeChapters([
    { title: 'Second', start: 60 },
    { title: 'First', start: 0 },
    { title: 'Third', start: 200, end: 250 },
    { title: 'Broken' },
  ], 300);
  assert.deepEqual(chapters, [
    { title: 'First', start: 0, end: 60 },
    { title: 'Second', start: 60, end: 200 },
    { title: 'Third', start: 200, end: 250 },
  ]);
  assert.equal(chapterAt(chapters, 59.9).title, 'First');
  assert.equal(chapterAt(chapters, 60).title, 'Second');
  assert.equal(chapterAt(chapters, 260), null);
  assert.deepEqual(normalizeChapters(undefined, 300), []);
});

test('speakerPaths draws one path per speaker in order of appearance', () => {
  const paths = speakerPaths([...SEGMENTS, { start: 40, end: 40, speaker: 'empty' }]);
  assert.deepEqual([...paths.keys()], ['A', 'B', 'C']);
  assert.equal(paths.get('A'), 'M0 0H10V1H0ZM15 0H30V1H15Z');
  assert.equal(paths.get('B'), 'M10 0H12V1H10Z');
});

test('splitAt gives each stretch between cuts its segments, cut to it', () => {
  const turn = (start, end, speaker) => ({ start, end, speaker });
  const segments = [turn(0, 10, 'A'), turn(10, 12, 'B'), turn(15, 30, 'A'), turn(30, 40, 'C')];
  assert.deepEqual(splitAt(segments, []), [segments]);
  assert.deepEqual(splitAt(segments, [10, 20, 35, 50]), [
    [turn(0, 10, 'A')],
    [turn(10, 12, 'B'), turn(15, 20, 'A')],
    [turn(20, 30, 'A'), turn(30, 35, 'C')],
    [turn(35, 40, 'C')],
    [],
  ]);
  // One turn across several cuts is in every stretch it reaches.
  assert.deepEqual(splitAt([turn(5, 25, 'A')], [10, 20]), [[turn(5, 10, 'A')], [turn(10, 20, 'A')], [turn(20, 25, 'A')]]);
});

test('formatTime', () => {
  assert.equal(formatTime(0), '00:00');
  assert.equal(formatTime(65.9), '01:05');
  assert.equal(formatTime(3725), '01:02:05');
  assert.equal(formatTime(NaN), '00:00');
  assert.equal(formatTime(-3), '00:00');
});
