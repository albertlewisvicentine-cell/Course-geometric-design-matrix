import { COURSE_SPEC } from './courseData';

export interface RailPoint {
  x: number;
  y: number;
  z: number;
}

export interface SuspendedRail {
  id: string;
  label: string;
  trickName: string;
  points: RailPoint[];
  closed: boolean;
  radius: number;
  /** Support stanchion anchors drawn from the brick wall cap or deck up to the rail */
  stanchions: Array<{ from: RailPoint; to: RailPoint }>;
}

export interface NearestRailHit {
  rail: SuspendedRail;
  segmentIndex: number;
  t: number; // 0..1 along segment
  point: RailPoint;
  tangent: RailPoint; // unit vector along segment forward
  dist: number;
}

/**
 * Single source of truth for all suspended grind rails above the enclosed 7 ft brick bowl.
 * Consumed by both Three.js geometry builder and SkateboardPhysics grind collision solver.
 */
export function buildSuspendedRails(): SuspendedRail[] {
  const w = COURSE_SPEC.widthM;
  const l = COURSE_SPEC.bowlLengthM;
  const pad = COURSE_SPEC.deckPadM;
  const halfX = COURSE_SPEC.halfWidthM;
  const wallTopZ = COURSE_SPEC.brickWallTopZ;
  const haloZ = COURSE_SPEC.haloRailZ; // ~5.73 m (above 7 ft brick wall cap)
  const skySouthZ = wallTopZ + 0.85; // ~6.03 m
  const skyNorthZ = wallTopZ + 1.15; // ~6.33 m

  // 1. Halo Perimeter Rail: suspended inside the West, South, and East brick walls
  const haloPoints: RailPoint[] = [];
  const haloStanchions: Array<{ from: RailPoint; to: RailPoint }> = [];
  const inset = 0.28;

  // Construct exact rounded-rectangle path walking W(north->south) -> SW arc -> S(W->E) -> SE arc -> E(south->north)
  const r = COURSE_SPEC.bowlCornerRadiusM;
  const effR = Math.max(1.2, r - inset);
  const yNorthEnd = l - 0.35;
  const xWest = inset;
  const xEast = w - inset;
  const ySouth = inset;
  const arcSteps = 8;

  // West straight (north -> south)
  haloPoints.push({ x: xWest, y: yNorthEnd, z: haloZ });
  haloPoints.push({ x: xWest, y: l * 0.66, z: haloZ });
  haloPoints.push({ x: xWest, y: l * 0.33, z: haloZ });
  // SW corner arc (180° -> 270°)
  for (let i = 0; i <= arcSteps; i++) {
    const a = Math.PI + (i / arcSteps) * (Math.PI * 0.5);
    haloPoints.push({
      x: r + Math.cos(a) * effR,
      y: r + Math.sin(a) * effR,
      z: haloZ,
    });
  }
  // South straight (west -> east)
  haloPoints.push({ x: w * 0.5, y: ySouth, z: haloZ });
  // SE corner arc (270° -> 360°)
  for (let i = 0; i <= arcSteps; i++) {
    const a = Math.PI * 1.5 + (i / arcSteps) * (Math.PI * 0.5);
    haloPoints.push({
      x: w - r + Math.cos(a) * effR,
      y: r + Math.sin(a) * effR,
      z: haloZ,
    });
  }
  // East straight (south -> north)
  haloPoints.push({ x: xEast, y: l * 0.33, z: haloZ });
  haloPoints.push({ x: xEast, y: l * 0.66, z: haloZ });
  haloPoints.push({ x: xEast, y: yNorthEnd, z: haloZ });

  // Cantilever stanchions anchoring Halo Rail directly onto the 7 ft brick backboard wall cap
  const westXWall = -pad + COURSE_SPEC.brickWallThicknessM * 0.5;
  const eastXWall = w + pad - COURSE_SPEC.brickWallThicknessM * 0.5;
  const southYWall = -pad + COURSE_SPEC.brickWallThicknessM * 0.5;

  [0.18, 0.48, 0.79, 0.94].forEach((frac) => {
    const yPos = l * frac;
    haloStanchions.push({
      from: { x: westXWall, y: yPos, z: wallTopZ },
      to: { x: xWest, y: yPos, z: haloZ },
    });
    haloStanchions.push({
      from: { x: eastXWall, y: yPos, z: wallTopZ },
      to: { x: xEast, y: yPos, z: haloZ },
    });
  });
  [w * 0.22, halfX, w * 0.78].forEach((xPos) => {
    haloStanchions.push({
      from: { x: xPos, y: southYWall, z: wallTopZ },
      to: { x: xPos, y: ySouth, z: haloZ },
    });
  });

  // 2. South Cross-Bowl Skybridge Rail (W -> E above bowl)
  const skySouthY = l * 0.33;
  const skySouthRail: SuspendedRail = {
    id: 'sky-south',
    label: 'South Sky Rail',
    trickName: 'Sky Rail Grind',
    closed: false,
    radius: 0.072,
    points: [
      { x: xWest, y: skySouthY, z: skySouthZ },
      { x: halfX, y: skySouthY, z: skySouthZ },
      { x: xEast, y: skySouthY, z: skySouthZ },
    ],
    stanchions: [
      { from: { x: westXWall, y: skySouthY, z: wallTopZ }, to: { x: xWest, y: skySouthY, z: skySouthZ } },
      { from: { x: eastXWall, y: skySouthY, z: wallTopZ }, to: { x: xEast, y: skySouthY, z: skySouthZ } },
    ],
  };

  // 3. North Cross-Bowl Skybridge Rail (W -> E above bowl)
  const skyNorthY = l * 0.67;
  const skyNorthRail: SuspendedRail = {
    id: 'sky-north',
    label: 'North Sky Rail',
    trickName: 'Sky Rail Grind',
    closed: false,
    radius: 0.072,
    points: [
      { x: xWest, y: skyNorthY, z: skyNorthZ },
      { x: halfX, y: skyNorthY, z: skyNorthZ },
      { x: xEast, y: skyNorthY, z: skyNorthZ },
    ],
    stanchions: [
      { from: { x: westXWall, y: skyNorthY, z: wallTopZ }, to: { x: xWest, y: skyNorthY, z: skyNorthZ } },
      { from: { x: eastXWall, y: skyNorthY, z: wallTopZ }, to: { x: xEast, y: skyNorthY, z: skyNorthZ } },
    ],
  };

  // 4. Longitudinal Center Spine Rail (South Halo -> North Transfer Ledge portal)
  const portalLegOffset = COURSE_SPEC.pipeTroughHalfWidthM + 0.9;
  const spineRail: SuspendedRail = {
    id: 'spine-rail',
    label: 'Center Spine Rail',
    trickName: 'Spine Rail Grind',
    closed: false,
    radius: 0.078,
    points: [
      { x: halfX, y: ySouth, z: haloZ },
      { x: halfX, y: skySouthY, z: skySouthZ },
      { x: halfX, y: skyNorthY, z: skyNorthZ },
      { x: halfX, y: l - 0.15, z: haloZ },
    ],
    stanchions: [
      // Portal legs anchored at outer edges of the north drop-in lip flanks (leaving center drop-in clear!)
      { from: { x: halfX - portalLegOffset, y: l - 0.15, z: COURSE_SPEC.lowLipZ }, to: { x: halfX, y: l - 0.15, z: haloZ } },
      { from: { x: halfX + portalLegOffset, y: l - 0.15, z: COURSE_SPEC.lowLipZ }, to: { x: halfX, y: l - 0.15, z: haloZ } },
    ],
  };

  return [
    {
      id: 'halo-rail',
      label: 'Halo Perimeter Rail',
      trickName: 'Halo Rail Grind',
      closed: false,
      radius: 0.07,
      points: haloPoints,
      stanchions: haloStanchions,
    },
    skySouthRail,
    skyNorthRail,
    spineRail,
  ];
}

