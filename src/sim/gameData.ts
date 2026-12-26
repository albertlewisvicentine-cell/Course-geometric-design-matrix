import { COURSE_SPEC } from './courseData';
import { SpawnId } from './physics';
import { SNAKE_SPEC, getSnakeCenterX } from './snakeRunTerrain';

export type CanColorId = 'magenta' | 'cyan' | 'lime' | 'amber' | 'violet' | 'crimson';

export interface CanColorSpec {
  id: CanColorId;
  name: string;
  hex: string;
  numHex: number;
  capHex: number;
  value: number; // Cash ($) earned when traded in at the Skate Shop
}

export const CAN_COLORS: CanColorSpec[] = [
  { id: 'magenta', name: 'Hot Magenta', hex: '#ec4899', numHex: 0xec4899, capHex: 0xf8fafc, value: 15 },
  { id: 'cyan', name: 'Electric Cyan', hex: '#06b6d4', numHex: 0x06b6d4, capHex: 0xa3e635, value: 15 },
  { id: 'lime', name: 'Toxic Lime', hex: '#a3e635', numHex: 0xa3e635, capHex: 0xec4899, value: 15 },
  { id: 'amber', name: 'Rust Gold', hex: '#f59e0b', numHex: 0xf59e0b, capHex: 0x18181b, value: 20 },
  { id: 'violet', name: 'Street Violet', hex: '#a855f7', numHex: 0xa855f7, capHex: 0x67e8f9, value: 25 },
  { id: 'crimson', name: 'Lowrider Red', hex: '#ef4444', numHex: 0xef4444, capHex: 0xfde047, value: 30 },
];

export const CAN_COLOR_MAP: Record<CanColorId, CanColorSpec> = Object.fromEntries(
  CAN_COLORS.map((c) => [c.id, c]),
) as Record<CanColorId, CanColorSpec>;

export interface SprayCanSpawn {
  id: string;
  levelId: number;
  color: CanColorId;
  x: number; // Diagram X
  y: number; // Diagram Y
  zOffset?: number; // Height above terrain surface (default 0.85m); ignored when absZ is set
  absZ?: number; // Absolute diagram Z (used for suspended sky/halo rails & high air arcs)
}

export interface LetterSpawn {
  id: string;
  levelId: number;
  char: string; // Single A-Z or a-z character
  isUpper: boolean;
  x: number;
  y: number;
  zOffset?: number;
  absZ?: number;
}

export const LETTER_VALUE_UPPER = 35;
export const LETTER_VALUE_LOWER = 20;

export interface LevelSpec {
  id: number;
  shortLabel: string;
  name: string;
  tagline: string;
  spawn: SpawnId;
  isRace?: boolean;
  skyHex: number;
  fogDensity: number;
  hemiHex: number;
  cans: SprayCanSpawn[];
  letters: LetterSpawn[];
  clearBonusCash: number;
}

const W = COURSE_SPEC.widthM;
const HALF_X = COURSE_SPEC.halfWidthM;
const L = COURSE_SPEC.bowlLengthM;
const TOT_L = COURSE_SPEC.totalLengthM;
const PIPE_LEN = TOT_L - L;
const HALO_Z = COURSE_SPEC.haloRailZ;
const HIGH_LIP_Z = COURSE_SPEC.highLipZ;
const SKY_SOUTH_Z = COURSE_SPEC.brickWallTopZ + 0.85;
const SKY_NORTH_Z = COURSE_SPEC.brickWallTopZ + 1.15;

