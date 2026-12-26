export type SlopeMode = 'halfpipe-asymmetric' | 'halfpipe-symmetric';
export type LevelTheme = 'junkyard' | 'blueprint';
export type CharacterId = 'dog' | 'kitten';
export type SurfaceType = 'smooth' | 'bowl' | 'halfpipe' | 'deck';

export interface CourseNode {
  id: string;
  label: string;
  feature: string;
  skateRole: string;
  x: number; // Diagram X (width, meters; 45 ft = 13.72 m)
  y: number; // Diagram Y (length, meters; 120 ft = 36.58 m)
  z: number; // Diagram Z (elevation, meters; 30 ft = 9.14 m)
  w: 1;
}

export const FT_TO_M = 0.3048;

// Exact dimensions: 90 ft wide, two 120 ft sections (Bowl 16 ft deep, Half-Pipe 32 ft high) — 2× linear / 4× area
export const COURSE_SPEC = {
  widthFt: 90.0,
  totalLengthFt: 240.0,
  sectionLengthFt: 120.0,
  bowlDepthFt: 16.0,
  pipeHeightFt: 32.0,
  highLipFt: 48.0, // 16 ft bowl lip + 32 ft half-pipe wall height
  widthM: 90.0 * FT_TO_M, // 27.432 m
  halfWidthM: 45.0 * FT_TO_M, // 13.716 m
  bowlLengthM: 120.0 * FT_TO_M, // 36.576 m
  totalLengthM: 240.0 * FT_TO_M, // 73.152 m
  lowLipZ: 16.0 * FT_TO_M, // 4.8768 m (16 ft bowl depth / drop-in ledge)
  highLipZ: 48.0 * FT_TO_M, // 14.6304 m (32 ft high half-pipe walls above 16 ft trough)
  midZ: 8.0 * FT_TO_M, // 2.4384 m
  bowlCornerRadiusM: 7.2, // curved radial corner fillet
  bowlTransWidthM: 6.8, // ~22.3 ft curved quarter-pipe transition
  pipeTroughHalfWidthM: 3.4, // ~22.3 ft flat bottom centered at X = 13.716 m
  deckPadM: 2.6, // wide outer coping deck walkway
  brickWallHeightFt: 7.0,
  brickWallHeightM: 7.0 * FT_TO_M, // 2.1336 m
  brickWallTopZ: 16.0 * FT_TO_M + 7.0 * FT_TO_M, // 7.0104 m (7 ft above 16 ft bowl deck)
  brickWallThicknessM: 0.38, // double-wythe brick backboard masonry
  haloRailZ: 16.0 * FT_TO_M + 7.0 * FT_TO_M + 0.55, // 7.5604 m (suspended above 7 ft brick wall)
};

export const COURSE_NODES: CourseNode[] = [
  {
    id: 'N1',
    label: 'Bowl Center',
    feature: 'Lower Bowl Bottom Center',
    skateRole: '16 ft deep basin floor',
    x: 13.72,
    y: 18.29,
    z: 0.0,
    w: 1,
  },
  {
    id: 'N2',
    label: 'Bowl Left Lip',
    feature: 'Bowl Lower Left Lip',
    skateRole: '16 ft coping air',
    x: 0.0,
    y: 0.0,
    z: 4.88,
    w: 1,
  },
  {
    id: 'N3',
    label: 'Bowl Right Lip',
    feature: 'Bowl Lower Right Lip',
    skateRole: '16 ft coping air',
    x: 27.43,
    y: 0.0,
    z: 4.88,
    w: 1,
  },
  {
    id: 'N4',
    label: 'Bowl Mid Lip',
    feature: 'Bowl Mid-Left Transition',
    skateRole: '8 ft radial transition',
    x: 0.0,
    y: 18.29,
    z: 2.44,
    w: 1,
  },
  {
    id: 'N5',
    label: 'Drop Ledge Center',
    feature: 'Drop Ledge Center',
    skateRole: '16 ft transfer drop-in',
    x: 13.72,
    y: 36.58,
    z: 4.88,
    w: 1,
  },
  {
    id: 'N6',
    label: 'Drop Left Edge',
    feature: 'Drop Left Edge',
    skateRole: 'Left deck junction',
    x: 0.0,
    y: 36.58,
    z: 4.88,
    w: 1,
  },
  {
    id: 'N7',
    label: 'Drop Right Edge',
    feature: 'Drop Right Edge',
    skateRole: 'Right deck junction',
    x: 27.43,
    y: 36.58,
    z: 4.88,
    w: 1,
  },
  {
    id: 'N8',
    label: 'Pipe Mid-Bottom',
    feature: 'Half-Pipe Center Bottom',
    skateRole: 'U-channel trough',
    x: 13.72,
    y: 54.86,
    z: 4.88,
    w: 1,
  },
  {
    id: 'N9',
    label: 'Pipe Upper Left',
    feature: 'Upper Half-Pipe Left Lip',
    skateRole: '32 ft vert wall lip',
    x: 0.0,
    y: 73.15,
    z: 14.63,
    w: 1,
  },
  {
    id: 'N10',
    label: 'Pipe Upper Right',
    feature: 'Upper Half-Pipe Right Lip',
    skateRole: '32 ft vert wall lip',
    x: 27.43,
    y: 73.15,
    z: 14.63,
    w: 1,
  },
];

export const NODE_MAP: Record<string, CourseNode> = Object.fromEntries(
  COURSE_NODES.map((n) => [n.id, n]),
);

export const SURFACE_FRICTION: Record<SurfaceType, number> = {
  smooth: 0.015,
  bowl: 0.014,
  halfpipe: 0.013,
  deck: 0.022,
};

export const SURFACE_LABELS: Record<SurfaceType, string> = {
  smooth: 'Smooth Concrete',
  bowl: '16 ft Sunken Bowl',
  halfpipe: '32 ft Half-Pipe',
  deck: 'Coping Deck',
};

export const GRAVITY = 9.81;
export const SKATER_HEIGHT_M = 1.74; // 5.7 ft tall rider (~6.1 ft on board)
export const MODEL_SCALE_K = 0.02; // 1:50

export function getScaleTransformCoords(node: CourseNode, k: number) {
  return {
    x: node.x * k,
    y: node.y * k,
    z: node.z * k,
  };
}
