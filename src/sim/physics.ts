import * as THREE from 'three';
import {
  COURSE_SPEC,
  GRAVITY,
  SURFACE_FRICTION,
  SurfaceType,
} from './courseData';
import { CourseTerrain, diagramToThree } from './terrain';

export type SpawnId = 'Pipe' | 'Bowl' | 'Ledge';

export interface SkaterInput {
  push: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  indieGrabHeld: boolean;
  spin360Pressed?: boolean;
  grindHeld: boolean;
}

export interface PhysicsTelemetry {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  speedMs: number;
  speedKmh: number;
  slopeDeg: number;
  surface: SurfaceType;
  muR: number;
  triangleId: number;
  barycentric: [number, number, number];
  normal: { x: number; y: number; z: number };
  tangentialAccelMs2: number;
  grounded: boolean;
  grinding: boolean;
  indieGrabbing: boolean;
  pedaling: boolean;
  onHighDeck: boolean;
  inTunnel: boolean;
  tunnelHeadroomM: number;
  airTimeS: number;
  predictedFlightTimeS: number;
  predictedMaxHeightM: number;
  topSpeedKmh: number;
  grindDistanceM: number;
  score: number;
  activeTrick: string | null;
}

export interface TrajectoryPoint {
  x: number;
  y: number;
  z: number;
}

export class SkateboardPhysics {
  public pos = { x: 0, y: 0, z: 0 };
  public vel = { x: 0, y: 0, z: 0 };
  public heading = 0; // Angle in diagram XY plane (radians)
  public grounded = true;
  public grinding = false;
  public indieGrabbing = false;
  public pedaling = false;
  public pedalPhase = 0;
  public onHighDeck = false;
  public airTime = 0;
  public topSpeedKmh = 0;
  public grindDistanceM = 0;
  public score = 0;
  public spin360Queued = false;
  public spinAngle = 0;
  public spinRemaining = 0;
  public activeTrick: string | null = null;
  private trickClearTimer = 0;
  private vertCooldown = 0;
  private grabScoredCurrentAir = false;
  public leanAngle = 0;

  private grindTangent = { x: 0, y: 1 };
  private terrain: CourseTerrain;
  private lastSampled = {
    z: 0,
    normal: { x: 0, y: 0, z: 1 },
    surface: 'halfpipe' as SurfaceType,
    triangleId: 201,
    barycentric: [1, 0, 0] as [number, number, number],
    slopeDeg: 0,
    tangentialAccel: 0,
  };

  constructor(terrain: CourseTerrain) {
    this.terrain = terrain;
    this.spawnAt('Pipe');
  }

  public setTerrain(terrain: CourseTerrain) {
    this.terrain = terrain;
  }

  public spawnAt(spawn: SpawnId) {
    this.grounded = true;
    this.grinding = false;
    this.indieGrabbing = false;
    this.pedaling = false;
    this.onHighDeck = false;
    this.airTime = 0;
    this.spin360Queued = false;
    this.spinAngle = 0;
    this.spinRemaining = 0;
    this.vertCooldown = 0;
    this.grabScoredCurrentAir = false;
    this.activeTrick = null;
    this.trickClearTimer = 0;

    if (spawn === 'Pipe') {
      // Drop in on the left 20ft U-channel wall aimed across toward the right wall
      this.pos = { x: 1.05, y: 27.43, z: 7.5 };
      this.heading = 0;
      this.vel = { x: 6.4, y: 0.0, z: -4.2 };
    } else if (spawn === 'Bowl') {
      // Drop in on the west 10ft radial bowl transition aimed toward bowl center N1 & east wall
      this.pos = { x: 1.2, y: 9.14, z: 1.8 };
      this.heading = 0.25;
      this.vel = { x: Math.cos(this.heading) * 7.0, y: Math.sin(this.heading) * 7.0, z: -2.4 };
    } else {
      // Drop Ledge (N5): U-channel trough aimed south over the 10ft drop-in into the lower bowl
      this.pos = { x: COURSE_SPEC.halfWidthM, y: 24.5, z: COURSE_SPEC.lowLipZ };
      this.heading = -Math.PI * 0.5;
      this.vel = { x: 0, y: -8.6, z: 0 };
    }

    const s = this.terrain.sampleAt(this.pos.x, this.pos.y);
    this.pos.z = s.z;
    this.lastSampled = {
      z: s.z,
      normal: s.normal,
      surface: s.surface,
      triangleId: s.triangleId,
      barycentric: s.barycentric,
      slopeDeg: s.slopeDeg,
      tangentialAccel: 0,
    };
  }

