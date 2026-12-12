export type SlopeMode = 'halfpipe-asymmetric' | 'halfpipe-symmetric';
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

// Exact dimensions: 45 ft wide, two 60 ft sections (Bowl 10 ft deep, Half-Pipe 20 ft high)
export const COURSE_SPEC = {
  widthFt: 45.0,
  totalLengthFt: 120.0,
  sectionLengthFt: 60.0,
  bowlDepthFt: 10.0,
  pipeHeightFt: 20.0,
  highLipFt: 30.0, // 10 ft bowl lip + 20 ft half-pipe wall height
  widthM: 45.0 * FT_TO_M, // 13.716 m
  halfWidthM: 22.5 * FT_TO_M, // 6.858 m
  bowlLengthM: 60.0 * FT_TO_M, // 18.288 m
  totalLengthM: 120.0 * FT_TO_M, // 36.576 m
  lowLipZ: 10.0 * FT_TO_M, // 3.048 m (10 ft bowl depth / drop-in ledge)
  highLipZ: 30.0 * FT_TO_M, // 9.144 m (20 ft high half-pipe walls above 10 ft trough)
  midZ: 5.0 * FT_TO_M, // 1.524 m
  bowlCornerRadiusM: 3.6, // curved radial corner fillet
  bowlTransWidthM: 3.6, // ~11.8 ft curved quarter-pipe transition
  pipeTroughHalfWidthM: 1.35, // ~8.9 ft flat bottom centered at X = 6.858 m
  deckPadM: 1.5, // outer coping deck walkway
};

export const COURSE_NODES: CourseNode[] = [
  {
    id: 'N1',
    label: 'Bowl Center',
    feature: 'Lower Bowl Bottom Center',
    skateRole: '10 ft deep basin floor',
    x: 6.86,
    y: 9.14,
    z: 0.0,
    w: 1,
  },
  {
    id: 'N2',
    label: 'Bowl Left Lip',
    feature: 'Bowl Lower Left Lip',
    skateRole: '10 ft coping air',
    x: 0.0,
    y: 0.0,
    z: 3.05,
    w: 1,
  },
  {
    id: 'N3',
    label: 'Bowl Right Lip',
    feature: 'Bowl Lower Right Lip',
    skateRole: '10 ft coping air',
    x: 13.72,
    y: 0.0,
    z: 3.05,
    w: 1,
  },
  {
    id: 'N4',
    label: 'Bowl Mid Lip',
    feature: 'Bowl Mid-Left Transition',
    skateRole: '5 ft radial transition',
    x: 0.0,
    y: 9.14,
    z: 1.52,
    w: 1,
  },
  {
    id: 'N5',
    label: 'Drop Ledge Center',
    feature: 'Drop Ledge Center',
    skateRole: '10 ft transfer drop-in',
    x: 6.86,
    y: 18.29,
    z: 3.05,
    w: 1,
  },
  {
    id: 'N6',
    label: 'Drop Left Edge',
    feature: 'Drop Left Edge',
    skateRole: 'Left deck junction',
    x: 0.0,
    y: 18.29,
    z: 3.05,
    w: 1,
  },
  {
    id: 'N7',
    label: 'Drop Right Edge',
    feature: 'Drop Right Edge',
    skateRole: 'Right deck junction',
    x: 13.72,
    y: 18.29,
    z: 3.05,
    w: 1,
  },
  {
    id: 'N8',
    label: 'Pipe Mid-Bottom',
    feature: 'Half-Pipe Center Bottom',
    skateRole: 'U-channel trough',
    x: 6.86,
    y: 27.43,
    z: 3.05,
    w: 1,
  },
  {
    id: 'N9',
    label: 'Pipe Upper Left',
    feature: 'Upper Half-Pipe Left Lip',
    skateRole: '20 ft vert wall lip',
    x: 0.0,
    y: 36.58,
    z: 9.14,
    w: 1,
  },
  {
    id: 'N10',
    label: 'Pipe Upper Right',
    feature: 'Upper Half-Pipe Right Lip',
    skateRole: '20 ft vert wall lip',
    x: 13.72,
    y: 36.58,
    z: 9.14,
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
  bowl: '10 ft Sunken Bowl',
  halfpipe: '20 ft Half-Pipe',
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