export const SUSPENDED_RAILS: SuspendedRail[] = buildSuspendedRails();

/**
 * Find the closest point on any suspended rail polyline in 3D diagram coordinates.
 */
export function findNearestSuspendedRail(
  x: number,
  y: number,
  z: number,
  maxDist: number,
): NearestRailHit | null {
  let best: NearestRailHit | null = null;
  let bestDistSq = maxDist * maxDist;

  for (let rIdx = 0; rIdx < SUSPENDED_RAILS.length; rIdx++) {
    const rail = SUSPENDED_RAILS[rIdx];
    const pts = rail.points;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const abx = b.x - a.x;
      const aby = b.y - a.y;
      const abz = b.z - a.z;
      const lenSq = abx * abx + aby * aby + abz * abz;
      if (lenSq < 1e-8) continue;

      const tRaw = ((x - a.x) * abx + (y - a.y) * aby + (z - a.z) * abz) / lenSq;
      const t = tRaw < 0 ? 0 : tRaw > 1 ? 1 : tRaw;
      const px = a.x + abx * t;
      const py = a.y + aby * t;
      const pz = a.z + abz * t;

      const dx = x - px;
      const dy = y - py;
      const dz = z - pz;
      const dSq = dx * dx + dy * dy + dz * dz;

      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        const len = Math.sqrt(lenSq);
        best = {
          rail,
          segmentIndex: i,
          t,
          point: { x: px, y: py, z: pz },
          tangent: { x: abx / len, y: aby / len, z: abz / len },
          dist: Math.sqrt(dSq),
        };
      }
    }
  }

  return best;
}
