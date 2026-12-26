import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CharacterId,
  COURSE_NODES,
  COURSE_SPEC,
  LevelTheme,
  SlopeMode,
} from '../sim/courseData';
import {
  PhysicsTelemetry,
  SkateboardPhysics,
  SkaterInput,
  SpawnId,
} from '../sim/physics';
import {
  CourseTerrain,
  diagramNormalToThree,
  diagramToThree,
  evalHalfPipeCrossSection,
  getBowlRimPoint,
} from '../sim/terrain';
import { SkateAudioEngine } from '../sim/audio';
import { SUSPENDED_RAILS } from '../sim/rails';
import {
  buildGuardDogOnChain,
  buildJunkyardEnvironment,
  createJunkyardTextures,
} from '../sim/junkyard';
import {
  SNAKE_SPEC,
  SnakeRunTerrain,
  buildSnakeRunGroup,
  getSnakeCenterX,
} from '../sim/snakeRunTerrain';
import {
  buildJunkyardSkateShop,
  createLetterManager,
  createSprayCanManager,
} from '../sim/skateShop';
import {
  BillboardTag,
  CAN_COLOR_MAP,
  DEFAULT_BILLBOARD_TAGS,
  GEAR_FINISHES,
  GearFinishId,
  LEVELS,
  LetterSpawn,
  REQUIRED_LOWER_LETTERS,
  REQUIRED_UPPER_LETTERS,
  SprayCanSpawn,
  UpgradeMultipliers,
  getLetterChestStatus,
} from '../sim/gameData';
import { buildCourseBillboard } from '../sim/billboard';

import { buildRollerbladingKitten } from '../sim/kittenRig';
import { buildSkateboardingDog } from '../sim/dogRig';

export type CameraMode = 'chase' | 'orbit' | 'blueprint' | 'helmet';

export interface ViewportOverlays {
  showWireframe: boolean;
  showNormals: boolean;
  showTrajectory: boolean;
  showNodes: boolean;
}

export interface RaceTelemetry {
  active: boolean;
  countdown: number;
  elapsedS: number;
  playerProgress: number;
  rivalProgress: number;
  playerPlace: 1 | 2;
  finished: boolean;
  winner: 'player' | 'rival' | null;
  playerName: string;
  rivalName: string;
}

interface CourseViewportProps {
  slopeMode: SlopeMode;
  levelTheme: LevelTheme;
  character: CharacterId;
  activeLevelId: number;
  collectedIds: string[];
  collectedLetterIds: string[];
  canResetSeq: number;
  raceResetSeq?: number;
  upgrades: UpgradeMultipliers;
  equippedFinish: GearFinishId;
  shopPurchaseSeq: number;
  letterChestUpper: string[];
  letterChestLower: string[];
  stencilsUnlocked: boolean;
  billboardsUnlocked: boolean;
  billboardTags: Record<number, BillboardTag>;
  scaleFactor: number;
  cameraMode: CameraMode;
  overlays: ViewportOverlays;
  selectedNodeId: string | null;
  spawnTrigger: { id: SpawnId; seq: number };
  audioEnabled: boolean;
  onTelemetry: (t: PhysicsTelemetry) => void;
  onSelectNode: (nodeId: string) => void;
  onCollectCan: (can: SprayCanSpawn, isRespawn?: boolean) => void;
  onCollectLetter: (letter: LetterSpawn, isRespawn?: boolean) => void;
  onNearShopChange: (near: boolean) => void;
  onRaceTelemetry?: (r: RaceTelemetry) => void;
  onRaceFinish?: (winner: 'player' | 'rival', timeS: number) => void;
  mobileInputRef: React.MutableRefObject<SkaterInput>;
}

// Pre-allocated scratch helpers (zero GC inside animation loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _vFwdNeg = new THREE.Vector3();
const _camUp = new THREE.Vector3();
const _camFwd = new THREE.Vector3();
const _camLook = new THREE.Vector3();
const _proj = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _right = new THREE.Vector3(1, 0, 0);
const _q1 = new THREE.Quaternion();
const _qSpin = new THREE.Quaternion();
const _qFlip = new THREE.Quaternion();
const _m1 = new THREE.Matrix4();

function createBlueprintGridTexture(
  renderer: THREE.WebGLRenderer,
  bgHex: string,
  majorHex: string,
  minorHex: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = minorHex;
  ctx.lineWidth = 1;
  for (let i = 0; i <= 512; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  ctx.strokeStyle = majorHex;
  ctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 128) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

function createBrickWallTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Mortar bed
  ctx.fillStyle = '#3b4252';
  ctx.fillRect(0, 0, 512, 512);

  const rows = 16;
  const cols = 6;
  const mortar = 4;
  const rowH = 512 / rows;
  const colW = 512 / cols;

  // Deterministic pseudo-random brick palette (architectural warm red/terracotta/umber brick)
  const palette = ['#8f3a2e', '#9c4334', '#7f3328', '#a84d3a', '#6e2e26', '#943e31'];
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : colW * 0.5;
    for (let c = -1; c <= cols; c++) {
      const seed = Math.abs(Math.sin(r * 12.9898 + c * 78.233) * 43758.5453);
      const color = palette[Math.floor(seed) % palette.length];
      const bx = c * colW + offset + mortar * 0.5;
      const by = r * rowH + mortar * 0.5;
      const bw = colW - mortar;
      const bh = rowH - mortar;
      ctx.fillStyle = color;
      ctx.fillRect(bx, by, bw, bh);

      // Subtle top highlight / bottom shadow lip per brick course
      ctx.fillStyle = 'rgba(255, 224, 200, 0.08)';
      ctx.fillRect(bx, by, bw, 3);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.18)';
      ctx.fillRect(bx, by + bh - 3, bw, 3);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

function buildBlueprintAxes(): THREE.Group {
  const group = new THREE.Group();
  const origin = diagramToThree(-COURSE_SPEC.deckPadM - 1.2, -COURSE_SPEC.deckPadM - 1.2, 0.0);

  const xArrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), origin, COURSE_SPEC.widthM + 10, 0x67e8f9, 1.3, 0.65);
  const yArrow = new THREE.ArrowHelper(new THREE.Vector3(0, 0, -1), origin, COURSE_SPEC.totalLengthM + 10, 0x67e8f9, 1.3, 0.65);
  const zArrow = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), origin, COURSE_SPEC.highLipZ + 4, 0x67e8f9, 1.3, 0.65);
  group.add(xArrow, yArrow, zArrow);

  // 10 ft (3.05 m) bowl depth and 30 ft (9.14 m) upper half-pipe lip ticks on Z axis
  [COURSE_SPEC.lowLipZ, COURSE_SPEC.highLipZ].forEach((zTick) => {
    const tickLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(origin.x - 0.4, origin.y + zTick, origin.z),
        new THREE.Vector3(origin.x + 0.4, origin.y + zTick, origin.z),
      ]),
      new THREE.LineBasicMaterial({ color: 0x67e8f9 }),
    );
    group.add(tickLine);
  });

  return group;
}

function buildGridPatch(
  nx: number,
  ny: number,
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
  evalZ: (x: number, y: number) => number,
  material: THREE.Material,
  wirePositions: number[],
  wireStrideX = 3,
  wireStrideY = 3,
): THREE.Mesh {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let j = 0; j <= ny; j++) {
    const y = yMin + (j / ny) * (yMax - yMin);
    for (let i = 0; i <= nx; i++) {
      const x = xMin + (i / nx) * (xMax - xMin);
      const z = evalZ(x, y);
      const p = diagramToThree(x, y, z);
      positions.push(p.x, p.y, p.z);
      uvs.push(x * 0.22, y * 0.22);
    }
  }

  const row = nx + 1;
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const a = j * row + i;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      // CCW winding when viewed from above (+Y_three): a -> b -> d and a -> d -> c
      indices.push(a, b, d, a, d, c);

      if (j % wireStrideY === 0) {
        wirePositions.push(
          positions[a * 3], positions[a * 3 + 1] + 0.015, positions[a * 3 + 2],
          positions[b * 3], positions[b * 3 + 1] + 0.015, positions[b * 3 + 2],
        );
      }
      if (i % wireStrideX === 0) {
        wirePositions.push(
          positions[a * 3], positions[a * 3 + 1] + 0.015, positions[a * 3 + 2],
          positions[c * 3], positions[c * 3 + 1] + 0.015, positions[c * 3 + 2],
        );
      }
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();

  const mesh = new THREE.Mesh(geom, material);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