export const LEVELS: LevelSpec[] = [
  {
    id: 1,
    shortLabel: 'L1',
    name: 'Scrap Bowl',
    tagline: 'Hidden 16 ft junkyard bowl behind the brick wall',
    spawn: 'Bowl',
    skyHex: 0x261d18,
    fogDensity: 0.0042,
    hemiHex: 0xf5c89a,
    clearBonusCash: 50,
    cans: [
      { id: 'l1-1', levelId: 1, color: 'magenta', x: 7.5, y: L * 0.48 },
      { id: 'l1-2', levelId: 1, color: 'cyan', x: HALF_X, y: L * 0.5 },
      { id: 'l1-3', levelId: 1, color: 'lime', x: W - 7.5, y: L * 0.48 },
      { id: 'l1-4', levelId: 1, color: 'amber', x: HALF_X, y: L * 0.24 },
      { id: 'l1-5', levelId: 1, color: 'magenta', x: HALF_X, y: L * 0.76 },
      { id: 'l1-6', levelId: 1, color: 'cyan', x: 5.5, y: L * 0.25 },
      { id: 'l1-7', levelId: 1, color: 'lime', x: W - 5.5, y: L * 0.25 },
      { id: 'l1-8', levelId: 1, color: 'amber', x: W - 1.2, y: L * 0.42 }, // Right beside Skate Shop mat!
      { id: 'l1-9', levelId: 1, color: 'violet', x: 5.5, y: L * 0.75 },
      { id: 'l1-10', levelId: 1, color: 'crimson', x: W - 5.5, y: L * 0.75 },
      // Extra rail spray cans around Halo & Skybridge rails
      { id: 'l1-11', levelId: 1, color: 'cyan', x: 0.4, y: L * 0.36, absZ: HALO_Z + 0.85 },
      { id: 'l1-12', levelId: 1, color: 'magenta', x: 0.4, y: L * 0.68, absZ: HALO_Z + 0.85 },
      { id: 'l1-13', levelId: 1, color: 'lime', x: W - 0.4, y: L * 0.58, absZ: HALO_Z + 0.85 },
      { id: 'l1-14', levelId: 1, color: 'amber', x: HALF_X, y: 0.45, absZ: HALO_Z + 0.85 },
      { id: 'l1-15', levelId: 1, color: 'violet', x: HALF_X, y: L * 0.33, absZ: SKY_SOUTH_Z + 0.85 },
      { id: 'l1-16', levelId: 1, color: 'crimson', x: HALF_X, y: L * 0.67, absZ: SKY_NORTH_Z + 0.85 },
      // Bonus spray cans floating high above the half-pipe lips
      { id: 'l1-17', levelId: 1, color: 'lime', x: 1.4, y: L + PIPE_LEN * 0.5, absZ: HIGH_LIP_Z + 2.2 },
      { id: 'l1-18', levelId: 1, color: 'magenta', x: W - 1.4, y: L + PIPE_LEN * 0.5, absZ: HIGH_LIP_Z + 2.2 },
    ],
    letters: [
      { id: 'l1-lt-1', levelId: 1, char: 'S', isUpper: true, x: HALF_X - 4.5, y: L * 0.38 },
      { id: 'l1-lt-2', levelId: 1, char: 'K', isUpper: true, x: HALF_X + 4.5, y: L * 0.62 },
      { id: 'l1-lt-3', levelId: 1, char: 'A', isUpper: true, x: 0.42, y: L * 0.5, absZ: HALO_Z + 1.0 },
      { id: 'l1-lt-4', levelId: 1, char: 'T', isUpper: true, x: HALF_X, y: L + PIPE_LEN * 0.5, absZ: HIGH_LIP_Z + 3.2 },
      { id: 'l1-lt-5', levelId: 1, char: 'e', isUpper: false, x: HALF_X, y: L * 0.14 },
      { id: 'l1-lt-6', levelId: 1, char: 'g', isUpper: false, x: 8.5, y: L * 0.67, absZ: SKY_NORTH_Z + 0.9 },
      { id: 'l1-lt-7', levelId: 1, char: 'k', isUpper: false, x: W - 8.5, y: L * 0.33, absZ: SKY_SOUTH_Z + 0.9 },
      { id: 'l1-lt-8', levelId: 1, char: 'y', isUpper: false, x: W - 2.2, y: L * 0.55 },
    ],
  },
  {
    id: 2,
    shortLabel: 'L2',
    name: 'Tiger Fence Run',
    tagline: 'Grind the fence rails past the chained tiger',
    spawn: 'Ledge',
    skyHex: 0x2b1d1c,
    fogDensity: 0.0044,
    hemiHex: 0xf5b890,
    clearBonusCash: 75,
    cans: [
      { id: 'l2-1', levelId: 2, color: 'amber', x: HALF_X, y: L + 3.0 },
      { id: 'l2-2', levelId: 2, color: 'crimson', x: HALF_X, y: L - 3.5, zOffset: 1.1 },
      { id: 'l2-3', levelId: 2, color: 'violet', x: HALF_X, y: L * 0.67, absZ: SKY_NORTH_Z + 0.75 },
      { id: 'l2-4', levelId: 2, color: 'magenta', x: HALF_X, y: L * 0.33, absZ: SKY_SOUTH_Z + 0.75 },
      { id: 'l2-5', levelId: 2, color: 'crimson', x: 0.4, y: L * 0.44, absZ: HALO_Z + 0.8 }, // Near tiger!
      { id: 'l2-6', levelId: 2, color: 'violet', x: 0.4, y: L * 0.62, absZ: HALO_Z + 0.8 }, // Near tiger!
      { id: 'l2-7', levelId: 2, color: 'cyan', x: 7.0, y: L * 0.33, absZ: SKY_SOUTH_Z + 0.75 },
      { id: 'l2-8', levelId: 2, color: 'lime', x: W - 7.0, y: L * 0.33, absZ: SKY_SOUTH_Z + 0.75 },
      { id: 'l2-9', levelId: 2, color: 'cyan', x: 7.0, y: L * 0.67, absZ: SKY_NORTH_Z + 0.75 },
      { id: 'l2-10', levelId: 2, color: 'amber', x: W - 0.4, y: L * 0.5, absZ: HALO_Z + 0.8 },
      { id: 'l2-11', levelId: 2, color: 'magenta', x: HALF_X, y: 1.4, absZ: HALO_Z + 0.8 },
      { id: 'l2-12', levelId: 2, color: 'crimson', x: W - 1.2, y: L * 0.42 },
      // Extra dense rail & corner Halo cans
      { id: 'l2-13', levelId: 2, color: 'lime', x: 0.4, y: L * 0.24, absZ: HALO_Z + 0.85 },
      { id: 'l2-14', levelId: 2, color: 'amber', x: 0.4, y: L * 0.82, absZ: HALO_Z + 0.85 },
      { id: 'l2-15', levelId: 2, color: 'cyan', x: W - 0.4, y: L * 0.26, absZ: HALO_Z + 0.85 },
      { id: 'l2-16', levelId: 2, color: 'magenta', x: W - 0.4, y: L * 0.76, absZ: HALO_Z + 0.85 },
      { id: 'l2-17', levelId: 2, color: 'violet', x: W - 7.0, y: L * 0.67, absZ: SKY_NORTH_Z + 0.85 },
      { id: 'l2-18', levelId: 2, color: 'lime', x: HALF_X, y: L * 0.5, absZ: SKY_SOUTH_Z + 0.9 },
      { id: 'l2-19', levelId: 2, color: 'amber', x: 6.2, y: 0.5, absZ: HALO_Z + 0.85 },
      { id: 'l2-20', levelId: 2, color: 'crimson', x: W - 6.2, y: 0.5, absZ: HALO_Z + 0.85 },
      // Above the half-pipe launch cans
      { id: 'l2-21', levelId: 2, color: 'cyan', x: 2.2, y: L + PIPE_LEN * 0.35, absZ: HIGH_LIP_Z + 2.8 },
      { id: 'l2-22', levelId: 2, color: 'magenta', x: W - 2.2, y: L + PIPE_LEN * 0.65, absZ: HIGH_LIP_Z + 2.8 },
    ],
    letters: [
      { id: 'l2-lt-1', levelId: 2, char: 'R', isUpper: true, x: 0.45, y: L * 0.52, absZ: HALO_Z + 1.05 },
      { id: 'l2-lt-2', levelId: 2, char: 'B', isUpper: true, x: W - 0.45, y: L * 0.38, absZ: HALO_Z + 1.05 },
      { id: 'l2-lt-3', levelId: 2, char: 'G', isUpper: true, x: HALF_X, y: L * 0.82, absZ: SKY_NORTH_Z + 1.1 },
      { id: 'l2-lt-4', levelId: 2, char: 'M', isUpper: true, x: HALF_X, y: L * 0.16, absZ: HALO_Z + 1.0 },
      { id: 'l2-lt-5', levelId: 2, char: 'Z', isUpper: true, x: 1.8, y: L + PIPE_LEN * 0.52, absZ: HIGH_LIP_Z + 3.6 },
      { id: 'l2-lt-6', levelId: 2, char: 'a', isUpper: false, x: 4.5, y: L * 0.33, absZ: SKY_SOUTH_Z + 0.9 },
      { id: 'l2-lt-7', levelId: 2, char: 'r', isUpper: false, x: W - 4.5, y: L * 0.67, absZ: SKY_NORTH_Z + 0.9 },
      { id: 'l2-lt-8', levelId: 2, char: 's', isUpper: false, x: HALF_X - 6.0, y: L * 0.5 },
      { id: 'l2-lt-9', levelId: 2, char: 'p', isUpper: false, x: HALF_X + 6.0, y: L * 0.5 },
      { id: 'l2-lt-10', levelId: 2, char: 'q', isUpper: false, x: HALF_X, y: L + 6.0 },
    ],
  },
  {
    id: 3,
    shortLabel: 'L3',
    name: 'High-Pipe Yard',
    tagline: '32 ft mega U-channel and sunset yard lines',
    spawn: 'Pipe',
    skyHex: 0x332016,
    fogDensity: 0.0038,
    hemiHex: 0xfcd39a,
    clearBonusCash: 100,
    cans: [
      { id: 'l3-1', levelId: 3, color: 'lime', x: HALF_X, y: L + PIPE_LEN * 0.5 },
      { id: 'l3-2', levelId: 3, color: 'cyan', x: HALF_X - 2.6, y: L + PIPE_LEN * 0.3 },
      { id: 'l3-3', levelId: 3, color: 'magenta', x: HALF_X + 2.6, y: L + PIPE_LEN * 0.7 },
      { id: 'l3-4', levelId: 3, color: 'amber', x: 3.2, y: L + PIPE_LEN * 0.5 },
      { id: 'l3-5', levelId: 3, color: 'violet', x: W - 3.2, y: L + PIPE_LEN * 0.5 },
      { id: 'l3-6', levelId: 3, color: 'crimson', x: 1.5, y: L + PIPE_LEN * 0.25 },
      { id: 'l3-7', levelId: 3, color: 'crimson', x: W - 1.5, y: L + PIPE_LEN * 0.75 },
      { id: 'l3-8', levelId: 3, color: 'amber', x: HALF_X, y: TOT_L - 2.5 },
      { id: 'l3-9', levelId: 3, color: 'violet', x: 6.5, y: L + PIPE_LEN * 0.85 },
      { id: 'l3-10', levelId: 3, color: 'magenta', x: W - 6.5, y: L + PIPE_LEN * 0.15 },
      { id: 'l3-11', levelId: 3, color: 'cyan', x: HALF_X, y: L * 0.5 },
      { id: 'l3-12', levelId: 3, color: 'lime', x: 0.45, y: L * 0.44, absZ: HALO_Z + 0.8 },
      { id: 'l3-13', levelId: 3, color: 'crimson', x: HALF_X, y: L * 0.67, absZ: SKY_NORTH_Z + 0.75 },
      { id: 'l3-14', levelId: 3, color: 'amber', x: W - 1.2, y: L * 0.42 },
      // Huge spray-paint arc high above the 32 ft half-pipe!
      { id: 'l3-15', levelId: 3, color: 'magenta', x: 0.8, y: L + PIPE_LEN * 0.18, absZ: HIGH_LIP_Z + 2.4 },
      { id: 'l3-16', levelId: 3, color: 'cyan', x: 0.8, y: L + PIPE_LEN * 0.46, absZ: HIGH_LIP_Z + 3.8 },
      { id: 'l3-17', levelId: 3, color: 'lime', x: 0.8, y: L + PIPE_LEN * 0.74, absZ: HIGH_LIP_Z + 2.4 },
      { id: 'l3-18', levelId: 3, color: 'amber', x: W - 0.8, y: L + PIPE_LEN * 0.22, absZ: HIGH_LIP_Z + 2.4 },
      { id: 'l3-19', levelId: 3, color: 'violet', x: W - 0.8, y: L + PIPE_LEN * 0.52, absZ: HIGH_LIP_Z + 3.8 },
      { id: 'l3-20', levelId: 3, color: 'crimson', x: W - 0.8, y: L + PIPE_LEN * 0.8, absZ: HIGH_LIP_Z + 2.4 },
      // Mid-air trough apex cans soaring between the walls
      { id: 'l3-21', levelId: 3, color: 'cyan', x: HALF_X - 5.5, y: L + PIPE_LEN * 0.5, absZ: HIGH_LIP_Z + 4.4 },
      { id: 'l3-22', levelId: 3, color: 'amber', x: HALF_X, y: L + PIPE_LEN * 0.5, absZ: HIGH_LIP_Z + 5.2 },
      { id: 'l3-23', levelId: 3, color: 'magenta', x: HALF_X + 5.5, y: L + PIPE_LEN * 0.5, absZ: HIGH_LIP_Z + 4.4 },
      // Extra rail cans in the lower bowl
      { id: 'l3-24', levelId: 3, color: 'lime', x: W - 0.45, y: L * 0.62, absZ: HALO_Z + 0.85 },
      { id: 'l3-25', levelId: 3, color: 'violet', x: HALF_X, y: L * 0.33, absZ: SKY_SOUTH_Z + 0.85 },
      { id: 'l3-26', levelId: 3, color: 'crimson', x: HALF_X, y: 0.48, absZ: HALO_Z + 0.85 },
    ],
    letters: [
      { id: 'l3-lt-1', levelId: 3, char: 'P', isUpper: true, x: 1.0, y: L + PIPE_LEN * 0.34, absZ: HIGH_LIP_Z + 3.2 },
      { id: 'l3-lt-2', levelId: 3, char: 'D', isUpper: true, x: W - 1.0, y: L + PIPE_LEN * 0.38, absZ: HIGH_LIP_Z + 3.2 },
      { id: 'l3-lt-3', levelId: 3, char: 'X', isUpper: true, x: HALF_X, y: L + PIPE_LEN * 0.25, absZ: HIGH_LIP_Z + 4.5 },
      { id: 'l3-lt-4', levelId: 3, char: 'W', isUpper: true, x: HALF_X, y: L + PIPE_LEN * 0.78, absZ: HIGH_LIP_Z + 4.5 },
      { id: 'l3-lt-5', levelId: 3, char: 'H', isUpper: true, x: 0.45, y: L * 0.68, absZ: HALO_Z + 1.05 },
      { id: 'l3-lt-6', levelId: 3, char: 'N', isUpper: true, x: W - 0.45, y: L * 0.32, absZ: HALO_Z + 1.05 },
      { id: 'l3-lt-7', levelId: 3, char: 'b', isUpper: false, x: HALF_X - 4.2, y: L + PIPE_LEN * 0.42 },
      { id: 'l3-lt-8', levelId: 3, char: 'c', isUpper: false, x: HALF_X + 4.2, y: L + PIPE_LEN * 0.58 },
      { id: 'l3-lt-9', levelId: 3, char: 'f', isUpper: false, x: 4.5, y: L + PIPE_LEN * 0.72 },
      { id: 'l3-lt-10', levelId: 3, char: 'h', isUpper: false, x: W - 4.5, y: L + PIPE_LEN * 0.28 },
      { id: 'l3-lt-11', levelId: 3, char: 'm', isUpper: false, x: 7.0, y: L * 0.33, absZ: SKY_SOUTH_Z + 0.9 },
      { id: 'l3-lt-12', levelId: 3, char: 'z', isUpper: false, x: W - 7.0, y: L * 0.67, absZ: SKY_NORTH_Z + 0.9 },
    ],
  },
  {
    id: 4,
    shortLabel: 'L4',
    name: 'Snake Run Race',
    tagline: 'Head-to-head Dog vs Kitten snake run between two bowls',
    spawn: 'Bowl',
    isRace: true,
    skyHex: 0x2c2017,
    fogDensity: 0.0028,
    hemiHex: 0xfde2a8,
    clearBonusCash: 120,
    cans: [
      { id: 'l4-1', levelId: 4, color: 'magenta', x: getSnakeCenterX(28) - 2.0, y: 28 },
      { id: 'l4-2', levelId: 4, color: 'cyan', x: getSnakeCenterX(36) + 2.2, y: 36 },
      { id: 'l4-3', levelId: 4, color: 'lime', x: getSnakeCenterX(44) - 2.6, y: 44 },
      { id: 'l4-4', levelId: 4, color: 'amber', x: getSnakeCenterX(52) + 2.0, y: 52 },
      { id: 'l4-5', levelId: 4, color: 'violet', x: getSnakeCenterX(60), y: 60 },
      { id: 'l4-6', levelId: 4, color: 'crimson', x: getSnakeCenterX(68) + 2.8, y: 68 },
      { id: 'l4-7', levelId: 4, color: 'magenta', x: getSnakeCenterX(76) - 2.4, y: 76 },
      { id: 'l4-8', levelId: 4, color: 'cyan', x: getSnakeCenterX(84), y: 84 },
      { id: 'l4-9', levelId: 4, color: 'lime', x: getSnakeCenterX(92) + 2.4, y: 92 },
      { id: 'l4-10', levelId: 4, color: 'amber', x: getSnakeCenterX(100) - 2.6, y: 100 },
      { id: 'l4-11', levelId: 4, color: 'violet', x: getSnakeCenterX(108) + 2.0, y: 108 },
      { id: 'l4-12', levelId: 4, color: 'crimson', x: getSnakeCenterX(116) - 2.0, y: 116 },
      { id: 'l4-13', levelId: 4, color: 'magenta', x: getSnakeCenterX(126), y: 126 },
      // Finish Bowl victory cans
      { id: 'l4-14', levelId: 4, color: 'amber', x: SNAKE_SPEC.centerBaseX - 5.2, y: SNAKE_SPEC.finishBowlCenterY + 2.0 },
      { id: 'l4-15', levelId: 4, color: 'cyan', x: SNAKE_SPEC.centerBaseX + 5.2, y: SNAKE_SPEC.finishBowlCenterY + 2.0 },
      { id: 'l4-16', levelId: 4, color: 'lime', x: SNAKE_SPEC.centerBaseX, y: SNAKE_SPEC.finishBowlCenterY + 5.8 },
    ],
    letters: [
      { id: 'l4-lt-1', levelId: 4, char: 'R', isUpper: true, x: getSnakeCenterX(32) + 1.8, y: 32 },
      { id: 'l4-lt-2', levelId: 4, char: 'A', isUpper: true, x: getSnakeCenterX(56) - 1.8, y: 56 },
      { id: 'l4-lt-3', levelId: 4, char: 'C', isUpper: true, x: getSnakeCenterX(80) + 1.8, y: 80 },
      { id: 'l4-lt-4', levelId: 4, char: 'E', isUpper: true, x: getSnakeCenterX(104) - 1.8, y: 104 },
      { id: 'l4-lt-5', levelId: 4, char: 'g', isUpper: false, x: getSnakeCenterX(120) + 1.6, y: 120 },
      { id: 'l4-lt-6', levelId: 4, char: 'o', isUpper: false, x: getSnakeCenterX(132), y: 132 },
      { id: 'l4-lt-7', levelId: 4, char: 'w', isUpper: false, x: SNAKE_SPEC.centerBaseX - 3.5, y: SNAKE_SPEC.finishBowlCenterY + 4.5 },
      { id: 'l4-lt-8', levelId: 4, char: 'n', isUpper: false, x: SNAKE_SPEC.centerBaseX + 3.5, y: SNAKE_SPEC.finishBowlCenterY + 4.5 },
    ],
  },
];

