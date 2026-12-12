import * as THREE from 'three';
import { COURSE_SPEC, SlopeMode, SurfaceType } from './courseData';

export interface TerrainSample {
  z: number;
  normal: { x: number; y: number; z: number };
  surface: SurfaceType;
  triangleId: number;
  barycentric: [number, number, number];
  slopeDeg: number;
  insideMesh: boolean;
  inBowl: boolean;
  inHalfPipe: boolean;
  onTransition: boolean;
  nearLip: boolean;
  lipInward: { x: number; y: number };
}

// Map diagram coordinates (X across, Y along channel, Z elevation) to right-handed Three.js (X, Y_up, Z)
export function diagramToThree(x: number, y: number, z: number, target = new THREE.Vector3()): THREE.Vector3 {
  return target.set(x, z, -y);
}

export function diagramNormalToThree(nx: number, ny: number, nz: number, target = new THREE.Vector3()): THREE.Vector3 {
  return target.set(nx, nz, -ny).normalize();
}

export function evalBowlSDF(x: number, y: number) {
  const cx = COURSE_SPEC.halfWidthM;
  const cy = COURSE_SPEC.bowlLengthM * 0.5;
  const hx = COURSE_SPEC.halfWidthM;
  const hy = COURSE_SPEC.bowlLengthM * 0.5;
  const cr = COURSE_SPEC.bowlCornerRadiusM;

  const dxCore = Math.abs(x - cx) - (hx - cr);
  const dyCore = Math.abs(y - cy) - (hy - cr);

  const ax = Math.max(dxCore, 0);
  const ay = Math.max(dyCore, 0);
  const outsideCore = Math.hypot(ax, ay);
  const insideCore = Math.min(Math.max(dxCore, dyCore), 0);
  const distFromCore = outsideCore + insideCore;

  // Distance inward from the bowl rim lip (> 0 inside bowl, <= 0 on outer deck)
  const dFromLip = cr - distFromCore;

  let outX = 0;
  let outY = 0;
  if (outsideCore > 1e-6) {
    outX = ((x >= cx ? 1 : -1) * ax) / outsideCore;
    outY = ((y >= cy ? 1 : -1) * ay) / outsideCore;
  } else if (dxCore > dyCore) {
    outX = x >= cx ? 1 : -1;
  } else {
    outY = y >= cy ? 1 : -1;
  }

  return { dFromLip, outX, outY };
}

export function evalHalfPipeCrossSection(x: number, slopeMode: SlopeMode): { z: number; dzdx: number } {
  const halfX = COURSE_SPEC.halfWidthM;
  const troughHalf = COURSE_SPEC.pipeTroughHalfWidthM;
  const leftEdge = halfX - troughHalf; // ~5.51 m
  const rightEdge = halfX + troughHalf; // ~8.21 m
  const baseZ = COURSE_SPEC.lowLipZ; // 10 ft = 3.048 m
  const rise = COURSE_SPEC.highLipZ - COURSE_SPEC.lowLipZ; // 20 ft = 6.096 m

  if (x <= 0) {
    return { z: COURSE_SPEC.highLipZ, dzdx: 0 };
  }
  if (x >= COURSE_SPEC.widthM) {
    return { z: COURSE_SPEC.highLipZ, dzdx: 0 };
  }
  if (x >= leftEdge && x <= rightEdge) {
    return { z: baseZ, dzdx: 0 };
  }

  if (x < leftEdge) {
    const span = leftEdge;
    const u = THREE.MathUtils.clamp((leftEdge - x) / span, 0, 1);
    // Smooth concave 20 ft transition reaching ~68° near the left coping lip
    const f = 0.55 * u * u + 0.45 * Math.pow(u, 2.5);
    const dfdu = 1.10 * u + 1.125 * Math.pow(u, 1.5);
    const z = baseZ + rise * f;
    const dzdx = -(rise * dfdu) / span;
    return { z, dzdx };
  }

  const span = COURSE_SPEC.widthM - rightEdge;
  const u = THREE.MathUtils.clamp((x - rightEdge) / span, 0, 1);
  if (slopeMode === 'halfpipe-symmetric') {
    const f = 0.55 * u * u + 0.45 * Math.pow(u, 2.5);
    const dfdu = 1.10 * u + 1.125 * Math.pow(u, 1.5);
    const z = baseZ + rise * f;
    const dzdx = (rise * dfdu) / span;
    return { z, dzdx };
  }
  // Steeper ~76° right 20 ft vert transition
  const f = 0.20 * u * u + 0.80 * Math.pow(u, 4.0);
  const dfdu = 0.40 * u + 3.20 * Math.pow(u, 3.0);
  const z = baseZ + rise * f;
  const dzdx = (rise * dfdu) / span;
  return { z, dzdx };
}

