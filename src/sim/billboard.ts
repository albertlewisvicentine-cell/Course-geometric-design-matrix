import * as THREE from 'three';
import { COURSE_SPEC } from './courseData';
import {
  BillboardTag,
  CAN_COLOR_MAP,
  REQUIRED_LOWER_LETTERS,
  REQUIRED_UPPER_LETTERS,
} from './gameData';
import { SNAKE_SPEC } from './snakeRunTerrain';
import { diagramToThree } from './terrain';

export interface BillboardRenderState {
  tag: BillboardTag;
  billboardsUnlocked: boolean;
  stencilsUnlocked: boolean;
  lowerCollected: number;
  upperCollected: number;
  courseLabel: string;
}

/**
 * Shared 2D graffiti stencil renderer used by BOTH the live 3D course billboards
 * and the Skate Shop Letter Chest preview canvas.
 */
export function drawBillboardCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: BillboardRenderState,
): void {
  const { tag, billboardsUnlocked, stencilsUnlocked, lowerCollected, upperCollected, courseLabel } =
    state;
  const colorSpec = CAN_COLOR_MAP[tag.color] ?? CAN_COLOR_MAP.magenta;
  const lowerTotal = REQUIRED_LOWER_LETTERS.length;
  const upperTotal = REQUIRED_UPPER_LETTERS.length;

  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // Board backdrop
  ctx.fillStyle = billboardsUnlocked ? tag.bgHex : '#141920';
  ctx.fillRect(0, 0, width, height);

  // Subtle gritty horizontal plank / concrete noise lines
  ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
  for (let y = 0; y < height; y += 22) {
    ctx.fillRect(0, y, width, 2);
  }
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  for (let x = 0; x < width; x += 64) {
    ctx.fillRect(x, 0, 2, height);
  }

  if (!billboardsUnlocked) {
    // Locked hazard border stripes
    ctx.save();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, width - 20, height - 20);
    ctx.fillStyle = 'rgba(245, 158, 11, 0.12)';
    for (let i = -height; i < width + height; i += 48) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 22, 0);
      ctx.lineTo(i - height + 22, height);
      ctx.lineTo(i - height, height);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${Math.round(height * 0.16)}px system-ui, sans-serif`;
    ctx.fillStyle = '#fde68a';
    ctx.fillText('BILLBOARD LOCKED', width * 0.5, height * 0.36);

    ctx.font = `700 ${Math.round(height * 0.085)}px system-ui, sans-serif`;
    ctx.fillStyle = '#67e8f9';
    ctx.fillText(
      `Collect all lowercase letters (${lowerCollected}/${lowerTotal})`,
      width * 0.5,
      height * 0.57,
    );

    // Progress bar
    const barW = width * 0.58;
    const barH = Math.max(10, height * 0.065);
    const barX = (width - barW) * 0.5;
    const barY = height * 0.69;
    ctx.fillStyle = '#050d15';
    ctx.fillRect(barX, barY, barW, barH);
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(barX, barY, barW * Math.min(1, lowerCollected / Math.max(1, lowerTotal)), barH);
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.65)';
    ctx.lineWidth = 2;
    ctx.strokeRect(barX, barY, barW, barH);

    ctx.font = `600 ${Math.round(height * 0.062)}px system-ui, sans-serif`;
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(`${courseLabel} · Junkyard Skate Shop Letter Chest`, width * 0.5, height * 0.85);
    ctx.restore();
    return;
  }

  // Unlocked Billboard: Spray overspray halo behind custom stencil artwork
  const cx = width * 0.5;
  const cy = height * 0.52;
  const glow = ctx.createRadialGradient(cx, cy, height * 0.05, cx, cy, width * 0.44);
  glow.addColorStop(0, `${colorSpec.hex}66`);
  glow.addColorStop(0.6, `${colorSpec.hex}1f`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Deterministic graffiti paint splatters around frame
  const splatterPalette = [colorSpec.hex, '#f8fafc', '#facc15', '#22d3ee'];
  const cleanText = (tag.text || 'SKATE').toUpperCase().slice(0, 10);
  let seed = cleanText.split('').reduce((acc, ch) => acc + ch.charCodeAt(0) * 17, 13);
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 32; i++) {
    ctx.fillStyle = splatterPalette[i % splatterPalette.length];
    ctx.globalAlpha = 0.25 + rand() * 0.45;
    const sx = rand() * width;
    const sy = rand() * height;
    const sr = 2 + rand() * (height * 0.032);
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Frame trim border
  ctx.strokeStyle = stencilsUnlocked ? colorSpec.hex : '#64748b';
  ctx.lineWidth = Math.max(6, height * 0.03);
  ctx.strokeRect(8, 8, width - 16, height - 16);

  // Top course tag strip
  ctx.font = `800 ${Math.round(height * 0.068)}px system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = 'rgba(248, 250, 252, 0.72)';
  ctx.fillText(courseLabel.toUpperCase(), 26, 20);

  ctx.textAlign = 'right';
  ctx.fillStyle = stencilsUnlocked ? '#fde047' : '#94a3b8';
  ctx.fillText(
    stencilsUnlocked
      ? `STENCIL · ${tag.style.toUpperCase()}`
      : `STENCILS LOCKED (${upperCollected}/${upperTotal} A-Z)`,
    width - 26,
    20,
  );

  // Main Stencil Text
  const fontSize = Math.min(
    Math.round(height * 0.5),
    Math.round((width * 0.84) / Math.max(2.6, cleanText.length * 0.62)),
  );
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.save();
  ctx.translate(cx, cy);
  if (tag.style === 'wildstyle') {
    ctx.transform(1, -0.06, -0.18, 1, 0, 0);
  } else if (tag.style === 'bubble') {
    ctx.rotate(-0.025);
  }

  ctx.font = `900 ${fontSize}px system-ui, sans-serif`;

  if (!stencilsUnlocked) {
    // Plain faded chalk outline until all capital letters unlock graffiti stencils
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
    ctx.lineWidth = Math.max(4, fontSize * 0.06);
    ctx.setLineDash([10, 8]);
    ctx.strokeText(cleanText, 0, 0);
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.fillText(cleanText, 0, 0);
  } else if (tag.style === 'wildstyle') {
    // Heavy black 3D drop extrusion
    ctx.fillStyle = '#020617';
    for (let d = 8; d >= 1; d--) {
      ctx.fillText(cleanText, d * 1.5, d * 1.6);
    }
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = Math.max(10, fontSize * 0.14);
    ctx.strokeText(cleanText, 0, 0);
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = Math.max(5, fontSize * 0.06);
    ctx.strokeText(cleanText, 0, 0);
    const grad = ctx.createLinearGradient(0, -fontSize * 0.45, 0, fontSize * 0.45);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.32, colorSpec.hex);
    grad.addColorStop(1, '#facc15');
    ctx.fillStyle = grad;
    ctx.fillText(cleanText, 0, 0);
  } else if (tag.style === 'bubble') {
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = Math.max(14, fontSize * 0.22);
    ctx.strokeText(cleanText, 0, 3);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = Math.max(8, fontSize * 0.13);
    ctx.strokeText(cleanText, 0, 0);
    ctx.fillStyle = colorSpec.hex;
    ctx.fillText(cleanText, 0, 0);
    // Glossy inner top highlight
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(cleanText, -2, -fontSize * 0.045);
    ctx.globalAlpha = 1;
  } else if (tag.style === 'drip') {
    // Hanging paint drips drawn beneath the stencil baseline
    ctx.fillStyle = colorSpec.hex;
    const textW = Math.min(width * 0.78, cleanText.length * fontSize * 0.56);
    for (let i = 0; i < 16; i++) {
      const dx = -textW * 0.48 + (i / 15) * textW * 0.96;
      const dripLen = height * (0.06 + rand() * 0.2);
      const dw = Math.max(4, fontSize * (0.04 + rand() * 0.04));
      ctx.fillRect(dx - dw * 0.5, fontSize * 0.24, dw, dripLen);
      ctx.beginPath();
      ctx.arc(dx, fontSize * 0.24 + dripLen, dw * 0.72, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = Math.max(10, fontSize * 0.14);
    ctx.strokeText(cleanText, 0, 0);
    ctx.fillStyle = colorSpec.hex;
    ctx.fillText(cleanText, 0, 0);
    // Stencil cut bridges
    ctx.strokeStyle = tag.bgHex;
    ctx.lineWidth = Math.max(3, fontSize * 0.032);
    ctx.beginPath();
    ctx.moveTo(-textW * 0.55, -fontSize * 0.08);
    ctx.lineTo(textW * 0.55, -fontSize * 0.08);
    ctx.stroke();
  } else {
    // Chrome Cut metallic horizon gradient
    ctx.fillStyle = '#020617';
    ctx.fillText(cleanText, 5, 7);
    const chrome = ctx.createLinearGradient(0, -fontSize * 0.48, 0, fontSize * 0.48);
    chrome.addColorStop(0, '#f8fafc');
    chrome.addColorStop(0.42, '#94a3b8');
    chrome.addColorStop(0.5, '#0f172a');
    chrome.addColorStop(0.58, colorSpec.hex);
    chrome.addColorStop(1, '#e2e8f0');
    ctx.strokeStyle = colorSpec.hex;
    ctx.lineWidth = Math.max(10, fontSize * 0.13);
    ctx.strokeText(cleanText, 0, 0);
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = Math.max(4, fontSize * 0.05);
    ctx.strokeText(cleanText, 0, 0);
    ctx.fillStyle = chrome;
    ctx.fillText(cleanText, 0, 0);
  }
  ctx.restore();

  // Footer hint
  if (!stencilsUnlocked) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.font = `700 ${Math.round(height * 0.068)}px system-ui, sans-serif`;
    ctx.fillStyle = '#fde047';
    ctx.fillText(
      `Collect all CAPITAL letters (${upperCollected}/${upperTotal}) in the Letter Chest to spray stencils!`,
      width * 0.5,
      height - 16,
    );
  }
  ctx.restore();
}