export type UpgradeKey = 'bearings' | 'trucks' | 'wax' | 'magnet';

export interface UpgradeSpec {
  key: UpgradeKey;
  label: string;
  description: string;
  tierLabels: [string, string, string, string];
  costs: [number, number, number]; // Cost in cash ($) for tier 1, 2, 3
  accentHex: string;
}

export const UPGRADE_SPECS: UpgradeSpec[] = [
  {
    key: 'bearings',
    label: 'Bearings',
    description: 'Higher cruise speed & pump boost across bowl and pipe.',
    tierLabels: ['Stock', 'ABEC-7', 'Ceramic', 'Yard Pro'],
    costs: [35, 70, 120],
    accentHex: '#06b6d4',
  },
  {
    key: 'trucks',
    label: 'Spring Trucks',
    description: 'Taller Auto-Ollie launch & bigger air for 540° and flips.',
    tierLabels: ['Stock', 'High-Pop', 'Titan', 'Vert Pro'],
    costs: [40, 80, 130],
    accentHex: '#f59e0b',
  },
  {
    key: 'wax',
    label: 'Rail Wax',
    description: 'Faster grinds, wider rail lock-on, and bonus grind points.',
    tierLabels: ['Dry', 'Paraffin', 'Graphite', 'Mirror'],
    costs: [30, 65, 110],
    accentHex: '#ec4899',
  },
  {
    key: 'magnet',
    label: 'Can Magnet',
    description: 'Pulls nearby spray cans right into your sling bag.',
    tierLabels: ['Base', 'Alley', 'Wide', 'Vacuum'],
    costs: [30, 60, 100],
    accentHex: '#a3e635',
  },
];

