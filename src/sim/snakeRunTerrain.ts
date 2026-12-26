import * as THREE from 'three';
import { SlopeMode, SurfaceType } from './courseData';
import { TerrainSample, diagramToThree } from './terrain';
import { JunkyardTextures } from './junkyard';

export const SNAKE_SPEC = {
  centerBaseX: 18.0,
  startBowlCenterY: 11.0,
  startBowlRadius: 11.5,
  startBowlDepth: 3.4,
  startLineY: 17.5,
  finishLineY: 138.0,
  finishBowlCenterY: 150.5,
  finishBowlRadius: 13.5,
  finishBowlDepth: 4.2,
  chuteHalfWidth: 6.4,
  chuteOuterPad: 2.2,
  bankHeight: 4.8,
  startElevZ: 10.6,
  finishElevZ: 0.2,
  totalLengthY: 166.0,
  worldWidthX: 38.0,
};

/** Smooth sweeping 3-turn S-curve centerline for the snake run (meters) */
export function getSnakeCenterX(y: number): number {
  const sStart = SNAKE_SPEC.startBowlCenterY + 5.0;
  const sEnd = SNAKE_SPEC.finishBowlCenterY - 6.0;
  if (y <= sStart) return SNAKE_SPEC.centerBaseX;
  if (y >= sEnd) return SNAKE_SPEC.centerBaseX;
  const t = (y - sStart) / (sEnd - sStart);
  // Smooth ease-in/out envelope so both end bowls connect seamlessly with zero kink
  const env = Math.sin(t * Math.PI);
  const smoothEnv = env * env * (3 - 2 * env);
  return SNAKE_SPEC.centerBaseX + Math.sin(t * Math.PI * 3.0) * 10.8 * smoothEnv;
}

/** Smooth downhill slope connecting the elevated South Start Bowl to the North Finish Bowl */
export function getSnakeBaseZ(y: number): number {
  const sStart = SNAKE_SPEC.startBowlCenterY + 3.0;
  const sEnd = SNAKE_SPEC.finishBowlCenterY - 11.0;
  if (y <= sStart) return SNAKE_SPEC.startElevZ;
  if (y >= sEnd) return SNAKE_SPEC.finishElevZ;
  const t = (y - sStart) / (sEnd - sStart);
  const eased = t * t * (3 - 2 * t);
  return THREE.MathUtils.lerp(SNAKE_SPEC.startElevZ, SNAKE_SPEC.finishElevZ, eased);
}

/** Distance-to-chute height profile (flat speed trough curving steeply into concrete banks) */
function evalChuteHeight(distAbs: number): { h: number; onTransition: boolean; surface: SurfaceType } {
  const flatHalf = 2.6;
  const bankEnd = SNAKE_SPEC.chuteHalfWidth;
  if (distAbs <= flatHalf) {
    return { h: 0, onTransition: false, surface: 'smooth' };
  }
  if (distAbs < bankEnd) {
    const u = (distAbs - flatHalf) / (bankEnd - flatHalf);
    const f = 0.35 * u * u + 0.65 * Math.pow(u, 2.6);
    return { h: SNAKE_SPEC.bankHeight * f, onTransition: true, surface: 'halfpipe' };
  }
  return { h: SNAKE_SPEC.bankHeight, onTransition: false, surface: 'deck' };
}

function evalBowlHeight(
  dx: number,
  dy: number,
  radius: number,
  depth: number,
  baseZ: number,
): { inside: boolean; z: number; onTransition: boolean; rimDist: number } {
  const r = Math.hypot(dx, dy);
  if (r >= radius) {
    return { inside: false, z: baseZ + depth, onTransition: false, rimDist: r - radius };
  }
  const flatR = radius * 0.42;
  if (r <= flatR) {
    return { inside: true, z: baseZ, onTransition: false, rimDist: radius - r };
  }
  const u = (r - flatR) / (radius - flatR);
  const f = 0.32 * u * u + 0.68 * Math.pow(u, 2.6);
  return { inside: true, z: baseZ + depth * f, onTransition: true, rimDist: radius - r };
}