export interface CourseBillboardRig {
  group: THREE.Group;
  setActiveCourse: (levelId: number, state: BillboardRenderState) => void;
  update: (elapsed: number) => void;
  dispose: () => void;
}

interface BillboardPlacement {
  x: number;
  y: number;
  baseZ: number;
  boardCenterHeight: number;
  rotY: number;
  width: number;
  height: number;
}

const BILLBOARD_PLACEMENTS: Record<number, BillboardPlacement> = {
  // L1 Scrap Bowl: towering above South 7 ft brick backboard facing +Y (into bowl)
  1: {
    x: COURSE_SPEC.halfWidthM,
    y: -COURSE_SPEC.deckPadM - 2.6,
    baseZ: 0,
    boardCenterHeight: 10.6,
    rotY: Math.PI, // Local +Z faces -Z_three (+Y diagram). Wait: diagram +Y is -Z_three!
    width: 14.5,
    height: 6.2,
  },
  // L2 Tiger Fence Run: East deck facing -X across the bowl & suspended rails
  2: {
    x: COURSE_SPEC.widthM + COURSE_SPEC.deckPadM + 3.4,
    y: COURSE_SPEC.bowlLengthM * 0.78,
    baseZ: 0,
    boardCenterHeight: 10.4,
    rotY: -Math.PI * 0.5,
    width: 14.5,
    height: 6.2,
  },
  // L3 High-Pipe Yard: towering above North end of 32 ft Half-Pipe facing -Y (+Z_three)
  3: {
    x: COURSE_SPEC.halfWidthM,
    y: COURSE_SPEC.totalLengthM + COURSE_SPEC.deckPadM + 2.8,
    baseZ: 0,
    boardCenterHeight: 17.5,
    rotY: 0,
    width: 16.5,
    height: 7.0,
  },
  // L4 Snake Run Race: behind North Finish Bowl facing -Y (+Z_three) toward incoming racers
  4: {
    x: SNAKE_SPEC.centerBaseX,
    y: SNAKE_SPEC.finishBowlCenterY + SNAKE_SPEC.finishBowlRadius + 3.8,
    baseZ: SNAKE_SPEC.finishElevZ,
    boardCenterHeight: 11.4,
    rotY: 0,
    width: 17.0,
    height: 7.2,
  },
};