export type GearFinishId = 'default' | 'chrome' | 'graffiti' | 'tiger';

export interface GearFinishSpec {
  id: GearFinishId;
  label: string;
  cost: number;
  swatchHex: string;
  accentNum: number;
}

export const GEAR_FINISHES: GearFinishSpec[] = [
  { id: 'default', label: 'Street Classic', cost: 0, swatchHex: '#64748b', accentNum: 0x06b6d4 },
  { id: 'chrome', label: 'Chrome Lowrider', cost: 45, swatchHex: '#e2e8f0', accentNum: 0xe2e8f0 },
  { id: 'graffiti', label: 'Neon Graffiti', cost: 65, swatchHex: '#ec4899', accentNum: 0xec4899 },
  { id: 'tiger', label: 'Golden Tiger', cost: 95, swatchHex: '#f59e0b', accentNum: 0xf59e0b },
];

export interface UpgradeMultipliers {
  speedMult: number;
  popMult: number;
  grindMult: number;
  railSnapBonus: number;
  magnetRadius: number;
}

export interface CollectedLetter {
  id: string;
  char: string;
  isUpper: boolean;
}

export type StencilStyleId = 'wildstyle' | 'bubble' | 'drip' | 'chrome';

export interface StencilStyleSpec {
  id: StencilStyleId;
  label: string;
  description: string;
}

