import * as THREE from 'three';
import { COURSE_SPEC } from './courseData';
import { diagramToThree } from './terrain';

export interface JunkyardTextures {
  concrete: THREE.CanvasTexture;
  asphalt: THREE.CanvasTexture;
  chainLink: THREE.CanvasTexture;
  rust: THREE.CanvasTexture;
}

export interface GuardDogController {
  group: THREE.Group;
  update: (
    dt: number,
    elapsed: number,
    skaterDiagramPos: { x: number; y: number; z: number },
    grinding: boolean,
    onNearBite: () => void,
    onBark?: () => void,
  ) => void;
}

export function createJunkyardTextures(renderer: THREE.WebGLRenderer): JunkyardTextures {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  // 1. Gritty weathered concrete texture (bowl & half-pipe)
  const cCanvas = document.createElement('canvas');
  cCanvas.width = 512;
  cCanvas.height = 512;
  const cCtx = cCanvas.getContext('2d')!;
  cCtx.fillStyle = '#5c5b57';
  cCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 70 + Math.floor(Math.random() * 50);
    cCtx.fillStyle = `rgba(${v},${v - 2},${v - 6},0.16)`;
    cCtx.fillRect(x, y, 3, 3);
  }
  // Expansion joint grid + tire scuff marks
  cCtx.strokeStyle = 'rgba(30,28,24,0.45)';
  cCtx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 128) {
    cCtx.beginPath();
    cCtx.moveTo(i, 0);
    cCtx.lineTo(i, 512);
    cCtx.stroke();
    cCtx.beginPath();
    cCtx.moveTo(0, i);
    cCtx.lineTo(512, i);
    cCtx.stroke();
  }
  const concrete = new THREE.CanvasTexture(cCanvas);
  concrete.wrapS = THREE.RepeatWrapping;
  concrete.wrapT = THREE.RepeatWrapping;
  concrete.colorSpace = THREE.SRGBColorSpace;
  concrete.anisotropy = maxAniso;

  // 2. Cracked dark asphalt ground texture
  const aCanvas = document.createElement('canvas');
  aCanvas.width = 512;
  aCanvas.height = 512;
  const aCtx = aCanvas.getContext('2d')!;
  aCtx.fillStyle = '#252627';
  aCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 24 + Math.floor(Math.random() * 44);
    aCtx.fillStyle = `rgba(${v},${v},${v + 2},0.35)`;
    aCtx.fillRect(x, y, 2, 2);
  }
  // Oil stain patches
  for (let i = 0; i < 5; i++) {
    const ox = Math.random() * 512;
    const oy = Math.random() * 512;
    const g = aCtx.createRadialGradient(ox, oy, 4, ox, oy, 45);
    g.addColorStop(0, 'rgba(12,11,10,0.48)');
    g.addColorStop(1, 'rgba(12,11,10,0)');
    aCtx.fillStyle = g;
    aCtx.fillRect(ox - 45, oy - 45, 90, 90);
  }
  const asphalt = new THREE.CanvasTexture(aCanvas);
  asphalt.wrapS = THREE.RepeatWrapping;
  asphalt.wrapT = THREE.RepeatWrapping;
  asphalt.repeat.set(36, 36);
  asphalt.colorSpace = THREE.SRGBColorSpace;
  asphalt.anisotropy = maxAniso;

  // 3. Galvanized diamond chain-link fence texture (alpha cutout)
  const fCanvas = document.createElement('canvas');
  fCanvas.width = 256;
  fCanvas.height = 256;
  const fCtx = fCanvas.getContext('2d')!;
  fCtx.clearRect(0, 0, 256, 256);
  fCtx.strokeStyle = 'rgba(203, 213, 225, 0.85)';
  fCtx.lineWidth = 3;
  const step = 32;
  for (let i = -256; i <= 512; i += step) {
    fCtx.beginPath();
    fCtx.moveTo(i, 0);
    fCtx.lineTo(i + 256, 256);
    fCtx.stroke();
    fCtx.beginPath();
    fCtx.moveTo(i + 256, 0);
    fCtx.lineTo(i, 256);
    fCtx.stroke();
  }
  const chainLink = new THREE.CanvasTexture(fCanvas);
  chainLink.wrapS = THREE.RepeatWrapping;
  chainLink.wrapT = THREE.RepeatWrapping;
  chainLink.colorSpace = THREE.SRGBColorSpace;
  chainLink.anisotropy = maxAniso;

  // 4. Rusted corrugated scrap steel texture
  const rCanvas = document.createElement('canvas');
  rCanvas.width = 256;
  rCanvas.height = 256;
  const rCtx = rCanvas.getContext('2d')!;
  rCtx.fillStyle = '#5c3422';
  rCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 16) {
    rCtx.fillStyle = 'rgba(20,10,5,0.28)';
    rCtx.fillRect(x, 0, 6, 256);
    rCtx.fillStyle = 'rgba(217,119,6,0.12)';
    rCtx.fillRect(x + 6, 0, 4, 256);
  }
  for (let i = 0; i < 1800; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    rCtx.fillStyle = Math.random() > 0.5 ? 'rgba(120,53,15,0.26)' : 'rgba(55,48,44,0.24)';
    rCtx.fillRect(x, y, 4, 4);
  }
  const rust = new THREE.CanvasTexture(rCanvas);
  rust.wrapS = THREE.RepeatWrapping;
  rust.wrapT = THREE.RepeatWrapping;
  rust.colorSpace = THREE.SRGBColorSpace;
  rust.anisotropy = maxAniso;

  return { concrete, asphalt, chainLink, rust };
}

