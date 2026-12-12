import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  COURSE_NODES,
  COURSE_SPEC,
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

export type CameraMode = 'chase' | 'orbit' | 'blueprint';

export interface ViewportOverlays {
  showWireframe: boolean;
  showNormals: boolean;
  showTrajectory: boolean;
  showNodes: boolean;
}

interface CourseViewportProps {
  slopeMode: SlopeMode;
  scaleFactor: number;
  cameraMode: CameraMode;
  overlays: ViewportOverlays;
  selectedNodeId: string | null;
  spawnTrigger: { id: SpawnId; seq: number };
  audioEnabled: boolean;
  onTelemetry: (t: PhysicsTelemetry) => void;
  onSelectNode: (nodeId: string) => void;
  mobileInputRef: React.MutableRefObject<SkaterInput>;
}

// Pre-allocated scratch helpers (zero GC inside animation loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _proj = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _q1 = new THREE.Quaternion();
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

interface SkaterRig {
  frontShoe: THREE.Mesh;
  backShoe: THREE.Mesh;
  frontLeg: THREE.Mesh;
  backLeg: THREE.Mesh;
  torso: THREE.Mesh;
  armL: THREE.Mesh;
  armR: THREE.Mesh;
  helmet: THREE.Mesh;
  visor: THREE.Mesh;
}

function buildCompositeSkater(): {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  wheels: THREE.Mesh[];
  shadowPlane: THREE.Mesh;
  rig: SkaterRig;
} {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 64;
  shadowCanvas.height = 64;
  const sCtx = shadowCanvas.getContext('2d')!;
  const grad = sCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(0,0,0,0.65)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 64, 64);
  const shadowTex = new THREE.CanvasTexture(shadowCanvas);
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.0, 1.35),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.55 }),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.025;
  root.add(shadowPlane);

  const deckMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.42, metalness: 0.08 });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.92, metalness: 0.0 });
  const truckMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.16, metalness: 0.92 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35, metalness: 0.08 });

  const deckBody = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.02, 0.8), deckMat);
  deckBody.position.y = 0.11;
  deckBody.castShadow = true;
  bodyPivot.add(deckBody);

  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.225, 0.008, 0.76), gripMat);
  grip.position.y = 0.123;
  bodyPivot.add(grip);

  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.018, 0.14), deckMat);
  nose.position.set(0, 0.135, -0.44);
  nose.rotation.x = 0.34;
  nose.castShadow = true;
  bodyPivot.add(nose);

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.018, 0.14), deckMat);
  tail.position.set(0, 0.135, 0.44);
  tail.rotation.x = -0.34;
  tail.castShadow = true;
  bodyPivot.add(tail);

  const wheels: THREE.Mesh[] = [];
  const wheelGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.034, 16);
  wheelGeo.rotateZ(Math.PI / 2);

  [-0.25, 0.25].forEach((zOff) => {
    const hanger = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.23, 10), truckMat);
    hanger.rotation.z = Math.PI / 2;
    hanger.position.set(0, 0.06, zOff);
    bodyPivot.add(hanger);

    const baseplate = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.032, 0.075), truckMat);
    baseplate.position.set(0, 0.088, zOff);
    bodyPivot.add(baseplate);

    [-0.115, 0.115].forEach((xOff) => {
      const wheel = new THREE.Mesh(wheelGeo, wheelMat);
      wheel.position.set(xOff, 0.04, zOff);
      wheel.castShadow = true;
      bodyPivot.add(wheel);
      wheels.push(wheel);
    });
  });

  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.48 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.22, metalness: 0.15 });
  const visorMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.12, metalness: 0.85 });

  const shoes: THREE.Mesh[] = [];
  const legs: THREE.Mesh[] = [];
  [-0.17, 0.17].forEach((zPos, idx) => {
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.075, 0.22), shoeMat);
    shoe.position.set(idx === 0 ? -0.02 : 0.02, 0.172, zPos);
    shoe.rotation.y = Math.PI / 2;
    shoe.castShadow = true;
    bodyPivot.add(shoe);
    shoes.push(shoe);

    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.66, 6, 12), pantsMat);
    leg.position.set(idx === 0 ? -0.02 : 0.02, 0.57, zPos * 0.85);
    leg.rotation.x = idx === 0 ? 0.08 : -0.08;
    leg.castShadow = true;
    bodyPivot.add(leg);
    legs.push(leg);
  });

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.165, 0.48, 6, 14), jacketMat);
  torso.position.set(0, 1.18, 0);
  torso.rotation.x = -0.14;
  torso.castShadow = true;
  bodyPivot.add(torso);

  const armL = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.4, 4, 10), jacketMat);
  armL.position.set(-0.22, 1.24, -0.08);
  armL.rotation.set(0.25, 0, 0.45);
  bodyPivot.add(armL);

  const armR = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.4, 4, 10), jacketMat);
  armR.position.set(0.22, 1.24, 0.1);
  armR.rotation.set(-0.25, 0, -0.45);
  bodyPivot.add(armR);

  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.155, 20, 16), helmetMat);
  helmet.position.set(0, 1.67, -0.04);
  helmet.castShadow = true;
  bodyPivot.add(helmet);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.075, 0.09), visorMat);
  visor.position.set(0, 1.65, -0.155);
  bodyPivot.add(visor);

  return {
    root,
    bodyPivot,
    wheels,
    shadowPlane,
    rig: {
      frontShoe: shoes[0],
      backShoe: shoes[1],
      frontLeg: legs[0],
      backLeg: legs[1],
      torso,
      armL,
      armR,
      helmet,
      visor,
    },
  };
}