export const STENCIL_STYLES: StencilStyleSpec[] = [
  { id: 'wildstyle', label: 'Wildstyle', description: 'Slanted razor outline with neon overspray' },
  { id: 'bubble', label: 'Bubble', description: 'Thick puffy throw-up with glossy shine' },
  { id: 'drip', label: 'Drip Tag', description: 'Heavy street stencil with wet paint drips' },
  { id: 'chrome', label: 'Chrome Cut', description: 'Metallic horizon fill & dark drop edge' },
];

export interface BillboardTag {
  text: string;
  color: CanColorId;
  bgHex: string;
  style: StencilStyleId;
}

export const BILLBOARD_BACKGROUNDS = [
  { id: 'brick', label: 'Alley Brick', hex: '#2a1814' },
  { id: 'slate', label: 'Steel Slate', hex: '#0f172a' },
  { id: 'concrete', label: 'Raw Concrete', hex: '#27272a' },
  { id: 'night', label: 'Midnight', hex: '#141127' },
] as const;

export const DEFAULT_BILLBOARD_TAGS: Record<number, BillboardTag> = {
  1: { text: 'SKATE', color: 'magenta', bgHex: '#2a1814', style: 'wildstyle' },
  2: { text: 'TIGER', color: 'amber', bgHex: '#0f172a', style: 'drip' },
  3: { text: 'PIPE', color: 'cyan', bgHex: '#27272a', style: 'chrome' },
  4: { text: 'RACE', color: 'lime', bgHex: '#141127', style: 'bubble' },
};

