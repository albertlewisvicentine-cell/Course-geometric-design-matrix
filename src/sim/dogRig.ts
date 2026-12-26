import * as THREE from 'three';

export interface SkaterRig {
  frontShoe: THREE.Mesh;
  backShoe: THREE.Mesh;
  frontLeg: THREE.Mesh;
  backLeg: THREE.Mesh;
  torso: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  helmet: THREE.Group;
  visor: THREE.Mesh;
  tailPivot: THREE.Group;
  earL: THREE.Mesh;
  earR: THREE.Mesh;
  bandanaTail: THREE.Mesh;
}

/**
 * Generates a woven Pendleton-style charcoal/black/slate/white plaid flannel texture.
 */
function createPlaidFlannelTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Charcoal-slate base
  ctx.fillStyle = '#252930';
  ctx.fillRect(0, 0, size, size);

  // Broad black plaid bands
  ctx.fillStyle = 'rgba(10, 12, 16, 0.85)';
  [0, 128].forEach((pos) => {
    ctx.fillRect(pos, 0, 42, size);
    ctx.fillRect(0, pos, size, 42);
  });

  // Mid cool-grey crossing bands
  ctx.fillStyle = 'rgba(128, 138, 152, 0.42)';
  [64, 192].forEach((pos) => {
    ctx.fillRect(pos - 12, 0, 24, size);
    ctx.fillRect(0, pos - 12, size, 24);
  });

  // Crisp off-white accent pinstripes defining the classic flannel check
  ctx.fillStyle = 'rgba(241, 245, 249, 0.82)';
  [48, 80, 176, 208].forEach((pos) => {
    ctx.fillRect(pos, 0, 3, size);
    ctx.fillRect(0, pos, size, 3);
  });

  // Subtle twill weave grain
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  for (let i = 0; i < size; i += 4) {
    ctx.fillRect(i, 0, 1, size);
    ctx.fillRect(0, i, size, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = 4;
  return tex;
}

/**
 * Generates a classic black-and-white paisley bandana texture for the folded headband and pocket rag.
 */
function createPaisleyBandanaTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#111318';
  ctx.fillRect(0, 0, size, size);

  // Subtle cotton border line & dots
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.85)';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, size - 20, size - 20);
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, size - 40, size - 40);

  // Classic curved paisley teardrop motifs
  const drawPaisley = (cx: number, cy: number, scale: number, rot: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.scale(scale, scale);

    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.bezierCurveTo(18, -16, 20, 8, 2, 18);
    ctx.bezierCurveTo(-14, 16, -16, -2, -2, -10);
    ctx.bezierCurveTo(4, -14, 2, -20, -6, -22);
    ctx.closePath();
    ctx.fill();

    // Inner dark eye + white seed dot
    ctx.fillStyle = '#111318';
    ctx.beginPath();
    ctx.arc(3, 3, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(3, 3, 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  };

  drawPaisley(66, 66, 1.05, 0.45);
  drawPaisley(190, 66, 1.05, -0.45);
  drawPaisley(66, 190, 1.05, 2.65);
  drawPaisley(190, 190, 1.05, -2.65);
  drawPaisley(128, 128, 1.35, 0.9);

  // Small floral diamonds and dots around the pattern
  ctx.fillStyle = 'rgba(248, 250, 252, 0.88)';
  const dots: Array<[number, number, number]> = [
    [128, 42, 4],
    [128, 214, 4],
    [42, 128, 4],
    [214, 128, 4],
    [98, 98, 2.5],
    [158, 98, 2.5],
    [98, 158, 2.5],
    [158, 158, 2.5],
  ];
  dots.forEach(([x, y, r]) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.anisotropy = 4;
  return tex;
}

/**
 * Generates a subtle crisp white ribbed cotton texture for the undershirt tank top.
 */
function createRibbedTankTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, size, size);
  for (let x = 0; x < size; x += 6) {
    ctx.fillStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.fillRect(x, 0, 2, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.anisotropy = 4;
  return tex;
}

/**
 * Generates a crisp pressed khaki twill texture for oversized Dickies shorts.
 */
function createKhakiTwillTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#bfa682';
  ctx.fillRect(0, 0, size, size);

  // Subtle diagonal twill weave
  ctx.strokeStyle = 'rgba(92, 74, 48, 0.14)';
  ctx.lineWidth = 1;
  for (let i = -size; i < size * 2; i += 5) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = 4;
  return tex;
}

/**
 * Generates a glossy black lowrider pinstripe deck texture with gold & silver scrollwork accents.
 */
function createLowriderDeckTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0c0f14';
  ctx.fillRect(0, 0, 128, 256);

  // Metallic gold pinstripe border
  ctx.strokeStyle = '#eab308';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 14, 108, 228);

  // Inner crisp silver line
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(18, 24, 92, 208);

  // Symmetric center lowrider diamond flourish
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(64, 54);
  ctx.lineTo(94, 128);
  ctx.lineTo(64, 202);
  ctx.lineTo(34, 128);
  ctx.closePath();
  ctx.stroke();

  ctx.fillStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.arc(64, 128, 12, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Builds a stylized playable Skateboarding Dog (~1.55 m tall on board) dressed in a classic
 * East LA cholo skater look: folded black-and-white paisley bandana, glossy wrap-around LOCS
 * sunglasses, crisp white ribbed tank under a top-buttoned charcoal/black/white plaid flannel,
 * silver chain & cross pendant, oversized khaki Dickies shorts with web belt & silver buckle,
 * high-pulled striped white tube socks, black-and-white classic low-top sneakers, and a lowrider
 * pinstripe skateboard deck with white-wall wheels.
 */
export function buildSkateboardingDog(): {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  deckPivot: THREE.Group;
  wheels: THREE.Mesh[];
  shadowPlane: THREE.Mesh;
  rig: SkaterRig;
} {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);
  const deckPivot = new THREE.Group();
  deckPivot.position.y = 0.08;
  bodyPivot.add(deckPivot);

  // Contact shadow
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
    new THREE.PlaneGeometry(1.05, 1.38),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.55 }),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.025;
  root.add(shadowPlane);

  // Procedural clothing & deck textures
  const flannelTex = createPlaidFlannelTexture();
  const paisleyTex = createPaisleyBandanaTexture();
  const tankTex = createRibbedTankTexture();
  const khakiTex = createKhakiTwillTexture();
  const deckTex = createLowriderDeckTexture();

  // Skateboard deck: glossy black lacquer + gold/silver lowrider pinstripes, chrome trucks, white-wall wheels
  const deckMat = new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.24, metalness: 0.35 });
  const deckSideMat = new THREE.MeshStandardMaterial({ color: 0x0b0e13, roughness: 0.28, metalness: 0.35 });
  const goldTrimMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.24, metalness: 0.85 });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.92, metalness: 0.0 });
  const truckMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.14, metalness: 0.95 });
  const wheelTireMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.52, metalness: 0.06 });
  const wheelWhitewallMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.32, metalness: 0.04 });

  const deckBody = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.022, 0.82), [
    deckSideMat,
    deckSideMat,
    deckSideMat,
    deckMat,
    deckSideMat,
    deckSideMat,
  ]);
  deckBody.position.y = 0.11 - 0.08;
  deckBody.castShadow = true;
  deckPivot.add(deckBody);

  // Subtle gold side pinstripes along rails of the deck
  [-0.127, 0.127].forEach((xEdge) => {
    const pin = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.006, 0.8), goldTrimMat);
    pin.position.set(xEdge, 0.11 - 0.08, 0);
    deckPivot.add(pin);
  });

  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.232, 0.008, 0.78), gripMat);
  grip.position.y = 0.123 - 0.08;
  deckPivot.add(grip);

  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.018, 0.145), deckSideMat);
  nose.position.set(0, 0.135 - 0.08, -0.45);
  nose.rotation.x = 0.34;
  nose.castShadow = true;
  deckPivot.add(nose);

  const tailDeck = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.018, 0.145), deckSideMat);
  tailDeck.position.set(0, 0.135 - 0.08, 0.45);
  tailDeck.rotation.x = -0.34;
  tailDeck.castShadow = true;
  deckPivot.add(tailDeck);

  const wheels: THREE.Mesh[] = [];
  const wheelGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.036, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const whitewallGeo = new THREE.CylinderGeometry(0.031, 0.031, 0.04, 14);
  whitewallGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.043, 10);
  hubGeo.rotateZ(Math.PI / 2);

  [-0.26, 0.26].forEach((zOff) => {
    const hanger = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.24, 10), truckMat);
    hanger.rotation.z = Math.PI / 2;
    hanger.position.set(0, 0.06 - 0.08, zOff);
    deckPivot.add(hanger);

    const baseplate = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.032, 0.075), truckMat);
    baseplate.position.set(0, 0.088 - 0.08, zOff);
    deckPivot.add(baseplate);

    [-0.118, 0.118].forEach((xOff) => {
      const wheel = new THREE.Mesh(wheelGeo, wheelTireMat);
      wheel.position.set(xOff, 0.04 - 0.08, zOff);
      wheel.castShadow = true;
      const whitewall = new THREE.Mesh(whitewallGeo, wheelWhitewallMat);
      wheel.add(whitewall);
      const hub = new THREE.Mesh(hubGeo, truckMat);
      wheel.add(hub);
      deckPivot.add(wheel);
      wheels.push(wheel);
    });
  });

  // Character & Cholo Streetwear PBR materials (varied roughness/metalness for crisp contrast)
  const furGold = new THREE.MeshStandardMaterial({ color: 0xc98a4b, roughness: 0.8 });
  const furCream = new THREE.MeshStandardMaterial({ color: 0xf7ebd2, roughness: 0.84 });
  const furEar = new THREE.MeshStandardMaterial({ color: 0x8b5225, roughness: 0.82 });
  const noseMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.2, metalness: 0.18 });
  const tongueMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.45 });
  const mustacheMat = new THREE.MeshStandardMaterial({ color: 0x1f1916, roughness: 0.72 });

  const flannelMat = new THREE.MeshStandardMaterial({ map: flannelTex, roughness: 0.88, metalness: 0.02 });
  const flannelShellMat = new THREE.MeshStandardMaterial({
    map: flannelTex,
    roughness: 0.88,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const tankMat = new THREE.MeshStandardMaterial({ map: tankTex, roughness: 0.84, metalness: 0.0 });
  const khakiMat = new THREE.MeshStandardMaterial({ map: khakiTex, roughness: 0.86, metalness: 0.02 });
  const khakiPocketMat = new THREE.MeshStandardMaterial({ color: 0xa48b67, roughness: 0.9 });
  const beltMat = new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.78 });
  const silverMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.14, metalness: 0.96 });
  const bandanaMat = new THREE.MeshStandardMaterial({
    map: paisleyTex,
    roughness: 0.76,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const sockWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.86 });
  const sockStripeMat = new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.85 });
  const shoeBlackMat = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.46, metalness: 0.08 });
  const shoeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.56 });
  const locsFrameMat = new THREE.MeshStandardMaterial({ color: 0x090b0f, roughness: 0.12, metalness: 0.25 });
  const locsLensMat = new THREE.MeshStandardMaterial({ color: 0x05070a, roughness: 0.06, metalness: 0.94 });

  // Classic black-and-white Cortez-style low-top sneakers + legs w/ baggy khaki Dickies shorts & high-pulled white tube socks
  const shoes: THREE.Mesh[] = [];
  const legs: THREE.Mesh[] = [];
  [-0.17, 0.17].forEach((zPos, idx) => {
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.122, 0.068, 0.232), shoeBlackMat);
    shoe.position.set(idx === 0 ? -0.02 : 0.02, 0.175, zPos);
    shoe.rotation.y = Math.PI / 2;
    shoe.castShadow = true;

    // Thick white rubber midsole & toe bumper
    const midsole = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.026, 0.244), shoeWhiteMat);
    midsole.position.y = -0.024;
    shoe.add(midsole);

    // Classic white laces patch & side stripes
    const laces = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.016, 0.092), shoeWhiteMat);
    laces.position.set(0, 0.036, -0.035);
    shoe.add(laces);

    [-0.063, 0.063].forEach((sideX) => {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.02, 0.115), shoeWhiteMat);
      stripe.position.set(sideX, 0.002, -0.008);
      stripe.rotation.x = 0.22;
      shoe.add(stripe);
    });

    bodyPivot.add(shoe);
    shoes.push(shoe);

    // Base dog leg (exposed knee/shin between baggy Dickies hem and high tube sock)
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.52, 6, 12), furGold);
    leg.position.set(idx === 0 ? -0.02 : 0.02, 0.5, zPos * 0.85);
    leg.rotation.x = idx === 0 ? 0.08 : -0.08;
    leg.castShadow = true;

    // High-pulled crisp white tube sock with classic twin black athletic rings
    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.073, 0.22, 12), sockWhiteMat);
    sock.position.set(0, -0.185, 0);
    sock.castShadow = true;
    leg.add(sock);

    [-0.1, -0.132].forEach((ringY) => {
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.014, 12), sockStripeMat);
      ring.position.set(0, ringY, 0);
      leg.add(ring);
    });

    // Oversized, crisp below-the-knee khaki Dickies short leg
    const shortLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.114, 0.128, 0.34, 10), khakiMat);
    shortLeg.scale.set(1.06, 1.0, 1.12);
    shortLeg.position.set(0, 0.155, 0);
    shortLeg.castShadow = true;
    leg.add(shortLeg);

    // Crisp vertical front crease seam down each khaki short leg
    const crease = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.33, 0.014), khakiPocketMat);
    crease.position.set(0, 0.155, -0.136);
    leg.add(crease);

    bodyPivot.add(leg);
    legs.push(leg);
  });

  // Torso group: crisp white ribbed tank + open top-buttoned plaid flannel + silver chain/cross + baggy khaki shorts + web belt
  const torso = new THREE.Group();
  torso.position.set(0, 1.0, 0);
  torso.rotation.x = -0.14;
  bodyPivot.add(torso);

  // Inner torso wearing crisp white ribbed undershirt tank top
  const tankCore = new THREE.Mesh(new THREE.CapsuleGeometry(0.184, 0.36, 8, 14), tankMat);
  tankCore.position.set(0, 0.04, 0);
  tankCore.castShadow = true;
  torso.add(tankCore);

  // Golden neck peeking at top of buttoned shirt collar
  const neckFur = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.135, 0.12, 12), furGold);
  neckFur.position.set(0, 0.31, -0.01);
  torso.add(neckFur);

  // Open short-sleeve Pendleton-style plaid flannel worn untucked over the tank top
  const flannelBack = new THREE.Mesh(
    new THREE.CylinderGeometry(0.218, 0.236, 0.42, 16, 1, true, Math.PI * 0.2, Math.PI * 1.6),
    flannelShellMat,
  );
  flannelBack.position.set(0, 0.075, 0.012);
  flannelBack.rotation.y = Math.PI;
  flannelBack.castShadow = true;
  torso.add(flannelBack);

  // Left & right open front flannel panels framing the white tank top and silver chain
  [-1, 1].forEach((side) => {
    const frontPanel = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.42, 0.13), flannelMat);
    frontPanel.position.set(side * 0.125, 0.075, -0.125);
    frontPanel.rotation.y = side * -0.26;
    frontPanel.castShadow = true;
    torso.add(frontPanel);

    // Buttoned flannel chest pocket with flap
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.088, 0.018), flannelMat);
    pocket.position.set(side * 0.135, 0.135, -0.19);
    pocket.rotation.y = side * -0.26;
    torso.add(pocket);
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.026, 0.024), beltMat);
    flap.position.set(side * 0.135, 0.172, -0.194);
    flap.rotation.y = side * -0.26;
    torso.add(flap);
  });

  // Top-buttoned classic Pendleton collar + shiny silver top button
  const shirtCollar = new THREE.Mesh(new THREE.TorusGeometry(0.148, 0.036, 8, 16), flannelMat);
  shirtCollar.rotation.x = Math.PI * 0.5;
  shirtCollar.position.set(0, 0.285, 0);
  torso.add(shirtCollar);

  const collarTab = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.055, 0.055), flannelMat);
  collarTab.position.set(0, 0.268, -0.145);
  torso.add(collarTab);

  const topButton = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 8), silverMat);
  topButton.position.set(0, 0.272, -0.178);
  torso.add(topButton);

  // Gleaming silver chain necklace + cross pendant resting over the crisp white tank top
  const chainLoop = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.01, 8, 22), silverMat);
  chainLoop.position.set(0, 0.17, -0.125);
  chainLoop.rotation.x = 0.85;
  chainLoop.scale.set(0.9, 1.18, 1);
  torso.add(chainLoop);

  const crossGroup = new THREE.Group();
  crossGroup.position.set(0, 0.088, -0.198);
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.092, 0.014), silverMat);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.018, 0.014), silverMat);
  crossH.position.y = 0.016;
  crossGroup.add(crossV);
  crossGroup.add(crossH);
  torso.add(crossGroup);

  // Oversized Khaki Dickies Shorts waist/pelvis + black web belt + brushed silver buckle + hanging pocket rag
  const shortsWaist = new THREE.Mesh(new THREE.CylinderGeometry(0.212, 0.238, 0.25, 14), khakiMat);
  shortsWaist.position.set(0, -0.17, 0);
  shortsWaist.castShadow = true;
  torso.add(shortsWaist);

  // Black canvas web belt around waistband
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.218, 0.22, 0.052, 16), beltMat);
  belt.position.set(0, -0.075, 0);
  torso.add(belt);

  // Brushed silver rectangular roller buckle in front + hanging web belt tip
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.062, 0.028), silverMat);
  buckle.position.set(0, -0.075, -0.218);
  torso.add(buckle);

  const beltTail = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.2, 0.018), beltMat);
  beltTail.position.set(0.088, -0.165, -0.224);
  beltTail.rotation.z = 0.14;
  torso.add(beltTail);

  const beltTipMetal = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.022, 0.022), silverMat);
  beltTipMetal.position.set(0.102, -0.262, -0.224);
  beltTipMetal.rotation.z = 0.14;
  torso.add(beltTipMetal);

  // Folded paisley bandana hanging out of the right-back khaki pocket
  const pocketRag = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.2, 0.022), bandanaMat);
  pocketRag.position.set(0.145, -0.2, 0.195);
  pocketRag.rotation.set(0.22, 0.35, -0.12);
  torso.add(pocketRag);

  // Fluffy wagging golden tail peeking out above the shorts waistband
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, -0.12, 0.21);
  const tailMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.33, 6, 10), furGold);
  tailMesh.position.set(0, 0.14, 0.14);
  tailMesh.rotation.x = 0.78;
  tailMesh.castShadow = true;
  tailPivot.add(tailMesh);
  const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), furCream);
  tailTip.position.set(0, 0.27, 0.26);
  tailPivot.add(tailTip);
  torso.add(tailPivot);

  // Arms with boxy short plaid flannel sleeves revealing golden fur forearms & white paws
  const buildArm = (side: -1 | 1) => {
    const g = new THREE.Group();
    g.position.set(side * 0.24, 1.06, side === -1 ? -0.08 : 0.1);

    // Boxy short flannel sleeve over upper arm
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.094, 0.24, 10), flannelMat);
    sleeve.position.set(0, 0.09, 0);
    sleeve.castShadow = true;
    g.add(sleeve);

    // Exposed golden forearm
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.22, 6, 10), furGold);
    arm.position.set(0, -0.075, 0);
    arm.castShadow = true;
    g.add(arm);

    // Silver chain link bracelet on right wrist for extra flair
    if (side === 1) {
      const bracelet = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 6, 12), silverMat);
      bracelet.rotation.x = Math.PI * 0.5;
      bracelet.position.set(0, -0.15, 0);
      g.add(bracelet);
    }

    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), furCream);
    paw.position.set(0, -0.21, 0);
    g.add(paw);

    g.rotation.set(side === -1 ? 0.25 : -0.25, 0, side === -1 ? 0.45 : -0.45);
    bodyPivot.add(g);
    return g;
  };
  const armL = buildArm(-1);
  const armR = buildArm(1);

  // Dog Head Group: folded black-and-white paisley forehead bandana, knot + fluttering tail, floppy ears, snout & neat pencil mustache
  const helmet = new THREE.Group();
  helmet.position.set(0, 1.46, -0.05);
  bodyPivot.add(helmet);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.21, 18, 16), furGold);
  skull.scale.set(1.04, 0.96, 1.06);
  skull.castShadow = true;
  helmet.add(skull);

  // Folded paisley bandana headband pulled low across the brow
  const headband = new THREE.Mesh(new THREE.CylinderGeometry(0.218, 0.222, 0.092, 22, 1, true), bandanaMat);
  headband.position.set(0, 0.088, -0.005);
  headband.scale.set(1.04, 1.0, 1.08);
  headband.rotation.x = 0.08;
  helmet.add(headband);

  // Crown fold rim rounding off top of forehead bandana
  const bandTopCap = new THREE.Mesh(new THREE.TorusGeometry(0.216, 0.018, 8, 22), bandanaMat);
  bandTopCap.rotation.x = Math.PI * 0.5 + 0.08;
  bandTopCap.scale.set(1.03, 1.07, 1.0);
  bandTopCap.position.set(0, 0.132, -0.002);
  helmet.add(bandTopCap);

  // Tied bandana knot at back of head
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), bandanaMat);
  knot.scale.set(1.25, 0.85, 0.9);
  knot.position.set(0, 0.072, 0.222);
  helmet.add(knot);

  // Fluttering paisley bandana ribbon tail pivoted right at the back knot (animated in CourseViewport)
  const tailGeo = new THREE.BoxGeometry(0.082, 0.016, 0.24);
  tailGeo.translate(0, 0, 0.12);
  const bandanaTail = new THREE.Mesh(tailGeo, bandanaMat);
  bandanaTail.position.set(0, 0.072, 0.225);
  bandanaTail.rotation.x = 0.26;
  bandanaTail.castShadow = true;
  helmet.add(bandanaTail);

  // Secondary smaller side knot ribbon for silhouette flair
  const sideKnotTail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.015, 0.15), bandanaMat);
  sideKnotTail.position.set(0.048, 0.068, 0.275);
  sideKnotTail.rotation.set(0.45, 0.42, 0);
  helmet.add(sideKnotTail);

  // Friendly dog snout + shiny black nose + neat classic pencil mustache + happy tongue
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.22), furCream);
  snout.position.set(0, -0.05, -0.22);
  snout.castShadow = true;
  helmet.add(snout);

  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), noseMat);
  noseTip.scale.set(1.18, 0.86, 0.85);
  noseTip.position.set(0, -0.015, -0.335);
  helmet.add(noseTip);

  // Sleek symmetrical pencil mustache across upper lip beneath the nose
  [-1, 1].forEach((side) => {
    const stache = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.072, 4, 8), mustacheMat);
    stache.position.set(side * 0.048, -0.062, -0.328);
    stache.rotation.z = side * (Math.PI * 0.5 - 0.28);
    helmet.add(stache);
  });

  const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.025, 0.1), tongueMat);
  tongue.position.set(0.02, -0.115, -0.28);
  tongue.rotation.x = 0.45;
  helmet.add(tongue);

  // Floppy retriever ears peeking cleanly out below the paisley headband
  const earGeo = new THREE.CapsuleGeometry(0.068, 0.2, 6, 10);
  const earL = new THREE.Mesh(earGeo, furEar);
  earL.position.set(-0.215, -0.01, 0.02);
  earL.rotation.z = 0.38;
  earL.rotation.x = 0.18;
  earL.castShadow = true;
  helmet.add(earL);

  const earR = new THREE.Mesh(earGeo, furEar);
  earR.position.set(0.215, -0.01, 0.02);
  earR.rotation.z = -0.38;
  earR.rotation.x = 0.18;
  earR.castShadow = true;
  helmet.add(earR);

  // Classic dark wrap-around "LOCS" sunglasses (kept as `visor` so Helmet Cam hides it cleanly)
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.088, 0.048), locsFrameMat);
  visor.position.set(0, 1.5, -0.235);

  // Twin high-gloss dark reflective rectangular lenses
  [-0.082, 0.082].forEach((lx) => {
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.062, 0.02), locsLensMat);
    lens.position.set(lx, -0.002, -0.02);
    visor.add(lens);
  });

  // Side wrap temple arms + subtle silver hinge dots
  [-1, 1].forEach((side) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.036, 0.22), locsFrameMat);
    arm.position.set(side * 0.165, 0.012, 0.11);
    visor.add(arm);

    const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.016, 0.016), silverMat);
    hinge.position.set(side * 0.162, 0.016, -0.018);
    visor.add(hinge);
  });

  bodyPivot.add(visor);

  return {
    root,
    bodyPivot,
    deckPivot,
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
      tailPivot,
      earL,
      earR,
      bandanaTail,
    },
  };
}