/**
 * Builds one reusable steel-truss Junkyard Billboard that repositions per active course (L1..L4)
 * and dynamically repaints its CanvasTexture whenever the player sprays a stencil tag.
 */
export function buildCourseBillboard(): CourseBillboardRig {
  const group = new THREE.Group();

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 448;
  const ctx = canvas.getContext('2d')!;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.44,
    metalness: 0.82,
  });
  const backMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.78,
    metalness: 0.35,
  });
  const faceMat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });

  const framePivot = new THREE.Group();
  group.add(framePivot);

  // Two heavy steel I-beam legs supporting the billboard panel
  const legGeo = new THREE.CylinderGeometry(0.26, 0.34, 1, 10);
  const legL = new THREE.Mesh(legGeo, steelMat);
  const legR = new THREE.Mesh(legGeo, steelMat);
  legL.castShadow = true;
  legR.castShadow = true;
  framePivot.add(legL, legR);

  // Cross-brace steel bar behind board
  const brace = new THREE.Mesh(new THREE.BoxGeometry(1, 0.35, 0.35), steelMat);
  framePivot.add(brace);

  // Main billboard backing box & catwalk lip
  const backing = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 0.42), backMat);
  backing.castShadow = true;
  framePivot.add(backing);

  const catwalk = new THREE.Mesh(new THREE.BoxGeometry(1, 0.18, 1.35), steelMat);
  framePivot.add(catwalk);

  // Painted stencil canvas face on the front (+Z local)
  const facePlane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), faceMat);
  framePivot.add(facePlane);

  // Overhead industrial floodlight arms & glowing bulbs
  const lampBar = new THREE.Group();
  const bulbs: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const u = (i / 3) - 0.5;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1.2), steelMat);
    arm.position.set(u, 0, 0.6);
    lampBar.add(arm);

    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.18, 0.28), bulbMat);
    bulb.position.set(u, -0.1, 1.15);
    lampBar.add(bulb);
    bulbs.push(bulb);
  }
  framePivot.add(lampBar);

  let currentUnlocked = false;
  let lastKey = '';

  const applyPlacement = (p: BillboardPlacement) => {
    diagramToThree(p.x, p.y, p.baseZ, framePivot.position);
    framePivot.rotation.y = p.rotY;

    const legH = p.boardCenterHeight + p.height * 0.2;
    legL.scale.set(1, legH, 1);
    legL.position.set(-p.width * 0.34, legH * 0.5, -0.35);
    legR.scale.set(1, legH, 1);
    legR.position.set(p.width * 0.34, legH * 0.5, -0.35);

    brace.scale.set(p.width * 0.72, 1, 1);
    brace.position.set(0, p.boardCenterHeight - p.height * 0.25, -0.35);

    backing.scale.set(p.width + 0.5, p.height + 0.5, 1);
    backing.position.set(0, p.boardCenterHeight, 0);

    catwalk.scale.set(p.width + 0.9, 1, 1);
    catwalk.position.set(0, p.boardCenterHeight - p.height * 0.5 - 0.35, 0.55);

    facePlane.scale.set(p.width, p.height, 1);
    facePlane.position.set(0, p.boardCenterHeight, 0.24);

    lampBar.position.set(0, p.boardCenterHeight + p.height * 0.5 + 0.35, 0);
    for (let i = 0; i < 4; i++) {
      const u = ((i / 3) - 0.5) * p.width * 0.8;
      lampBar.children[i * 2].position.x = u;
      lampBar.children[i * 2 + 1].position.x = u;
    }
  };

  return {
    group,
    setActiveCourse(levelId, state) {
      const p = BILLBOARD_PLACEMENTS[levelId] ?? BILLBOARD_PLACEMENTS[1];
      applyPlacement(p);
      currentUnlocked = state.billboardsUnlocked;
      const key = `${levelId}|${state.billboardsUnlocked}|${state.stencilsUnlocked}|${state.lowerCollected}|${state.upperCollected}|${state.tag.text}|${state.tag.color}|${state.tag.bgHex}|${state.tag.style}`;
      if (key !== lastKey) {
        lastKey = key;
        drawBillboardCanvas(ctx, canvas.width, canvas.height, state);
        tex.needsUpdate = true;
      }
      lampBar.visible = state.billboardsUnlocked;
    },
    update(elapsed) {
      if (!currentUnlocked) return;
      // Subtle warm industrial bulb flicker when unlocked
      const pulse = 0.88 + Math.sin(elapsed * 2.2) * 0.12;
      bulbMat.color.setRGB(pulse, pulse * 0.9, pulse * 0.54);
    },
    dispose() {
      tex.dispose();
    },
  };
}
