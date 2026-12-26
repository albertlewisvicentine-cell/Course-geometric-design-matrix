import * as THREE from 'three';
import { COURSE_SPEC } from './courseData';
import {
  CAN_COLORS,
  CAN_COLOR_MAP,
  CanColorId,
  LetterSpawn,
  SKATE_SHOP_POS,
  SprayCanSpawn,
} from './gameData';
import { diagramToThree } from './terrain';
import { TerrainLike } from './physics';
import { JunkyardTextures } from './junkyard';

export interface SprayCanManager {
  group: THREE.Group;
  setLevelCans: (
    cans: SprayCanSpawn[],
    collectedSet: Set<string>,
    terrain: TerrainLike,
  ) => void;
  update: (
    dt: number,
    elapsed: number,
    skaterPos: { x: number; y: number; z: number },
    magnetRadius: number,
    pickNextLetter: (isUpper: boolean) => string,
    onCollectCan: (can: SprayCanSpawn, isRespawn: boolean) => void,
    onCollectLetter: (letter: LetterSpawn, isRespawn: boolean) => void,
  ) => void;
}

export interface LetterManager {
  group: THREE.Group;
  setLevelLetters: (
    letters: LetterSpawn[],
    collectedSet: Set<string>,
    terrain: TerrainLike,
  ) => void;
  update: (
    dt: number,
    elapsed: number,
    skaterPos: { x: number; y: number; z: number },
    magnetRadius: number,
    pickNextLetter: (isUpper: boolean) => string,
    onCollect: (letter: LetterSpawn, isRespawn: boolean) => void,
  ) => void;
}

type PickupCycleStage = 0 | 1 | 2; // 0 = Spray Can, 1 = CAPITAL A-Z, 2 = lowercase a-z

interface CanEntity {
  spec: SprayCanSpawn;
  root: THREE.Group;
  canMesh: THREE.Group;
  letterMesh: THREE.Group;
  letterTile: THREE.Mesh;
  letterHalo: THREE.Mesh;
  baseThreeY: number;
  respawnTimer: number; // >0 while cooling down before respawning
  spawnPop: number; // 0..1 smooth pop-in scale factor
  cycleStage: PickupCycleStage;
  colorIdx: number;
  activeChar: string;
  activeIsUpper: boolean;
  isRespawnCycle: boolean;
  phase: number;
}

function createShopSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 128);

  // Neon cyan & amber spray-painted border
  ctx.strokeStyle = '#06b6d4';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 112);

  // Subtle graffiti splatter dots
  const splatters = ['#ec4899', '#a3e635', '#f59e0b', '#06b6d4'];
  for (let i = 0; i < 18; i++) {
    ctx.fillStyle = splatters[i % splatters.length];
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.arc(36 + (i * 29) % 440, 22 + (i * 41) % 86, 4 + (i % 4) * 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.font = 'bold 58px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f59e0b';
  ctx.fillText('SKATE SHOP', 256, 56);

  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillStyle = '#67e8f9';
  ctx.fillText('TRADE SPRAY CANS · UPGRADES', 256, 98);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createAwningTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  for (let x = 0; x < 256; x += 32) {
    ctx.fillStyle = (x / 32) % 2 === 0 ? '#ea580c' : '#f8fafc';
    ctx.fillRect(x, 0, 32, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  return tex;
}

/**
 * Builds the junkyard Skate Shop shack mounted beside the East bowl deck facing inward toward the park,
 * complete with a corrugated scrap roof, neon "SKATE SHOP" sign, striped awning, display skateboards,
 * spray-can counter, and a glowing deck trade-in marker ring.
 */
export function buildJunkyardSkateShop(textures: JunkyardTextures): {
  group: THREE.Group;
  update: (elapsed: number, skaterPos: { x: number; y: number; z: number }) => boolean;
} {
  const group = new THREE.Group();
  const pad = COURSE_SPEC.deckPadM;
  const shopX = COURSE_SPEC.widthM + pad + 2.85;
  const shopY = SKATE_SHOP_POS.deckY;
  const floorZ = COURSE_SPEC.lowLipZ - 0.1;

  const rustMat = new THREE.MeshStandardMaterial({ map: textures.rust, roughness: 0.84, metalness: 0.3 });
  const tealWallMat = new THREE.MeshStandardMaterial({ color: 0x164e63, roughness: 0.72, metalness: 0.2 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.82 });
  const counterMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.65 });
  const signMat = new THREE.MeshBasicMaterial({ map: createShopSignTexture() });
  const awningMat = new THREE.MeshStandardMaterial({ map: createAwningTexture(), roughness: 0.62 });
  const warmGlowMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });

  const shack = new THREE.Group();
  // Oriented to face -X (toward the bowl center!)
  shack.rotation.y = -Math.PI * 0.5;
  diagramToThree(shopX, shopY, floorZ, shack.position);

  // Heavy steel stilts reaching down to junkyard asphalt ground
  const stiltH = floorZ + 0.1;
  [
    [-2.4, -1.5],
    [2.4, -1.5],
    [-2.4, 1.5],
    [2.4, 1.5],
  ].forEach(([sx, sz]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.28, stiltH, 0.28), darkMetalMat);
    leg.position.set(sx, -stiltH * 0.5, sz);
    leg.castShadow = true;
    shack.add(leg);
  });

  // Main wooden/corrugated container floor & walls
  const floor = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.26, 3.6), rustMat);
  floor.position.y = 0.0;
  floor.receiveShadow = true;
  floor.castShadow = true;
  shack.add(floor);

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(5.4, 3.1, 0.2), tealWallMat);
  backWall.position.set(0, 1.65, -1.65);
  backWall.castShadow = true;
  shack.add(backWall);

  [-2.65, 2.65].forEach((wx) => {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.1, 3.4), rustMat);
    side.position.set(wx, 1.65, 0);
    side.castShadow = true;
    shack.add(side);
  });

  // Slanted corrugated roof
  const roof = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.18, 4.4), rustMat);
  roof.position.set(0, 3.35, 0.2);
  roof.rotation.x = 0.08;
  roof.castShadow = true;
  shack.add(roof);

  // Warm interior glow backdrop behind counter window
  const innerGlow = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.65), warmGlowMat);
  innerGlow.position.set(0, 1.9, -1.48);
  shack.add(innerGlow);

  // Wooden trade-in service counter facing the park
  const counter = new THREE.Mesh(new THREE.BoxGeometry(4.9, 1.0, 0.72), counterMat);
  counter.position.set(0, 0.62, 1.32);
  counter.castShadow = true;
  shack.add(counter);

  // Tiny stacked spray cans sitting right on the shop counter
  const shopCanColors = [0xec4899, 0x06b6d4, 0xa3e635, 0xf59e0b, 0xa855f7, 0xef4444];
  shopCanColors.forEach((hex, idx) => {
    const c = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.085, 0.34, 10),
      new THREE.MeshStandardMaterial({ color: hex, roughness: 0.28, metalness: 0.45 }),
    );
    c.position.set(-1.3 + idx * 0.5, 1.29, 1.34);
    shack.add(c);
  });

  // Striped skate-shop awning overhanging the counter
  const awning = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.12, 1.55), awningMat);
  awning.position.set(0, 2.75, 2.15);
  awning.rotation.x = 0.32;
  awning.castShadow = true;
  shack.add(awning);

  // Big bright neon "SKATE SHOP" rooftop marquee sign facing straight into the park
  const signBack = new THREE.Mesh(new THREE.BoxGeometry(5.3, 1.38, 0.22), darkMetalMat);
  signBack.position.set(0, 4.18, 1.35);
  signBack.castShadow = true;
  shack.add(signBack);

  const signFace = new THREE.Mesh(new THREE.PlaneGeometry(5.1, 1.26), signMat);
  signFace.position.set(0, 4.18, 1.48);
  shack.add(signFace);

  // Hanging colorful display skate decks on the inner wall
  [0xec4899, 0x06b6d4, 0xa3e635, 0xf59e0b].forEach((hex, idx) => {
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 1.05, 0.06),
      new THREE.MeshStandardMaterial({ color: hex, roughness: 0.35, metalness: 0.2 }),
    );
    deck.position.set(-1.5 + idx * 1.0, 2.05, -1.4);
    deck.rotation.z = (idx % 2 === 0 ? 1 : -1) * 0.12;
    shack.add(deck);
  });

  group.add(shack);

  // Glowing ground trade-in marker ring on the East coping deck right in front of the shop
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const tradeRing = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.48, 28), ringMat);
  tradeRing.rotation.x = -Math.PI * 0.5;
  diagramToThree(SKATE_SHOP_POS.deckX, SKATE_SHOP_POS.deckY, SKATE_SHOP_POS.deckZ + 0.06, tradeRing.position);
  group.add(tradeRing);

  return {
    group,
    update(elapsed, skaterPos) {
      const dist = Math.hypot(
        skaterPos.x - SKATE_SHOP_POS.deckX,
        skaterPos.y - SKATE_SHOP_POS.deckY,
        skaterPos.z - SKATE_SHOP_POS.deckZ,
      );
      const near = dist <= SKATE_SHOP_POS.interactRadius;
      const scale = 1 + Math.sin(elapsed * (near ? 6.5 : 2.8)) * (near ? 0.1 : 0.04);
      tradeRing.scale.setScalar(scale);
      ringMat.color.setHex(near ? 0xa3e635 : 0xf59e0b);
      ringMat.opacity = near ? 0.92 : 0.58;
      return near;
    },
  };
}

