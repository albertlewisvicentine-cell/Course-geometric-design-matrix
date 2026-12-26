import * as THREE from 'three';

export interface KittenRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  trickPivot: THREE.Group;
  wheels: THREE.Mesh[];
  shadowPlane: THREE.Mesh;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftBootPivot: THREE.Group;
  rightBootPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  torsoGroup: THREE.Group;
  headPivot: THREE.Group;
  tailPivot: THREE.Group;
  earL: THREE.Group;
  earR: THREE.Group;
  scarfTail: THREE.Mesh;
}

function createSplatterFabricTexture(baseHex: string, colors: string[]): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle woven fabric grain
  for (let i = 0; i < 1600; i++) {
    const x = (i * 73) % 256;
    const y = (i * 139) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Deterministic colorful spray-paint overspray & splatters
  for (let i = 0; i < 38; i++) {
    const seed = Math.sin(i * 12.9898 + 4.1414) * 43758.5453;
    const r1 = seed - Math.floor(seed);
    const seed2 = Math.sin(i * 78.233 + 1.618) * 24634.6345;
    const r2 = seed2 - Math.floor(seed2);
    const cx = r1 * 256;
    const cy = r2 * 256;
    const rad = 4 + (i % 5) * 4.5;
    const col = colors[i % colors.length];

    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    grad.addColorStop(0, col);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.72;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();

    // Small paint drip / fleck
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(cx + (r2 - 0.5) * 14, cy + (r1 - 0.5) * 14, 1.5 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function buildInlineSkate(
  bootMat: THREE.Material,
  cuffMat: THREE.Material,
  frameMat: THREE.Material,
  wheelMat: THREE.Material,
  hubMat: THREE.Material,
  strapMat: THREE.Material,
  brakeMat: THREE.Material,
  wheelGeo: THREE.BufferGeometry,
  hubGeo: THREE.BufferGeometry,
  wheelsOut: THREE.Mesh[],
): THREE.Group {
  const skate = new THREE.Group();

  // Aluminum aggressive inline frame (runs along local Z, forward = -Z)
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.056, 0.35), frameMat);
  frame.position.set(0, 0.058, 0);
  frame.castShadow = true;
  skate.add(frame);

  // 4 inline wheels per skate in straight-line rollerblade layout
  [-0.135, -0.045, 0.045, 0.135].forEach((zOff) => {
    const wheel = new THREE.Mesh(wheelGeo, wheelMat);
    wheel.position.set(0, 0.042, zOff);
    wheel.castShadow = true;
    skate.add(wheel);

    const hub = new THREE.Mesh(hubGeo, hubMat);
    hub.position.set(0, 0.042, zOff);
    wheel.add(hub);

    wheelsOut.push(wheel);
  });

  // Heel brake block
  const brake = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.048, 0.05), brakeMat);
  brake.position.set(0, 0.048, 0.2);
  skate.add(brake);

  // Aggressive street rollerblade shell
  const sole = new THREE.Mesh(new THREE.BoxGeometry(0.122, 0.056, 0.31), bootMat);
  sole.position.set(0, 0.106, -0.01);
  sole.castShadow = true;
  skate.add(sole);

  const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), cuffMat);
  toeCap.scale.set(1.02, 0.8, 1.38);
  toeCap.position.set(0, 0.114, -0.148);
  skate.add(toeCap);

  // High-top ankle cuff + neon buckle straps
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.065, 0.18, 12), cuffMat);
  cuff.position.set(0, 0.2, 0.04);
  cuff.castShadow = true;
  skate.add(cuff);

  const ankleStrap = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.03, 0.125), strapMat);
  ankleStrap.position.set(0, 0.23, 0.02);
  ankleStrap.rotation.x = -0.16;
  skate.add(ankleStrap);

  const instepStrap = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.026, 0.088), strapMat);
  instepStrap.position.set(0, 0.144, -0.06);
  instepStrap.rotation.x = 0.28;
  skate.add(instepStrap);

  return skate;
}