/** Evaluates raw elevation at any (x, y) across Start Bowl, Snake Run Chute, and Finish Bowl */
export function evalSnakeRunZ(x: number, y: number): {
  z: number;
  surface: SurfaceType;
  onTransition: boolean;
  inBowl: boolean;
  nearLip: boolean;
  lipInward: { x: number; y: number };
} {
  // Distance to S-curve chute centerline
  const cx = getSnakeCenterX(y);
  const baseZ = getSnakeBaseZ(y);
  const chuteDist = Math.abs(x - cx);
  const chute = evalChuteHeight(chuteDist);
  const inChuteY = y >= SNAKE_SPEC.startBowlCenterY && y <= SNAKE_SPEC.finishBowlCenterY;
  const chuteZ = baseZ + chute.h;

  // Start Bowl (South elevated circular bowl)
  const sdx = x - SNAKE_SPEC.centerBaseX;
  const sdy = y - SNAKE_SPEC.startBowlCenterY;
  const startBowl = evalBowlHeight(
    sdx,
    sdy,
    SNAKE_SPEC.startBowlRadius,
    SNAKE_SPEC.bankHeight,
    SNAKE_SPEC.startElevZ,
  );

  // Finish Bowl (North giant circular finishing bowl)
  const fdx = x - SNAKE_SPEC.centerBaseX;
  const fdy = y - SNAKE_SPEC.finishBowlCenterY;
  const finishBowl = evalBowlHeight(
    fdx,
    fdy,
    SNAKE_SPEC.finishBowlRadius,
    SNAKE_SPEC.bankHeight + 0.6,
    SNAKE_SPEC.finishElevZ,
  );

  // Blend cleanly where the chute opens into each bowl (take the carved minimum elevation!)
  if (inChuteY && startBowl.inside) {
    const z = Math.min(chuteZ, startBowl.z);
    const useBowl = startBowl.z <= chuteZ;
    return {
      z,
      surface: useBowl ? 'bowl' : chute.surface,
      onTransition: useBowl ? startBowl.onTransition : chute.onTransition,
      inBowl: useBowl,
      nearLip: false,
      lipInward: { x: 0, y: 0 },
    };
  }
  if (inChuteY && finishBowl.inside) {
    const z = Math.min(chuteZ, finishBowl.z);
    const useBowl = finishBowl.z <= chuteZ;
    return {
      z,
      surface: useBowl ? 'bowl' : chute.surface,
      onTransition: useBowl ? finishBowl.onTransition : chute.onTransition,
      inBowl: useBowl,
      nearLip: false,
      lipInward: { x: 0, y: 0 },
    };
  }
  if (startBowl.inside) {
    const sLen = Math.hypot(sdx, sdy) || 1;
    return {
      z: startBowl.z,
      surface: 'bowl',
      onTransition: startBowl.onTransition,
      inBowl: true,
      nearLip: startBowl.rimDist < 0.75 && sdy < 3.0, // Keep mouth into chute open (no accidental auto-ollie)
      lipInward: { x: -sdx / sLen, y: -sdy / sLen },
    };
  }
  if (finishBowl.inside) {
    const fLen = Math.hypot(fdx, fdy) || 1;
    return {
      z: finishBowl.z,
      surface: 'bowl',
      onTransition: finishBowl.onTransition,
      inBowl: true,
      nearLip: finishBowl.rimDist < 0.8 && fdy > -3.5, // Keep mouth from chute open
      lipInward: { x: -fdx / fLen, y: -fdy / fLen },
    };
  }

  return {
    z: chuteZ,
    surface: chute.surface,
    onTransition: chute.onTransition,
    inBowl: false,
    nearLip: false,
    lipInward: { x: 0, y: 0 },
  };
}