function createLetterTexture(char: string, isUpper: boolean): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Rich urban placard background distinguishing UPPER (Gold/Amber) vs lower (Cyan/Magenta)
  ctx.fillStyle = isUpper ? '#1f1608' : '#0b1c2d';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = isUpper ? '#facc15' : '#22d3ee';
  ctx.lineWidth = 8;
  ctx.strokeRect(5, 5, size - 10, size - 10);

  // Subtle corner paint accents
  ctx.fillStyle = isUpper ? '#f97316' : '#ec4899';
  ctx.beginPath();
  ctx.arc(20, 20, 6, 0, Math.PI * 2);
  ctx.arc(size - 20, size - 20, 6, 0, Math.PI * 2);
  ctx.fill();

  // Case indicator label at top
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = isUpper ? '#fde047' : '#67e8f9';
  ctx.fillText(isUpper ? 'CAP' : 'low', size * 0.5, 11);

  // Big bold graffiti-styled letter with drop shadow and crisp outline
  ctx.font = isUpper ? '900 76px system-ui, sans-serif' : '800 72px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#020617';
  ctx.lineWidth = 9;
  ctx.strokeText(char, size * 0.5, size * 0.56);

  ctx.fillStyle = isUpper ? '#facc15' : '#f8fafc';
  ctx.fillText(char, size * 0.5, size * 0.56);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Shared module-level caches for letter tiles & textures (reused across cans & letters!)
const _sharedLetterTexCache = new Map<string, THREE.CanvasTexture>();
function getSharedLetterTexture(char: string, isUpper: boolean): THREE.CanvasTexture {
  const key = `${isUpper ? 'U' : 'L'}:${char}`;
  let tex = _sharedLetterTexCache.get(key);
  if (!tex) {
    tex = createLetterTexture(char, isUpper);
    _sharedLetterTexCache.set(key, tex);
  }
  return tex;
}

const _sharedUpperGeo = new THREE.BoxGeometry(0.92, 0.96, 0.16);
const _sharedLowerGeo = new THREE.BoxGeometry(0.76, 0.78, 0.14);
const _sharedUpperRimMat = new THREE.MeshStandardMaterial({
  color: 0xeab308,
  emissive: 0x854d0e,
  emissiveIntensity: 0.35,
  roughness: 0.22,
  metalness: 0.85,
});
const _sharedLowerRimMat = new THREE.MeshStandardMaterial({
  color: 0x06b6d4,
  emissive: 0x0e7490,
  emissiveIntensity: 0.35,
  roughness: 0.25,
  metalness: 0.65,
});
const _sharedLetterHaloGeo = new THREE.RingGeometry(0.36, 0.52, 24);
_sharedLetterHaloGeo.rotateX(-Math.PI * 0.5);

function createLetterVisual(
  char: string,
  isUpper: boolean,
): { root: THREE.Group; tile: THREE.Mesh; halo: THREE.Mesh } {
  const root = new THREE.Group();
  const faceMat = new THREE.MeshBasicMaterial({ map: getSharedLetterTexture(char, isUpper) });
  const rimMat = isUpper ? _sharedUpperRimMat : _sharedLowerRimMat;
  const tile = new THREE.Mesh(isUpper ? _sharedUpperGeo : _sharedLowerGeo, [
    rimMat,
    rimMat,
    rimMat,
    rimMat,
    faceMat,
    faceMat,
  ]);
  tile.castShadow = true;
  root.add(tile);

  const halo = new THREE.Mesh(
    _sharedLetterHaloGeo,
    new THREE.MeshBasicMaterial({
      color: isUpper ? 0xfacc15 : 0x22d3ee,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    }),
  );
  halo.position.y = isUpper ? -0.62 : -0.52;
  root.add(halo);
  return { root, tile, halo };
}