export const REQUIRED_UPPER_LETTERS: string[] = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

export const REQUIRED_LOWER_LETTERS: string[] = 'abcdefghijklmnopqrstuvwxyz'.split('');

export function getLevelsContainingLetter(char: string, isUpper: boolean): string[] {
  const found = LEVELS.filter((lv) =>
    lv.letters.some((l) => l.isUpper === isUpper && l.char === char),
  ).map((lv) => lv.shortLabel);
  return found.length > 0 ? found : ['Can'];
}

export interface LetterChestStatus {
  upperCollected: number;
  upperTotal: number;
  upperComplete: boolean;
  lowerCollected: number;
  lowerTotal: number;
  lowerComplete: boolean;
}

export function getLetterChestStatus(
  chestUpper: string[],
  chestLower: string[],
): LetterChestStatus {
  const upperSet = new Set(chestUpper);
  const lowerSet = new Set(chestLower);
  const upperCollected = REQUIRED_UPPER_LETTERS.filter((c) => upperSet.has(c)).length;
  const lowerCollected = REQUIRED_LOWER_LETTERS.filter((c) => lowerSet.has(c)).length;
  return {
    upperCollected,
    upperTotal: REQUIRED_UPPER_LETTERS.length,
    upperComplete: upperCollected >= REQUIRED_UPPER_LETTERS.length,
    lowerCollected,
    lowerTotal: REQUIRED_LOWER_LETTERS.length,
    lowerComplete: lowerCollected >= REQUIRED_LOWER_LETTERS.length,
  };
}