/**
 * Drop-in replacement terrain solver for Level 4: Snake Run Race.
 * Mirrors CourseTerrain's sampleAt(x, y) signature with smooth finite-difference normals.
 */
export class SnakeRunTerrain {
  public readonly slopeMode: SlopeMode;
  public readonly isSnakeRun = true;

  constructor(slopeMode: SlopeMode = 'halfpipe-asymmetric') {
    this.slopeMode = slopeMode;
  }

  public sampleAt(x: number, y: number): TerrainSample {
    const center = evalSnakeRunZ(x, y);
    const eps = 0.1;
    const zx1 = evalSnakeRunZ(x + eps, y).z;
    const zx0 = evalSnakeRunZ(x - eps, y).z;
    const zy1 = evalSnakeRunZ(x, y + eps).z;
    const zy0 = evalSnakeRunZ(x, y - eps).z;

    const dzdx = (zx1 - zx0) / (2 * eps);
    const dzdy = (zy1 - zy0) / (2 * eps);
    const nLen = Math.hypot(-dzdx, -dzdy, 1) || 1;
    const nx = -dzdx / nLen;
    const ny = -dzdy / nLen;
    const nz = 1 / nLen;
    const slopeDeg = (Math.acos(THREE.MathUtils.clamp(nz, -1, 1)) * 180) / Math.PI;

    return {
      z: center.z,
      normal: { x: nx, y: ny, z: nz },
      surface: center.surface,
      triangleId: 900 + Math.floor(Math.max(0, y) / 4),
      barycentric: [1, 0, 0],
      slopeDeg,
      insideMesh: true,
      inBowl: center.inBowl,
      inHalfPipe: !center.inBowl && center.onTransition,
      onTransition: center.onTransition,
      nearLip: center.nearLip,
      lipInward: center.lipInward,
    };
  }
}

function createBannerTexture(title: string, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  // Crisp checkered top & bottom racing strips
  const cell = 16;
  for (let x = 0; x < 512; x += cell) {
    ctx.fillStyle = (x / cell) % 2 === 0 ? '#f8fafc' : '#0f172a';
    ctx.fillRect(x, 0, cell, 22);
    ctx.fillStyle = (x / cell) % 2 === 0 ? '#0f172a' : '#f8fafc';
    ctx.fillRect(x, 106, cell, 22);
  }

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 22, 512, 84);
  ctx.font = '900 54px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = accentHex;
  ctx.fillText(title, 256, 65);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function buildRaceArch(yPos: number, baseZ: number, title: string, accentHex: string): THREE.Group {
  const g = new THREE.Group();
  const cx = getSnakeCenterX(yPos);
  const span = SNAKE_SPEC.chuteHalfWidth + 1.1;
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.85 });
  const bannerMat = new THREE.MeshBasicMaterial({
    map: createBannerTexture(title, accentHex),
    side: THREE.DoubleSide,
  });

  [-span, span].forEach((offX) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 9.2, 10), poleMat);
    diagramToThree(cx + offX, yPos, baseZ + 4.4, post.position);
    post.castShadow = true;
    g.add(post);
  });

  const banner = new THREE.Mesh(new THREE.BoxGeometry(span * 2 + 0.6, 2.1, 0.24), bannerMat);
  diagramToThree(cx, yPos, baseZ + 8.1, banner.position);
  banner.castShadow = true;
  g.add(banner);

  // Glowing checkered strip painted flat across the chute floor
  const strip = new THREE.Mesh(
    new THREE.PlaneGeometry(SNAKE_SPEC.chuteHalfWidth * 1.4, 1.35),
    new THREE.MeshBasicMaterial({
      color: accentHex === '#22d3ee' ? 0x22d3ee : 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    }),
  );
  strip.rotation.x = -Math.PI * 0.5;
  diagramToThree(cx, yPos, baseZ + 0.08, strip.position);
  g.add(strip);

  return g;
}