function updateLetterVisual(
  tile: THREE.Mesh,
  halo: THREE.Mesh,
  char: string,
  isUpper: boolean,
): void {
  tile.geometry = isUpper ? _sharedUpperGeo : _sharedLowerGeo;
  const mats = tile.material as THREE.Material[];
  const rimMat = isUpper ? _sharedUpperRimMat : _sharedLowerRimMat;
  mats[0] = rimMat;
  mats[1] = rimMat;
  mats[2] = rimMat;
  mats[3] = rimMat;
  const faceMat = mats[4] as THREE.MeshBasicMaterial;
  faceMat.map = getSharedLetterTexture(char, isUpper);
  faceMat.needsUpdate = true;
  (halo.material as THREE.MeshBasicMaterial).color.setHex(isUpper ? 0xfacc15 : 0x22d3ee);
  halo.position.y = isUpper ? -0.62 : -0.52;
}

const CAN_RESPAWN_DELAY_S = 4.2;
const LETTER_RESPAWN_DELAY_S = 3.8;

/**
 * Manages collectible rotating 3D spray-paint cans for the active level.
 * Once collected, each spot respawns after a brief cooldown and cycles through:
 *   Spray Can -> CAPITAL Letter (A-Z) -> lowercase Letter (a-z) -> Spray Can...
 */