function buildScrapCar(bodyColor: number, rustMat: THREE.MeshStandardMaterial): THREE.Group {
  const car = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.78, metalness: 0.25 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1c242b, roughness: 0.35, metalness: 0.65 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.92 });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.72, 1.85), bodyMat);
  chassis.position.y = 0.62;
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  car.add(chassis);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.64, 1.62), bodyMat);
  cabin.position.set(-0.2, 1.28, 0);
  cabin.castShadow = true;
  car.add(cabin);

  const glass = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.44, 1.5), glassMat);
  glass.position.set(-0.2, 1.3, 0);
  car.add(glass);

  const hoodPatch = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 1.72), rustMat);
  hoodPatch.position.set(1.35, 1.0, 0);
  car.add(hoodPatch);

  const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.28, 12);
  wheelGeo.rotateX(Math.PI / 2);
  [
    [-1.25, -0.9],
    [-1.25, 0.9],
    [1.25, -0.9],
    [1.25, 0.9],
  ].forEach(([wx, wz]) => {
    const w = new THREE.Mesh(wheelGeo, tireMat);
    w.position.set(wx, 0.38, wz);
    w.castShadow = true;
    car.add(w);
  });
  return car;
}

export function buildJunkyardEnvironment(textures: JunkyardTextures): THREE.Group {
  const group = new THREE.Group();
  const w = COURSE_SPEC.widthM;
  const l = COURSE_SPEC.bowlLengthM;
  const pad = COURSE_SPEC.deckPadM;

  const rustMat = new THREE.MeshStandardMaterial({ map: textures.rust, roughness: 0.84, metalness: 0.32 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1c, roughness: 0.94, metalness: 0.05 });
  const drumMatA = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.72, metalness: 0.35 });
  const drumMatB = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.72, metalness: 0.35 });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x3f3f46, roughness: 0.55, metalness: 0.65 });
  const lampGlowMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });

  // Crushed & parked junkyard scrap cars outside the enclosed bowl & pipe walls
  const carSpots: Array<{ x: number; y: number; z: number; rotY: number; color: number; tilt?: number }> = [
    { x: -pad - 4.2, y: l * 0.12, z: 0, rotY: 0.25, color: 0x8b3a2e },
    { x: -pad - 4.8, y: l * 0.42, z: 0, rotY: -0.18, color: 0x2f5f61 },
    { x: -pad - 4.4, y: l * 0.72, z: 1.32, rotY: 0.14, color: 0x9a6b24, tilt: 0.06 },
    { x: -pad - 4.6, y: l * 0.92, z: 0, rotY: 0.42, color: 0x5f422b },
    { x: w + pad + 4.4, y: l * 0.22, z: 0, rotY: Math.PI * 0.48, color: 0x6b2f2a },
    { x: w + pad + 4.8, y: l * 0.56, z: 0, rotY: -0.42, color: 0x3b4d54 },
    { x: w + pad + 4.6, y: l * 0.85, z: 0, rotY: Math.PI * 0.18, color: 0x4b5563 },
    { x: w * 0.22, y: -pad - 4.4, z: 0, rotY: 0.08, color: 0x7a4e26 },
    { x: w * 0.52, y: -pad - 4.8, z: 0, rotY: -0.22, color: 0x64302d },
    { x: w * 0.8, y: -pad - 4.2, z: 0, rotY: -0.16, color: 0x334c48 },
    { x: w + pad + 4.5, y: l + 16.0, z: 0, rotY: Math.PI * 0.52, color: 0x5c362c },
    { x: -pad - 4.5, y: l + 22.0, z: 0, rotY: Math.PI * 0.46, color: 0x2c4749 },
  ];

  carSpots.forEach((c) => {
    const car = buildScrapCar(c.color, rustMat);
    diagramToThree(c.x, c.y, c.z, car.position);
    car.rotation.y = c.rotY;
    if (c.tilt) car.rotation.z = c.tilt;
    group.add(car);
  });

  // Stacks of old scrap tires around the perimeter
  const tireGeo = new THREE.TorusGeometry(0.42, 0.16, 10, 16);
  tireGeo.rotateX(Math.PI / 2);
  const tireStacks: Array<[number, number, number]> = [
    [-pad - 1.6, l * 0.04, 4],
    [-pad - 1.8, l * 0.28, 3],
    [-pad - 1.7, l * 0.62, 5],
    [-pad - 1.6, l * 0.96, 4],
    [w + pad + 1.6, l * 0.08, 4],
    [w + pad + 1.9, l * 0.38, 3],
    [w + pad + 1.7, l * 0.7, 5],
    [w + pad + 1.8, l * 0.95, 4],
    [w * 0.08, -pad - 1.8, 3],
    [w * 0.92, -pad - 1.7, 4],
    [w * 0.38, -pad - 1.9, 4],
  ];
  tireStacks.forEach(([tx, ty, count]) => {
    for (let i = 0; i < count; i++) {
      const t = new THREE.Mesh(tireGeo, tireMat);
      diagramToThree(tx + (i % 2) * 0.05, ty + ((i + 1) % 2) * 0.04, 0.16 + i * 0.31, t.position);
      t.castShadow = true;
      t.receiveShadow = true;
      group.add(t);
    }
  });

  // 55-gallon rusted oil drums
  const drumGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.92, 12);
  const drums: Array<[number, number, number, boolean]> = [
    [-pad - 1.3, l * 0.34, 0, true],
    [-pad - 1.9, l * 0.36, 0, false],
    [-pad - 1.2, l * 0.38, 0, true],
    [-pad - 1.4, l * 0.8, 0, false],
    [w + pad + 1.3, l * 0.16, 0, false],
    [w + pad + 1.9, l * 0.18, 0, true],
    [w * 0.45, -pad - 1.5, 0, true],
    [w * 0.48, -pad - 1.7, 0, false],
    [w + pad + 1.5, l + 8.5, 0, true],
    [w + pad + 1.4, l + 26.0, 0, false],
    [-pad - 1.5, l + 12.0, 0, true],
  ];
  drums.forEach(([dx, dy, dz, isA]) => {
    const drum = new THREE.Mesh(drumGeo, isA ? drumMatA : drumMatB);
    diagramToThree(dx, dy, dz + 0.46, drum.position);
    drum.castShadow = true;
    drum.receiveShadow = true;
    group.add(drum);
  });

  // Corrugated scrap metal sheets leaning against the exterior south & east brick walls
  const sheetGeo = new THREE.BoxGeometry(3.2, 2.0, 0.06);
  [
    { x: w * 0.16, y: -pad - 0.42, rotY: 0 },
    { x: w * 0.5, y: -pad - 0.42, rotY: 0 },
    { x: w * 0.84, y: -pad - 0.42, rotY: 0 },
    { x: w + pad + 0.42, y: l * 0.28, rotY: Math.PI / 2 },
    { x: w + pad + 0.42, y: l * 0.66, rotY: Math.PI / 2 },
  ].forEach((sh) => {
    const sheet = new THREE.Mesh(sheetGeo, rustMat);
    diagramToThree(sh.x, sh.y, COURSE_SPEC.lowLipZ + 1.0, sheet.position);
    sheet.rotation.y = sh.rotY;
    sheet.rotation.x = 0.14;
    sheet.castShadow = true;
    group.add(sheet);
  });

  // 4 Dusk Junkyard Sodium-Vapor Floodlight Towers (tall enough to loom over 32 ft pipe)
  const towerHeight = 18.5;
  const towerPositions: Array<[number, number]> = [
    [-pad - 1.8, -pad - 1.8],
    [w + pad + 1.8, -pad - 1.8],
    [-pad - 1.8, COURSE_SPEC.totalLengthM - 6.0],
    [w + pad + 1.8, COURSE_SPEC.totalLengthM - 6.0],
  ];
  towerPositions.forEach(([px, py]) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, towerHeight, 8), poleMat);
    diagramToThree(px, py, towerHeight * 0.5, pole.position);
    pole.castShadow = true;
    group.add(pole);

    const head = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.34, 0.58), poleMat);
    diagramToThree(px, py, towerHeight + 0.1, head.position);
    head.lookAt(diagramToThree(w * 0.5, l * 0.6, 6.0));
    group.add(head);

    const bulb = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.14, 0.44), lampGlowMat);
    bulb.position.copy(head.position);
    bulb.position.y -= 0.15;
    group.add(bulb);
  });

  // Chain-Link Fence Panels around the top of the 7 ft brick backboard wall (up to Halo Rail)
  const fenceH = Math.max(0.55, COURSE_SPEC.haloRailZ - COURSE_SPEC.brickWallTopZ);
  const fenceMidZ = COURSE_SPEC.brickWallTopZ + fenceH * 0.5 + 0.06;
  const fenceMat = new THREE.MeshStandardMaterial({
    map: textures.chainLink,
    transparent: true,
    alphaTest: 0.25,
    side: THREE.DoubleSide,
    roughness: 0.45,
    metalness: 0.8,
  });

  const addFencePanel = (x0: number, y0: number, x1: number, y1: number) => {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const geom = new THREE.PlaneGeometry(len, fenceH);
    const uv = geom.getAttribute('uv') as THREE.BufferAttribute;
    const repeatX = Math.max(1, len * 0.8);
    for (let i = 0; i < uv.count; i++) {
      uv.setX(i, uv.getX(i) * repeatX);
    }
    const mesh = new THREE.Mesh(geom, fenceMat);
    diagramToThree((x0 + x1) * 0.5, (y0 + y1) * 0.5, fenceMidZ, mesh.position);
    mesh.rotation.y = -Math.atan2(-(y1 - y0), x1 - x0);
    group.add(mesh);

    // Top horizontal galvanized fence pipe
    const topPipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.035, len, 6),
      poleMat,
    );
    diagramToThree((x0 + x1) * 0.5, (y0 + y1) * 0.5, COURSE_SPEC.brickWallTopZ + fenceH + 0.06, topPipe.position);
    topPipe.rotation.z = Math.PI / 2;
    topPipe.rotation.y = -Math.atan2(-(y1 - y0), x1 - x0);
    group.add(topPipe);
  };

  const westX = -pad + COURSE_SPEC.brickWallThicknessM * 0.5;
  const eastX = w + pad - COURSE_SPEC.brickWallThicknessM * 0.5;
  const southY = -pad + COURSE_SPEC.brickWallThicknessM * 0.5;
  addFencePanel(westX, southY, eastX, southY);
  addFencePanel(westX, southY, westX, l);
  addFencePanel(eastX, southY, eastX, l);

  return group;
}

function createTigerFurTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#e0701a';
  ctx.fillRect(0, 0, 256, 256);

  // Bold organic vertical black tiger stripes
  ctx.fillStyle = '#181311';
  for (let i = 0; i < 16; i++) {
    const xBase = i * 16 + (i % 2) * 3;
    ctx.beginPath();
    ctx.moveTo(xBase, 0);
    ctx.quadraticCurveTo(xBase + (i % 2 === 0 ? 7 : -6), 64, xBase + 2, 128);
    ctx.quadraticCurveTo(xBase + (i % 2 === 0 ? -5 : 8), 192, xBase + 1, 256);
    ctx.lineTo(xBase + 6 + (i % 3) * 2, 256);
    ctx.quadraticCurveTo(xBase + (i % 2 === 0 ? 1 : 13), 192, xBase + 8, 128);
    ctx.quadraticCurveTo(xBase + (i % 2 === 0 ? 12 : 0), 64, xBase + 6, 0);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Junkyard Guard Tiger anchored on a heavy steel chain to a reinforced catwalk atop the West 7 ft brick wall.
 * Patrols along the fence, sprints & lunges furiously toward the Halo/Sky fence rails when you grind,
 * pulling the steel chain dead-taut and snapping its saber fangs right before your wheels!
 */
export function buildGuardDogOnChain(textures: JunkyardTextures): GuardDogController {
  const group = new THREE.Group();
  const l = COURSE_SPEC.bowlLengthM;
  const pad = COURSE_SPEC.deckPadM;
  const wallTopZ = COURSE_SPEC.brickWallTopZ;
  const catwalkX = -pad * 0.62;
  const catwalkLen = l * 0.56;
  const anchorPosDiagram = { x: -pad * 0.78, y: l * 0.44, z: wallTopZ + 0.45 };
  const chainMaxLen = 10.5;

  const tigerFurTex = createTigerFurTexture();
  const rustMat = new THREE.MeshStandardMaterial({ map: textures.rust, roughness: 0.84, metalness: 0.35 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.32, metalness: 0.88 });
  const tigerFur = new THREE.MeshStandardMaterial({ map: tigerFurTex, roughness: 0.78 });
  const tigerStripe = new THREE.MeshStandardMaterial({ color: 0x181311, roughness: 0.85 });
  const creamFur = new THREE.MeshStandardMaterial({ color: 0xf7ebd2, roughness: 0.8 });
  const noseMat = new THREE.MeshStandardMaterial({ color: 0xc2414c, roughness: 0.45 });
  const collarMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4, metalness: 0.25 });
  const fangMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.18 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });

  // Welded steel guard-dog catwalk perched atop the West 7 ft brick wall
  const catwalk = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, catwalkLen), rustMat);
  diagramToThree(catwalkX, l * 0.5, wallTopZ + 0.08, catwalk.position);
  catwalk.castShadow = true;
  catwalk.receiveShadow = true;
  group.add(catwalk);

  // Rusted corrugated scrap Doghouse
  const house = new THREE.Group();
  const hBody = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.0, 1.45), rustMat);
  hBody.position.y = 0.5;
  hBody.castShadow = true;
  house.add(hBody);
  const hRoof = new THREE.Mesh(new THREE.ConeGeometry(1.02, 0.56, 4), steelMat);
  hRoof.position.y = 1.25;
  hRoof.rotation.y = Math.PI * 0.25;
  hRoof.castShadow = true;
  house.add(hRoof);
  const doorway = new THREE.Mesh(
    new THREE.BoxGeometry(0.6, 0.65, 0.08),
    new THREE.MeshBasicMaterial({ color: 0x09090b }),
  );
  doorway.position.set(0, 0.32, -0.71);
  house.add(doorway);
  diagramToThree(-pad * 0.68, l * 0.28, wallTopZ + 0.14, house.position);
  group.add(house);

  // Heavy anchor stake driven into the catwalk
  const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.78, 8), steelMat);
  diagramToThree(anchorPosDiagram.x, anchorPosDiagram.y, wallTopZ + 0.48, stake.position);
  stake.castShadow = true;
  group.add(stake);

  // Composite 3D Muscular Striped Tiger (~1.38× predator scale, faces +Z local -> turned toward target)
  const dogRoot = new THREE.Group();
  dogRoot.scale.setScalar(1.38);

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.82, 8, 14), tigerFur);
  body.rotation.x = Math.PI * 0.5;
  body.position.set(0, 0.68, 0);
  body.castShadow = true;
  dogRoot.add(body);

  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), creamFur);
  chest.position.set(0, 0.58, 0.38);
  chest.scale.set(0.95, 1.05, 0.85);
  dogRoot.add(chest);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.052, 8, 14), collarMat);
  collar.position.set(0, 0.8, 0.42);
  collar.rotation.x = Math.PI * 0.32;
  dogRoot.add(collar);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.9, 0.56);
  dogRoot.add(headPivot);

  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.33, 0.38), tigerFur);
  skull.castShadow = true;
  headPivot.add(skull);

  // Cream cheek ruffs (classic broad tiger face)
  [-0.22, 0.22].forEach((cx) => {
    const ruff = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), creamFur);
    ruff.scale.set(0.75, 0.95, 0.8);
    ruff.position.set(cx, -0.05, 0.02);
    headPivot.add(ruff);
  });

  const snoutTop = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.26), creamFur);
  snoutTop.position.set(0, -0.02, 0.28);
  headPivot.add(snoutTop);

  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.05), noseMat);
  nose.position.set(0, 0.01, 0.415);
  headPivot.add(nose);

  // Hinged roaring lower jaw + long white saber fangs
  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, -0.1, 0.12);
  headPivot.add(jawPivot);
  const snoutBot = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.085, 0.25), creamFur);
  snoutBot.position.set(0, -0.03, 0.14);
  jawPivot.add(snoutBot);
  [-0.07, 0.07].forEach((fx) => {
    const fang = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.095, 6), fangMat);
    fang.position.set(fx, 0.03, 0.24);
    jawPivot.add(fang);
    const upperFang = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.11, 6), fangMat);
    upperFang.rotation.x = Math.PI;
    upperFang.position.set(fx, -0.1, 0.36);
    headPivot.add(upperFang);
  });

  // Glowing amber predator eyes & rounded tiger ears (black backs with white ocelli spots)
  [-0.11, 0.11].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), eyeMat);
    eye.position.set(ex, 0.06, 0.195);
    headPivot.add(eye);

    const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.06, 10), tigerStripe);
    ear.rotation.x = Math.PI * 0.5;
    ear.position.set(ex * 1.48, 0.21, -0.04);
    headPivot.add(ear);

    const earSpot = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 8), creamFur);
    earSpot.position.set(ex * 1.48, 0.22, -0.08);
    headPivot.add(earSpot);
  });

  // Thick black-ringed tiger tail whipping violently behind
  const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.65, 6, 10), tigerFur);
  tail.position.set(0, 0.84, -0.72);
  tail.rotation.x = -0.92;
  dogRoot.add(tail);

  const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.062, 8, 8), tigerStripe);
  tailTip.position.set(0, 1.08, -1.0);
  dogRoot.add(tailTip);

  // 4 Muscular Striped Legs + big paws
  const legs: THREE.Mesh[] = [];
  const legGeo = new THREE.CapsuleGeometry(0.095, 0.4, 6, 10);
  [
    [-0.2, 0.32, 0.34],
    [0.2, 0.32, 0.34],
    [-0.2, 0.32, -0.34],
    [0.2, 0.32, -0.34],
  ].forEach(([lx, ly, lz]) => {
    const leg = new THREE.Mesh(legGeo, tigerFur);
    leg.position.set(lx, ly, lz);
    leg.castShadow = true;
    dogRoot.add(leg);

    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), creamFur);
    paw.scale.set(1.0, 0.65, 1.25);
    paw.position.set(0, -0.24, 0.04);
    leg.add(paw);
    legs.push(leg);
  });

  group.add(dogRoot);

  // Dynamic heavy steel chain (zero-allocation catenary line + articulated chain link rings)
  const chainSegs = 22;
  const chainPositions = new Float32Array((chainSegs + 1) * 3);
  const chainGeo = new THREE.BufferGeometry();
  chainGeo.setAttribute('position', new THREE.BufferAttribute(chainPositions, 3));
  const chainLine = new THREE.Line(
    chainGeo,
    new THREE.LineBasicMaterial({ color: 0x94a3b8 }),
  );
  group.add(chainLine);

  const linkCount = 12;
  const linkGeo = new THREE.TorusGeometry(0.085, 0.024, 6, 10);
  const links: THREE.Mesh[] = [];
  for (let i = 0; i < linkCount; i++) {
    const link = new THREE.Mesh(linkGeo, steelMat);
    group.add(link);
    links.push(link);
  }

  // Mutable animation state (zero GC allocations in update())
  let dogY = l * 0.5;
  let dogX = -pad * 0.5;
  let dogZ = wallTopZ + 0.14;
  let stridePhase = 0;
  let barkCooldown = 0;
  let nearBiteCooldown = 0;
  let lungeBlend = 0;
  const _anchorThree = diagramToThree(anchorPosDiagram.x, anchorPosDiagram.y, anchorPosDiagram.z);
  const _collarThree = new THREE.Vector3();
  const _tmpLink = new THREE.Vector3();

  return {
    group,
    update(dt, elapsed, skaterPos, grinding, onNearBite, onBark) {
      if (barkCooldown > 0) barkCooldown = Math.max(0, barkCooldown - dt);
      if (nearBiteCooldown > 0) nearBiteCooldown = Math.max(0, nearBiteCooldown - dt);

      const distToDogZone = Math.hypot(skaterPos.x - 0.15, skaterPos.y - dogY, skaterPos.z - (wallTopZ + 0.55));
      const skaterNearWestFence =
        skaterPos.y > l * 0.12 &&
        skaterPos.y < l * 0.88 &&
        skaterPos.z > COURSE_SPEC.lowLipZ + 0.8 &&
        skaterPos.x < 7.0;
      const shouldLunge = (grinding && skaterPos.y < l) || skaterNearWestFence;

      lungeBlend = THREE.MathUtils.damp(lungeBlend, shouldLunge ? 1 : 0, shouldLunge ? 12 : 4, dt);

      // Desired position along the catwalk, clamped to chain length from stake
      const patrolY = l * 0.5 + Math.sin(elapsed * 0.95) * 4.5;
      const targetY = shouldLunge ? THREE.MathUtils.clamp(skaterPos.y, l * 0.24, l * 0.76) : patrolY;
      const targetX = shouldLunge ? -0.35 : -pad * 0.55;
      const targetZ = shouldLunge && distToDogZone < 4.5 ? wallTopZ + 0.55 : wallTopZ + 0.14;

      const moveRate = shouldLunge ? 10.5 : 2.8;
      dogY += (targetY - dogY) * Math.min(1, dt * moveRate);
      dogX += (targetX - dogX) * Math.min(1, dt * moveRate);
      dogZ += (targetZ - dogZ) * Math.min(1, dt * 8.0);

      // Enforce physical chain length limit from anchor stake
      const dyA = dogY - anchorPosDiagram.y;
      const dxA = dogX - anchorPosDiagram.x;
      const distA = Math.hypot(dxA, dyA);
      if (distA > chainMaxLen) {
        dogX = anchorPosDiagram.x + (dxA / distA) * chainMaxLen;
        dogY = anchorPosDiagram.y + (dyA / distA) * chainMaxLen;
      }

      // Compute tautness for chain sag
      const taut = Math.min(1, Math.max(lungeBlend * 0.92, distA / chainMaxLen));

      // Place dog & orient head straight at the skater
      diagramToThree(dogX, dogY, dogZ, dogRoot.position);
      const targetThreeX = skaterPos.x;
      const targetThreeZ = -skaterPos.y;
      dogRoot.rotation.y = Math.atan2(targetThreeX - dogRoot.position.x, targetThreeZ - dogRoot.position.z);
      // Rear up slightly when lunging right at the fence rail!
      dogRoot.rotation.x = -0.34 * lungeBlend;

      // Leg running stride + snapping fangs + bristled tail wag
      const strideSpeed = shouldLunge ? 20 : 6.5;
      stridePhase += dt * strideSpeed;
      const swing = Math.sin(stridePhase) * (0.28 + 0.48 * lungeBlend);
      legs[0].rotation.x = swing;
      legs[1].rotation.x = -swing;
      legs[2].rotation.x = -swing;
      legs[3].rotation.x = swing;

      const snapJaw = shouldLunge ? Math.abs(Math.sin(elapsed * 22)) * 0.62 : Math.abs(Math.sin(elapsed * 3.5)) * 0.14;
      jawPivot.rotation.x = snapJaw;
      tail.rotation.y = Math.sin(elapsed * (shouldLunge ? 16 : 6)) * 0.35;

      // Update heavy steel chain catenary between stake & tiger's red collar
      _collarThree.set(0, 1.05, 0.56).applyQuaternion(dogRoot.quaternion).add(dogRoot.position);
      const sag = (1 - taut) * 1.15;
      const posAttr = chainGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i <= chainSegs; i++) {
        const t = i / chainSegs;
        const x = THREE.MathUtils.lerp(_anchorThree.x, _collarThree.x, t);
        const z = THREE.MathUtils.lerp(_anchorThree.z, _collarThree.z, t);
        const y = THREE.MathUtils.lerp(_anchorThree.y, _collarThree.y, t) - Math.sin(t * Math.PI) * sag;
        posAttr.setXYZ(i, x, Math.max(wallTopZ + 0.16, y), z);
      }
      posAttr.needsUpdate = true;

      for (let i = 0; i < linkCount; i++) {
        const t = (i + 0.5) / linkCount;
        const x = THREE.MathUtils.lerp(_anchorThree.x, _collarThree.x, t);
        const z = THREE.MathUtils.lerp(_anchorThree.z, _collarThree.z, t);
        const y = THREE.MathUtils.lerp(_anchorThree.y, _collarThree.y, t) - Math.sin(t * Math.PI) * sag;
        _tmpLink.set(x, Math.max(wallTopZ + 0.18, y), z);
        links[i].position.copy(_tmpLink);
        links[i].lookAt(_collarThree);
        if (i % 2 === 1) links[i].rotation.z += Math.PI * 0.5;
      }

      // Near-bite trigger when grinding fence rail or soaring right beside the lunging dog!
      if (shouldLunge && distToDogZone < 3.8 && nearBiteCooldown <= 0) {
        nearBiteCooldown = 2.6;
        barkCooldown = 1.4;
        onNearBite();
      } else if (shouldLunge && distToDogZone < 8.5 && barkCooldown <= 0) {
        barkCooldown = 2.2;
        onBark?.();
      }
    },
  };
}