export interface ShopSaveState {
  cash: number;
  inventory: Record<CanColorId, number>;
  collectedIds: string[]; // IDs across all levels currently collected
  collectedLetterIds: string[]; // IDs of collected graffiti letters
  letterInventory: CollectedLetter[]; // Un-traded letters currently in stash
  letterChestUpper: string[]; // Permanent unique CAPITAL letters collected
  letterChestLower: string[]; // Permanent unique lowercase letters collected
  stencilsUnlocked: boolean; // Unlocked when all unique CAPITAL letters are in the chest
  billboardsUnlocked: boolean; // Unlocked when all unique lowercase letters are in the chest
  billboardTags: Record<number, BillboardTag>; // Saved custom stencil tag per course (1..4)
  clearedLevels: number[];
  upgrades: Record<UpgradeKey, number>; // 0..3
  unlockedFinishes: GearFinishId[];
  equippedFinish: GearFinishId;
  totalCansCollected: number;
  totalCansTraded: number;
  totalLettersCollected: number;
  totalLettersTraded: number;
  bestRaceTimeS: number | null;
}

const SAVE_KEY = 'skatepark_junkyard_save_v1';

export function createEmptyInventory(): Record<CanColorId, number> {
  return {
    magenta: 0,
    cyan: 0,
    lime: 0,
    amber: 0,
    violet: 0,
    crimson: 0,
  };
}

export function createDefaultSaveState(): ShopSaveState {
  return {
    cash: 0,
    inventory: createEmptyInventory(),
    collectedIds: [],
    collectedLetterIds: [],
    letterInventory: [],
    letterChestUpper: [],
    letterChestLower: [],
    stencilsUnlocked: false,
    billboardsUnlocked: false,
    billboardTags: {
      1: { ...DEFAULT_BILLBOARD_TAGS[1] },
      2: { ...DEFAULT_BILLBOARD_TAGS[2] },
      3: { ...DEFAULT_BILLBOARD_TAGS[3] },
      4: { ...DEFAULT_BILLBOARD_TAGS[4] },
    },
    clearedLevels: [],
    upgrades: { bearings: 0, trucks: 0, wax: 0, magnet: 0 },
    unlockedFinishes: ['default'],
    equippedFinish: 'default',
    totalCansCollected: 0,
    totalCansTraded: 0,
    totalLettersCollected: 0,
    totalLettersTraded: 0,
    bestRaceTimeS: null,
  };
}

