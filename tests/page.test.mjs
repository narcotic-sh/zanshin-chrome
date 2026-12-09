// Unit tests for what is stored and for the arithmetic behind the speakers panel.
// Run with `node --test tests/`.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  cleanPrefs, cleanState, decodeRecord, encodeRecord, isVideoId, stateKey, videoKey,
} from '../extension/store/record.js';
import {
  COLOR_SET_COUNT, MIN_SKIP_SECONDS, colorsForSet, formatDuration, nextSegmentStart, nextTurn, previousTurn,
  segmentIndexAt, skipTarget, skippedSeconds, speakerName, speakerStats,
} from '../extension/page/playback.js';

const RESULT = {
  videoId: 'jPVQ0grpoTE',
  source: 'visionOS',
  audioTrack: 'English (original)',
  durationSeconds: 100,
  speakerCount: 3,
  segments: [
    { start: 0.0004, end: 10.12345, speaker: 'SPEAKER_01' },
    { start: 10.5, end: 20, speaker: 'SPEAKER_02' },
    { start: 22, end: 40, speaker: 'SPEAKER_01' },
    { start: 40, end: 41, speaker: 'SPEAKER_03' },
    { start: 60, end: 90, speaker: 'SPEAKER_02' },
  ],
  speakerColors: { SPEAKER_01: '#06003a', SPEAKER_02: '#017623', SPEAKER_03: '#f2bd3d' },
};

test('a record round-trips, to the millisecond', () => {
  const record = encodeRecord(RESULT, 1234);
  assert.equal(record.segments.length, RESULT.segments.length * 3);
  assert.deepEqual(record.speakers, ['SPEAKER_01', 'SPEAKER_02', 'SPEAKER_03']);
  const back = decodeRecord(JSON.parse(JSON.stringify(record)));
  assert.equal(back.videoId, RESULT.videoId);
  assert.equal(back.savedAt, 1234);
  assert.equal(back.source, 'visionOS');
  assert.equal(back.audioTrack, 'English (original)');
  assert.equal(back.durationSeconds, 100);
  assert.equal(back.speakerCount, 3);
  assert.deepEqual(back.speakerColors, RESULT.speakerColors);
  assert.deepEqual(back.segments[0], { start: 0, end: 10.123, speaker: 'SPEAKER_01' });
  assert.deepEqual(back.segments.slice(1), RESULT.segments.slice(1));
});

test('a record that cannot be read decodes to null', () => {
  const record = encodeRecord(RESULT);
  assert.equal(decodeRecord(null), null);
  assert.equal(decodeRecord({}), null);
  assert.equal(decodeRecord({ ...record, v: 99 }), null);
  assert.equal(decodeRecord({ ...record, duration: 0 }), null);
  assert.equal(decodeRecord({ ...record, segments: 'x' }), null);
  assert.equal(decodeRecord({ ...record, segments: [0, 1, 7] }), null); // a speaker that is not listed
});

test('keys are built only from video IDs', () => {
  assert.equal(videoKey('abc'), 'video:abc');
  assert.equal(stateKey('abc'), 'state:abc');
  assert.ok(isVideoId('jPVQ0grpoTE'));
  assert.ok(isVideoId('a-b_c-12345'));
  for (const bad of ['', 'short', 'has space12', 'prefs:11chars', 'x'.repeat(21), 42, null, undefined]) {
    assert.ok(!isVideoId(bad), String(bad));
  }
});

test('cleanState keeps only well-formed choices', () => {
  assert.deepEqual(cleanState(undefined), {
    hidden: [], speeds: {}, speedsOn: false, skipSilences: false, autoSkip: null, colorSet: 0, zoom: null,
  });
  assert.deepEqual(cleanState({
    hidden: ['SPEAKER_02', 7, 'x'.repeat(65)],
    speeds: { SPEAKER_01: 1.5, SPEAKER_02: 1, SPEAKER_03: 3, ['y'.repeat(65)]: 2 },
    speedsOn: 'yes', skipSilences: true, autoSkip: false, colorSet: 3, extra: 'dropped',
    zoom: { start: 0.25, end: 0.5, other: 1 },
  }), {
    hidden: ['SPEAKER_02'], speeds: { SPEAKER_01: 1.5 }, speedsOn: false, skipSilences: true, autoSkip: false, colorSet: 3,
    zoom: { start: 0.25, end: 0.5 },
  });
  // The part of the recording the bar was left showing: inside the recording, and not all of it.
  for (const zoom of [{ start: 0, end: 1 }, { start: 0.5, end: 0.25 }, { start: -0.1, end: 0.5 }, { start: 0.5, end: 1.1 },
    { start: '0.2', end: 0.5 }, { start: 0.2 }, [0.2, 0.5], 'all']) {
    assert.equal(cleanState({ zoom }).zoom, null, JSON.stringify(zoom));
  }
  assert.equal(cleanState({ colorSet: -1 }).colorSet, 0);
  assert.equal(cleanState({ colorSet: 1.5 }).colorSet, 0);
  assert.equal(cleanState({ hidden: 'SPEAKER_01' }).hidden.length, 0);
});