function buildMiniSprayCan(
  bodyColor: number,
  capColor: number,
  silverMat: THREE.Material,
): THREE.Group {
  const can = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.032, 0.145, 12),
    new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.3, metalness: 0.45 }),
  );
  body.castShadow = true;
  can.add(body);

  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), silverMat);
  dome.scale.set(1, 0.5, 1);
  dome.position.y = 0.072;
  can.add(dome);

  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.017, 0.026, 8),
    new THREE.MeshStandardMaterial({ color: capColor, roughness: 0.4 }),
  );
  cap.position.y = 0.095;
  can.add(cap);

  return can;
}

/**
 * Builds an articulated, stylized urban graffiti-artist Rollerblading Kitten (~1.4 m tall on inline skates).
 * Dressed in a paint-splattered streetwear hoodie, baggy cargo joggers, backward snapback cap,
 * neck-hung respirator mask, spray-can sling bag, and holding a mini spray can.
 * Forward direction is local -Z to match the existing CourseViewport orientation basis.
 */
export function buildRollerbladingKitten(): KittenRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const trickPivot = new THREE.Group();
  trickPivot.position.y = 0.62;
  bodyPivot.add(trickPivot);

  const rigCenter = new THREE.Group();
  rigCenter.position.y = -0.62;
  trickPivot.add(rigCenter);

  // Soft ground contact shadow blob
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 64;
  shadowCanvas.height = 64;
  const sCtx = shadowCanvas.getContext('2d')!;
  const grad = sCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(0,0,0,0.62)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 64, 64);
  const shadowTex = new THREE.CanvasTexture(shadowCanvas);
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.05, 1.2),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.52 }),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.025;
  root.add(shadowPlane);

  // Procedural paint-splattered streetwear textures
  const hoodieTex = createSplatterFabricTexture('#232730', ['#ec4899', '#06b6d4', '#a3e635', '#f59e0b']);
  const joggerTex = createSplatterFabricTexture('#3b4238', ['#06b6d4', '#f59e0b', '#f43f5e']);

  // Core materials
  const furOrange = new THREE.MeshStandardMaterial({ color: 0xe67e22, roughness: 0.78, metalness: 0.02 });
  const furCream = new THREE.MeshStandardMaterial({ color: 0xfdf1dc, roughness: 0.82, metalness: 0.02 });
  const furStripe = new THREE.MeshStandardMaterial({ color: 0x9a3d0a, roughness: 0.84 });
  const pinkMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.55 });
  const eyeWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.16 });
  const eyeIris = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.12, metalness: 0.08 });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x09090b });
  const whiskerMat = new THREE.LineBasicMaterial({ color: 0xf8fafc });

  // Urban graffiti outfit materials
  const hoodieMat = new THREE.MeshStandardMaterial({ map: hoodieTex, roughness: 0.82, metalness: 0.04 });
  const hoodieTrimMat = new THREE.MeshStandardMaterial({ color: 0x15181e, roughness: 0.88 });
  const joggerMat = new THREE.MeshStandardMaterial({ map: joggerTex, roughness: 0.86, metalness: 0.02 });
  const capBlackMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.74 });
  const capBrimMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.52 });
  const bagMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.75, metalness: 0.1 });
  const silverMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.22, metalness: 0.92 });
  const respiratorMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.45, metalness: 0.35 });
  const filterPinkMat = new THREE.MeshStandardMaterial({ color: 0xec4899, roughness: 0.38 });
  const bandMat = new THREE.MeshStandardMaterial({ color: 0xec4899, roughness: 0.58 });
  const limeMat = new THREE.MeshStandardMaterial({ color: 0xa3e635, roughness: 0.42 });

  // Aggressive street rollerblade materials
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.42, metalness: 0.18 });
  const cuffMat = new THREE.MeshStandardMaterial({ color: 0x06b6d4, roughness: 0.3, metalness: 0.2 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.9 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0xa3e635, roughness: 0.32, metalness: 0.06 });
  const hubMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45, metalness: 0.5 });
  const strapMat = new THREE.MeshStandardMaterial({ color: 0xec4899, roughness: 0.38, metalness: 0.12 });
  const brakeMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.88 });

  const wheels: THREE.Mesh[] = [];
  const wheelGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.028, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.032, 10);
  hubGeo.rotateZ(Math.PI / 2);

  // Articulated legs in baggy paint-splattered cargo joggers + aggressive inline skates
  const buildLeg = (side: -1 | 1) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.135, 0.54, 0);

    const pantLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.22, 6, 12), joggerMat);
    pantLeg.position.set(0, -0.175, 0);
    pantLeg.scale.set(1.06, 1.0, 1.08);
    pantLeg.castShadow = true;
    legPivot.add(pantLeg);

    // Side cargo pocket
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.11, 0.11), hoodieTrimMat);
    pocket.position.set(side * 0.095, -0.16, 0);
    legPivot.add(pocket);

    // Elastic jogger cuff hugging top of skate boot
    const cuffElastic = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.072, 0.05, 10), hoodieTrimMat);
    cuffElastic.position.set(0, -0.295, 0.01);
    legPivot.add(cuffElastic);

    const bootPivot = new THREE.Group();
    bootPivot.position.set(0, -0.54, 0);
    const skate = buildInlineSkate(
      bootMat,
      cuffMat,
      frameMat,
      wheelMat,
      hubMat,
      strapMat,
      brakeMat,
      wheelGeo,
      hubGeo,
      wheels,
    );
    bootPivot.add(skate);
    legPivot.add(bootPivot);

    return { legPivot, bootPivot };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  rigCenter.add(leftLeg.legPivot);
  rigCenter.add(rightLeg.legPivot);

  // Oversized Urban Graffiti Hoodie Torso
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.54, 0);
  rigCenter.add(torsoGroup);

  const hoodieBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.26, 8, 16), hoodieMat);
  hoodieBody.position.set(0, 0.23, 0);
  hoodieBody.scale.set(1.08, 1.0, 0.96);
  hoodieBody.castShadow = true;
  torsoGroup.add(hoodieBody);

  // Hoodie ribbed waist hem & front kangaroo pocket
  const hem = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.215, 0.075, 16), hoodieTrimMat);
  hem.position.set(0, 0.07, 0);
  hem.castShadow = true;
  torsoGroup.add(hem);

  const kangaPocket = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.12, 0.05), hoodieTrimMat);
  kangaPocket.position.set(0, 0.16, -0.195);
  torsoGroup.add(kangaPocket);

  // Neon cyan & lime hoodie drawstrings
  [-0.045, 0.045].forEach((dx, idx) => {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.14, 6), idx === 0 ? cuffMat : limeMat);
    cord.position.set(dx, 0.34, -0.2);
    cord.rotation.x = -0.18;
    torsoGroup.add(cord);
  });

  // Draped hood bunched behind the neck
  const hoodBack = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), hoodieMat);
  hoodBack.scale.set(1.22, 0.62, 0.85);
  hoodBack.position.set(0, 0.43, 0.12);
  hoodBack.rotation.x = -0.35;
  hoodBack.castShadow = true;
  torsoGroup.add(hoodBack);

  // Neon pink graffiti bandana / scarf tail fluttering behind
  const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.024, 0.36), bandMat);
  scarfTail.position.set(0.09, 0.39, 0.27);
  scarfTail.rotation.x = 0.22;
  scarfTail.castShadow = true;
  torsoGroup.add(scarfTail);

  // Dual-filter graffiti respirator mask resting cleanly around the neck (keeps face/whiskers visible!)
  const maskGroup = new THREE.Group();
  maskGroup.position.set(0, 0.45, -0.175);
  maskGroup.rotation.x = 0.32;
  const maskShell = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.078, 0.085), respiratorMat);
  maskGroup.add(maskShell);
  [-0.078, 0.078].forEach((fx) => {
    const filter = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.045, 10), filterPinkMat);
    filter.rotation.z = Math.PI * 0.5;
    filter.position.set(fx, -0.005, -0.015);
    maskGroup.add(filter);
  });
  torsoGroup.add(maskGroup);

  // Crossbody Graffiti Sling Bag loaded with 3 miniature spray-paint cans!
  const bagStrap = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.022, 6, 20), bagMat);
  bagStrap.position.set(0, 0.27, 0);
  bagStrap.rotation.set(0.32, Math.PI * 0.12, 0.65);
  torsoGroup.add(bagStrap);

  const slingPack = new THREE.Group();
  slingPack.position.set(-0.18, 0.18, 0.16);
  slingPack.rotation.y = -0.35;
  slingPack.rotation.z = 0.16;
  const packBody = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.19, 0.12), bagMat);
  packBody.castShadow = true;
  slingPack.add(packBody);
  const packFlap = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.055, 0.13), cuffMat);
  packFlap.position.set(0, 0.065, 0);
  slingPack.add(packFlap);

  const bagCan1 = buildMiniSprayCan(0xec4899, 0xf8fafc, silverMat);
  bagCan1.position.set(-0.06, 0.13, 0);
  bagCan1.rotation.z = 0.18;
  slingPack.add(bagCan1);
  const bagCan2 = buildMiniSprayCan(0x06b6d4, 0xa3e635, silverMat);
  bagCan2.position.set(0.0, 0.145, 0.01);
  slingPack.add(bagCan2);
  const bagCan3 = buildMiniSprayCan(0xf59e0b, 0xec4899, silverMat);
  bagCan3.position.set(0.06, 0.125, -0.01);
  bagCan3.rotation.z = -0.16;
  slingPack.add(bagCan3);
  torsoGroup.add(slingPack);

  // Arms in baggy hoodie sleeves + fingerless street gloves + mini spray can in right paw
  const buildArm = (side: -1 | 1) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.24, 0.36, -0.01);

    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.22, 6, 10), hoodieMat);
    sleeve.position.set(side * 0.045, -0.14, 0);
    sleeve.rotation.z = side * 0.38;
    sleeve.castShadow = true;
    armPivot.add(sleeve);

    const wristCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.056, 0.055, 10), hoodieTrimMat);
    wristCuff.position.set(side * 0.095, -0.23, -0.01);
    wristCuff.rotation.z = side * 0.38;
    armPivot.add(wristCuff);

    const glove = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.048, 0.05, 10), side === 1 ? strapMat : cuffMat);
    glove.position.set(side * 0.11, -0.265, -0.018);
    glove.rotation.z = side * 0.38;
    armPivot.add(glove);

    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), furCream);
    paw.position.set(side * 0.125, -0.295, -0.025);
    armPivot.add(paw);

    // Mini spray-paint can gripped in the right paw!
    if (side === 1) {
      const heldCan = buildMiniSprayCan(0xa3e635, 0xec4899, silverMat);
      heldCan.position.set(0.15, -0.31, -0.075);
      heldCan.rotation.x = Math.PI * 0.32;
      heldCan.rotation.z = -0.18;
      armPivot.add(heldCan);
    }

    return armPivot;
  };
  const leftArmPivot = buildArm(-1);
  const rightArmPivot = buildArm(1);
  torsoGroup.add(leftArmPivot);
  torsoGroup.add(rightArmPivot);

  // Fluffy curled tabby tail peeking out beneath the hoodie hem
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.08, 0.21);
  const tailSeg1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.28, 6, 10), furOrange);
  tailSeg1.position.set(0, 0.1, 0.13);
  tailSeg1.rotation.x = 0.85;
  tailSeg1.castShadow = true;
  tailPivot.add(tailSeg1);

  const tailSeg2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.22, 6, 10), furCream);
  tailSeg2.position.set(0, 0.28, 0.22);
  tailSeg2.rotation.x = 0.2;
  tailSeg2.castShadow = true;
  tailPivot.add(tailSeg2);

  const tailStripe = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.012, 6, 10), furStripe);
  tailStripe.position.set(0, 0.18, 0.19);
  tailStripe.rotation.x = Math.PI * 0.35;
  tailPivot.add(tailStripe);
  torsoGroup.add(tailPivot);

  // Expressive kitten head + backward urban snapback cap
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.64, -0.02);
  torsoGroup.add(headPivot);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.24, 22, 18), furOrange);
  skull.scale.set(1.08, 0.94, 0.98);
  skull.castShadow = true;
  headPivot.add(skull);

  // Cheek tufts & cream muzzle
  [-1, 1].forEach((side) => {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), furCream);
    cheek.position.set(side * 0.17, -0.055, -0.09);
    cheek.scale.set(1.1, 0.85, 0.85);
    headPivot.add(cheek);
  });

  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 12), furCream);
  muzzle.position.set(0, -0.06, -0.2);
  muzzle.scale.set(1.22, 0.78, 0.75);
  headPivot.add(muzzle);

  // Pink nose
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.036, 3), pinkMat);
  nose.rotation.x = -Math.PI * 0.5;
  nose.rotation.z = Math.PI;
  nose.position.set(0, -0.032, -0.275);
  headPivot.add(nose);

  // Glossy emerald eyes with catchlights
  [-1, 1].forEach((side) => {
    const white = new THREE.Mesh(new THREE.SphereGeometry(0.064, 14, 12), eyeWhite);
    white.position.set(side * 0.095, 0.03, -0.195);
    headPivot.add(white);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), eyeIris);
    iris.position.set(side * 0.095, 0.03, -0.22);
    headPivot.add(iris);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), pupilMat);
    pupil.scale.set(0.75, 1.15, 0.6);
    pupil.position.set(side * 0.095, 0.03, -0.252);
    headPivot.add(pupil);

    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), eyeWhite);
    shine.position.set(side * 0.095 + 0.016, 0.048, -0.262);
    headPivot.add(shine);
  });

  // Whiskers (3 per cheek)
  [-1, 1].forEach((side) => {
    [-0.018, -0.045, -0.072].forEach((wy, idx) => {
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(side * 0.1, wy, -0.22),
        new THREE.Vector3(side * (0.29 + (idx === 1 ? 0.03 : 0)), wy + (idx - 1) * -0.025, -0.17),
      ]);
      headPivot.add(new THREE.Line(geo, whiskerMat));
    });
  });

  // Backward Street Snapback Cap (black dome + bright orange flat brim behind + lime crown button)
  const capGroup = new THREE.Group();
  capGroup.position.set(0, 0.115, 0.01);
  capGroup.rotation.x = -0.18;

  const capDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.228, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
    capBlackMat,
  );
  capDome.scale.set(1.06, 0.85, 1.0);
  capDome.castShadow = true;
  capGroup.add(capDome);

  // Neon cyan urban patch on front of backward cap
  const patch = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.055, 0.025), cuffMat);
  patch.position.set(0, 0.075, -0.215);
  capGroup.add(patch);

  // Flat snapback brim pointing backward (+Z)
  const brim = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.024, 0.2), capBrimMat);
  brim.position.set(0, 0.012, 0.22);
  brim.rotation.x = -0.08;
  brim.castShadow = true;
  capGroup.add(brim);

  const button = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), limeMat);
  button.position.set(0, 0.195, 0);
  capGroup.add(button);

  headPivot.add(capGroup);

  // Pointed tabby ears poking cleanly out through the sides of the snapback cap!
  const buildEar = (side: -1 | 1) => {
    const ear = new THREE.Group();
    ear.position.set(side * 0.165, 0.205, -0.02);
    ear.rotation.z = side * -0.34;
    ear.rotation.x = 0.1;

    const outer = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.23, 4), furOrange);
    outer.position.y = 0.09;
    outer.rotation.y = Math.PI * 0.25;
    outer.castShadow = true;
    ear.add(outer);

    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.155, 3), pinkMat);
    inner.position.set(0, 0.072, -0.04);
    inner.rotation.y = Math.PI;
    ear.add(inner);

    return ear;
  };
  const earL = buildEar(-1);
  const earR = buildEar(1);
  headPivot.add(earL);
  headPivot.add(earR);

  return {
    root,
    bodyPivot,
    trickPivot,
    wheels,
    shadowPlane,
    leftLegPivot: leftLeg.legPivot,
    rightLegPivot: rightLeg.legPivot,
    leftBootPivot: leftLeg.bootPivot,
    rightBootPivot: rightLeg.bootPivot,
    leftArmPivot,
    rightArmPivot,
    torsoGroup,
    headPivot,
    tailPivot,
    earL,
    earR,
    scarfTail,
  };
}
