import type { MetricSummary } from '../contracts';

const summaryFields = ['totalTravelM','totalContactS','meanSpeedMps','maxPenetrationM','maxAnchorErrorM'] as const;
const intervalFields = ['sampledDuration','travelM','meanSpeedMps','speedPerLegLength','rmsM','maxPenetrationM','maxAnchorErrorM'] as const;
export const EXPORT_METRIC_TOLERANCE = 1e-4;

/** Compare the same approved contacts, including missing rows and invalid numbers.
 * A NaN must never turn a failed comparison into a successful export. */
export function compareExportMetrics(actual: MetricSummary, expected: MetricSummary): number {
  let maximum = 0;
  const check = (a: number, b: number) => {
    if (!Number.isFinite(a) || !Number.isFinite(b)) throw new Error('Export reload metrics contain a non-finite value.');
    maximum = Math.max(maximum, Math.abs(a - b));
  };
  for (const key of summaryFields) check(actual[key], expected[key]);
  const planned = new Map(expected.intervals.map(m => [m.intervalId, m]));
  const observed = new Set<string>();
  if (planned.size !== expected.intervals.length || actual.intervals.length !== expected.intervals.length) {
    throw new Error('The round-trip contact mask differs from the preview.');
  }
  for (const row of actual.intervals) {
    const original = planned.get(row.intervalId);
    if (!original || observed.has(row.intervalId) || row.foot !== original.foot ||
        row.start !== original.start || row.end !== original.end || row.sampleCount !== original.sampleCount ||
        !Number.isSafeInteger(row.sampleCount) || row.sampleCount < 0) {
      throw new Error('The round-trip contact mask differs from the preview.');
    }
    observed.add(row.intervalId);
    for (const key of intervalFields) check(row[key], original[key]);
  }
  if (maximum > EXPORT_METRIC_TOLERANCE) {
    throw new Error(`Export reload metrics differ by ${maximum.toExponential(3)} (maximum ${EXPORT_METRIC_TOLERANCE}).`);
  }
  return maximum;
}

/** Rotation-only correction must not modify segment lengths beyond 0.1%. */
export function requireFixedBoneLengths(...errors: number[]): void {
  if(errors.some(error=>!Number.isFinite(error)||error<0||error>.001)){
    throw new Error('Export blocked: segment length varies by more than 0.1%, or the measurement is invalid.');
  }
}
