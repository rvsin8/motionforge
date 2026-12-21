import { describe, expect, it } from 'vitest';
import type { ContactInterval } from '../src/contracts';
import { contactLanes } from '../src/motion/contact-lanes';

const iv = (id: string, start: number, end: number): ContactInterval =>
  ({ id, foot: 'left', start, end, approved: true, origin: 'manual' });

describe('contact lane assignment', () => {
  it('separates overlaps and reuses a lane for intervals that only meet', () => {
    const input = [iv('original', 0, 1), iv('overlap', 0, .3), iv('later', .3, .7), iv('next', 1, 2)];
    const { byId, count } = contactLanes(input);
    expect(count).toBe(2);
    expect(byId.get('original')).toBe(0);
    expect(byId.get('overlap')).toBe(1);
    expect(byId.get('later')).toBe(1);
    expect(byId.get('next')).toBe(0);
    expect(input).toEqual([iv('original', 0, 1), iv('overlap', 0, .3), iv('later', .3, .7), iv('next', 1, 2)]);
  });

  it('keeps equal-start order and handles an empty or maximally crowded track', () => {
    expect(contactLanes([]).count).toBe(1);
    const input = Array.from({ length: 200 }, (_, i) => iv(String(i), 0, 1));
    const layout = contactLanes(input);
    expect(layout.count).toBe(200);
    expect(input.map(x => layout.byId.get(x.id))).toEqual(input.map((_, i) => i));
  });

  it('never places intersecting intervals in one lane across a deterministic stress set', () => {
    const input = Array.from({ length: 200 }, (_, i) => {
      const start = ((i * 37) % 101) / 100;
      return iv(String(i), start, start + .05 + (i % 9) / 100);
    });
    const layout = contactLanes(input);
    for (let i = 0; i < input.length; i++) for (let j = i + 1; j < input.length; j++) {
      const a = input[i], b = input[j];
      if (a.start < b.end && b.start < a.end) expect(layout.byId.get(a.id)).not.toBe(layout.byId.get(b.id));
    }
  });
});
