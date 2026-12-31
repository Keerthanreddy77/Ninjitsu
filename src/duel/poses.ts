import type { Sign } from '../core/content.ts';
/** Angles in degrees, lengths in metres. Frame: the ninja faces -z, right hand on +x, fingers up, palms facing. */
export type Finger = [knuckle: number, middle: number, tip: number, spread: number];
export interface HandPose { pos: [number, number, number]; rot: [number, number, number]; f: [Finger, Finger, Finger, Finger]; thumb: [adduct: number, oppose: number, flex: number]; arm: [number, number, number] }
export interface Pose { right: HandPose; left?: Partial<HandPose>; turn: [number, number, number]; lift?: number }
const up: Finger = [2, 3, 2, 0], hook: Finger = [80, 70, 36, 0], fist: Finger = [84, 96, 58, 0];
export const POSES: Record<Sign | 'rest', Pose> = {
  rest: { turn: [-14, 0, 0], right: { pos: [0.062, -0.02, 0], rot: [-8, 8, 16], f: [[16, 20, 12, 3], [20, 24, 14, 0], [24, 26, 14, -2], [28, 28, 16, -5]], thumb: [8, 8, 14], arm: [0.55, -0.8, 0.45] } },
  snake: { turn: [-6, 24, 0], right: { pos: [0.0185, -0.01, 0.0055], rot: [0, 0, 0], f: [hook, hook, hook, hook], thumb: [30, 26, 24], arm: [0.7, -0.75, 0.4] }, left: { pos: [-0.0185, -0.01, -0.0055], thumb: [16, 22, 34] } },
  tiger: { turn: [-4, 24, 0], right: { pos: [0.0185, -0.035, 0.0055], rot: [0, 0, 0], f: [[3, 2, 0, 0], hook, hook, hook], thumb: [44, 0, 0], arm: [0.7, -0.75, 0.4] }, left: { pos: [-0.0185, -0.035, -0.0055] } },
  ram: { turn: [-4, 62, 0], right: { pos: [0.0185, -0.035, 0.0055], rot: [0, 0, 0], f: [[2, 2, 0, 9], [2, 2, 0, -9], hook, hook], thumb: [14, 34, 40], arm: [0.7, -0.75, 0.4] }, left: { pos: [-0.0185, -0.035, -0.0055] } },
  monkey: { turn: [16, 12, 0], right: { pos: [0.028, 0.021, 0], rot: [0, 0, 88], f: [up, up, up, up], thumb: [12, 0, 6], arm: [0.98, 0.05, 0.35] }, left: { pos: [-0.028, -0.021, 0], rot: [0, 180, 88], arm: [-0.98, -0.12, 0.35] } },
  boar: { turn: [4, 0, 0], right: { pos: [0.043, 0.0, 0], rot: [168, 78, 12], f: [[70, 94, 54, 0], [72, 95, 54, 0], [74, 96, 54, 0], [76, 96, 54, 0]], thumb: [24, 30, 30], arm: [0.86, 0.1, 0.5] } },
  horse: { turn: [-6, 0, 0], right: { pos: [0.083, -0.03, 0], rot: [0, 26, 52], f: [[0, 4, 2, 0], fist, fist, fist], thumb: [26, 22, 34], arm: [0.92, -0.35, 0.3] } },
};