function createCourseMeshes(
  terrain: CourseTerrain,
  materials: {
    bowl: THREE.MeshStandardMaterial;
    halfpipe: THREE.MeshStandardMaterial;
    deck: THREE.MeshStandardMaterial;
    steel: THREE.MeshStandardMaterial;
    brick: THREE.MeshStandardMaterial;
    cap: THREE.MeshStandardMaterial;
    stanchion: THREE.MeshStandardMaterial;
  },
) {
  const group = new THREE.Group();
  const wirePositions: number[] = [];

  const pad = COURSE_SPEC.deckPadM;
  const xMin = -pad;
  const xMax = COURSE_SPEC.widthM + pad;
  const yMid = COURSE_SPEC.bowlLengthM;
  const yMax = COURSE_SPEC.totalLengthM + pad;

  // 1. Lower Sunken Bowl Section (Y = -pad .. 36.58 m)
  const bowlMesh = buildGridPatch(
    72,
    80,
    xMin,
    xMax,
    -pad,
    yMid - 0.001,
    (x, y) => terrain.sampleAt(x, y).z,
    materials.bowl,
    wirePositions,
    4,
    4,
  );
  group.add(bowlMesh);

  // 2. Upper Half-Pipe Section (Y = 36.58 .. 73.15 + pad)
  const pipeMesh = buildGridPatch(
    72,
    48,
    xMin,
    xMax,
    yMid,
    yMax,
    (x, y) => evalHalfPipeCrossSection(x, terrain.slopeMode).z,
    materials.halfpipe,
    wirePositions,
    4,
    4,
  );
  group.add(pipeMesh);

  // 3. Architectural Blueprint Cutaway Skirts & 5ft Step Fascia
  const skirtPositions: number[] = [];
  const pushQuad = (
    x0: number, y0: number, z0: number,
    x1: number, y1: number, z1: number,
    zBase0: number, zBase1: number,
  ) => {
    const t0 = diagramToThree(x0, y0, z0);
    const t1 = diagramToThree(x1, y1, z1);
    const b0 = diagramToThree(x0, y0, zBase0);
    const b1 = diagramToThree(x1, y1, zBase1);
    skirtPositions.push(
      t0.x, t0.y, t0.z, b0.x, b0.y, b0.z, b1.x, b1.y, b1.z,
      t0.x, t0.y, t0.z, b1.x, b1.y, b1.z, t1.x, t1.y, t1.z,
    );
  };

  // Front step fascia at Y = 18.29 m (where Upper U-Channel rises above the 5ft Bowl Deck)
  const fasciaSteps = 48;
  for (let i = 0; i < fasciaSteps; i++) {
    const x0 = xMin + (i / fasciaSteps) * (xMax - xMin);
    const x1 = xMin + ((i + 1) / fasciaSteps) * (xMax - xMin);
    const zTop0 = evalHalfPipeCrossSection(x0, terrain.slopeMode).z;
    const zTop1 = evalHalfPipeCrossSection(x1, terrain.slopeMode).z;
    const zBot0 = terrain.sampleAt(x0, yMid - 0.01).z;
    const zBot1 = terrain.sampleAt(x1, yMid - 0.01).z;
    if (zTop0 - zBot0 > 0.01 || zTop1 - zBot1 > 0.01) {
      pushQuad(x0, yMid, zTop0, x1, yMid, zTop1, zBot0, zBot1);
    }
  }

  // Outer perimeter plinth walls down to Z = 0
  // South wall (y = -pad)
  pushQuad(xMax, -pad, COURSE_SPEC.lowLipZ, xMin, -pad, COURSE_SPEC.lowLipZ, 0, 0);
  // West wall (bowl + pipe)
  pushQuad(xMin, -pad, COURSE_SPEC.lowLipZ, xMin, yMid, COURSE_SPEC.lowLipZ, 0, 0);
  pushQuad(xMin, yMid, COURSE_SPEC.highLipZ, xMin, yMax, COURSE_SPEC.highLipZ, 0, 0);
  // East wall (bowl + pipe)
  pushQuad(xMax, yMid, COURSE_SPEC.lowLipZ, xMax, -pad, COURSE_SPEC.lowLipZ, 0, 0);
  pushQuad(xMax, yMax, COURSE_SPEC.highLipZ, xMax, yMid, COURSE_SPEC.highLipZ, 0, 0);
  // North back wall (y = yMax) following U-channel profile down to Z = 0
  for (let i = 0; i < fasciaSteps; i++) {
    const x0 = xMin + (i / fasciaSteps) * (xMax - xMin);
    const x1 = xMin + ((i + 1) / fasciaSteps) * (xMax - xMin);
    const z0 = evalHalfPipeCrossSection(x0, terrain.slopeMode).z;
    const z1 = evalHalfPipeCrossSection(x1, terrain.slopeMode).z;
    pushQuad(x1, yMax, z1, x0, yMax, z0, 0, 0);
  }

  const skirtGeom = new THREE.BufferGeometry();
  skirtGeom.setAttribute('position', new THREE.Float32BufferAttribute(skirtPositions, 3));
  skirtGeom.computeVertexNormals();
  const skirtMat = materials.deck.clone();
  skirtMat.side = THREE.DoubleSide;
  const skirtMesh = new THREE.Mesh(skirtGeom, skirtMat);
  skirtMesh.receiveShadow = true;
  group.add(skirtMesh);

  const skirtEdges = new THREE.LineSegments(
    new THREE.EdgesGeometry(skirtGeom, 14),
    new THREE.LineBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.72 }),
  );
  group.add(skirtEdges);

  // 4. Crisp Cyan Blueprint Structural Edges & Wireframe Grid
  const wireGeom = new THREE.BufferGeometry();
  wireGeom.setAttribute('position', new THREE.Float32BufferAttribute(wirePositions, 3));
  const wireMesh = new THREE.LineSegments(
    wireGeom,
    new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.42 }),
  );
  group.add(wireMesh);

  // 5. Gleaming Brushed Steel Pool Coping around Lower Bowl Rim + Half-Pipe Lips
  const rimPts: THREE.Vector3[] = [];
  const rimSegs = 112;
  for (let i = 0; i < rimSegs; i++) {
    const p = getBowlRimPoint(i / rimSegs);
    rimPts.push(diagramToThree(p.x, p.y, COURSE_SPEC.lowLipZ + 0.035));
  }
  const bowlCopingCurve = new THREE.CatmullRomCurve3(rimPts, true, 'catmullrom', 0.15);
  const bowlCopingMesh = new THREE.Mesh(
    new THREE.TubeGeometry(bowlCopingCurve, 180, 0.072, 10, true),
    materials.steel,
  );
  bowlCopingMesh.castShadow = true;
  group.add(bowlCopingMesh);

  // Left & Right Half-Pipe Coping Rails (along x = 0 and x = 14.33 m, y = 18.29..36.58 m)
  [0, COURSE_SPEC.widthM].forEach((xLip) => {
    const pStart = diagramToThree(xLip, COURSE_SPEC.bowlLengthM, COURSE_SPEC.highLipZ + 0.04);
    const pEnd = diagramToThree(xLip, COURSE_SPEC.totalLengthM, COURSE_SPEC.highLipZ + 0.04);
    const pipeLineCurve = new THREE.LineCurve3(pStart, pEnd);
    const coping = new THREE.Mesh(new THREE.TubeGeometry(pipeLineCurve, 20, 0.072, 10, false), materials.steel);
    coping.castShadow = true;
    group.add(coping);
  });

  // 6. Enclosed 7 ft Brick Backboard Wall around the Bowl Perimeter + Precast Concrete Cap & Steel Pilasters
  const wallH = COURSE_SPEC.brickWallHeightM; // 7 ft = 2.1336 m
  const wallT = COURSE_SPEC.brickWallThicknessM; // 0.34 m
  const wallMidZ = COURSE_SPEC.lowLipZ + wallH * 0.5;
  const wallTopZ = COURSE_SPEC.brickWallTopZ;
  const capH = 0.12;
  const capW = wallT + 0.1;

  const addBrickSegment = (
    cx: number,
    cy: number,
    lenX: number,
    lenY: number,
  ) => {
    const wallMesh = new THREE.Mesh(
      new THREE.BoxGeometry(lenX, wallH, lenY),
      materials.brick,
    );
    diagramToThree(cx, cy, wallMidZ, wallMesh.position);
    wallMesh.castShadow = true;
    wallMesh.receiveShadow = true;
    group.add(wallMesh);

    const wallEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(wallMesh.geometry, 25),
      new THREE.LineBasicMaterial({ color: 0xfdba74, transparent: true, opacity: 0.28 }),
    );
    wallEdges.position.copy(wallMesh.position);
    group.add(wallEdges);

    // Concrete coping cap slab
    const isAlongX = lenX >= lenY;
    const capMesh = new THREE.Mesh(
      new THREE.BoxGeometry(isAlongX ? lenX + 0.08 : capW, capH, isAlongX ? capW : lenY + 0.08),
      materials.cap,
    );
    diagramToThree(cx, cy, wallTopZ + capH * 0.5, capMesh.position);
    capMesh.castShadow = true;
    capMesh.receiveShadow = true;
    group.add(capMesh);
  };

  // South 7 ft brick backboard wall
  addBrickSegment(
    (xMin + xMax) * 0.5,
    -pad + wallT * 0.5,
    xMax - xMin,
    wallT,
  );
  // West 7 ft brick backboard wall
  addBrickSegment(
    xMin + wallT * 0.5,
    (-pad + yMid) * 0.5,
    wallT,
    yMid + pad,
  );
  // East 7 ft brick backboard wall
  addBrickSegment(
    xMax - wallT * 0.5,
    (-pad + yMid) * 0.5,
    wallT,
    yMid + pad,
  );
  // North left & right brick return wings (tying enclosure into half-pipe flanks while keeping central drop-in trough clear!)
  const troughGapHalf = COURSE_SPEC.pipeTroughHalfWidthM + 0.95;
  const wingLeftEnd = COURSE_SPEC.halfWidthM - troughGapHalf;
  const wingRightStart = COURSE_SPEC.halfWidthM + troughGapHalf;
  addBrickSegment(
    (xMin + wingLeftEnd) * 0.5,
    yMid - wallT * 0.5,
    wingLeftEnd - xMin,
    wallT,
  );
  addBrickSegment(
    (wingRightStart + xMax) * 0.5,
    yMid - wallT * 0.5,
    xMax - wingRightStart,
    wallT,
  );

  // Structural steel pilasters along the brick backboard walls
  const pilasterGeo = new THREE.BoxGeometry(wallT + 0.16, wallH + 0.18, 0.24);
  const pilasterRotGeo = new THREE.BoxGeometry(0.24, wallH + 0.18, wallT + 0.16);
  const westWallX = xMin + wallT * 0.5;
  const eastWallX = xMax - wallT * 0.5;
  const southWallY = -pad + wallT * 0.5;

  const bowlLen = COURSE_SPEC.bowlLengthM;
  [0.18, 0.33, 0.48, 0.67, 0.79, 0.94].forEach((frac) => {
    const yPos = bowlLen * frac;
    [westWallX, eastWallX].forEach((xPos) => {
      const p = new THREE.Mesh(pilasterGeo, materials.stanchion);
      diagramToThree(xPos, yPos, wallMidZ + 0.05, p.position);
      p.castShadow = true;
      group.add(p);
    });
  });
  [COURSE_SPEC.widthM * 0.22, COURSE_SPEC.halfWidthM, COURSE_SPEC.widthM * 0.78].forEach((xPos) => {
    const p = new THREE.Mesh(pilasterRotGeo, materials.stanchion);
    diagramToThree(xPos, southWallY, wallMidZ + 0.05, p.position);
    p.castShadow = true;
    group.add(p);
  });

  // 7. Suspended Overhead Steel Grind Rails above the Enclosed 7 ft Brick Bowl (shared single source of truth)
  const collarGeo = new THREE.SphereGeometry(0.11, 10, 8);
  SUSPENDED_RAILS.forEach((rail) => {
    const curvePts = rail.points.map((pt) => diagramToThree(pt.x, pt.y, pt.z));
    // Straight segments for crisp sky/spine rails; smooth Catmull-Rom for the curved Halo loop
    const curve =
      rail.id === 'halo-rail'
        ? new THREE.CatmullRomCurve3(curvePts, rail.closed, 'catmullrom', 0.18)
        : (() => {
            const path = new THREE.CurvePath<THREE.Vector3>();
            for (let i = 0; i < curvePts.length - 1; i++) {
              path.add(new THREE.LineCurve3(curvePts[i], curvePts[i + 1]));
            }
            return path;
          })();
    const segs = rail.id === 'halo-rail' ? 96 : 36;
    const railMesh = new THREE.Mesh(
      new THREE.TubeGeometry(curve, segs, rail.radius, 12, rail.closed),
      materials.steel,
    );
    railMesh.castShadow = true;
    group.add(railMesh);

    // Subtle cyan blueprint accent stripe along suspended rails for high aerial readability
    const guideLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(curvePts.map((v) => v.clone().add(new THREE.Vector3(0, 0.09, 0)))),
      new THREE.LineBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.72 }),
    );
    group.add(guideLine);

    // Cantilevered steel stanchions anchoring rail cleanly onto the 7 ft brick wall cap
    rail.stanchions.forEach((st) => {
      const pFrom = diagramToThree(st.from.x, st.from.y, st.from.z);
      const pTo = diagramToThree(st.to.x, st.to.y, st.to.z);
      const armCurve = new THREE.LineCurve3(pFrom, pTo);
      const armMesh = new THREE.Mesh(
        new THREE.TubeGeometry(armCurve, 4, 0.048, 8, false),
        materials.stanchion,
      );
      armMesh.castShadow = true;
      group.add(armMesh);

      const collar = new THREE.Mesh(collarGeo, materials.steel);
      collar.position.copy(pTo);
      group.add(collar);
    });
  });

  // Glowing cyan outline on the Upper U-Channel front lip & back lip
  [COURSE_SPEC.bowlLengthM, COURSE_SPEC.totalLengthM].forEach((yCurve) => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 48; i++) {
      const x = (i / 48) * COURSE_SPEC.widthM;
      const z = evalHalfPipeCrossSection(x, terrain.slopeMode).z;
      pts.push(diagramToThree(x, yCurve, z + 0.025));
    }
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: 0xa5f3fc, transparent: true, opacity: 0.92 }),
    );
    group.add(line);
  });

  return { group, wireMesh };
}