  public queueSpin360() {
    this.spin360Queued = true;
  }

  public step(
    dt: number,
    input: SkaterInput,
    callbacks?: {
      onOllie?: () => void;
      onLand?: (impactSpeed: number) => void;
      onGrindTick?: (speed: number) => void;
    },
  ) {
    const subSteps = 3;
    const h = Math.min(dt, 0.05) / subSteps;
    for (let i = 0; i < subSteps; i++) {
      this.subStep(h, input, i === 0 ? callbacks : undefined);
    }
  }

  private subStep(
    dt: number,
    input: SkaterInput,
    callbacks?: {
      onOllie?: () => void;
      onLand?: (impactSpeed: number) => void;
      onGrindTick?: (speed: number) => void;
    },
  ) {
    if (this.vertCooldown > 0) {
      this.vertCooldown = Math.max(0, this.vertCooldown - dt);
    }

    // Responsive arrow steering (grounded & mid-air)
    const steerRate = this.grounded || this.grinding ? 2.85 : 1.7;
    const steerInput = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    this.heading += steerInput * steerRate * dt;
    const targetLean = steerInput * 0.34;
    this.leanAngle += (targetLean - this.leanAngle) * Math.min(1, dt * 11);

    const dirX = Math.cos(this.heading);
    const dirY = Math.sin(this.heading);

    if (this.trickClearTimer > 0) {
      this.trickClearTimer -= dt;
      if (this.trickClearTimer <= 0 && this.grounded && !this.grinding) {
        this.activeTrick = null;
      }
    }

    // 360° Spin trigger (pops a 360° Ollie if grounded/grinding, or spins immediately in mid-air)
    const wantsSpin = Boolean(input.spin360Pressed || this.spin360Queued);
    if (wantsSpin && (this.grounded || this.grinding)) {
      this.spin360Queued = false;
      if (this.grinding) {
        this.grinding = false;
        this.pos.z += 0.16;
      }
      this.grounded = false;
      this.onHighDeck = false;
      this.vertCooldown = 0.28;
      this.grabScoredCurrentAir = false;
      this.vel.z = Math.max(this.vel.z, 0) + 6.0;
      this.airTime = 0;
      this.spinRemaining = Math.PI * 2;
      this.spinAngle = 0;
      this.activeTrick = '360° Spin';
      this.trickClearTimer = 1.5;
      this.score += 360;
      callbacks?.onOllie?.();
    } else if (wantsSpin && !this.grounded && !this.grinding && this.spinRemaining <= 0.05) {
      this.spin360Queued = false;
      this.spinRemaining = Math.PI * 2;
      this.activeTrick = this.indieGrabbing ? '360° Indie Grab' : '360° Spin';
      this.trickClearTimer = 1.5;
      this.score += 360;
    } else {
      this.spin360Queued = false;
    }

    // Advance airborne 360° spin rotation
    if (!this.grounded && !this.grinding && this.spinRemaining > 0) {
      const spinStep = Math.min(this.spinRemaining, 10.5 * dt);
      this.spinAngle += spinStep;
      this.spinRemaining -= spinStep;
      if (this.spinRemaining <= 0.001) {
        this.spinAngle = 0;
        this.spinRemaining = 0;
      }
    } else if (this.grounded || this.grinding) {
      this.spinAngle = 0;
      this.spinRemaining = 0;
    }

    // Indie Grab while airborne
    if (!this.grounded && !this.grinding && input.indieGrabHeld) {
      this.indieGrabbing = true;
      if (!this.grabScoredCurrentAir) {
        this.grabScoredCurrentAir = true;
        this.score += 150;
      }
      this.score += 240 * dt;
      this.activeTrick = this.spinRemaining > 0.1 ? '360° Indie Grab' : 'Indie Grab';
      this.trickClearTimer = 1.2;
    } else {
      this.indieGrabbing = false;
    }

    const sample = this.terrain.sampleAt(this.pos.x, this.pos.y);

    // Coping / Ledge Grind Mode while holding Grind near any lip
    if (this.grinding) {
      this.pedaling = false;
      if (!input.grindHeld || (!sample.nearLip && Math.abs(this.pos.y - COURSE_SPEC.bowlLengthM) > 1.1)) {
        this.grinding = false;
        this.grounded = false;
        this.vel.z = Math.max(this.vel.z, 2.2);
      } else {
        const tx = this.grindTangent.x;
        const ty = this.grindTangent.y;
        const speedAlong = this.vel.x * tx + this.vel.y * ty;
        const pushAccel = input.push ? 5.8 : input.brake ? -8.0 : 0.4;
        const nextSpeed = Math.max(2.6, speedAlong + pushAccel * dt);
        this.vel.x = tx * nextSpeed;
        this.vel.y = ty * nextSpeed;
        this.vel.z = 0;
        this.pos.x += this.vel.x * dt;
        this.pos.y += this.vel.y * dt;
        this.clampBounds();
        const post = this.terrain.sampleAt(this.pos.x, this.pos.y);
        this.pos.z = post.z + 0.04;
        this.heading = Math.atan2(ty, tx);
        this.grindDistanceM += nextSpeed * dt;
        this.score += nextSpeed * dt * 22;
        callbacks?.onGrindTick?.(nextSpeed);
        this.updateSpeedRecord();
        return;
      }
    }

    // Snap onto Coping Grind when holding Grind near a coping lip or 10ft drop ledge
    if (input.grindHeld && !this.grinding && (sample.nearLip || Math.abs(this.pos.y - COURSE_SPEC.bowlLengthM) < 0.75)) {
      const ix = sample.nearLip ? sample.lipInward.x : 0;
      const iy = sample.nearLip ? sample.lipInward.y : -1;
      let tx = -iy;
      let ty = ix;
      if (this.vel.x * tx + this.vel.y * ty < 0) {
        tx = -tx;
        ty = -ty;
      }
      const len = Math.hypot(tx, ty) || 1;
      this.grindTangent = { x: tx / len, y: ty / len };
      this.grinding = true;
      this.grounded = false;
      this.pedaling = false;
      this.activeTrick = 'Coping Grind';
      this.trickClearTimer = 1.0;
      this.score += 110;
      const speed = Math.max(4.8, Math.hypot(this.vel.x, this.vel.y));
      this.vel.x = this.grindTangent.x * speed;
      this.vel.y = this.grindTangent.y * speed;
      this.vel.z = 0;
      return;
    }

    const supportZ = sample.z;
    const normal = sample.normal;
    const surface: SurfaceType = sample.surface;

    if (this.grounded) {
      this.onHighDeck = surface === 'deck';
      this.pos.z = supportZ;

      // Tangential gravity: g_t = g - (g · n) n where g = (0, 0, -9.81)
      const gDotN = -GRAVITY * normal.z;
      const gtx = -gDotN * normal.x;
      const gty = -gDotN * normal.y;
      const gtz = -GRAVITY - gDotN * normal.z;

      const speed = Math.hypot(this.vel.x, this.vel.y, this.vel.z);

      // Auto-Pedal Cruise: continuously pedals forward when not braking so arrow steering feels effortless
      const targetAutoSpeed = 8.4;
      const autoPedaling = !input.brake && (input.push || speed < targetAutoSpeed);
      this.pedaling = !input.brake && !sample.onTransition && (speed < targetAutoSpeed + 0.6 || input.push);
      if (this.pedaling) {
        this.pedalPhase += dt * 7.5;
      }

      let pumpBoost = 0;
      if (input.push) {
        pumpBoost = sample.onTransition ? 14.5 : 11.2;
      } else if (autoPedaling) {
        // Gentle automatic push up to targetAutoSpeed, plus steady light pump on transitions
        pumpBoost = sample.onTransition ? 7.2 : Math.min(9.0, Math.max(2.2, (targetAutoSpeed - speed) * 3.8));
      }
      const brakeDecel = input.brake ? 12.0 : 0;

      // Rolling resistance & aerodynamic drag
      const muR = SURFACE_FRICTION[surface];
      const rollResistance = muR * Math.abs(gDotN);
      const dragDecel = (0.5 * 1.225 * 0.34 * speed * speed) / 75.0;

      // Apply tangential gravity + push along 3D tangent direction
      let pushX = dirX;
      let pushY = dirY;
      let pushZ = 0;
      const pDotN = pushX * normal.x + pushY * normal.y;
      pushX -= pDotN * normal.x;
      pushY -= pDotN * normal.y;
      pushZ -= pDotN * normal.z;
      const pLen = Math.hypot(pushX, pushY, pushZ);
      if (pLen > 1e-4) {
        pushX /= pLen;
        pushY /= pLen;
        pushZ /= pLen;
      }

      this.vel.x += (gtx + pushX * pumpBoost) * dt;
      this.vel.y += (gty + pushY * pumpBoost) * dt;
      this.vel.z += (gtz + pushZ * pumpBoost) * dt;

      // Crisp, intuitive arrow steering on both flats & curved transitions
      const planarSpeed = Math.hypot(this.vel.x, this.vel.y);
      const forwardDot = this.vel.x * dirX + this.vel.y * dirY;
      if (planarSpeed > 0.25 && !sample.onTransition) {
        const sign = forwardDot >= -0.25 ? 1 : -1;
        const targetVx = dirX * planarSpeed * sign;
        const targetVy = dirY * planarSpeed * sign;
        const blend = Math.min(1, 11.5 * dt);
        this.vel.x += (targetVx - this.vel.x) * blend;
        this.vel.y += (targetVy - this.vel.y) * blend;
      } else if (sample.onTransition && Math.abs(steerInput) > 0.01) {
        const totalV = Math.hypot(this.vel.x, this.vel.y, this.vel.z);
        if (totalV > 0.4) {
          const dDotN = dirX * normal.x + dirY * normal.y;
          let fx = dirX - dDotN * normal.x;
          let fy = dirY - dDotN * normal.y;
          let fz = -dDotN * normal.z;
          const fLen = Math.hypot(fx, fy, fz);
          if (fLen > 1e-4) {
            fx /= fLen;
            fy /= fLen;
            fz /= fLen;
            const blend = Math.min(1, 6.2 * dt);
            this.vel.x += (fx * totalV - this.vel.x) * blend;
            this.vel.y += (fy * totalV - this.vel.y) * blend;
            this.vel.z += (fz * totalV - this.vel.z) * blend;
          }
        }
      }

      // Apply rolling friction + drag + braking
      const vNow = Math.hypot(this.vel.x, this.vel.y, this.vel.z);
      if (vNow > 1e-4) {
        const decel = (rollResistance + dragDecel + brakeDecel) * dt;
        const scale = Math.max(0, (vNow - decel) / vNow);
        this.vel.x *= scale;
        this.vel.y *= scale;
        this.vel.z *= scale;
      }

      // Project velocity onto surface tangent plane
      const vDotN = this.vel.x * normal.x + this.vel.y * normal.y + this.vel.z * normal.z;
      this.vel.x -= vDotN * normal.x;
      this.vel.y -= vDotN * normal.y;
      this.vel.z -= vDotN * normal.z;

      // Integrate position
      const prevX = this.pos.x;
      const prevY = this.pos.y;
      this.pos.x += this.vel.x * dt;
      this.pos.y += this.vel.y * dt;
      this.pos.z += this.vel.z * dt;

      this.clampBounds();

      const nextSample = this.terrain.sampleAt(this.pos.x, this.pos.y);
      const vSpeed = Math.hypot(this.vel.x, this.vel.y, this.vel.z);

      // Check pass-through across the central 10ft drop-in ledge (N5)
      const crossingDropSouth =
        prevY >= COURSE_SPEC.bowlLengthM &&
        this.pos.y < COURSE_SPEC.bowlLengthM &&
        Math.abs(this.pos.x - COURSE_SPEC.halfWidthM) <= COURSE_SPEC.pipeTroughHalfWidthM + 0.35;

      // Check crossing from upper wall edge south over the step down into the lower bowl
      const droppingOffStep = this.pos.z - nextSample.z > 0.14 && vSpeed > 2.0;

      // AUTOMATIC OLLIE LAUNCH off all ramp & bowl coping edges
      const lipSrc = sample.nearLip ? sample : nextSample.nearLip ? nextSample : null;
      const leavingBowlEdge = sample.inBowl && !nextSample.inBowl && !crossingDropSouth;
      const leavingPipeEdge = sample.inHalfPipe && !nextSample.inHalfPipe && !crossingDropSouth;

      let launchedVert = false;
      if (this.vertCooldown <= 0 && !crossingDropSouth && (lipSrc || leavingBowlEdge || leavingPipeEdge)) {
        const inX = lipSrc
          ? lipSrc.lipInward.x
          : prevX < COURSE_SPEC.halfWidthM
            ? 1
            : -1;
        const inY = lipSrc
          ? lipSrc.lipInward.y
          : prevY < COURSE_SPEC.bowlLengthM * 0.5
            ? 1
            : -1;
        const outX = -inX;
        const outY = -inY;
        const vOut = this.vel.x * outX + this.vel.y * outY;

        if ((vOut > 1.4 || this.vel.z > 0.65) && vSpeed > 2.0) {
          // Auto-Ollie vertical pop off the coping lip!
          const launchVz = Math.max(5.8, Math.min(12.5, 4.6 + vSpeed * 0.65));
          const pullBack = Math.max(vOut * 1.18, 1.4);
          this.vel.x -= outX * pullBack;
          this.vel.y -= outY * pullBack;
          this.vel.z = launchVz;

          this.pos.x = THREE.MathUtils.clamp(prevX + inX * 0.24, 0.25, COURSE_SPEC.widthM - 0.25);
          this.pos.y = THREE.MathUtils.clamp(prevY + inY * 0.24, 0.25, COURSE_SPEC.totalLengthM - 0.25);
          this.pos.z = Math.max(sample.z, nextSample.z) + 0.16;

          this.grounded = false;
          this.pedaling = false;
          this.airTime = 0;
          this.grabScoredCurrentAir = false;
          this.vertCooldown = 0.35;
          this.activeTrick = sample.inHalfPipe || nextSample.inHalfPipe ? 'Auto-Ollie Vert' : 'Auto-Ollie Bowl';
          this.trickClearTimer = 1.35;
          this.score += 180;
          callbacks?.onOllie?.();
          launchedVert = true;
        }
      }

      if (!launchedVert) {
        if (crossingDropSouth && vSpeed > 2.2) {
          // Auto-Ollie launch when blasting off the 10ft drop ledge into the sunken bowl!
          this.grounded = false;
          this.pedaling = false;
          this.airTime = 0;
          this.grabScoredCurrentAir = false;
          this.vertCooldown = 0.35;
          this.vel.z = Math.max(this.vel.z, 3.8 + vSpeed * 0.24);
          this.activeTrick = 'Auto-Ollie Ledge';
          this.trickClearTimer = 1.3;
          this.score += 180;
          callbacks?.onOllie?.();
        } else if (droppingOffStep) {
          this.grounded = false;
          this.pedaling = false;
          this.airTime = 0;
          this.grabScoredCurrentAir = false;
          this.vertCooldown = 0.25;
          this.vel.z = Math.max(this.vel.z, 3.2 + vSpeed * 0.22);
          this.activeTrick = 'Auto-Ollie Drop';
          this.trickClearTimer = 1.2;
          this.score += 160;
          callbacks?.onOllie?.();
        } else {
          this.pos.z = nextSample.z;
        }
      }

      this.lastSampled = {
        z: nextSample.z,
        normal,
        surface,
        triangleId: nextSample.triangleId,
        barycentric: nextSample.barycentric,
        slopeDeg: nextSample.slopeDeg,
        tangentialAccel: Math.hypot(gtx, gty, gtz),
      };
    }

    if (!this.grounded && !this.grinding) {
      this.pedaling = false;
      this.airTime += dt;
      // Slight aerodynamic float when holding Indie Grab tuck
      const gravEff = this.indieGrabbing ? GRAVITY * 0.92 : GRAVITY;
      this.vel.z -= gravEff * dt;

      const speed = Math.hypot(this.vel.x, this.vel.y, this.vel.z);
      if (speed > 0.1) {
        const drag = ((0.5 * 1.225 * 0.34 * speed * speed) / 75.0) * dt;
        const scale = Math.max(0, (speed - drag) / speed);
        this.vel.x *= scale;
        this.vel.y *= scale;
        this.vel.z *= scale;
      }

      this.pos.x += this.vel.x * dt;
      this.pos.y += this.vel.y * dt;
      this.pos.z += this.vel.z * dt;
      this.clampBounds();

      const nextSample = this.terrain.sampleAt(this.pos.x, this.pos.y);

      if (this.pos.z <= nextSample.z) {
        const impactVz = Math.abs(this.vel.z);
        this.pos.z = nextSample.z;
        this.grounded = true;
        this.indieGrabbing = false;
        this.grabScoredCurrentAir = false;
        this.onHighDeck = nextSample.surface === 'deck';

        const landNormal = nextSample.normal;
        const vDotN = this.vel.x * landNormal.x + this.vel.y * landNormal.y + this.vel.z * landNormal.z;
        if (vDotN < 0) {
          this.vel.x -= vDotN * landNormal.x;
          this.vel.y -= vDotN * landNormal.y;
          this.vel.z -= vDotN * landNormal.z;
        }
        if (Math.hypot(this.vel.x, this.vel.y) > 1.2) {
          this.heading = Math.atan2(this.vel.y, this.vel.x);
        }
        if (this.airTime > 0.24) {
          this.score += Math.round(this.airTime * 160);
          callbacks?.onLand?.(impactVz);
        }
        this.airTime = 0;
      }

      this.lastSampled = {
        z: nextSample.z,
        normal: nextSample.normal,
        surface: nextSample.surface,
        triangleId: nextSample.triangleId,
        barycentric: nextSample.barycentric,
        slopeDeg: nextSample.slopeDeg,
        tangentialAccel: 0,
      };
    }

    this.updateSpeedRecord();
  }