export function createSprayCanManager(): SprayCanManager {
  const group = new THREE.Group();
  let entities: CanEntity[] = [];

  const bodyGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.52, 14);
  const domeGeo = new THREE.SphereGeometry(0.18, 12, 8);
  const capGeo = new THREE.CylinderGeometry(0.068, 0.078, 0.11, 10);
  const haloGeo = new THREE.RingGeometry(0.28, 0.42, 20);
  haloGeo.rotateX(-Math.PI * 0.5);
  const silverMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.92 });
  const labelBandMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const labelGeo = new THREE.CylinderGeometry(0.186, 0.186, 0.1, 14);

  const buildCanMesh = (colorId: CanColorId): THREE.Group => {
    const colorSpec = CAN_COLOR_MAP[colorId];
    const root = new THREE.Group();

    const canTilt = new THREE.Group();
    canTilt.rotation.z = 0.22;
    root.add(canTilt);

    const body = new THREE.Mesh(
      bodyGeo,
      new THREE.MeshStandardMaterial({
        color: colorSpec.numHex,
        emissive: colorSpec.numHex,
        emissiveIntensity: 0.22,
        roughness: 0.24,
        metalness: 0.48,
      }),
    );
    body.castShadow = true;
    canTilt.add(body);

    const band = new THREE.Mesh(labelGeo, labelBandMat);
    band.position.y = -0.05;
    canTilt.add(band);

    const dome = new THREE.Mesh(domeGeo, silverMat);
    dome.scale.set(1, 0.52, 1);
    dome.position.y = 0.26;
    canTilt.add(dome);

    const cap = new THREE.Mesh(
      capGeo,
      new THREE.MeshStandardMaterial({ color: colorSpec.capHex, roughness: 0.35 }),
    );
    cap.position.y = 0.36;
    canTilt.add(cap);

    const halo = new THREE.Mesh(
      haloGeo,
      new THREE.MeshBasicMaterial({
        color: colorSpec.numHex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      }),
    );
    halo.position.y = -0.48;
    root.add(halo);

    return root;
  };

  const recolorCanMesh = (canGroup: THREE.Group, colorId: CanColorId) => {
    const spec = CAN_COLOR_MAP[colorId];
    const tilt = canGroup.children[0] as THREE.Group;
    const body = tilt.children[0] as THREE.Mesh;
    const bodyMat = body.material as THREE.MeshStandardMaterial;
    bodyMat.color.setHex(spec.numHex);
    bodyMat.emissive.setHex(spec.numHex);
    const cap = tilt.children[3] as THREE.Mesh;
    (cap.material as THREE.MeshStandardMaterial).color.setHex(spec.capHex);
    const halo = canGroup.children[1] as THREE.Mesh;
    (halo.material as THREE.MeshBasicMaterial).color.setHex(spec.numHex);
  };

  return {
    group,
    setLevelCans(cans, collectedSet, terrain) {
      while (group.children.length > 0) {
        group.remove(group.children[0]);
      }
      entities = [];

      cans.forEach((spec, idx) => {
        const root = new THREE.Group();
        const canMesh = buildCanMesh(spec.color);
        const startIsUpper = idx % 2 === 0;
        const startChar = startIsUpper ? 'A' : 'a';
        const letterVis = createLetterVisual(startChar, startIsUpper);
        letterVis.root.visible = false;

        root.add(canMesh, letterVis.root);

        const baseZ =
          spec.absZ !== undefined
            ? spec.absZ
            : terrain.sampleAt(spec.x, spec.y).z + (spec.zOffset ?? 0.88);
        diagramToThree(spec.x, spec.y, baseZ, root.position);

        // If previously collected in this save, respawn immediately as a cycling letter!
        const alreadyCollected = collectedSet.has(spec.id);
        const initialStage: PickupCycleStage = alreadyCollected
          ? ((idx % 2 === 0 ? 1 : 2) as PickupCycleStage)
          : 0;
        const colorIdx = Math.max(
          0,
          CAN_COLORS.findIndex((c) => c.id === spec.color),
        );

        canMesh.visible = initialStage === 0;
        letterVis.root.visible = initialStage !== 0;
        root.visible = !alreadyCollected;
        group.add(root);

        entities.push({
          spec,
          root,
          canMesh,
          letterMesh: letterVis.root,
          letterTile: letterVis.tile,
          letterHalo: letterVis.halo,
          baseThreeY: root.position.y,
          respawnTimer: alreadyCollected ? 0.15 + (idx % 5) * 0.1 : 0,
          spawnPop: 1,
          cycleStage: initialStage,
          colorIdx,
          activeChar: startChar,
          activeIsUpper: initialStage === 1,
          isRespawnCycle: alreadyCollected,
          phase: idx * 0.75,
        });
      });
    },
    update(dt, elapsed, skaterPos, magnetRadius, pickNextLetter, onCollectCan, onCollectLetter) {
      for (let i = 0; i < entities.length; i++) {
        const e = entities[i];

        if (e.respawnTimer > 0) {
          e.respawnTimer -= dt;
          if (e.respawnTimer <= 0) {
            e.respawnTimer = 0;
            // Advance cycle: Spray Can (0) -> CAPITAL A-Z (1) -> lowercase a-z (2) -> Spray Can (0)
            e.cycleStage = ((e.cycleStage + 1) % 3) as PickupCycleStage;
            e.isRespawnCycle = true;
            e.spawnPop = 0.08;

            if (e.cycleStage === 0) {
              e.colorIdx = (e.colorIdx + 1) % CAN_COLORS.length;
              recolorCanMesh(e.canMesh, CAN_COLORS[e.colorIdx].id);
              e.canMesh.visible = true;
              e.letterMesh.visible = false;
            } else {
              const isUpper = e.cycleStage === 1;
              e.activeIsUpper = isUpper;
              e.activeChar = pickNextLetter(isUpper);
              updateLetterVisual(e.letterTile, e.letterHalo, e.activeChar, isUpper);
              e.canMesh.visible = false;
              e.letterMesh.visible = true;
            }
            e.root.visible = true;
          }
          continue;
        }

        if (e.spawnPop < 1) {
          e.spawnPop = Math.min(1, e.spawnPop + dt * 4.5);
          const s = 0.4 + 0.6 * Math.sin(e.spawnPop * Math.PI * 0.5);
          e.root.scale.setScalar(s);
        } else {
          e.root.scale.setScalar(1);
        }

        e.root.rotation.y += dt * (e.cycleStage === 0 ? 2.1 : 1.7);
        e.root.position.y = e.baseThreeY + Math.sin(elapsed * 3.1 + e.phase) * 0.22;

        const dx = skaterPos.x - e.spec.x;
        const dy = skaterPos.y - -e.root.position.z;
        const dz = skaterPos.z - (e.root.position.y - 0.35);
        const dist = Math.hypot(dx, dy, dz);

        if (dist <= magnetRadius + (e.cycleStage === 0 ? 0 : 0.25)) {
          e.respawnTimer = CAN_RESPAWN_DELAY_S;
          e.root.visible = false;
          if (e.cycleStage === 0) {
            onCollectCan(
              { ...e.spec, color: CAN_COLORS[e.colorIdx].id },
              e.isRespawnCycle,
            );
          } else {
            onCollectLetter(
              {
                id: e.spec.id,
                levelId: e.spec.levelId,
                char: e.activeChar,
                isUpper: e.activeIsUpper,
                x: e.spec.x,
                y: e.spec.y,
                absZ: e.spec.absZ,
                zOffset: e.spec.zOffset,
              },
              true,
            );
          }
        }
      }
    },
  };
}

