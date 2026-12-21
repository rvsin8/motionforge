import type { ContactInterval } from '../contracts';

/** Assign intersecting intervals to separate rows without changing their data. */
export function contactLanes(intervals: readonly ContactInterval[]) {
  const ends: number[] = [];
  const byId = new Map<string, number>();
  // Stable original order breaks equal-start ties so adding a contact does not
  // silently exchange the position of an existing one.
  const ordered = intervals.map((interval, index) => ({ interval, index }))
    .sort((a, b) => a.interval.start - b.interval.start || a.index - b.index);
  for (const { interval } of ordered) {
    let lane = ends.findIndex(end => end <= interval.start);
    if (lane < 0) lane = ends.length;
    ends[lane] = interval.end;
    byId.set(interval.id, lane);
  }
  return { byId, count: Math.max(1, ends.length) };
}
