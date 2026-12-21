export const SCHEMA_VERSION = 'motionforge/0.1.0' as const;
export type Foot = 'left' | 'right';
export type Vec3 = [number, number, number];
export const FEET: Foot[] = ['left', 'right'];
export const RIG_KEYS = ['hips', 'left_hip', 'left_knee', 'left_ankle', 'right_hip', 'right_knee', 'right_ankle'] as const;
export type RigKey = typeof RIG_KEYS[number];
export type RigMapping = Record<RigKey, number | null>;
export interface Calibration {
  metersPerUnit: number;
  floorM: number;
  sole: Record<Foot, Vec3>;
}
export interface Thresholds {
  sampleHz: 60;
  contactHeightL: number;
  contactVerticalSpeedL: number;
  minContactS: number;
  mergeGapS: number;
  slideSpeedL: number;
  minSlideS: number;
  angularAcceleration: number;
}
export interface ContactInterval {
  id: string;
  foot: Foot;
  start: number;
  end: number;
  origin: 'proposed' | 'manual';
  approved: boolean;
}
export interface Settings {
  mapping: RigMapping;
  calibration: Calibration;
  thresholds: Thresholds;
  intervals: ContactInterval[];
  clipIndex: number;
  blendS: number;
  calibrated: boolean;
  referenceAlignment: {offsetS:number;ratio:number};
}
export interface Revision {
  id: number;
  parent: number | null;
  createdAt: string;
  label: string;
  settings: Settings;
}
export interface MotionSamples {
  times: Float64Array;
  soles: Record<Foot, Float64Array>;
  legLengths: Record<Foot, number>;
  jointQuaternions: Record<RigKey, Float64Array>;
  boneLengthMaxRelativeError: number;
}
export interface IntervalMetric {
  intervalId: string;
  foot: Foot;
  start: number;
  end: number;
  sampledDuration: number;
  sampleCount: number;
  travelM: number;
  meanSpeedMps: number;
  speedPerLegLength: number;
  rmsM: number;
  maxPenetrationM: number;
  maxAnchorErrorM: number;
}
export interface MetricSummary {
  intervals: IntervalMetric[];
  totalTravelM: number;
  totalContactS: number;
  meanSpeedMps: number;
  maxPenetrationM: number;
  maxAnchorErrorM: number;
}
export interface Finding {
  id: string;
  foot: Foot;
  kind: 'sliding' | 'penetration' | 'discontinuity';
  start: number;
  end: number;
  value: number;
  threshold: number;
  unit: string;
}
export interface Analysis {
  revision: number;
  samples: MotionSamples;
  candidates: ContactInterval[];
  metrics: MetricSummary;
  interior: MetricSummary;
  findings: Finding[];
  elapsedMs: number;
}
export interface Refusal { intervalId: string; foot: Foot; reason: string; firstTimeS?: number; }
export interface CorrectionEvidence {
  refused: Refusal[];
  correctedIntervalIds: string[];
  samplesSolved: number;
  rootTracksUnchanged: boolean;
  maxBoneLengthRelativeError: number;
  reachToleranceM: number;
  numericalToleranceM: number;
}
export interface Landmark { x: number; y: number; z: number; visibility: number; }
export interface PoseFrame { videoTimeMs: number; inferenceTimeMs: number; landmarks: Landmark[]; }
export interface PoseOutput {
  schemaVersion: typeof SCHEMA_VERSION;
  modelHash: string;
  frames: PoseFrame[];
  rateHz: 15;
  durationS: number;
}
export const emptyMapping = (): RigMapping => ({hips:null,left_hip:null,left_knee:null,left_ankle:null,right_hip:null,right_knee:null,right_ankle:null});
export const DEFAULT_THRESHOLDS: Thresholds = {
  sampleHz: 60, contactHeightL: .04, contactVerticalSpeedL: .10,
  minContactS: .12, mergeGapS: .05, slideSpeedL: .03, minSlideS: .20,
  angularAcceleration: 250,
};
export function defaultSettings(): Settings {
  return { mapping: emptyMapping(), calibration:{metersPerUnit:1,floorM:0,sole:{left:[0,-.08,.10],right:[0,-.08,.10]}}, thresholds:{...DEFAULT_THRESHOLDS}, intervals:[], clipIndex:1, blendS:.05, calibrated:false, referenceAlignment:{offsetS:0,ratio:1} };
}