/**
 * Manages collectible rotating 3D Capital (gold) & Lowercase (cyan) graffiti letter medallions.
 * Respawns after collection and alternates through uncollected A-Z and a-z letters.
 */
export function createLetterManager(): LetterManager {
  const group = new THREE.Group();
  let entities: Array<{
    spec: LetterSpawn;
    mesh: THREE.Group;
    tile: THREE.Mesh;
    halo: THREE.Mesh;
    baseThreeY: number;
    respawnTimer: number;
    spawnPop: number;
    activeChar: string;
    activeIsUpper: boolean;
    isRespawnCycle: boolean;
    phase: number;
  }> = [];

  return {
    group,
    setLevelLetters(letters, collectedSet, terrain) {
      while (group.children.length > 0) {
        group.remove(group.children[0]);
      }
      entities = [];

      letters.forEach((spec, idx) => {
        const vis = createLetterVisual(spec.char, spec.isUpper);
        const baseZ =
          spec.absZ !== undefined
            ? spec.absZ
            : terrain.sampleAt(spec.x, spec.y).z + (spec.zOffset ?? 1.05);
        diagramToThree(spec.x, spec.y, baseZ, vis.root.position);
        const alreadyCollected = collectedSet.has(spec.id);
        vis.root.visible = !alreadyCollected;
        group.add(vis.root);

        entities.push({
          spec,
          mesh: vis.root,
          tile: vis.tile,
          halo: vis.halo,
          baseThreeY: vis.root.position.y,
          respawnTimer: alreadyCollected ? 0.25 + (idx % 4) * 0.12 : 0,
          spawnPop: 1,
          activeChar: spec.char,
          activeIsUpper: spec.isUpper,
          isRespawnCycle: alreadyCollected,
          phase: idx * 0.92 + 0.4,
        });
      });
    },
    update(dt, elapsed, skaterPos, magnetRadius, pickNextLetter, onCollect) {
      for (let i = 0; i < entities.length; i++) {
        const e = entities[i];
        if (e.respawnTimer > 0) {
          e.respawnTimer -= dt;
          if (e.respawnTimer <= 0) {
            e.respawnTimer = 0;
            e.activeIsUpper = !e.activeIsUpper;
            e.activeChar = pickNextLetter(e.activeIsUpper);
            updateLetterVisual(e.tile, e.halo, e.activeChar, e.activeIsUpper);
            e.isRespawnCycle = true;
            e.spawnPop = 0.08;
            e.mesh.visible = true;
          }
          continue;
        }

        if (e.spawnPop < 1) {
          e.spawnPop = Math.min(1, e.spawnPop + dt * 4.5);
          const s = 0.4 + 0.6 * Math.sin(e.spawnPop * Math.PI * 0.5);
          e.mesh.scale.setScalar(s);
        } else {
          e.mesh.scale.setScalar(1);
        }

        e.mesh.rotation.y += dt * 1.65;
        e.mesh.position.y = e.baseThreeY + Math.sin(elapsed * 2.6 + e.phase) * 0.25;

        const dx = skaterPos.x - e.spec.x;
        const dy = skaterPos.y - -e.mesh.position.z;
        const dz = skaterPos.z - (e.mesh.position.y - 0.35);
        const dist = Math.hypot(dx, dy, dz);

        if (dist <= magnetRadius + 0.3) {
          e.respawnTimer = LETTER_RESPAWN_DELAY_S;
          e.mesh.visible = false;
          onCollect(
            {
              ...e.spec,
              char: e.activeChar,
              isUpper: e.activeIsUpper,
            },
            e.isRespawnCycle,
          );
        }
      }
    },
  };
}