export function getBowlRimPoint(t: number): { x: number; y: number; outX: number; outY: number } {
  const w = COURSE_SPEC.widthM;
  const l = COURSE_SPEC.bowlLengthM;
  const r = COURSE_SPEC.bowlCornerRadiusM;
  const straightX = w - 2 * r;
  const straightY = l - 2 * r;
  const cornerArc = 0.5 * Math.PI * r;
  const total = 2 * straightX + 2 * straightY + 4 * cornerArc;
  let d = (((t % 1) + 1) % 1) * total;

  if (d < straightX) {
    return { x: r + d, y: 0, outX: 0, outY: -1 };
  }
  d -= straightX;

  if (d < cornerArc) {
    const a = -Math.PI * 0.5 + (d / cornerArc) * (Math.PI * 0.5);
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    return { x: w - r + ux * r, y: r + uy * r, outX: ux, outY: uy };
  }
  d -= cornerArc;

  if (d < straightY) {
    return { x: w, y: r + d, outX: 1, outY: 0 };
  }
  d -= straightY;

  if (d < cornerArc) {
    const a = (d / cornerArc) * (Math.PI * 0.5);
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    return { x: w - r + ux * r, y: l - r + uy * r, outX: ux, outY: uy };
  }
  d -= cornerArc;

  if (d < straightX) {
    return { x: w - r - d, y: l, outX: 0, outY: 1 };
  }
  d -= straightX;

  if (d < cornerArc) {
    const a = Math.PI * 0.5 + (d / cornerArc) * (Math.PI * 0.5);
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    return { x: r + ux * r, y: l - r + uy * r, outX: ux, outY: uy };
  }
  d -= cornerArc;

  if (d < straightY) {
    return { x: 0, y: l - r - d, outX: -1, outY: 0 };
  }
  d -= straightY;

  const a = Math.PI + (d / cornerArc) * (Math.PI * 0.5);
  const ux = Math.cos(a);
  const uy = Math.sin(a);
  return { x: r + ux * r, y: r + uy * r, outX: ux, outY: uy };
}

export class CourseTerrain {
  public readonly slopeMode: SlopeMode;

  constructor(slopeMode: SlopeMode = 'halfpipe-asymmetric') {
    this.slopeMode = slopeMode;
  }