test('cleanPrefs: the bar is YouTube\'s unless metal was chosen, and nothing else is kept', () => {
  assert.deepEqual(cleanPrefs(undefined), { look: 'youtube' });
  assert.deepEqual(cleanPrefs({ active: false, panelOpen: false, japanese: false, other: 1 }), { look: 'youtube' });
  assert.deepEqual(cleanPrefs({ look: 'metal' }), { look: 'metal' });
  assert.equal(cleanPrefs({ look: 'wood' }).look, 'youtube');
});

const SEGMENTS = RESULT.segments;
const options = (overrides = {}) => ({
  duration: 100, hidden: new Set(), autoSkip: true, skipSilences: false, ...overrides,
});

test('speakerStats: longest first, as a share of the whole recording', () => {
  const stats = speakerStats(SEGMENTS, 100);
  assert.deepEqual(stats.map(entry => entry.speaker), ['SPEAKER_02', 'SPEAKER_01', 'SPEAKER_03']);
  assert.ok(Math.abs(stats[0].seconds - 39.5) < 1e-9);
  assert.ok(Math.abs(stats[0].share - 0.395) < 1e-9);
  assert.equal(speakerStats(SEGMENTS, 0)[0].share, 0);
  assert.deepEqual(speakerStats([], 100), []);
});

test('speakerName', () => {
  assert.equal(speakerName('SPEAKER_02'), 'Speaker 2');
  assert.equal(speakerName('SPEAKER_12'), 'Speaker 12');
  assert.equal(speakerName('Host'), 'Host');
});

test('segmentIndexAt: starts inclusive, ends exclusive, -1 in a silence', () => {
  assert.equal(segmentIndexAt(SEGMENTS, 5), 0);
  assert.equal(segmentIndexAt(SEGMENTS, 10.5), 1);
  assert.equal(segmentIndexAt(SEGMENTS, 20), -1);
  assert.equal(segmentIndexAt(SEGMENTS, 40), 3);
  assert.equal(segmentIndexAt(SEGMENTS, 95), -1);
  assert.equal(segmentIndexAt([], 1), -1);
});

test('skipTarget leaves playback alone when nothing is to be skipped', () => {
  assert.equal(skipTarget(SEGMENTS, 5, options()), 5);
  assert.equal(skipTarget(SEGMENTS, 21, options()), 21);                                   // a silence, not skipped
  assert.equal(skipTarget(SEGMENTS, 12, options({ hidden: new Set(['SPEAKER_01']) })), 12); // someone else speaking
  assert.equal(skipTarget(SEGMENTS, 5, options({ hidden: new Set(['SPEAKER_01']), autoSkip: false })), 5);
});

test('skipTarget jumps over unchecked speakers to the next one worth hearing', () => {
  const hidden = new Set(['SPEAKER_01']);
  assert.equal(skipTarget(SEGMENTS, 5, options({ hidden })), 10.5);
  assert.equal(skipTarget(SEGMENTS, 30, options({ hidden })), 40);
  // Two unchecked in a row, and the pause between them, in one jump.
  assert.equal(skipTarget(SEGMENTS, 25, options({ hidden: new Set(['SPEAKER_01', 'SPEAKER_03']) })), 60);
  // Nobody left to hear: to the end of the unchecked segment, and no further.
  assert.equal(skipTarget(SEGMENTS, 70, options({ hidden: new Set(['SPEAKER_02']) })), 90);
  // A jump too short to be worth it is not made.
  assert.equal(skipTarget(SEGMENTS, 10.5 - MIN_SKIP_SECONDS / 2, options({ hidden })), 10.5 - MIN_SKIP_SECONDS / 2);
});

test('skipTarget skips silences, and runs to the end after the last word', () => {
  const quiet = options({ skipSilences: true });
  assert.equal(skipTarget(SEGMENTS, 20.5, quiet), 22);
  assert.equal(skipTarget(SEGMENTS, 45, quiet), 60);
  assert.equal(skipTarget(SEGMENTS, 92, quiet), 100);
  assert.equal(skipTarget(SEGMENTS, 10.2, quiet), 10.2);          // a 0.3 s pause is left in
  assert.equal(skipTarget(SEGMENTS, 30, quiet), 30);              // speech is not a silence
  // With a speaker unchecked as well: over them and the silence after them.
  assert.equal(skipTarget(SEGMENTS, 41.2, options({ skipSilences: true, hidden: new Set(['SPEAKER_02']) })), 100);
  assert.equal(skipTarget(SEGMENTS, 12, options({ skipSilences: true, hidden: new Set(['SPEAKER_02']) })), 22);
});

test('skipTarget with no minimum says where a seek should land', () => {
  const hidden = new Set(['SPEAKER_01']);
  const landing = overrides => options({ minimum: 0, ...overrides });
  assert.equal(skipTarget(SEGMENTS, 10.3, landing({ hidden })), 10.3);       // a pause that is not skipped
  assert.equal(skipTarget(SEGMENTS, 10.1, landing({ hidden })), 10.5);       // however short the jump
  assert.equal(skipTarget(SEGMENTS, 30, landing({ hidden })), 40);
  assert.equal(skipTarget(SEGMENTS, 30, landing({ hidden, autoSkip: false })), 30);
  assert.equal(skipTarget(SEGMENTS, 10.3, landing({ skipSilences: true })), 10.5);
});