/**
 * Builds the complete 3D Snake Run Race Course: Start Bowl + Banked S-Curve Chute + Finish Bowl,
 * Start/Finish arches, racing lane stripes, tire barrier stacks, scrap floodlights, and Blueprint wireframe.
 */
export function buildSnakeRunGroup(
  textures: JunkyardTextures,
  blueprintTex: THREE.CanvasTexture,
): {
  group: THREE.Group;
  wireMesh: THREE.LineSegments;
  surfaceMat: THREE.MeshStandardMaterial;
  applyTheme: (isJunk: boolean) => void;
} {
  const group = new THREE.Group();
  const minX = 0;
  const maxX = SNAKE_SPEC.worldWidthX;
  const minY = -2.0;
  const maxY = SNAKE_SPEC.totalLengthY + 2.0;
  const segX = 56;
  const segY = 128;

  // Build continuous mesh only spanning the chute + both circular bowls (skips far outer flat void!)
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const idxGrid: number[][] = Array.from({ length: segY + 1 }, () => new Array(segX + 1).fill(-1));

  const isInsidePlayable = (x: number, y: number): boolean => {
    const cx = getSnakeCenterX(y);
    const inChute =
      y >= SNAKE_SPEC.startBowlCenterY - 1.5 &&
      y <= SNAKE_SPEC.finishBowlCenterY + 1.5 &&
      Math.abs(x - cx) <= SNAKE_SPEC.chuteHalfWidth + SNAKE_SPEC.chuteOuterPad;
    const inStart =
      Math.hypot(x - SNAKE_SPEC.centerBaseX, y - SNAKE_SPEC.startBowlCenterY) <=
      SNAKE_SPEC.startBowlRadius + 2.4;
    const inFinish =
      Math.hypot(x - SNAKE_SPEC.centerBaseX, y - SNAKE_SPEC.finishBowlCenterY) <=
      SNAKE_SPEC.finishBowlRadius + 2.6;
    return inChute || inStart || inFinish;
  };

  for (let iy = 0; iy <= segY; iy++) {
    const y = THREE.MathUtils.lerp(minY, maxY, iy / segY);
    for (let ix = 0; ix <= segX; ix++) {
      const x = THREE.MathUtils.lerp(minX, maxX, ix / segX);
      if (!isInsidePlayable(x, y)) continue;
      const z = evalSnakeRunZ(x, y).z;
      const vIdx = positions.length / 3;
      idxGrid[iy][ix] = vIdx;
      positions.push(x, z, -y);
      uvs.push(x * 0.14, y * 0.14);
    }
  }

  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = idxGrid[iy][ix];
      const b = idxGrid[iy][ix + 1];
      const c = idxGrid[iy + 1][ix];
      const d = idxGrid[iy + 1][ix + 1];
      if (a >= 0 && b >= 0 && c >= 0 && d >= 0) {
        indices.push(a, b, d, a, d, c);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const surfaceMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    color: 0xd4cdc0,
    roughness: 0.82,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, surfaceMat);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  group.add(mesh);

  // Blueprint wireframe overlay
  const wireMesh = new THREE.LineSegments(
    new THREE.WireframeGeometry(geo),
    new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.36 }),
  );
  group.add(wireMesh);

  // Glowing painted racing centerline & edge bank curb stripes along the S-curve
  const centerLinePts: THREE.Vector3[] = [];
  for (let y = SNAKE_SPEC.startLineY; y <= SNAKE_SPEC.finishLineY; y += 2.0) {
    const cx = getSnakeCenterX(y);
    const z = evalSnakeRunZ(cx, y).z + 0.07;
    centerLinePts.push(diagramToThree(cx, y, z));
  }
  const centerLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(centerLinePts),
    new THREE.LineBasicMaterial({ color: 0xfacc15 }),
  );
  group.add(centerLine);

  // Start & Finish Checkered Arches
  group.add(
    buildRaceArch(
      SNAKE_SPEC.startLineY,
      getSnakeBaseZ(SNAKE_SPEC.startLineY),
      'START',
      '#22d3ee',
    ),
  );
  group.add(
    buildRaceArch(
      SNAKE_SPEC.finishLineY,
      getSnakeBaseZ(SNAKE_SPEC.finishLineY),
      'FINISH',
      '#facc15',
    ),
  );

  // Junkyard tire barrier stacks & floodlight poles lining the outer S-curve berms
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1c, roughness: 0.94 });
  const tireGeo = new THREE.TorusGeometry(0.45, 0.17, 8, 14);
  tireGeo.rotateX(Math.PI / 2);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x3f3f46, roughness: 0.5, metalness: 0.72 });
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });

  const junkProps = new THREE.Group();
  for (let y = 24; y <= 132; y += 18) {
    const cx = getSnakeCenterX(y);
    const edgeZ = getSnakeBaseZ(y) + SNAKE_SPEC.bankHeight;
    [-1, 1].forEach((side) => {
      const tx = cx + side * (SNAKE_SPEC.chuteHalfWidth + 1.15);
      for (let h = 0; h < 2; h++) {
        const tire = new THREE.Mesh(tireGeo, tireMat);
        diagramToThree(tx, y, edgeZ + 0.18 + h * 0.34, tire.position);
        tire.castShadow = true;
        junkProps.add(tire);
      }
    });
  }

  // Tall sodium floodlights illuminating the Start Bowl, mid S-curve, and Finish Bowl
  [
    [SNAKE_SPEC.centerBaseX - 14.5, SNAKE_SPEC.startBowlCenterY, SNAKE_SPEC.startElevZ],
    [SNAKE_SPEC.centerBaseX + 14.5, 62, 6.2],
    [SNAKE_SPEC.centerBaseX - 14.5, 108, 2.8],
    [SNAKE_SPEC.centerBaseX + 15.5, SNAKE_SPEC.finishBowlCenterY, SNAKE_SPEC.finishElevZ],
  ].forEach(([px, py, pz]) => {
    const h = 15.5;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, h, 8), poleMat);
    diagramToThree(px, py, pz + h * 0.5, pole.position);
    junkProps.add(pole);

    const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.24, 0.6), lampMat);
    diagramToThree(px, py, pz + h, lamp.position);
    junkProps.add(lamp);
  });

  // Painted red-white safety curb blocks outside both end bowls
  const curbRed = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.72 });
  const curbWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.72 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    if (Math.sin(a) < -0.55) continue; // Keep chute entrance open
    const fx = SNAKE_SPEC.centerBaseX + Math.cos(a) * (SNAKE_SPEC.finishBowlRadius + 0.5);
    const fy = SNAKE_SPEC.finishBowlCenterY + Math.sin(a) * (SNAKE_SPEC.finishBowlRadius + 0.5);
    const block = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.55, 0.65),
      i % 2 === 0 ? curbRed : curbWhite,
    );
    diagramToThree(fx, fy, SNAKE_SPEC.finishElevZ + SNAKE_SPEC.bankHeight + 0.85, block.position);
    block.rotation.y = -a + Math.PI * 0.5;
    junkProps.add(block);
  }

  group.add(junkProps);

  const applyTheme = (isJunk: boolean) => {
    surfaceMat.map = isJunk ? textures.concrete : blueprintTex;
    surfaceMat.color.setHex(isJunk ? 0xd4cdc0 : 0xffffff);
    surfaceMat.roughness = isJunk ? 0.82 : 0.55;
    surfaceMat.needsUpdate = true;
    wireMesh.visible = !isJunk;
    junkProps.visible = isJunk;
  };
  applyTheme(true);

  return { group, wireMesh, surfaceMat, applyTheme };
}