function buildBlueprintAxes(): THREE.Group {
  const group = new THREE.Group();
  const origin = diagramToThree(-COURSE_SPEC.deckPadM - 1.2, -COURSE_SPEC.deckPadM - 1.2, 0.0);

  const xArrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), origin, 19, 0x67e8f9, 0.85, 0.42);
  const yArrow = new THREE.ArrowHelper(new THREE.Vector3(0, 0, -1), origin, 41, 0x67e8f9, 0.85, 0.42);
  const zArrow = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), origin, 12.5, 0x67e8f9, 0.85, 0.42);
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
  },
) {
  const group = new THREE.Group();
  const wirePositions: number[] = [];

  const pad = COURSE_SPEC.deckPadM;
  const xMin = -pad;
  const xMax = COURSE_SPEC.widthM + pad;
  const yMid = COURSE_SPEC.bowlLengthM;
  const yMax = COURSE_SPEC.totalLengthM + pad;

  // 1. Lower Sunken Bowl Section (Y = -pad .. 18.29 m)
  const bowlMesh = buildGridPatch(
    56,
    64,
    xMin,
    xMax,
    -pad,
    yMid - 0.001,
    (x, y) => terrain.sampleAt(x, y).z,
    materials.bowl,
    wirePositions,
    3,
    3,
  );
  group.add(bowlMesh);

  // 2. Upper Half-Pipe Section (Y = 18.29 .. 36.58 + pad)
  const pipeMesh = buildGridPatch(
    60,
    40,
    xMin,
    xMax,
    yMid,
    yMax,
    (x, y) => evalHalfPipeCrossSection(x, terrain.slopeMode).z,
    materials.halfpipe,
    wirePositions,
    3,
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
  const rimSegs = 80;
  for (let i = 0; i < rimSegs; i++) {
    const p = getBowlRimPoint(i / rimSegs);
    rimPts.push(diagramToThree(p.x, p.y, COURSE_SPEC.lowLipZ + 0.035));
  }
  const bowlCopingCurve = new THREE.CatmullRomCurve3(rimPts, true, 'catmullrom', 0.15);
  const bowlCopingMesh = new THREE.Mesh(
    new THREE.TubeGeometry(bowlCopingCurve, 140, 0.068, 10, true),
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
  scaleFactor,
  cameraMode,
  overlays,
  selectedNodeId,
  spawnTrigger,
  audioEnabled,
  onTelemetry,
  onSelectNode,
  mobileInputRef,
}: CourseViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const labelRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [contextLost, setContextLost] = useState(false);

  const overlaysRef = useRef(overlays);
  overlaysRef.current = overlays;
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

  const physicsRef = useRef<SkateboardPhysics | null>(null);
  const terrainRef = useRef<CourseTerrain>(new CourseTerrain(slopeMode));
  const audioRef = useRef<SkateAudioEngine>(new SkateAudioEngine());
  const rebuildTerrainCallbackRef = useRef<((mode: SlopeMode) => void) | null>(null);

  useEffect(() => {
    audioRef.current.setEnabled(audioEnabled);
  }, [audioEnabled]);

  useEffect(() => {
    if (physicsRef.current && spawnTrigger.seq > 0) {
      physicsRef.current.spawnAt(spawnTrigger.id);
    }
  }, [spawnTrigger]);

  useEffect(() => {
    if (rebuildTerrainCallbackRef.current) {
      rebuildTerrainCallbackRef.current(slopeMode);
    }
  }, [slopeMode]);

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
    scene.fog = new THREE.FogExp2(0x061626, 0.0065);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      46,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.02,
      400,
    );
    // Blueprint isometric framing matching the 45ft x 120ft (20ft high pipe / 10ft deep bowl) structure
    camera.position.set(-20, 24, 15);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.minDistance = 0.4;
    controls.maxDistance = 120;
    controls.target.set(6.86, 3.6, -18.3);

    // Blueprint CAD Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0x7dd3fc, 0x0c2438, 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xe0f2fe, 1.75);
    keyLight.position.set(-22, 38, 16);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 110;
    keyLight.shadow.camera.left = -32;
    keyLight.shadow.camera.right = 32;
    keyLight.shadow.camera.top = 32;
    keyLight.shadow.camera.bottom = -32;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.95);
    rimLight.position.set(28, 14, -50);
    scene.add(rimLight);

    // Blueprint ground datum & grid
    const horizonFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(360, 360),
      new THREE.MeshStandardMaterial({ color: 0x071a2c, roughness: 0.92, metalness: 0.05 }),
    );
    horizonFloor.rotation.x = -Math.PI / 2;
    horizonFloor.position.y = -0.04;
    horizonFloor.receiveShadow = true;
    scene.add(horizonFloor);

    const surveyGrid = new THREE.GridHelper(120, 40, 0x164e70, 0x0d2d45);
    surveyGrid.position.set(7.16, -0.02, -18.3);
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

    const courseMats = {
      bowl: new THREE.MeshStandardMaterial({ map: bowlTex, roughness: 0.56, metalness: 0.14 }),
      halfpipe: new THREE.MeshStandardMaterial({ map: pipeTex, roughness: 0.52, metalness: 0.16 }),
      deck: new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.68, metalness: 0.1 }),
      steel: new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.18, metalness: 0.92 }),
    };

    let currentTerrain = new CourseTerrain(slopeMode);
    terrainRef.current = currentTerrain;
    const physics = new SkateboardPhysics(currentTerrain);
    physicsRef.current = physics;

    let courseBuild = createCourseMeshes(currentTerrain, courseMats);
    worldGroup.add(courseBuild.group);

    rebuildTerrainCallbackRef.current = (nextMode: SlopeMode) => {
      if (nextMode === currentTerrain.slopeMode) return;
      currentTerrain = new CourseTerrain(nextMode);
      terrainRef.current = currentTerrain;
      physics.setTerrain(currentTerrain);

      worldGroup.remove(courseBuild.group);
      courseBuild.group.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
      });
      courseBuild = createCourseMeshes(currentTerrain, courseMats);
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

    const skater = buildCompositeSkater();
    worldGroup.add(skater.root);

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
      if (e.code === 'KeyF' && !e.repeat) {
        physics.queueSpin360();
      }
      if (e.code === 'KeyR' && !e.repeat) {
        physics.spawnAt('Pipe');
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
    let grabBlend = 0;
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
        indieGrabHeld: Boolean(keys.Space || keys.KeyG || mIn.indieGrabHeld),
        spin360Pressed: mIn.spin360Pressed,
        grindHeld: Boolean(keys.KeyE || mIn.grindHeld),
      };
      mIn.spin360Pressed = false;

      physics.step(dt, input, {
        onOllie: () => audioRef.current.playOllie(),
        onLand: (impact) => audioRef.current.playLand(impact),
      });

      const telem = physics.getTelemetry();
      audioRef.current.updateContinuous(telem.speedMs, telem.grounded, telem.grinding, telem.surface);

      const targetScale = scaleFactorRef.current;
      currentScale = THREE.MathUtils.damp(currentScale, targetScale, 8, dt);
      worldGroup.scale.setScalar(currentScale);
      surveyGrid.scale.setScalar(currentScale);

      diagramToThree(telem.x, telem.y, telem.z, skater.root.position);
      diagramNormalToThree(telem.normal.x, telem.normal.y, telem.normal.z, _v1);

      _v2.set(Math.cos(physics.heading), 0, -Math.sin(physics.heading)).normalize();
      if (telem.grounded) {
        const dot = _v2.dot(_v1);
        _v2.addScaledVector(_v1, -dot).normalize();
      } else {
        _v1.copy(_up);
      }

      _v3.crossVectors(_v2, _v1).normalize();
      const forwardNegZ = _v2.clone().negate();
      _m1.makeBasis(_v3, _v1, forwardNegZ);
      _q1.setFromRotationMatrix(_m1);
      skater.root.quaternion.slerp(_q1, Math.min(1, dt * 16));

      skater.bodyPivot.rotation.z = -physics.leanAngle;
      skater.bodyPivot.rotation.y = physics.spinAngle;

      // Animate 3D auto-pedaling leg kick and airborne Indie Grab tuck/reach
      pedalBlend = THREE.MathUtils.damp(pedalBlend, telem.pedaling ? 1 : 0, 10, dt);
      grabBlend = THREE.MathUtils.damp(grabBlend, telem.indieGrabbing ? 1 : 0, 14, dt);

      const kick = Math.sin(physics.pedalPhase);
      const lift = Math.max(0, -Math.cos(physics.pedalPhase));
      const pBlend = pedalBlend * (1 - grabBlend);

      skater.bodyPivot.rotation.x = 0.09 * grabBlend;

      skater.rig.frontShoe.position.set(-0.02, 0.172, -0.17);
      skater.rig.backShoe.position.set(
        0.02 + 0.17 * pBlend,
        0.172 - 0.1 * pBlend + 0.08 * lift * pBlend,
        0.17 + 0.24 * kick * pBlend,
      );

      skater.rig.frontLeg.position.set(-0.02, 0.57 - 0.18 * grabBlend, -0.1445);
      skater.rig.frontLeg.rotation.x = 0.08 + 0.55 * grabBlend;

      skater.rig.backLeg.position.set(
        0.02 + 0.12 * pBlend,
        0.57 - 0.05 * pBlend + 0.04 * lift * pBlend - 0.18 * grabBlend,
        0.1445 + 0.12 * kick * pBlend,
      );
      skater.rig.backLeg.rotation.x = -0.08 - 0.42 * kick * pBlend - 0.55 * grabBlend;

      skater.rig.torso.position.set(
        0.04 * grabBlend,
        1.18 - 0.045 * Math.abs(kick) * pBlend - 0.34 * grabBlend,
        -0.06 * grabBlend,
      );
      skater.rig.torso.rotation.set(
        -0.14 - 0.08 * kick * pBlend - 0.36 * grabBlend,
        0,
        -0.22 * grabBlend,
      );

      skater.rig.helmet.position.set(0.05 * grabBlend, 1.67 - 0.045 * Math.abs(kick) * pBlend - 0.36 * grabBlend, -0.04 - 0.14 * grabBlend);
      skater.rig.visor.position.set(0.05 * grabBlend, 1.65 - 0.045 * Math.abs(kick) * pBlend - 0.36 * grabBlend, -0.155 - 0.14 * grabBlend);

      skater.rig.armL.position.set(
        -0.22 - 0.09 * grabBlend,
        1.24 - 0.28 * grabBlend,
        -0.08 + 0.1 * kick * pBlend - 0.08 * grabBlend,
      );
      skater.rig.armL.rotation.set(
        0.25 - 0.35 * kick * pBlend + 0.3 * grabBlend,
        0,
        0.45 + 0.65 * grabBlend,
      );

      skater.rig.armR.position.set(
        0.22 - 0.05 * grabBlend,
        1.24 - 0.78 * grabBlend,
        0.1 - 0.1 * kick * pBlend - 0.08 * grabBlend,
      );
      skater.rig.armR.rotation.set(
        -0.25 + 0.35 * kick * pBlend + 0.08 * grabBlend,
        0,
        -0.45 + 0.68 * grabBlend,
      );

      const wheelSpin = telem.speedMs * dt * 18;
      skater.wheels.forEach((w) => {
        w.rotation.x -= wheelSpin;
      });

      const terrainZ = currentTerrain.sampleAt(telem.x, telem.y).z;
      const heightAboveTerrain = Math.max(0, telem.z - terrainZ);
      skater.shadowPlane.position.y = -heightAboveTerrain + 0.025;
      (skater.shadowPlane.material as THREE.MeshBasicMaterial).opacity = Math.max(0.12, 0.55 - heightAboveTerrain * 0.04);

      const ov = overlaysRef.current;
      courseBuild.wireMesh.visible = ov.showWireframe;
      nodesGroup.visible = ov.showNodes;
      vectorsGroup.visible = ov.showNormals;
      trajLine.visible = ov.showTrajectory;

      if (ov.showNodes) {
        clickableNodeMeshes.forEach((m) => {
          const isSel = m.userData.nodeId === selectedNodeRef.current;
          const s = isSel ? 1.38 + Math.sin(elapsed * 4) * 0.08 : 1.0;
          m.scale.setScalar(s);
        });
      }

      if (ov.showNormals) {
        vectorsGroup.position.set(skater.root.position.x, skater.root.position.y + 0.2, skater.root.position.z);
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

      if (ov.showTrajectory) {
        const arc = physics.getPredictedJumpArc(trajCount - 1);
        const posAttr = trajGeo.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < arc.length; i++) {
          diagramToThree(arc[i].x, arc[i].y, arc[i].z, _v1);
          posAttr.setXYZ(i, _v1.x, _v1.y + 0.08, _v1.z);
        }
        posAttr.needsUpdate = true;
        trajLine.computeLineDistances();
      }

      // Camera modes
      const camMode = cameraModeRef.current;
      const worldSkaterX = skater.root.position.x * currentScale;
      const worldSkaterY = skater.root.position.y * currentScale;
      const worldSkaterZ = skater.root.position.z * currentScale;

      if (camMode === 'chase') {
        controls.enabled = false;
        const dist = 8.4 * currentScale;
        const camH = 3.6 * currentScale;
        const backX = worldSkaterX - Math.cos(physics.heading) * dist;
        const backZ = worldSkaterZ + Math.sin(physics.heading) * dist;
        const desiredCam = _v1.set(backX, worldSkaterY + camH, backZ);
        camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredCam.x, 5.5, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredCam.y, 5.5, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredCam.z, 5.5, dt);

        const lookAheadX = worldSkaterX + Math.cos(physics.heading) * (3.2 * currentScale);
        const lookAheadZ = worldSkaterZ - Math.sin(physics.heading) * (3.2 * currentScale);
        controls.target.set(lookAheadX, worldSkaterY + 1.25 * currentScale, lookAheadZ);
        camera.lookAt(controls.target);

        const targetFov = 54 + Math.min(16, telem.speedKmh * 0.35);
        if (Math.abs(camera.fov - targetFov) > 0.1) {
          camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 4, dt);
          camera.updateProjectionMatrix();
        }
      } else if (camMode === 'blueprint') {
        controls.enabled = true;
        if (prevCamMode !== 'blueprint') {
          camera.fov = 46;
          camera.updateProjectionMatrix();
          camera.position.set(-20 * currentScale, 24 * currentScale, 15 * currentScale);
          controls.target.set(6.86 * currentScale, 3.6 * currentScale, -18.3 * currentScale);
        }
        controls.update();
      } else {
        controls.enabled = true;
        if (prevCamMode !== 'orbit') {
          camera.fov = 52;
          camera.updateProjectionMatrix();
          camera.position.set(
            worldSkaterX - 12 * currentScale,
            worldSkaterY + 9.5 * currentScale,
            worldSkaterZ + 13 * currentScale,
          );
          controls.target.set(worldSkaterX, worldSkaterY + 1.1 * currentScale, worldSkaterZ);
        }
        controls.update();
      }
      prevCamMode = camMode;

      renderer.render(scene, camera);

      // Project 3D node leader callouts
      const vpW = container.clientWidth;
      const vpH = container.clientHeight;
      COURSE_NODES.forEach((n) => {
        const el = labelRefs.current[n.id];
        if (!el) return;
        if (!ov.showNodes) {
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