test('nextTurn: the next segment that is heard, from a segment or from a silence', () => {
  assert.equal(nextTurn(SEGMENTS, 5), 10.5);
  assert.equal(nextTurn(SEGMENTS, 21), 22);
  assert.equal(nextTurn(SEGMENTS, 0), 0.0004);        // before the first word
  assert.equal(nextTurn(SEGMENTS, 70), null);
  assert.equal(nextTurn(SEGMENTS, 95), null);
  const unheard = segment => segment.speaker === 'SPEAKER_01';
  assert.equal(nextTurn(SEGMENTS, 12, unheard), 40);
  assert.equal(nextTurn(SEGMENTS, 21, unheard), 40);
  assert.equal(nextTurn([], 3), null);
});

test('previousTurn: the start of this segment from well into it, else the one before, else the start', () => {
  assert.equal(previousTurn(SEGMENTS, 30), 22);         // 8 s in: to its start
  assert.equal(previousTurn(SEGMENTS, 24), 10.5);       // 2 s in: to the segment before
  assert.equal(previousTurn(SEGMENTS, 21), 10.5);       // from a silence
  assert.equal(previousTurn(SEGMENTS, 50), 40);
  assert.equal(previousTurn(SEGMENTS, 3), 0);
  const unheard = segment => segment.speaker === 'SPEAKER_02';
  assert.equal(previousTurn(SEGMENTS, 24, unheard), 0.0004);
  assert.equal(previousTurn(SEGMENTS, 62, unheard), 40);
  assert.equal(previousTurn([], 3), 0);
});

test('skippedSeconds', () => {
  const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} ≈ ${expected}`);
  close(skippedSeconds(SEGMENTS, options()), 0);
  close(skippedSeconds(SEGMENTS, options({ hidden: new Set(['SPEAKER_03']) })), 1);
  close(skippedSeconds(SEGMENTS, options({ hidden: new Set(['SPEAKER_03']), autoSkip: false })), 0);
  const spoken = SEGMENTS.reduce((sum, segment) => sum + segment.end - segment.start, 0);
  close(skippedSeconds(SEGMENTS, options({ skipSilences: true })), 100 - spoken);
  close(skippedSeconds(SEGMENTS, options({ skipSilences: true, hidden: new Set(['SPEAKER_03']) })), 100 - spoken + 1);
});

test('nextSegmentStart wraps round to the first', () => {
  assert.equal(nextSegmentStart(SEGMENTS, 'SPEAKER_01', 5), 22);
  assert.equal(nextSegmentStart(SEGMENTS, 'SPEAKER_01', 50), 0.0004);
  assert.equal(nextSegmentStart(SEGMENTS, 'SPEAKER_03', 0), 40);
  assert.equal(nextSegmentStart(SEGMENTS, 'SPEAKER_03', 40), 40);
  assert.equal(nextSegmentStart(SEGMENTS, 'nobody', 0), null);
});

test('colour sets: the first is the diarizer\'s own, the rest are distinct and stay distinct', () => {
  const colors = RESULT.speakerColors;
  assert.equal(colorsForSet(colors, 0), colors);
  assert.equal(colorsForSet(colors, COLOR_SET_COUNT), colors);
  const seen = new Set();
  for (let set = 0; set < COLOR_SET_COUNT; set += 1) {
    const shifted = colorsForSet(colors, set);
    assert.deepEqual(Object.keys(shifted), Object.keys(colors));
    assert.equal(new Set(Object.values(shifted)).size, 3, `set ${set} keeps speakers apart`);
    for (const color of Object.values(shifted)) assert.match(color, /^#[0-9a-f]{6}$/);
    seen.add(Object.values(shifted).join());
  }
  assert.equal(seen.size, COLOR_SET_COUNT);
  // The brighter green of two speakers who have a recording to themselves stands where the ladder's green does.
  for (let set = 1; set < COLOR_SET_COUNT; set += 1) {
    assert.deepEqual(colorsForSet({ a: '#06003a', b: '#11b63e' }, set), colorsForSet({ a: '#06003a', b: '#017623' }, set));
  }
  // Colours this file has never seen are passed round among the speakers,
  assert.deepEqual(colorsForSet({ a: 'red', b: 'green', c: 'blue' }, 2), { a: 'blue', b: 'red', c: 'green' });
  // and so are all the colours of a recording that has one of them: no two speakers get the same.
  const older = { a: '#00005a', b: '#00745e', c: '#f2bd3d', d: '#a84482' };
  for (let set = 0; set < COLOR_SET_COUNT; set += 1) {
    assert.deepEqual(Object.values(colorsForSet(older, set)).sort(), Object.values(older).sort());
  }
});

test('formatDuration', () => {
  assert.equal(formatDuration(0), '0:00');
  assert.equal(formatDuration(307), '5:07');
  assert.equal(formatDuration(3907.4), '1:05:07');
  assert.equal(formatDuration(NaN), '0:00');
});