export function loadSaveState(): ShopSaveState {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return createDefaultSaveState();
    const parsed = JSON.parse(raw) as Partial<ShopSaveState>;
    const collectedLetterIds = Array.isArray(parsed.collectedLetterIds)
      ? parsed.collectedLetterIds
      : [];
    const letterInventory = Array.isArray(parsed.letterInventory) ? parsed.letterInventory : [];

    // Backfill permanent Letter Chest sets from any previously collected letters
    const upperSet = new Set<string>(
      Array.isArray(parsed.letterChestUpper) ? parsed.letterChestUpper : [],
    );
    const lowerSet = new Set<string>(
      Array.isArray(parsed.letterChestLower) ? parsed.letterChestLower : [],
    );
    const idSet = new Set(collectedLetterIds);
    LEVELS.forEach((lv) => {
      lv.letters.forEach((lt) => {
        if (idSet.has(lt.id)) {
          if (lt.isUpper) upperSet.add(lt.char);
          else lowerSet.add(lt.char);
        }
      });
    });
    letterInventory.forEach((lt) => {
      if (lt.isUpper) upperSet.add(lt.char);
      else lowerSet.add(lt.char);
    });

    const letterChestUpper = Array.from(upperSet);
    const letterChestLower = Array.from(lowerSet);
    const status = getLetterChestStatus(letterChestUpper, letterChestLower);
    const mergedTags: Record<number, BillboardTag> = {
      1: { ...DEFAULT_BILLBOARD_TAGS[1], ...(parsed.billboardTags?.[1] ?? {}) },
      2: { ...DEFAULT_BILLBOARD_TAGS[2], ...(parsed.billboardTags?.[2] ?? {}) },
      3: { ...DEFAULT_BILLBOARD_TAGS[3], ...(parsed.billboardTags?.[3] ?? {}) },
      4: { ...DEFAULT_BILLBOARD_TAGS[4], ...(parsed.billboardTags?.[4] ?? {}) },
    };

    return {
      ...createDefaultSaveState(),
      ...parsed,
      inventory: { ...createEmptyInventory(), ...(parsed.inventory ?? {}) },
      upgrades: { bearings: 0, trucks: 0, wax: 0, magnet: 0, ...(parsed.upgrades ?? {}) },
      collectedIds: Array.isArray(parsed.collectedIds) ? parsed.collectedIds : [],
      collectedLetterIds,
      letterInventory,
      letterChestUpper,
      letterChestLower,
      stencilsUnlocked: Boolean(parsed.stencilsUnlocked || status.upperComplete),
      billboardsUnlocked: Boolean(parsed.billboardsUnlocked || status.lowerComplete),
      billboardTags: mergedTags,
      clearedLevels: Array.isArray(parsed.clearedLevels) ? parsed.clearedLevels : [],
      unlockedFinishes: Array.isArray(parsed.unlockedFinishes)
        ? parsed.unlockedFinishes
        : ['default'],
      equippedFinish: parsed.equippedFinish ?? 'default',
    };
  } catch {
    return createDefaultSaveState();
  }
}

export function persistSaveState(state: ShopSaveState) {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function computeUpgradeMultipliers(upgrades: Record<UpgradeKey, number>): UpgradeMultipliers {
  return {
    speedMult: 1 + upgrades.bearings * 0.16,
    popMult: 1 + upgrades.trucks * 0.14,
    grindMult: 1 + upgrades.wax * 0.25,
    railSnapBonus: upgrades.wax * 0.28,
    magnetRadius: 2.0 + upgrades.magnet * 1.4,
  };
}

export function getTotalInventoryCans(inventory: Record<CanColorId, number>): number {
  return CAN_COLORS.reduce((sum, c) => sum + (inventory[c.id] || 0), 0);
}

export function getTotalInventoryValue(inventory: Record<CanColorId, number>): number {
  return CAN_COLORS.reduce((sum, c) => sum + (inventory[c.id] || 0) * c.value, 0);
}

export function getTotalLettersValue(letters: CollectedLetter[]): number {
  return letters.reduce(
    (sum, lt) => sum + (lt.isUpper ? LETTER_VALUE_UPPER : LETTER_VALUE_LOWER),
    0,
  );
}

/** Skate Shop trade-in zone coordinates on the East coping deck right in front of the shack */
export const SKATE_SHOP_POS = {
  deckX: W + 1.15,
  deckY: L * 0.42,
  deckZ: COURSE_SPEC.lowLipZ,
  interactRadius: 4.8,
};