export function CourseViewport({
  slopeMode,
  levelTheme,
  character,
  activeLevelId,
  collectedIds,
  collectedLetterIds,
  canResetSeq,
  raceResetSeq = 0,
  upgrades,
  equippedFinish,
  shopPurchaseSeq,
  letterChestUpper,
  letterChestLower,
  stencilsUnlocked,
  billboardsUnlocked,
  billboardTags,
  scaleFactor,
  cameraMode,
  overlays,
  selectedNodeId,
  spawnTrigger,
  audioEnabled,
  onTelemetry,
  onSelectNode,
  onCollectCan,
  onCollectLetter,
  onNearShopChange,
  onRaceTelemetry,
  onRaceFinish,
  mobileInputRef,
}: CourseViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const labelRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [contextLost, setContextLost] = useState(false);

  const overlaysRef = useRef(overlays);
  overlaysRef.current = overlays;
  const levelThemeRef = useRef(levelTheme);
  levelThemeRef.current = levelTheme;
  const activeLevelIdRef = useRef(activeLevelId);
  activeLevelIdRef.current = activeLevelId;
  const collectedIdsRef = useRef(collectedIds);
  collectedIdsRef.current = collectedIds;
  const collectedLetterIdsRef = useRef(collectedLetterIds);
  collectedLetterIdsRef.current = collectedLetterIds;
  const upgradesRef = useRef(upgrades);
  upgradesRef.current = upgrades;
  const equippedFinishRef = useRef(equippedFinish);
  equippedFinishRef.current = equippedFinish;
  const characterRef = useRef(character);
  characterRef.current = character;
  const cameraModeRef = useRef(cameraMode);
  cameraModeRef.current = cameraMode;
  const scaleFactorRef = useRef(scaleFactor);
  scaleFactorRef.current = scaleFactor;
  const selectedNodeRef = useRef(selectedNodeId);
  selectedNodeRef.current = selectedNodeId;
  const onTelemetryRef = useRef(onTelemetry);
  onTelemetryRef.current = onTelemetry;
  const onSelectNodeRef = useRef(onSelectNode);
  onSelectNodeRef.current = onSelectNode;
  const onCollectCanRef = useRef(onCollectCan);
  onCollectCanRef.current = onCollectCan;
  const onCollectLetterRef = useRef(onCollectLetter);
  onCollectLetterRef.current = onCollectLetter;
  const onNearShopChangeRef = useRef(onNearShopChange);
  onNearShopChangeRef.current = onNearShopChange;
  const onRaceTelemetryRef = useRef(onRaceTelemetry);
  onRaceTelemetryRef.current = onRaceTelemetry;
  const onRaceFinishRef = useRef(onRaceFinish);
  onRaceFinishRef.current = onRaceFinish;

  const physicsRef = useRef<SkateboardPhysics | null>(null);
  const terrainRef = useRef<CourseTerrain>(new CourseTerrain(slopeMode));
  const audioRef = useRef<SkateAudioEngine>(new SkateAudioEngine());
  const rebuildTerrainCallbackRef = useRef<((mode: SlopeMode) => void) | null>(null);
  const applyThemeCallbackRef = useRef<((theme: LevelTheme) => void) | null>(null);
  const syncLevelCansCallbackRef = useRef<(() => void) | null>(null);
  const applyFinishCallbackRef = useRef<((finish: GearFinishId) => void) | null>(null);
  const syncRaceModeCallbackRef = useRef<((forceReset: boolean) => void) | null>(null);
  const syncBillboardCallbackRef = useRef<(() => void) | null>(null);

  const letterChestUpperRef = useRef(letterChestUpper);
  letterChestUpperRef.current = letterChestUpper;
  const letterChestLowerRef = useRef(letterChestLower);
  letterChestLowerRef.current = letterChestLower;
  const stencilsUnlockedRef = useRef(stencilsUnlocked);
  stencilsUnlockedRef.current = stencilsUnlocked;
  const billboardsUnlockedRef = useRef(billboardsUnlocked);
  billboardsUnlockedRef.current = billboardsUnlocked;
  const billboardTagsRef = useRef(billboardTags);
  billboardTagsRef.current = billboardTags;

  useEffect(() => {
    audioRef.current.setEnabled(audioEnabled);
  }, [audioEnabled]);

  useEffect(() => {
    if (shopPurchaseSeq > 0) {
      audioRef.current.playCashRegister();
    }
  }, [shopPurchaseSeq]);

  useEffect(() => {
    if (physicsRef.current && spawnTrigger.seq > 0 && activeLevelIdRef.current !== 4) {
      physicsRef.current.spawnAt(spawnTrigger.id);
    }
  }, [spawnTrigger]);

  useEffect(() => {
    if (physicsRef.current) {
      physicsRef.current.setUpgrades(upgrades);
    }
  }, [upgrades]);

  useEffect(() => {
    if (rebuildTerrainCallbackRef.current) {
      rebuildTerrainCallbackRef.current(slopeMode);
    }
  }, [slopeMode]);

  useEffect(() => {
    if (applyThemeCallbackRef.current) {
      applyThemeCallbackRef.current(levelTheme);
    }
  }, [levelTheme]);

  useEffect(() => {
    if (syncRaceModeCallbackRef.current) {
      syncRaceModeCallbackRef.current(false);
    }
    if (syncLevelCansCallbackRef.current) {
      syncLevelCansCallbackRef.current();
    }
    if (applyThemeCallbackRef.current) {
      applyThemeCallbackRef.current(levelThemeRef.current);
    }
  }, [activeLevelId, canResetSeq]);

  useEffect(() => {
    if (raceResetSeq > 0 && syncRaceModeCallbackRef.current) {
      syncRaceModeCallbackRef.current(true);
    }
  }, [raceResetSeq]);

  useEffect(() => {
    if (applyFinishCallbackRef.current) {
      applyFinishCallbackRef.current(equippedFinish);
    }
  }, [equippedFinish]);

  useEffect(() => {
    if (syncBillboardCallbackRef.current) {
      syncBillboardCallbackRef.current();
    }
  }, [activeLevelId, levelTheme, letterChestUpper, letterChestLower, stencilsUnlocked, billboardsUnlocked, billboardTags]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const probeCanvas = document.createElement('canvas');
      const gl = probeCanvas.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x061626);
    scene.fog = new THREE.FogExp2(0x061626, 0.0032);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      46,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.04,
      650,
    );
    // Blueprint isometric framing matching the 90ft x 240ft (32ft high pipe / 16ft deep bowl) structure
    camera.position.set(-40, 44, 28);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.minDistance = 0.4;
    controls.maxDistance = 240;
    controls.target.set(COURSE_SPEC.halfWidthM, 6.2, -COURSE_SPEC.totalLengthM * 0.5);

    // Blueprint CAD Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0x7dd3fc, 0x0c2438, 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xe0f2fe, 1.75);
    keyLight.position.set(-40, 68, 28);
    keyLight.target.position.set(COURSE_SPEC.halfWidthM, 0, -COURSE_SPEC.totalLengthM * 0.5);
    scene.add(keyLight.target);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 4;
    keyLight.shadow.camera.far = 220;
    keyLight.shadow.camera.left = -68;
    keyLight.shadow.camera.right = 68;
    keyLight.shadow.camera.top = 68;
    keyLight.shadow.camera.bottom = -68;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.025;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.95);
    rimLight.position.set(54, 26, -98);
    scene.add(rimLight);

    // Blueprint ground datum & grid
    const horizonFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(680, 680),
      new THREE.MeshStandardMaterial({ color: 0x071a2c, roughness: 0.92, metalness: 0.05 }),
    );
    horizonFloor.rotation.x = -Math.PI / 2;
    horizonFloor.position.y = -0.04;
    horizonFloor.receiveShadow = true;
    scene.add(horizonFloor);

    const surveyGrid = new THREE.GridHelper(240, 48, 0x164e70, 0x0d2d45);
    surveyGrid.position.set(COURSE_SPEC.halfWidthM, -0.02, -COURSE_SPEC.totalLengthM * 0.5);
    scene.add(surveyGrid);

    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    const axesGroup = buildBlueprintAxes();
    worldGroup.add(axesGroup);

    const bowlTex = createBlueprintGridTexture(
      renderer,
      '#133047',
      'rgba(103, 232, 249, 0.40)',
      'rgba(56, 189, 248, 0.16)',
    );
    const pipeTex = createBlueprintGridTexture(
      renderer,
      '#173854',
      'rgba(165, 243, 252, 0.44)',
      'rgba(103, 232, 249, 0.22)',
    );
    const deckTex = createBlueprintGridTexture(
      renderer,
      '#0f263a',
      'rgba(56, 189, 248, 0.32)',
      'rgba(56, 189, 248, 0.12)',
    );
    const brickTex = createBrickWallTexture(renderer);
    brickTex.repeat.set(6.4, 1.0);
    const junkTex = createJunkyardTextures(renderer);
    junkTex.concrete.repeat.set(5, 5);

    const floorBlueprintMat = new THREE.MeshStandardMaterial({ color: 0x071a2c, roughness: 0.92, metalness: 0.05 });
    const floorJunkyardMat = new THREE.MeshStandardMaterial({ map: junkTex.asphalt, roughness: 0.94, metalness: 0.04 });

    const courseMats = {
      bowl: new THREE.MeshStandardMaterial({ map: bowlTex, roughness: 0.56, metalness: 0.14 }),
      halfpipe: new THREE.MeshStandardMaterial({ map: pipeTex, roughness: 0.52, metalness: 0.16 }),
      deck: new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.68, metalness: 0.1 }),
      steel: new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.16, metalness: 0.94 }),
      brick: new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.86, metalness: 0.04 }),
      cap: new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.72, metalness: 0.1 }),
      stanchion: new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.78 }),
    };

    const junkyardGroup = buildJunkyardEnvironment(junkTex);
    worldGroup.add(junkyardGroup);

    const guardDog = buildGuardDogOnChain(junkTex);
    worldGroup.add(guardDog.group);

    const skateShop = buildJunkyardSkateShop(junkTex);
    worldGroup.add(skateShop.group);

    const courseBillboard = buildCourseBillboard();
    worldGroup.add(courseBillboard.group);

    const canManager = createSprayCanManager();
    worldGroup.add(canManager.group);

    const letterManager = createLetterManager();
    worldGroup.add(letterManager.group);

    let currentTerrain = new CourseTerrain(slopeMode);
    const snakeTerrain = new SnakeRunTerrain(slopeMode);
    const getActiveTerrain = () => (activeLevelIdRef.current === 4 ? snakeTerrain : currentTerrain);
    terrainRef.current = currentTerrain;
    const physics = new SkateboardPhysics(getActiveTerrain());
    physics.setUpgrades(upgradesRef.current);
    physicsRef.current = physics;

    const snakeBuild = buildSnakeRunGroup(junkTex, bowlTex);
    snakeBuild.group.visible = activeLevelIdRef.current === 4;
    worldGroup.add(snakeBuild.group);

    // Head-to-head Race state (Level 4: Snake Run Race — Dog vs. Kitten)
    let raceActive = activeLevelIdRef.current === 4;
    let raceCountdown = 0;
    let raceLastBeep = 4;
    let raceElapsed = 0;
    let raceFinished = false;
    let raceWinner: 'player' | 'rival' | null = null;
    let rivalX = SNAKE_SPEC.centerBaseX + 1.8;
    let rivalY = SNAKE_SPEC.startLineY - 2.0;
    let rivalVx = 0;
    let rivalVy = 0;
    let rivalHeading = Math.PI * 0.5;
    let rivalLean = 0;
    let rivalPedalPhase = 0;
    let rivalSpeed = 0;
    let lastRaceTelemetryPush = 0;

    const resetRaceState = () => {
      const isKittenNow = characterRef.current === 'kitten';
      raceActive = true;
      physics.setTerrain(snakeTerrain);
      physics.spawnAtSnakeStart(isKittenNow ? -1.8 : 1.8);
      rivalX = SNAKE_SPEC.centerBaseX + (isKittenNow ? 1.8 : -1.8);
      rivalY = SNAKE_SPEC.startLineY - 2.0;
      rivalVx = 0;
      rivalVy = 0;
      rivalHeading = Math.PI * 0.5;
      rivalLean = 0;
      rivalPedalPhase = 0;
      rivalSpeed = 0;
      raceCountdown = 3.2;
      raceLastBeep = 4;
      raceElapsed = 0;
      raceFinished = false;
      raceWinner = null;
      lastRaceTelemetryPush = 0;
    };

    syncRaceModeCallbackRef.current = (forceReset: boolean) => {
      const wantsRace = activeLevelIdRef.current === 4;
      if (wantsRace) {
        if (!raceActive || forceReset) {
          resetRaceState();
        }
      } else if (raceActive) {
        raceActive = false;
        physics.setTerrain(currentTerrain);
        onRaceTelemetryRef.current?.({
          active: false,
          countdown: 0,
          elapsedS: 0,
          playerProgress: 0,
          rivalProgress: 0,
          playerPlace: 1,
          finished: false,
          winner: null,
          playerName: characterRef.current === 'kitten' ? 'Kitten' : 'Dog',
          rivalName: characterRef.current === 'kitten' ? 'Dog' : 'Kitten',
        });
      }
    };

    const syncLevelCans = () => {
      const levelSpec = LEVELS.find((lv) => lv.id === activeLevelIdRef.current) ?? LEVELS[0];
      const activeTerr = getActiveTerrain();
      canManager.setLevelCans(levelSpec.cans, new Set(collectedIdsRef.current), activeTerr);
      letterManager.setLevelLetters(
        levelSpec.letters,
        new Set(collectedLetterIdsRef.current),
        activeTerr,
      );
    };
    syncLevelCansCallbackRef.current = syncLevelCans;
    syncLevelCans();

    let courseBuild = createCourseMeshes(currentTerrain, courseMats);
    worldGroup.add(courseBuild.group);

    const applyTheme = (theme: LevelTheme) => {
      const isJunk = theme === 'junkyard';
      const isRace = activeLevelIdRef.current === 4;
      const levelSpec = LEVELS.find((lv) => lv.id === activeLevelIdRef.current) ?? LEVELS[0];
      (scene.background as THREE.Color).setHex(isJunk ? levelSpec.skyHex : 0x061626);
      (scene.fog as THREE.FogExp2).color.setHex(isJunk ? levelSpec.skyHex : 0x061626);
      (scene.fog as THREE.FogExp2).density = isJunk ? levelSpec.fogDensity : 0.0032;

      hemiLight.color.setHex(isJunk ? levelSpec.hemiHex : 0x7dd3fc);
      hemiLight.groundColor.setHex(isJunk ? 0x231b16 : 0x0c2438);
      hemiLight.intensity = isJunk ? 1.05 : 0.9;

      keyLight.color.setHex(isJunk ? 0xffedd5 : 0xe0f2fe);
      keyLight.intensity = isJunk ? 1.9 : 1.75;

      rimLight.color.setHex(isJunk ? 0xd97706 : 0x38bdf8);
      rimLight.intensity = isJunk ? 0.85 : 0.95;

      horizonFloor.material = isJunk ? floorJunkyardMat : floorBlueprintMat;
      surveyGrid.visible = !isJunk;
      axesGroup.visible = !isJunk && !isRace;
      courseBuild.group.visible = !isRace;
      snakeBuild.group.visible = isRace;
      snakeBuild.applyTheme(isJunk);
      junkyardGroup.visible = isJunk && !isRace;
      guardDog.group.visible = isJunk && !isRace;
      skateShop.group.visible = isJunk && !isRace;
      courseBillboard.group.visible = isJunk;

      courseMats.bowl.map = isJunk ? junkTex.concrete : bowlTex;
      courseMats.bowl.color.setHex(isJunk ? 0xd6cfc2 : 0xffffff);
      courseMats.bowl.roughness = isJunk ? 0.84 : 0.56;
      courseMats.bowl.needsUpdate = true;

      courseMats.halfpipe.map = isJunk ? junkTex.concrete : pipeTex;
      courseMats.halfpipe.color.setHex(isJunk ? 0xc2b9ab : 0xffffff);
      courseMats.halfpipe.roughness = isJunk ? 0.82 : 0.52;
      courseMats.halfpipe.needsUpdate = true;

      courseMats.deck.map = isJunk ? junkTex.asphalt : deckTex;
      courseMats.deck.color.setHex(isJunk ? 0xa8a29e : 0xffffff);
      courseMats.deck.roughness = isJunk ? 0.92 : 0.68;
      courseMats.deck.needsUpdate = true;

      courseMats.steel.color.setHex(isJunk ? 0xcbd5e1 : 0xe0f2fe);
      courseMats.steel.roughness = isJunk ? 0.34 : 0.16;
      courseMats.steel.needsUpdate = true;
    };
    applyThemeCallbackRef.current = applyTheme;
    const syncBillboard = () => {
      const lvId = activeLevelIdRef.current;
      const lvSpec = LEVELS.find((lv) => lv.id === lvId) ?? LEVELS[0];
      const chest = getLetterChestStatus(
        letterChestUpperRef.current,
        letterChestLowerRef.current,
      );
      const tag =
        billboardTagsRef.current[lvId] ??
        DEFAULT_BILLBOARD_TAGS[lvId] ??
        DEFAULT_BILLBOARD_TAGS[1];
      courseBillboard.setActiveCourse(lvId, {
        tag,
        billboardsUnlocked: billboardsUnlockedRef.current || chest.lowerComplete,
        stencilsUnlocked: stencilsUnlockedRef.current || chest.upperComplete,
        lowerCollected: chest.lowerCollected,
        upperCollected: chest.upperCollected,
        courseLabel: `${lvSpec.shortLabel} · ${lvSpec.name}`,
      });
      courseBillboard.group.visible = levelThemeRef.current === 'junkyard';
    };
    syncBillboardCallbackRef.current = syncBillboard;
    syncBillboard();

    applyTheme(levelThemeRef.current);
    if (activeLevelIdRef.current === 4) {
      resetRaceState();
    }

    rebuildTerrainCallbackRef.current = (nextMode: SlopeMode) => {
      if (nextMode === currentTerrain.slopeMode) return;
      currentTerrain = new CourseTerrain(nextMode);
      terrainRef.current = currentTerrain;
      if (activeLevelIdRef.current !== 4) {
        physics.setTerrain(currentTerrain);
      }
      syncLevelCans();

      worldGroup.remove(courseBuild.group);
      courseBuild.group.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
      });
      courseBuild = createCourseMeshes(currentTerrain, courseMats);
      courseBuild.group.visible = activeLevelIdRef.current !== 4;
      worldGroup.add(courseBuild.group);
    };

    // Node markers N1-N10
    const nodesGroup = new THREE.Group();
    const clickableNodeMeshes: THREE.Mesh[] = [];
    const nodeMarkerGeo = new THREE.SphereGeometry(0.28, 16, 12);
    const nodeRingGeo = new THREE.RingGeometry(0.38, 0.52, 24);
    nodeRingGeo.rotateX(-Math.PI / 2);

    const nodeWorldPositions: Record<string, THREE.Vector3> = {};

    COURSE_NODES.forEach((n) => {
      const pos = diagramToThree(n.x, n.y, n.z);
      nodeWorldPositions[n.id] = pos.clone();
      const isHighlight = n.id === 'N1' || n.id === 'N5' || n.id === 'N9' || n.id === 'N10';
      const mat = new THREE.MeshStandardMaterial({
        color: isHighlight ? 0xf59e0b : 0x67e8f9,
        emissive: isHighlight ? 0x78350f : 0x0e7490,
        roughness: 0.22,
        metalness: 0.4,
      });
      const sphere = new THREE.Mesh(nodeMarkerGeo, mat);
      sphere.position.set(pos.x, pos.y + 0.28, pos.z);
      sphere.userData.nodeId = n.id;
      sphere.layers.enable(1);
      nodesGroup.add(sphere);
      clickableNodeMeshes.push(sphere);

      const ring = new THREE.Mesh(
        nodeRingGeo,
        new THREE.MeshBasicMaterial({ color: 0x67e8f9, side: THREE.DoubleSide, transparent: true, opacity: 0.65 }),
      );
      ring.position.set(pos.x, pos.y + 0.04, pos.z);
      nodesGroup.add(ring);
    });
    worldGroup.add(nodesGroup);

    const skater = buildSkateboardingDog();
    worldGroup.add(skater.root);

    const kitten = buildRollerbladingKitten();
    kitten.root.visible = characterRef.current === 'kitten';
    skater.root.visible = characterRef.current !== 'kitten';
    worldGroup.add(kitten.root);

    // Subtle unlockable paint-finish accent ring under the active rider (chromed/neon/gold!)
    const finishGlowMat = new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    const finishRingGeo = new THREE.RingGeometry(0.42, 0.56, 28);
    finishRingGeo.rotateX(-Math.PI * 0.5);
    const dogFinishRing = new THREE.Mesh(finishRingGeo, finishGlowMat);
    dogFinishRing.position.y = 0.04;
    skater.deckPivot.add(dogFinishRing);
    const kittenFinishRing = new THREE.Mesh(finishRingGeo, finishGlowMat);
    kittenFinishRing.position.y = 0.04;
    kitten.bodyPivot.add(kittenFinishRing);

    const applyFinish = (finishId: GearFinishId) => {
      const spec = GEAR_FINISHES.find((f) => f.id === finishId) ?? GEAR_FINISHES[0];
      const isDefault = spec.id === 'default';
      finishGlowMat.color.setHex(spec.accentNum);
      finishGlowMat.opacity = isDefault ? 0 : 0.72;
      // Tint wheels for visible custom flair
      if (!isDefault) {
        skater.wheels.forEach((w) => {
          const mat = w.material as THREE.MeshStandardMaterial;
          mat.emissive.setHex(spec.accentNum);
          mat.emissiveIntensity = 0.28;
        });
        kitten.wheels.forEach((w) => {
          const mat = w.material as THREE.MeshStandardMaterial;
          mat.emissive.setHex(spec.accentNum);
          mat.emissiveIntensity = 0.28;
        });
      } else {
        skater.wheels.forEach((w) => {
          (w.material as THREE.MeshStandardMaterial).emissiveIntensity = 0;
        });
        kitten.wheels.forEach((w) => {
          (w.material as THREE.MeshStandardMaterial).emissiveIntensity = 0;
        });
      }
    };
    applyFinishCallbackRef.current = applyFinish;
    applyFinish(equippedFinishRef.current);

    let lastNearShop = false;
    let upperLetterCursor = 0;
    let lowerLetterCursor = 0;

    // Zero-allocation grind sparks particle pool beneath trucks
    const sparkCount = 28;
    const sparkPositions = new Float32Array(sparkCount * 3);
    const sparkVelocities = new Float32Array(sparkCount * 3);
    const sparkLife = new Float32Array(sparkCount);
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPositions, 3));
    const sparkMat = new THREE.PointsMaterial({
      color: 0xfbbf24,
      size: 0.18,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
    sparkPoints.frustumCulled = false;
    worldGroup.add(sparkPoints);
    let sparkCursor = 0;

    const vectorsGroup = new THREE.Group();
    const normalArrow = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(), 1.8, 0x67e8f9, 0.36, 0.18);
    const gravityArrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 1.6, 0xf59e0b, 0.36, 0.18);
    vectorsGroup.add(normalArrow);
    vectorsGroup.add(gravityArrow);
    worldGroup.add(vectorsGroup);

    const trajCount = 25;
    const trajPositions = new Float32Array(trajCount * 3);
    const trajGeo = new THREE.BufferGeometry();
    trajGeo.setAttribute('position', new THREE.BufferAttribute(trajPositions, 3));
    const trajLine = new THREE.Line(
      trajGeo,
      new THREE.LineDashedMaterial({ color: 0xf59e0b, dashSize: 0.35, gapSize: 0.2 }),
    );
    worldGroup.add(trajLine);

    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableNodeMeshes, false);
      if (hits.length > 0) {
        const nid = hits[0].object.userData.nodeId as string | undefined;
        if (nid) onSelectNodeRef.current(nid);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const keys: Record<string, boolean> = {};
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
      }
      if ((e.code === 'KeyJ' || e.code === 'Digit1') && !e.repeat) {
        physics.queueSpin180();
      }
      if ((e.code === 'KeyK' || e.code === 'Digit2') && !e.repeat) {
        physics.queueSpin360();
      }
      if ((e.code === 'KeyL' || e.code === 'Digit3') && !e.repeat) {
        physics.queueSpin540();
      }
      if ((e.code === 'KeyU' || e.code === 'Digit4') && !e.repeat) {
        physics.queueFrontFlip();
      }
      if (e.code === 'KeyR' && !e.repeat) {
        if (activeLevelIdRef.current === 4) {
          resetRaceState();
        } else {
          physics.spawnAt('Pipe');
        }
      }
      keys[e.code] = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys[e.code] = false;
    };
    const onBlur = () => {
      Object.keys(keys).forEach((k) => {
        keys[k] = false;
      });
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const clock = new THREE.Clock();
    let frameId = 0;
    let lastTelemetryPush = 0;
    let currentScale = scaleFactorRef.current;
    let prevCamMode: CameraMode = cameraModeRef.current;
    let pedalBlend = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

      const mIn = mobileInputRef.current;
      const input: SkaterInput = {
        push: Boolean(keys.KeyW || keys.ArrowUp || mIn.push),
        brake: Boolean(keys.KeyS || keys.ArrowDown || mIn.brake),
        left: Boolean(keys.KeyA || keys.ArrowLeft || mIn.left),
        right: Boolean(keys.KeyD || keys.ArrowRight || mIn.right),
        spin180Pressed: mIn.spin180Pressed,
        spin360Pressed: mIn.spin360Pressed,
        spin540Pressed: mIn.spin540Pressed,
        frontFlipPressed: mIn.frontFlipPressed,
        grindHeld: Boolean(keys.KeyE || mIn.grindHeld),
      };
      mIn.spin180Pressed = false;
      mIn.spin360Pressed = false;
      mIn.spin540Pressed = false;
      mIn.frontFlipPressed = false;

      const isRace = activeLevelIdRef.current === 4;
      const isKitten = characterRef.current === 'kitten';
      const activeTerr = isRace ? snakeTerrain : currentTerrain;

      // In Level 4 Snake Run Race: handle 3-2-1-GO countdown before releasing both riders
      let raceHolding = false;
      if (isRace && raceCountdown > 0) {
        raceHolding = true;
        raceCountdown = Math.max(0, raceCountdown - dt);
        const ceilSec = Math.ceil(raceCountdown);
        if (ceilSec < raceLastBeep && ceilSec >= 1) {
          raceLastBeep = ceilSec;
          audioRef.current.playRaceBeep(false);
        }
        if (raceCountdown === 0 && raceLastBeep > 0) {
          raceLastBeep = 0;
          audioRef.current.playRaceBeep(true);
        }
      }

      if (!raceHolding) {
        physics.step(dt, input, {
          onOllie: () => audioRef.current.playOllie(),
          onLand: (impact) => audioRef.current.playLand(impact),
        });
      }

      const telem = physics.getTelemetry();
      audioRef.current.updateContinuous(telem.speedMs, telem.grounded, telem.grinding, telem.surface);

      // Update head-to-head AI rival & finish detection during Level 4 Snake Run Race
      if (isRace) {
        if (!raceHolding) {
          if (!raceFinished) {
            raceElapsed += dt;
          }
          const gap = rivalY - telem.y;
          const finishRunOut = rivalY >= SNAKE_SPEC.finishLineY;
          if (!finishRunOut) {
            const targetSpeed = 13.4 + THREE.MathUtils.clamp(-gap * 0.24, -2.0, 3.2);
            rivalSpeed = THREE.MathUtils.damp(rivalSpeed, targetSpeed, 2.4, dt);
            const weave = Math.sin(raceElapsed * 1.45 + (isKitten ? 0 : 1.1)) * 2.15;
            const targetX = getSnakeCenterX(rivalY + 2.8) + weave;
            const prevX = rivalX;
            const prevY = rivalY;
            rivalX = THREE.MathUtils.damp(rivalX, targetX, 3.2, dt);
            const lateralVx = (rivalX - prevX) / Math.max(0.001, dt);
            const fwdVy = Math.sqrt(Math.max(4.0, rivalSpeed * rivalSpeed - lateralVx * lateralVx * 0.35));
            rivalY += fwdVy * dt;
            rivalVx = lateralVx;
            rivalVy = (rivalY - prevY) / Math.max(0.001, dt);
            rivalHeading = Math.atan2(rivalVy, rivalVx);
            rivalLean = THREE.MathUtils.damp(
              rivalLean,
              THREE.MathUtils.clamp(-lateralVx * 0.055, -0.35, 0.35),
              7,
              dt,
            );
          } else {
            // Smooth victory lap deceleration curving inside the North Finish Bowl
            rivalSpeed = THREE.MathUtils.damp(rivalSpeed, 0.0, 1.35, dt);
            const bowlTargetX = SNAKE_SPEC.centerBaseX + (isKitten ? 4.2 : -4.2);
            const bowlTargetY = SNAKE_SPEC.finishBowlCenterY + 1.5;
            const dxB = bowlTargetX - rivalX;
            const dyB = bowlTargetY - rivalY;
            const distB = Math.hypot(dxB, dyB) || 1;
            rivalVx = (dxB / distB) * rivalSpeed;
            rivalVy = (dyB / distB) * rivalSpeed;
            rivalX += rivalVx * dt;
            rivalY += rivalVy * dt;
            if (rivalSpeed > 0.4) {
              rivalHeading = Math.atan2(rivalVy, rivalVx);
            }
            rivalLean = THREE.MathUtils.damp(rivalLean, 0, 6, dt);
          }
          rivalPedalPhase += rivalSpeed * dt * 1.15;

          if (!raceFinished) {
            const playerDone = telem.y >= SNAKE_SPEC.finishLineY;
            const rivalDone = rivalY >= SNAKE_SPEC.finishLineY;
            if (playerDone || rivalDone) {
              raceFinished = true;
              raceWinner = playerDone && (!rivalDone || telem.y >= rivalY) ? 'player' : 'rival';
              if (raceWinner === 'player') {
                audioRef.current.playCashRegister();
              } else {
                audioRef.current.playRaceBeep(false);
              }
              onRaceFinishRef.current?.(raceWinner, raceElapsed);
            }
          }
        }

        if (elapsed - lastRaceTelemetryPush >= 0.05) {
          lastRaceTelemetryPush = elapsed;
          const span = Math.max(1, SNAKE_SPEC.finishLineY - (SNAKE_SPEC.startLineY - 2.0));
          const pProg = THREE.MathUtils.clamp((telem.y - (SNAKE_SPEC.startLineY - 2.0)) / span, 0, 1);
          const rProg = THREE.MathUtils.clamp((rivalY - (SNAKE_SPEC.startLineY - 2.0)) / span, 0, 1);
          const playerPlace: 1 | 2 = raceFinished
            ? raceWinner === 'player'
              ? 1
              : 2
            : telem.y >= rivalY
              ? 1
              : 2;
          onRaceTelemetryRef.current?.({
            active: true,
            countdown: raceCountdown,
            elapsedS: raceElapsed,
            playerProgress: pProg,
            rivalProgress: rProg,
            playerPlace,
            finished: raceFinished,
            winner: raceWinner,
            playerName: isKitten ? 'Kitten' : 'Dog',
            rivalName: isKitten ? 'Dog' : 'Kitten',
          });
        }
      }

      const targetScale = scaleFactorRef.current;
      currentScale = THREE.MathUtils.damp(currentScale, targetScale, 8, dt);
      worldGroup.scale.setScalar(currentScale);
      surveyGrid.scale.setScalar(currentScale);

      // Update player root & orientation basis (zero allocations)
      const camModeNow = cameraModeRef.current;
      const isHelmet = camModeNow === 'helmet';
      const playerRoot = isKitten ? kitten.root : skater.root;
      const rivalRoot = isKitten ? skater.root : kitten.root;

      skater.root.visible = isRace || !isKitten;
      kitten.root.visible = isRace || isKitten;

      // Toggle upper body meshes off ONLY on the player rig during Helmet Cam
      const hideDogUpper = isHelmet && !isKitten;
      const hideKittenUpper = isHelmet && isKitten;
      skater.rig.torso.visible = !hideDogUpper;
      skater.rig.armL.visible = !hideDogUpper;
      skater.rig.armR.visible = !hideDogUpper;
      skater.rig.helmet.visible = !hideDogUpper;
      skater.rig.visor.visible = !hideDogUpper;
      kitten.headPivot.visible = !hideKittenUpper;
      kitten.torsoGroup.visible = !hideKittenUpper;

      pedalBlend = THREE.MathUtils.damp(pedalBlend, telem.pedaling ? 1 : 0, 10, dt);

      const orientRig = (
        target: THREE.Object3D,
        x: number,
        y: number,
        z: number,
        nx: number,
        ny: number,
        nz: number,
        heading: number,
        grounded: boolean,
      ) => {
        diagramToThree(x, y, z, target.position);
        diagramNormalToThree(nx, ny, nz, _v1);
        _v2.set(Math.cos(heading), 0, -Math.sin(heading)).normalize();
        if (grounded) {
          const dot = _v2.dot(_v1);
          _v2.addScaledVector(_v1, -dot).normalize();
        } else {
          _v1.copy(_up);
        }
        _v3.crossVectors(_v2, _v1).normalize();
        _vFwdNeg.copy(_v2).negate();
        _m1.makeBasis(_v3, _v1, _vFwdNeg);
        _q1.setFromRotationMatrix(_m1);
        target.quaternion.slerp(_q1, Math.min(1, dt * 16));
      };

      const poseDog = (
        speedMs: number,
        lean: number,
        spin: number,
        flip: number,
        flipLift: number,
        pPhase: number,
        pBlendVal: number,
        isFlipping: boolean,
        heightAbove: number,
      ) => {
        const kick = Math.sin(pPhase);
        const lift = Math.max(0, -Math.cos(pPhase));
        const fLift = isFlipping ? 0.05 : 0;

        skater.bodyPivot.rotation.z = -lean;
        skater.bodyPivot.rotation.y = spin;
        skater.bodyPivot.rotation.x = flip;
        skater.bodyPivot.position.y = flipLift;
        skater.deckPivot.rotation.z = 0;
        skater.deckPivot.rotation.y = 0;
        skater.deckPivot.position.y = 0.08;

        skater.rig.frontShoe.position.set(-0.02, 0.175 + fLift, -0.17);
        skater.rig.backShoe.position.set(
          0.02 + 0.17 * pBlendVal,
          0.175 + fLift - 0.1 * pBlendVal + 0.08 * lift * pBlendVal,
          0.17 + 0.24 * kick * pBlendVal,
        );
        skater.rig.frontLeg.position.set(-0.02, 0.5 + fLift * 0.7, -0.1445);
        skater.rig.frontLeg.rotation.x = 0.08 + fLift * 0.8;
        skater.rig.backLeg.position.set(
          0.02 + 0.12 * pBlendVal,
          0.5 + fLift * 0.7 - 0.05 * pBlendVal + 0.04 * lift * pBlendVal,
          0.1445 + 0.12 * kick * pBlendVal,
        );
        skater.rig.backLeg.rotation.x = -0.08 - fLift * 0.8 - 0.42 * kick * pBlendVal;
        skater.rig.torso.position.set(0, 1.0 + fLift * 0.25 - 0.045 * Math.abs(kick) * pBlendVal, 0);
        skater.rig.torso.rotation.set(-0.14 - 0.08 * kick * pBlendVal, 0, 0);

        const dogSpeedNorm = Math.min(1, speedMs / 14);
        skater.rig.helmet.position.set(0, 1.46 - 0.045 * Math.abs(kick) * pBlendVal, -0.05);
        skater.rig.visor.position.set(0, 1.5 - 0.045 * Math.abs(kick) * pBlendVal, -0.235);
        skater.rig.tailPivot.rotation.y = Math.sin(elapsed * (6 + dogSpeedNorm * 6)) * 0.38 + lean * 0.6;
        skater.rig.earL.rotation.x = 0.18 + 0.32 * dogSpeedNorm + Math.sin(elapsed * 8) * 0.08;
        skater.rig.earR.rotation.x = 0.18 + 0.32 * dogSpeedNorm - Math.sin(elapsed * 8 + 0.6) * 0.08;
        skater.rig.bandanaTail.rotation.x = 0.26 + 0.72 * dogSpeedNorm + Math.sin(elapsed * 12) * 0.12 * dogSpeedNorm;
        skater.rig.armL.position.set(-0.24, 1.06, -0.08 + 0.1 * kick * pBlendVal);
        skater.rig.armL.rotation.set(0.25 - 0.35 * kick * pBlendVal, 0, 0.45);
        skater.rig.armR.position.set(0.24, 1.06, 0.1 - 0.1 * kick * pBlendVal);
        skater.rig.armR.rotation.set(-0.25 + 0.35 * kick * pBlendVal, 0, -0.45);

        const wSpin = speedMs * dt * 18;
        skater.wheels.forEach((w) => {
          w.rotation.x -= wSpin;
        });
        skater.shadowPlane.position.y = -heightAbove + 0.025;
        (skater.shadowPlane.material as THREE.MeshBasicMaterial).opacity = Math.max(0.12, 0.55 - heightAbove * 0.04);
      };

      const poseKitten = (
        speedMs: number,
        lean: number,
        spin: number,
        flip: number,
        flipLift: number,
        pPhase: number,
        pBlendVal: number,
        isFlipping: boolean,
        grounded: boolean,
        grinding: boolean,
        heightAbove: number,
      ) => {
        const fLift = isFlipping ? 0.05 : 0;
        const stride = Math.sin(pPhase);
        const speedNorm = Math.min(1, speedMs / 14);
        const airTuck = !grounded && !grinding ? 0.35 : 0;

        kitten.bodyPivot.rotation.z = -lean;
        kitten.bodyPivot.rotation.y = spin;
        kitten.trickPivot.rotation.x = flip;
        kitten.trickPivot.rotation.z = 0;
        kitten.trickPivot.rotation.y = 0;
        kitten.trickPivot.position.y = 0.62 + flipLift * 0.4;

        if (grinding) {
          kitten.leftLegPivot.rotation.set(0.28, 0.55, -0.22);
          kitten.rightLegPivot.rotation.set(-0.22, -0.55, 0.22);
          kitten.leftBootPivot.rotation.y = 0.35;
          kitten.rightBootPivot.rotation.y = -0.35;
          kitten.torsoGroup.rotation.x = 0.26;
          kitten.leftArmPivot.rotation.set(-0.3, 0, -0.65);
          kitten.rightArmPivot.rotation.set(-0.3, 0, 0.65);
        } else {
          kitten.leftLegPivot.rotation.set(
            stride * 0.52 * pBlendVal - airTuck,
            0,
            (-0.06 - Math.max(0, stride) * 0.14) * pBlendVal,
          );
          kitten.rightLegPivot.rotation.set(
            -stride * 0.52 * pBlendVal - airTuck * 0.7,
            0,
            (0.06 + Math.max(0, -stride) * 0.14) * pBlendVal,
          );
          kitten.leftBootPivot.rotation.y = 0.16 * pBlendVal;
          kitten.rightBootPivot.rotation.y = -0.16 * pBlendVal;
          kitten.torsoGroup.rotation.x = 0.14 + 0.18 * speedNorm + 0.06 * Math.abs(stride) * pBlendVal;
          kitten.leftArmPivot.rotation.set(-stride * 0.45 * pBlendVal, 0, -0.14 - 0.18 * speedNorm);
          kitten.rightArmPivot.rotation.set(stride * 0.45 * pBlendVal, 0, 0.14 + 0.18 * speedNorm);
        }

        kitten.torsoGroup.position.y = 0.54 - 0.04 * Math.abs(stride) * pBlendVal + fLift * 0.12;
        kitten.headPivot.rotation.x = -0.1 * speedNorm;
        kitten.headPivot.rotation.y = -lean * 0.35;
        kitten.earL.rotation.x = 0.1 + 0.22 * speedNorm + Math.sin(elapsed * 9) * 0.05;
        kitten.earR.rotation.x = 0.1 + 0.22 * speedNorm - Math.sin(elapsed * 9 + 0.8) * 0.05;
        kitten.tailPivot.rotation.y = Math.sin(elapsed * (5 + speedNorm * 6)) * (0.28 + 0.2 * speedNorm) + lean * 0.8;
        kitten.tailPivot.rotation.x = 0.15 + 0.3 * speedNorm;
        kitten.scarfTail.rotation.x = 0.22 + 0.78 * speedNorm + Math.sin(elapsed * (10 + speedNorm * 10)) * 0.12 * speedNorm;

        const wSpin = speedMs * dt * 18;
        kitten.wheels.forEach((w) => {
          w.rotation.x -= wSpin;
        });
        kitten.shadowPlane.position.y = -heightAbove + 0.025;
        (kitten.shadowPlane.material as THREE.MeshBasicMaterial).opacity = Math.max(0.12, 0.52 - heightAbove * 0.04);
      };

      // Position & animate active player character
      const terrainZ = activeTerr.sampleAt(telem.x, telem.y).z;
      const heightAboveTerrain = Math.max(0, telem.z - terrainZ);
      orientRig(
        playerRoot,
        telem.x,
        telem.y,
        telem.z,
        telem.normal.x,
        telem.normal.y,
        telem.normal.z,
        physics.heading,
        telem.grounded,
      );
      if (isKitten) {
        poseKitten(
          telem.speedMs,
          physics.leanAngle,
          physics.spinAngle,
          physics.frontFlipAngle,
          physics.flipLift,
          physics.pedalPhase,
          pedalBlend,
          physics.frontFlipRemaining > 0,
          telem.grounded,
          telem.grinding,
          heightAboveTerrain,
        );
      } else {
        poseDog(
          telem.speedMs,
          physics.leanAngle,
          physics.spinAngle,
          physics.frontFlipAngle,
          physics.flipLift,
          physics.pedalPhase,
          pedalBlend,
          physics.frontFlipRemaining > 0,
          heightAboveTerrain,
        );
      }

      // Position & animate rival character when racing on Level 4
      if (isRace) {
        const rSample = snakeTerrain.sampleAt(rivalX, rivalY);
        orientRig(
          rivalRoot,
          rivalX,
          rivalY,
          rSample.z,
          rSample.normal.x,
          rSample.normal.y,
          rSample.normal.z,
          rivalHeading,
          true,
        );
        const rPedal = rivalSpeed > 1.2 && !raceHolding ? 0.85 : 0;
        if (isKitten) {
          poseDog(rivalSpeed, rivalLean, 0, 0, 0, rivalPedalPhase, rPedal, false, 0);
        } else {
          poseKitten(rivalSpeed, rivalLean, 0, 0, 0, rivalPedalPhase, rPedal, false, true, false, 0);
        }
      }

      // Update grind spark particle pool (zero allocations)
      if (telem.grinding) {
        const emitCount = telem.grindingRail && telem.grindingRail !== 'Bowl Coping' ? 3 : 2;
        for (let e = 0; e < emitCount; e++) {
          const i3 = sparkCursor * 3;
          sparkPositions[i3] = playerRoot.position.x + (Math.random() - 0.5) * 0.16;
          sparkPositions[i3 + 1] = playerRoot.position.y + 0.04;
          sparkPositions[i3 + 2] = playerRoot.position.z + (Math.random() - 0.5) * 0.16;
          sparkVelocities[i3] = (Math.random() - 0.5) * 2.8 - Math.cos(physics.heading) * 2.0;
          sparkVelocities[i3 + 1] = 1.6 + Math.random() * 2.4;
          sparkVelocities[i3 + 2] = (Math.random() - 0.5) * 2.8 + Math.sin(physics.heading) * 2.0;
          sparkLife[sparkCursor] = 0.25 + Math.random() * 0.2;
          sparkCursor = (sparkCursor + 1) % sparkCount;
        }
      }
      let anySparkAlive = false;
      for (let i = 0; i < sparkCount; i++) {
        if (sparkLife[i] > 0) {
          anySparkAlive = true;
          sparkLife[i] -= dt;
          const i3 = i * 3;
          sparkVelocities[i3 + 1] -= 9.5 * dt;
          sparkPositions[i3] += sparkVelocities[i3] * dt;
          sparkPositions[i3 + 1] += sparkVelocities[i3 + 1] * dt;
          sparkPositions[i3 + 2] += sparkVelocities[i3 + 2] * dt;
          if (sparkLife[i] <= 0) {
            sparkPositions[i3 + 1] = -999;
          }
        }
      }
      sparkPoints.visible = anySparkAlive;
      if (anySparkAlive) {
        (sparkGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      }

      // Animate Junkyard Guard Tiger lunging on its steel chain (park levels L1-L3)
      if (!isRace && levelThemeRef.current === 'junkyard') {
        guardDog.update(
          dt,
          elapsed,
          physics.pos,
          telem.grinding,
          () => {
            physics.triggerNearBite();
            audioRef.current.playDogBark();
          },
          () => {
            audioRef.current.playDogBark();
          },
        );
      }

      // Rotate & respawn spray cans cycling: Spray Can -> CAPITAL (A-Z) -> lowercase (a-z)
      const pickNextLetter = (isUpper: boolean): string => {
        const alphabet = isUpper ? REQUIRED_UPPER_LETTERS : REQUIRED_LOWER_LETTERS;
        const owned = new Set(
          isUpper ? letterChestUpperRef.current : letterChestLowerRef.current,
        );
        const startIdx = isUpper ? upperLetterCursor : lowerLetterCursor;
        // Try to pick a different uncollected letter first so multiple respawn spots cover A-Z fast
        for (let step = 0; step < alphabet.length; step++) {
          const idx = (startIdx + step) % alphabet.length;
          const ch = alphabet[idx];
          if (!owned.has(ch)) {
            if (isUpper) upperLetterCursor = (idx + 1) % alphabet.length;
            else lowerLetterCursor = (idx + 1) % alphabet.length;
            return ch;
          }
        }
        // All 26 collected: wrap cleanly through the alphabet for trade-in value
        const ch = alphabet[startIdx % alphabet.length];
        if (isUpper) upperLetterCursor = (startIdx + 1) % alphabet.length;
        else lowerLetterCursor = (startIdx + 1) % alphabet.length;
        return ch;
      };

      canManager.update(
        dt,
        elapsed,
        physics.pos,
        upgradesRef.current.magnetRadius,
        pickNextLetter,
        (can, isRespawn) => {
          const cSpec = CAN_COLOR_MAP[can.color];
          physics.triggerCanPickup(cSpec.name);
          audioRef.current.playCanPickup();
          onCollectCanRef.current(can, isRespawn);
        },
        (letter, isRespawn) => {
          physics.triggerLetterPickup(letter.char, letter.isUpper);
          audioRef.current.playLetterPickup(letter.isUpper);
          onCollectLetterRef.current(letter, isRespawn);
        },
      );

      // Rotate & respawn floating capital & lowercase graffiti letters cycling A-Z / a-z
      letterManager.update(
        dt,
        elapsed,
        physics.pos,
        upgradesRef.current.magnetRadius,
        pickNextLetter,
        (letter, isRespawn) => {
          physics.triggerLetterPickup(letter.char, letter.isUpper);
          audioRef.current.playLetterPickup(letter.isUpper);
          onCollectLetterRef.current(letter, isRespawn);
        },
      );

      // Check proximity to the Junkyard Skate Shop trade-in mat (park levels L1-L3)
      const nearShopNow =
        !isRace && levelThemeRef.current === 'junkyard' && skateShop.update(elapsed, physics.pos);
      if (nearShopNow !== lastNearShop) {
        lastNearShop = nearShopNow;
        onNearShopChangeRef.current(nearShopNow);
      }

      if (levelThemeRef.current === 'junkyard') {
        courseBillboard.update(elapsed);
      }

      const ov = overlaysRef.current;
      const isBlueprint = levelThemeRef.current === 'blueprint';
      courseBuild.wireMesh.visible = ov.showWireframe && isBlueprint && !isRace;
      snakeBuild.wireMesh.visible = ov.showWireframe && isBlueprint && isRace;
      nodesGroup.visible = ov.showNodes && isBlueprint && !isRace;
      vectorsGroup.visible = ov.showNormals && isBlueprint;
      trajLine.visible = ov.showTrajectory && !isRace;

      if (ov.showNodes && !isRace) {
        clickableNodeMeshes.forEach((m) => {
          const isSel = m.userData.nodeId === selectedNodeRef.current;
          const s = isSel ? 1.38 + Math.sin(elapsed * 4) * 0.08 : 1.0;
          m.scale.setScalar(s);
        });
      }

      if (ov.showNormals && isBlueprint) {
        vectorsGroup.position.set(playerRoot.position.x, playerRoot.position.y + 0.2, playerRoot.position.z);
        diagramNormalToThree(telem.normal.x, telem.normal.y, telem.normal.z, _v1);
        normalArrow.setDirection(_v1);

        const gDotN = -9.81 * telem.normal.z;
        const gtx = -gDotN * telem.normal.x;
        const gty = -gDotN * telem.normal.y;
        const gtz = -9.81 - gDotN * telem.normal.z;
        _v2.set(gtx, gtz, -gty);
        const gLen = _v2.length();
        if (gLen > 0.08) {
          gravityArrow.visible = true;
          gravityArrow.setDirection(_v2.normalize());
          gravityArrow.setLength(Math.min(3.0, 0.7 + gLen * 0.4), 0.32, 0.18);
        } else {
          gravityArrow.visible = false;
        }
      }

      if (ov.showTrajectory && !isRace) {
        const arc = physics.getPredictedJumpArc(trajCount - 1);
        const posAttr = trajGeo.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < arc.length; i++) {
          diagramToThree(arc[i].x, arc[i].y, arc[i].z, _v1);
          posAttr.setXYZ(i, _v1.x, _v1.y + 0.08, _v1.z);
        }
        posAttr.needsUpdate = true;
        trajLine.computeLineDistances();
      }

      // Camera modes (always track the active player rig!)
      const camMode = cameraModeRef.current;
      const worldSkaterX = playerRoot.position.x * currentScale;
      const worldSkaterY = playerRoot.position.y * currentScale;
      const worldSkaterZ = playerRoot.position.z * currentScale;

      if (camMode === 'chase') {
        controls.enabled = false;
        camera.up.copy(_up);
        const dist = (isRace ? 9.2 : 8.4) * currentScale;
        const camH = (isRace ? 4.2 : 3.6) * currentScale;
        const backX = worldSkaterX - Math.cos(physics.heading) * dist;
        const backZ = worldSkaterZ + Math.sin(physics.heading) * dist;
        const desiredCam = _v1.set(backX, worldSkaterY + camH, backZ);
        camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredCam.x, 5.5, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredCam.y, 5.5, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredCam.z, 5.5, dt);

        const lookAheadX = worldSkaterX + Math.cos(physics.heading) * (3.8 * currentScale);
        const lookAheadZ = worldSkaterZ - Math.sin(physics.heading) * (3.8 * currentScale);
        controls.target.set(lookAheadX, worldSkaterY + 1.25 * currentScale, lookAheadZ);
        camera.lookAt(controls.target);

        const targetFov = 54 + Math.min(18, telem.speedKmh * 0.35);
        if (Math.abs(camera.fov - targetFov) > 0.1) {
          camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 4, dt);
          camera.updateProjectionMatrix();
        }
      } else if (camMode === 'helmet') {
        controls.enabled = false;
        const eyeH = (isKitten ? 1.24 : 1.48) - (telem.pedaling ? Math.abs(Math.sin(physics.pedalPhase)) * 0.035 : 0);
        const eyeFwd = isKitten ? -0.2 : -0.18;
        _v1.set(0, eyeH, eyeFwd).applyQuaternion(playerRoot.quaternion).add(playerRoot.position).multiplyScalar(currentScale);
        camera.position.copy(_v1);

        _qSpin.setFromAxisAngle(_up, physics.spinAngle);
        _qFlip.setFromAxisAngle(_right, physics.frontFlipAngle);
        _qSpin.multiply(_qFlip);
        _camFwd.set(0, -0.16, -1).applyQuaternion(_qSpin).applyQuaternion(playerRoot.quaternion).normalize();
        _camUp.set(Math.sin(physics.leanAngle * 0.45), Math.cos(physics.leanAngle * 0.45), 0)
          .applyQuaternion(_qSpin)
          .applyQuaternion(playerRoot.quaternion)
          .normalize();
        camera.up.copy(_camUp);
        _camLook.copy(_v1).addScaledVector(_camFwd, 6.0 * currentScale);
        camera.lookAt(_camLook);

        const targetFov = 90 + Math.min(10, telem.speedKmh * 0.16);
        if (Math.abs(camera.fov - targetFov) > 0.15) {
          camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 5, dt);
          camera.updateProjectionMatrix();
        }
      } else if (camMode === 'blueprint') {
        controls.enabled = true;
        camera.up.copy(_up);
        if (prevCamMode !== 'blueprint') {
          camera.fov = 46;
          camera.updateProjectionMatrix();
          if (isRace) {
            camera.position.set(-64 * currentScale, 72 * currentScale, -48 * currentScale);
            controls.target.set(
              SNAKE_SPEC.centerBaseX * currentScale,
              4.0 * currentScale,
              -82 * currentScale,
            );
          } else {
            camera.position.set(-40 * currentScale, 44 * currentScale, 28 * currentScale);
            controls.target.set(
              COURSE_SPEC.halfWidthM * currentScale,
              6.2 * currentScale,
              -COURSE_SPEC.totalLengthM * 0.5 * currentScale,
            );
          }
        }
        controls.update();
      } else {
        controls.enabled = true;
        camera.up.copy(_up);
        if (prevCamMode !== 'orbit') {
          camera.fov = 52;
          camera.updateProjectionMatrix();
          camera.position.set(
            worldSkaterX - 16 * currentScale,
            worldSkaterY + 12 * currentScale,
            worldSkaterZ + 17 * currentScale,
          );
          controls.target.set(worldSkaterX, worldSkaterY + 1.1 * currentScale, worldSkaterZ);
        }
        controls.update();
      }
      prevCamMode = camMode;

      renderer.render(scene, camera);

      // Project 3D node leader callouts (only in Blueprint view of park levels L1-L3)
      const vpW = container.clientWidth;
      const vpH = container.clientHeight;
      COURSE_NODES.forEach((n) => {
        const el = labelRefs.current[n.id];
        if (!el) return;
        if (!ov.showNodes || levelThemeRef.current !== 'blueprint' || isRace) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          return;
        }
        const wp = nodeWorldPositions[n.id];
        _proj.set(wp.x * currentScale, (wp.y + 0.45) * currentScale, wp.z * currentScale);
        _proj.project(camera);
        if (_proj.z < -1 || _proj.z > 1) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          return;
        }
        const sx = (_proj.x * 0.5 + 0.5) * vpW;
        const sy = (-_proj.y * 0.5 + 0.5) * vpH;
        if (sx < 10 || sx > vpW - 10 || sy < 56 || sy > vpH - 40) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          return;
        }
        el.style.opacity = '1';
        el.style.pointerEvents = 'auto';
        el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -115%)`;
      });

      if (elapsed - lastTelemetryPush >= 0.05) {
        lastTelemetryPush = elapsed;
        onTelemetryRef.current(telem);
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      controls.dispose();
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        if (mesh.material) {
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach((m) => m.dispose());
        }
      });
      bowlTex.dispose();
      pipeTex.dispose();
      deckTex.dispose();
      brickTex.dispose();
      junkTex.concrete.dispose();
      junkTex.asphalt.dispose();
      junkTex.chainLink.dispose();
      junkTex.rust.dispose();
      floorBlueprintMat.dispose();
      floorJunkyardMat.dispose();
      courseBillboard.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [mobileInputRef]);

  return (
    <div className="relative w-full h-full bg-[#061626] overflow-hidden">
      <div ref={mountRef} className="w-full h-full" />

      {/* Projected 3D Blueprint Leader Callouts for N1-N10 */}
      <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
        {COURSE_NODES.map((n) => {
          const isSelected = selectedNodeId === n.id;
          return (
            <button
              key={n.id}
              ref={(el) => {
                labelRefs.current[n.id] = el;
              }}
              type="button"
              onClick={() => onSelectNode(n.id)}
              className={`absolute top-0 left-0 flex flex-col items-center text-left transition-opacity duration-150 ${
                isSelected ? 'z-20' : 'z-10'
              }`}
              style={{ opacity: 0 }}
            >
              <div
                className={`px-2 py-1 rounded border text-[11px] leading-tight whitespace-nowrap ${
                  isSelected
                    ? 'bg-[#0b253c]/95 border-amber-400 text-white'
                    : 'bg-[#071a2b]/90 border-cyan-400/45 text-cyan-100 hover:border-cyan-300'
                }`}
              >
                <span className="font-mono-tabular font-semibold text-cyan-300 mr-1.5">
                  {n.id}
                </span>
                <span className="font-medium text-white">{n.label}</span>
                <span className="ml-1.5 font-mono-tabular text-[10px] text-cyan-300/80">
                  ({n.x.toFixed(1)}, {n.y.toFixed(1)}, {n.z.toFixed(2)})
                </span>
              </div>
              <div className="w-px h-3 bg-cyan-300/70" />
            </button>
          );
        })}
      </div>

      {contextLost && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#061626]/95 text-center px-6">
          <p className="font-display text-xl font-semibold text-white">3D Viewport Suspended</p>
          <p className="mt-2 max-w-md text-sm text-slate-400">
            WebGL rendering context was temporarily paused by the browser and will resume automatically.
          </p>
        </div>
      )}
    </div>
  );
}