  public sampleAt(x: number, y: number): TerrainSample {
    const pad = COURSE_SPEC.deckPadM;
    const minX = -pad;
    const maxX = COURSE_SPEC.widthM + pad;
    const minY = -pad;
    const maxY = COURSE_SPEC.totalLengthM + pad;
    const insideMesh = x >= minX && x <= maxX && y >= minY && y <= maxY;

    // Region B: Upper Half-Pipe Section (Y >= 18.29 m, 60..120 ft)
    if (y >= COURSE_SPEC.bowlLengthM) {
      const { z, dzdx } = evalHalfPipeCrossSection(x, this.slopeMode);
      const nLen = Math.hypot(-dzdx, 0, 1);
      const normal = {
        x: -dzdx / nLen,
        y: 0,
        z: 1 / nLen,
      };
      const slopeDeg = (Math.acos(THREE.MathUtils.clamp(normal.z, -1, 1)) * 180) / Math.PI;
      const inPipeChannel = x >= 0 && x <= COURSE_SPEC.widthM && y <= COURSE_SPEC.totalLengthM;
      const onTransition = inPipeChannel && slopeDeg > 2;

      let nearLip = false;
      let lipInward = { x: 0, y: 0 };
      if (inPipeChannel) {
        if (x <= 0.6) {
          nearLip = true;
          lipInward = { x: 1, y: 0 };
        } else if (x >= COURSE_SPEC.widthM - 0.6) {
          nearLip = true;
          lipInward = { x: -1, y: 0 };
        } else if (y >= COURSE_SPEC.totalLengthM - 0.6) {
          nearLip = true;
          lipInward = { x: 0, y: -1 };
        }
      }

      return {
        z,
        normal,
        surface: inPipeChannel ? 'halfpipe' : 'deck',
        triangleId: inPipeChannel ? (slopeDeg > 2 ? 202 : 201) : 200,
        barycentric: [1, 0, 0],
        slopeDeg,
        insideMesh,
        inBowl: false,
        inHalfPipe: inPipeChannel,
        onTransition,
        nearLip,
        lipInward,
      };
    }

    // Region A: Lower 10 ft Deep Sunken Bowl Section (Y < 18.29 m, 0..60 ft)
    const { dFromLip, outX, outY } = evalBowlSDF(x, y);
    const transW = COURSE_SPEC.bowlTransWidthM;

    if (dFromLip > 0) {
      if (dFromLip >= transW) {
        return {
          z: 0.0,
          normal: { x: 0, y: 0, z: 1 },
          surface: 'bowl',
          triangleId: 100,
          barycentric: [1, 0, 0],
          slopeDeg: 0,
          insideMesh,
          inBowl: true,
          inHalfPipe: false,
          onTransition: false,
          nearLip: false,
          lipInward: { x: 0, y: 0 },
        };
      }

      // Curved quarter-pipe transition from Z=0 up to 10 ft (3.048 m) rim lip
      const s = transW - dFromLip;
      const u = THREE.MathUtils.clamp(s / transW, 0, 1);
      const radArg = Math.max(0, 1 - u * u);
      const z = COURSE_SPEC.lowLipZ * (1 - Math.sqrt(radArg));
      const rawSlope = radArg > 1e-4 ? (COURSE_SPEC.lowLipZ / transW) * (u / Math.sqrt(radArg)) : 4.5;
      const dzdr = Math.min(4.5, rawSlope);
      const dzdx = dzdr * outX;
      const dzdy = dzdr * outY;
      const nLen = Math.hypot(-dzdx, -dzdy, 1);
      const normal = {
        x: -dzdx / nLen,
        y: -dzdy / nLen,
        z: 1 / nLen,
      };
      const slopeDeg = (Math.acos(THREE.MathUtils.clamp(normal.z, -1, 1)) * 180) / Math.PI;

      return {
        z,
        normal,
        surface: 'bowl',
        triangleId: 101,
        barycentric: [1 - u, u, 0],
        slopeDeg,
        insideMesh,
        inBowl: true,
        inHalfPipe: false,
        onTransition: true,
        nearLip: dFromLip <= 0.6,
        lipInward: { x: -outX, y: -outY },
      };
    }

    // Outer Coping Deck around Lower Bowl (Z = 10 ft / 3.048 m)
    return {
      z: COURSE_SPEC.lowLipZ,
      normal: { x: 0, y: 0, z: 1 },
      surface: 'deck',
      triangleId: 102,
      barycentric: [1, 0, 0],
      slopeDeg: 0,
      insideMesh,
      inBowl: false,
      inHalfPipe: false,
      onTransition: false,
      nearLip: false,
      lipInward: { x: 0, y: 0 },
    };
  }
}