  private clampBounds() {
    const pad = COURSE_SPEC.deckPadM - 0.15;
    const minX = -pad;
    const maxX = COURSE_SPEC.widthM + pad;
    const minY = -pad;
    const maxY = COURSE_SPEC.totalLengthM + pad;

    if (this.pos.x < minX) {
      this.pos.x = minX;
      this.vel.x = Math.abs(this.vel.x) * 0.55;
    } else if (this.pos.x > maxX) {
      this.pos.x = maxX;
      this.vel.x = -Math.abs(this.vel.x) * 0.55;
    }
    if (this.pos.y < minY) {
      this.pos.y = minY;
      this.vel.y = Math.abs(this.vel.y) * 0.55;
    } else if (this.pos.y > maxY) {
      this.pos.y = maxY;
      this.vel.y = -Math.abs(this.vel.y) * 0.55;
    }
  }

  private updateSpeedRecord() {
    const speedKmh = Math.hypot(this.vel.x, this.vel.y, this.vel.z) * 3.6;
    if (speedKmh > this.topSpeedKmh) {
      this.topSpeedKmh = speedKmh;
    }
  }

  public getPredictedJumpArc(steps = 24): TrajectoryPoint[] {
    const pts: TrajectoryPoint[] = [];
    const v0z = this.grounded ? Math.max(5.8, this.vel.z + 2.8) : this.vel.z;
    const h0 = this.pos.z;
    const dropH = Math.max(0, h0 - Math.max(0, this.lastSampled.z));
    const tFlight = (v0z + Math.sqrt(Math.max(0, v0z * v0z + 2 * GRAVITY * dropH))) / GRAVITY;
    const totalT = Math.max(0.65, Math.min(2.4, tFlight));

    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * totalT;
      pts.push({
        x: this.pos.x + this.vel.x * t,
        y: this.pos.y + this.vel.y * t,
        z: h0 + v0z * t - 0.5 * GRAVITY * t * t,
      });
    }
    return pts;
  }

  public getTelemetry(): PhysicsTelemetry {
    const speedMs = Math.hypot(this.vel.x, this.vel.y, this.vel.z);
    const speedKmh = speedMs * 3.6;

    const v0z = this.grounded ? 5.8 : this.vel.z;
    const h0 = Math.max(0, this.pos.z);
    const predictedFlightTimeS = (v0z + Math.sqrt(Math.max(0, v0z * v0z + 2 * GRAVITY * h0))) / GRAVITY;
    const predictedMaxHeightM = this.pos.z + (v0z > 0 ? (v0z * v0z) / (2 * GRAVITY) : 0);

    return {
      x: this.pos.x,
      y: this.pos.y,
      z: this.pos.z,
      vx: this.vel.x,
      vy: this.vel.y,
      vz: this.vel.z,
      speedMs,
      speedKmh,
      slopeDeg: this.lastSampled.slopeDeg,
      surface: this.lastSampled.surface,
      muR: SURFACE_FRICTION[this.lastSampled.surface],
      triangleId: this.lastSampled.triangleId,
      barycentric: this.lastSampled.barycentric,
      normal: this.lastSampled.normal,
      tangentialAccelMs2: this.lastSampled.tangentialAccel,
      grounded: this.grounded,
      grinding: this.grinding,
      indieGrabbing: this.indieGrabbing,
      pedaling: this.pedaling,
      onHighDeck: this.onHighDeck,
      inTunnel: false,
      tunnelHeadroomM: 0,
      airTimeS: this.airTime,
      predictedFlightTimeS,
      predictedMaxHeightM,
      topSpeedKmh: this.topSpeedKmh,
      grindDistanceM: this.grindDistanceM,
      score: Math.round(this.score),
      activeTrick: this.activeTrick,
    };
  }

  public getThreePosition(target = new THREE.Vector3()): THREE.Vector3 {
    return diagramToThree(this.pos.x, this.pos.y, this.pos.z, target);
  }
}
