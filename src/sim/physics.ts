import * as THREE from 'three';
import {
  COURSE_SPEC,
  GRAVITY,
  SURFACE_FRICTION,
  SurfaceType,
} from './courseData';
import { TerrainSample, diagramToThree, evalBowlSDF } from './terrain';
import { SNAKE_SPEC, getSnakeCenterX } from './snakeRunTerrain';
import { findNearestSuspendedRail, SuspendedRail } from './rails';

export interface TerrainLike {
  slopeMode: string;
  isSnakeRun?: boolean;
  sampleAt: (x: number, y: number) => TerrainSample;
}

export type SpawnId = 'Pipe' | 'Bowl' | 'Ledge';

export interface SkaterInput {
  push: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  spin180Pressed?: boolean;
  spin360Pressed?: boolean;
  spin540Pressed?: boolean;
  frontFlipPressed?: boolean;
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
  grindingRail: string | null;
  verticalAir: boolean;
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
  public grindingRail: string | null = null;
  public verticalAir = false;
  public pedaling = false;
  public pedalPhase = 0;
  public onHighDeck = false;
  public airTime = 0;
  public topSpeedKmh = 0;
  public grindDistanceM = 0;
  public score = 0;
  public spin180Queued = false;
  public spin360Queued = false;
  public spin540Queued = false;
  public frontFlipQueued = false;
  public spinAngle = 0;
  public spinRemaining = 0;
  public spinRate = 10.5;
  public frontFlipAngle = 0;
  public frontFlipRemaining = 0;
  public flipLift = 0;
  public activeTrick: string | null = null;
  private trickClearTimer = 0;
  private vertCooldown = 0;
  private railCooldown = 0;
  private vertAirInward = { x: 0, y: 0 };
  public leanAngle = 0;

  private grindTangent = { x: 0, y: 1 };
  private activeRail: SuspendedRail | null = null;
  private railSegIdx = 0;
  private railT = 0;
  private railDir: 1 | -1 = 1;
  private railSpeed = 6.0;
  private terrain: TerrainLike;
  public speedMult = 1.0;
  public popMult = 1.0;
  public grindMult = 1.0;
  public railSnapBonus = 0.0;
  private lastSampled = {
    z: 0,
    normal: { x: 0, y: 0, z: 1 },
    surface: 'halfpipe' as SurfaceType,
    triangleId: 201,
    barycentric: [1, 0, 0] as [number, number, number],
    slopeDeg: 0,
    tangentialAccel: 0,
  };

  constructor(terrain: TerrainLike) {
    this.terrain = terrain;
    this.spawnAt('Pipe');
  }

  public setTerrain(terrain: TerrainLike) {
    this.terrain = terrain;
  }

  public spawnAtSnakeStart(offsetX = -1.6) {
    this.grounded = true;
    this.grinding = false;
    this.grindingRail = null;
    this.activeRail = null;
    this.verticalAir = false;
    this.pedaling = false;
    this.onHighDeck = false;
    this.airTime = 0;
    this.spinAngle = 0;
    this.spinRemaining = 0;
    this.frontFlipAngle = 0;
    this.frontFlipRemaining = 0;
    this.flipLift = 0;
    this.vertCooldown = 0.4;
    this.railCooldown = 0.4;
    this.activeTrick = null;
    this.trickClearTimer = 0;

    const startY = SNAKE_SPEC.startLineY - 2.0;
    const startX = SNAKE_SPEC.centerBaseX + offsetX;
    const s = this.terrain.sampleAt(startX, startY);
    this.pos = { x: startX, y: startY, z: s.z };
    this.heading = Math.PI * 0.5; // Facing +Y straight down the snake run
    this.vel = { x: 0, y: 0, z: 0 };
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

  public spawnAt(spawn: SpawnId) {
    this.grounded = true;
    this.grinding = false;
    this.grindingRail = null;
    this.activeRail = null;
    this.verticalAir = false;
    this.pedaling = false;
    this.onHighDeck = false;
    this.airTime = 0;
    this.spin180Queued = false;
    this.spin360Queued = false;
    this.spin540Queued = false;
    this.frontFlipQueued = false;
    this.spinAngle = 0;
    this.spinRemaining = 0;
    this.spinRate = 10.5;
    this.frontFlipAngle = 0;
    this.frontFlipRemaining = 0;
    this.flipLift = 0;
    this.vertCooldown = 0;
    this.railCooldown = 0;
    this.activeTrick = null;
    this.trickClearTimer = 0;

    if (spawn === 'Pipe') {
      // Drop in on the left 32ft U-channel wall aimed across toward the right wall
      this.pos = {
        x: 2.2,
        y: COURSE_SPEC.bowlLengthM + (COURSE_SPEC.totalLengthM - COURSE_SPEC.bowlLengthM) * 0.5,
        z: COURSE_SPEC.highLipZ - 2.5,
      };
      this.heading = 0;
      this.vel = { x: 8.8, y: 0.0, z: -5.4 };
    } else if (spawn === 'Bowl') {
      // Drop in on the west 16ft radial bowl transition aimed toward bowl center N1 & east wall
      this.pos = { x: 2.2, y: COURSE_SPEC.bowlLengthM * 0.5, z: COURSE_SPEC.lowLipZ * 0.6 };
      this.heading = 0.25;
      this.vel = { x: Math.cos(this.heading) * 9.6, y: Math.sin(this.heading) * 9.6, z: -3.2 };
    } else {
      // Drop Ledge (N5): U-channel trough aimed south over the 16ft drop-in into the lower bowl
      this.pos = { x: COURSE_SPEC.halfWidthM, y: COURSE_SPEC.bowlLengthM + 9.0, z: COURSE_SPEC.lowLipZ };
      this.heading = -Math.PI * 0.5;
      this.vel = { x: 0, y: -11.4, z: 0 };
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

  public queueSpin180() {
    this.spin180Queued = true;
  }

  public queueSpin360() {
    this.spin360Queued = true;
  }

  public queueSpin540() {
    this.spin540Queued = true;
  }

  public queueFrontFlip() {
    this.frontFlipQueued = true;
  }

  public triggerNearBite() {
    this.score += 250;
    this.activeTrick = 'NEAR BITE! +250';
    this.trickClearTimer = 1.6;
  }

  public setUpgrades(mults: {
    speedMult: number;
    popMult: number;
    grindMult: number;
    railSnapBonus: number;
  }) {
    this.speedMult = mults.speedMult;
    this.popMult = mults.popMult;
    this.grindMult = mults.grindMult;
    this.railSnapBonus = mults.railSnapBonus;
  }

  public triggerCanPickup(label: string) {
    this.score += 100;
    this.activeTrick = `+1 ${label} Can!`;
    this.trickClearTimer = 1.4;
  }

  public triggerLetterPickup(char: string, isUpper: boolean) {
    this.score += isUpper ? 200 : 125;
    this.activeTrick = isUpper ? `CAPITAL "${char}"! +200` : `lowercase "${char}"! +125`;
    this.trickClearTimer = 1.5;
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
    if (this.railCooldown > 0) {
      this.railCooldown = Math.max(0, this.railCooldown - dt);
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

    const popForTrick = (popVz: number) => {
      if (this.grinding) {
        this.grinding = false;
        this.grindingRail = null;
        this.activeRail = null;
        this.railCooldown = 0.25;
        this.pos.z += 0.18;
      }
      this.grounded = false;
      this.onHighDeck = false;
      this.vertCooldown = 0.28;
      this.vel.z = Math.max(this.vel.z, 0) + popVz;
      this.airTime = 0;
      callbacks?.onOllie?.();
    };

    const formatTrickLabel = (base: string) => {
      return this.verticalAir ? `90° Vert ${base}` : base;
    };

    // Only 4 moves for both characters: 180°, 360°, 540°, Front Flip
    const wantsSpin180 = Boolean(input.spin180Pressed || this.spin180Queued);
    const wantsSpin360 = Boolean(input.spin360Pressed || this.spin360Queued);
    const wantsSpin540 = Boolean(input.spin540Pressed || this.spin540Queued);
    const wantsFrontFlip = Boolean(input.frontFlipPressed || this.frontFlipQueued);
    this.spin180Queued = false;
    this.spin360Queued = false;
    this.spin540Queued = false;
    this.frontFlipQueued = false;

    const triggerSpin = (radians: number, popVz: number, rate: number, label: string, pts: number) => {
      if (this.grounded || this.grinding) {
        popForTrick(popVz);
      } else if (this.spinRemaining > 0.05) {
        return;
      }
      this.spinAngle = 0;
      this.spinRemaining = radians;
      this.spinRate = rate;
      this.activeTrick = formatTrickLabel(label);
      this.trickClearTimer = 1.5;
      this.score += pts;
    };

    if (wantsSpin540) {
      triggerSpin(Math.PI * 3, 7.6 * this.popMult, 13.5, '540° Spin', 540);
    } else if (wantsSpin360) {
      triggerSpin(Math.PI * 2, 6.6 * this.popMult, 10.8, '360° Spin', 360);
    } else if (wantsSpin180) {
      triggerSpin(Math.PI, 5.8 * this.popMult, 8.8, '180° Spin', 180);
    }

    if (wantsFrontFlip) {
      if (this.grounded || this.grinding) {
        popForTrick(7.2 * this.popMult);
      }
      if (this.frontFlipRemaining <= 0.05) {
        this.frontFlipAngle = 0;
        this.frontFlipRemaining = Math.PI * 2;
        this.activeTrick = formatTrickLabel('Front Flip');
        this.trickClearTimer = 1.5;
        this.score += 400;
      }
    }

    // Advance airborne yaw spin (180° / 360° / 540°)
    if (!this.grounded && !this.grinding && this.spinRemaining > 0) {
      const spinStep = Math.min(this.spinRemaining, this.spinRate * dt);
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

    // Advance airborne forward somersault (Front Flip = -2π around local +X right axis)
    if (!this.grounded && !this.grinding && this.frontFlipRemaining > 0) {
      const flipStep = Math.min(this.frontFlipRemaining, 9.6 * dt);
      this.frontFlipAngle -= flipStep;
      this.frontFlipRemaining -= flipStep;
      if (this.frontFlipRemaining <= 0.001) {
        this.frontFlipAngle = 0;
        this.frontFlipRemaining = 0;
      }
    } else if (this.grounded || this.grinding) {
      this.frontFlipAngle = 0;
      this.frontFlipRemaining = 0;
    }

    // Smooth center-of-mass tuck lift during Front Flip so flips never dip into the ramp
    this.flipLift =
      this.frontFlipRemaining > 0
        ? Math.sin((1 - this.frontFlipRemaining / (Math.PI * 2)) * Math.PI) * 0.62
        : 0;

    const sample = this.terrain.sampleAt(this.pos.x, this.pos.y);

    // 1. Active Suspended Rail Grind progression (Halo, Skybridge, Center Spine)
    if (this.grinding && this.activeRail) {
      this.pedaling = false;
      this.verticalAir = false;
      if (!input.grindHeld && input.brake) {
        this.grinding = false;
        this.grindingRail = null;
        this.activeRail = null;
        this.railCooldown = 0.25;
        this.grounded = false;
        this.vel.z = 3.2;
      } else {
        const rail = this.activeRail;
        const pushAccel = (input.push ? 5.6 : input.brake ? -8.5 : 0.65) * (input.brake ? 1 : this.grindMult);
        this.railSpeed = Math.max(3.8, Math.min(13.5 * this.grindMult, this.railSpeed + pushAccel * dt));
        let remain = this.railSpeed * dt;
        let exitedEnd = false;

        while (remain > 0) {
          const a = rail.points[this.railSegIdx];
          const b = rail.points[this.railSegIdx + 1];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dz = b.z - a.z;
          const segLen = Math.hypot(dx, dy, dz) || 1;
          const dtSeg = remain / segLen;

          if (this.railDir === 1) {
            if (this.railT + dtSeg <= 1) {
              this.railT += dtSeg;
              remain = 0;
            } else {
              remain -= (1 - this.railT) * segLen;
              if (this.railSegIdx < rail.points.length - 2) {
                this.railSegIdx += 1;
                this.railT = 0;
              } else {
                this.railT = 1;
                exitedEnd = true;
                remain = 0;
              }
            }
          } else {
            if (this.railT - dtSeg >= 0) {
              this.railT -= dtSeg;
              remain = 0;
            } else {
              remain -= this.railT * segLen;
              if (this.railSegIdx > 0) {
                this.railSegIdx -= 1;
                this.railT = 1;
              } else {
                this.railT = 0;
                exitedEnd = true;
                remain = 0;
              }
            }
          }
        }

        const a = rail.points[this.railSegIdx];
        const b = rail.points[this.railSegIdx + 1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dz = b.z - a.z;
        const segLen = Math.hypot(dx, dy, dz) || 1;
        const tx = (dx / segLen) * this.railDir;
        const ty = (dy / segLen) * this.railDir;
        const tz = (dz / segLen) * this.railDir;

        this.pos.x = a.x + dx * this.railT;
        this.pos.y = a.y + dy * this.railT;
        this.pos.z = a.z + dz * this.railT + rail.radius + 0.02;
        this.vel.x = tx * this.railSpeed;
        this.vel.y = ty * this.railSpeed;
        this.vel.z = tz * this.railSpeed;
        this.heading = Math.atan2(ty, tx);

        this.grindDistanceM += this.railSpeed * dt;
        this.score += this.railSpeed * dt * 38 * this.grindMult;
        this.activeTrick = rail.trickName;
        this.trickClearTimer = 0.9;
        callbacks?.onGrindTick?.(this.railSpeed);
        this.updateSpeedRecord();

        if (exitedEnd) {
          this.grinding = false;
          this.grindingRail = null;
          this.activeRail = null;
          this.railCooldown = 0.35;
          this.grounded = false;
          this.vel.z = Math.max(this.vel.z, 4.8);
          this.activeTrick = 'Auto-Ollie Rail';
          this.trickClearTimer = 1.25;
          this.score += 160;
          callbacks?.onOllie?.();
        }
        return;
      }
    }

    // 2. Coping / Ledge Grind Mode while holding Grind near any rim lip
    if (this.grinding) {
      this.pedaling = false;
      this.verticalAir = false;
      if (!input.grindHeld || (!sample.nearLip && Math.abs(this.pos.y - COURSE_SPEC.bowlLengthM) > 1.1)) {
        this.grinding = false;
        this.grindingRail = null;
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

    // 3. Snap onto a Suspended Rail (generous when holding Grind, tight auto-catch when descending past rail above 7 ft wall)
    if (!this.grinding && this.railCooldown <= 0 && !this.grounded) {
      const snapRadius = input.grindHeld
        ? 1.35 + this.railSnapBonus
        : this.vel.z < 1.2 && !input.brake
          ? 0.68 + this.railSnapBonus * 0.6
          : 0;
      if (snapRadius > 0) {
        const railHit = findNearestSuspendedRail(this.pos.x, this.pos.y, this.pos.z, snapRadius);
        if (railHit) {
          this.activeRail = railHit.rail;
          this.railSegIdx = railHit.segmentIndex;
          this.railT = railHit.t;
          const dot =
            this.vel.x * railHit.tangent.x +
            this.vel.y * railHit.tangent.y +
            Math.cos(this.heading) * railHit.tangent.x * 0.5 +
            Math.sin(this.heading) * railHit.tangent.y * 0.5;
          this.railDir = dot >= 0 ? 1 : -1;
          this.railSpeed = Math.max(5.8, Math.hypot(this.vel.x, this.vel.y));
          this.grinding = true;
          this.grindingRail = railHit.rail.label;
          this.verticalAir = false;
          this.grounded = false;
          this.pedaling = false;
          this.pos.x = railHit.point.x;
          this.pos.y = railHit.point.y;
          this.pos.z = railHit.point.z + railHit.rail.radius + 0.02;
          this.activeTrick = railHit.rail.trickName;
          this.trickClearTimer = 1.2;
          this.score += 220;
          callbacks?.onGrindTick?.(this.railSpeed);
          return;
        }
      }
    }

    // 4. Snap onto Coping Grind when holding Grind near a coping lip or 10ft drop ledge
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
      this.grindingRail = 'Bowl Coping';
      this.activeRail = null;
      this.verticalAir = false;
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
      const targetAutoSpeed = 11.5 * this.speedMult;
      const autoPedaling = !input.brake && (input.push || speed < targetAutoSpeed);
      this.pedaling = !input.brake && !sample.onTransition && (speed < targetAutoSpeed + 0.6 || input.push);
      if (this.pedaling) {
        this.pedalPhase += dt * 7.5;
      }

      let pumpBoost = 0;
      if (input.push) {
        pumpBoost = (sample.onTransition ? 17.2 : 13.2) * this.speedMult;
      } else if (autoPedaling) {
        // Gentle automatic push up to targetAutoSpeed, plus steady light pump on transitions
        pumpBoost = sample.onTransition
          ? 9.5 * this.speedMult
          : Math.min(10.5 * this.speedMult, Math.max(2.6, (targetAutoSpeed - speed) * 4.0));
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

      // Check pass-through across the central 10ft drop-in ledge (N5) (park only)
      const isSnake = Boolean(this.terrain.isSnakeRun);
      const crossingDropSouth =
        !isSnake &&
        prevY >= COURSE_SPEC.bowlLengthM &&
        this.pos.y < COURSE_SPEC.bowlLengthM &&
        Math.abs(this.pos.x - COURSE_SPEC.halfWidthM) <= COURSE_SPEC.pipeTroughHalfWidthM + 0.35;

      // Check crossing from upper wall edge south over the step down into the lower bowl
      const droppingOffStep = !isSnake && this.pos.z - nextSample.z > 0.1 && vSpeed > 1.6;

      // PERFECT-ANGLE AUTO-OLLIE LAUNCH off every ramp, bowl, coping, and drop edge
      const lipSrc = !isSnake && (sample.nearLip ? sample : nextSample.nearLip ? nextSample : null);
      const leavingBowlEdge = !isSnake && sample.inBowl && !nextSample.inBowl && !crossingDropSouth;
      const leavingPipeEdge = !isSnake && sample.inHalfPipe && !nextSample.inHalfPipe && !crossingDropSouth;

      let launchedVert = false;
      if (this.vertCooldown <= 0 && !crossingDropSouth && (lipSrc || leavingBowlEdge || leavingPipeEdge)) {
        const isPipeLaunch = Boolean(sample.inHalfPipe || nextSample.inHalfPipe);
        let inX: number;
        let inY: number;
        if (!isPipeLaunch) {
          // Exact inward normal from bowl SDF for perfect 90° perpendicular angle even on rounded corners
          const sdf = evalBowlSDF(prevX, prevY);
          inX = -sdf.outX;
          inY = -sdf.outY;
        } else if (lipSrc) {
          inX = lipSrc.lipInward.x;
          inY = lipSrc.lipInward.y;
        } else {
          inX = prevX < COURSE_SPEC.halfWidthM ? 1 : -1;
          inY = 0;
        }
        const outX = -inX;
        const outY = -inY;
        const vOut = this.vel.x * outX + this.vel.y * outY;

        if ((vOut > 1.0 || this.vel.z > 0.45) && vSpeed > 1.6) {
          if (isPipeLaunch) {
            // Perfect half-pipe vert launch angle angled cleanly back over the transition
            const launchVz = Math.max(8.6, Math.min(16.0, 6.2 + vSpeed * 0.72)) * this.popMult;
            const pullBack = Math.max(vOut * 1.15, 2.2);
            this.vel.x = (this.vel.x - outX * pullBack) * 0.85;
            this.vel.y = (this.vel.y - outY * pullBack) * 0.85;
            this.vel.z = launchVz;
            this.heading = Math.atan2(inY || this.vel.y, inX || this.vel.x);
            this.pos.x = THREE.MathUtils.clamp(prevX + inX * 0.28, 0.28, COURSE_SPEC.widthM - 0.28);
            this.pos.y = THREE.MathUtils.clamp(prevY + inY * 0.28, 0.28, COURSE_SPEC.totalLengthM - 0.28);
            this.verticalAir = false;
            this.activeTrick = 'Auto-Ollie Vert';
          } else {
            // Perfect 90° perpendicular Auto-Ollie off bowl rim clearing the 7 ft brick backboard wall!
            const launchVz = Math.max(9.6, Math.min(15.6, 7.6 + vSpeed * 0.65)) * this.popMult;
            this.vel.x = inX * 0.12;
            this.vel.y = inY * 0.12;
            this.vel.z = launchVz;
            this.vertAirInward = { x: inX, y: inY };
            this.verticalAir = true;
            this.heading = Math.atan2(inY, inX);
            this.pos.x = THREE.MathUtils.clamp(prevX + inX * 0.12, -COURSE_SPEC.deckPadM + 0.45, COURSE_SPEC.widthM + COURSE_SPEC.deckPadM - 0.45);
            this.pos.y = THREE.MathUtils.clamp(prevY + inY * 0.12, -COURSE_SPEC.deckPadM + 0.45, COURSE_SPEC.bowlLengthM - 0.35);
            this.activeTrick = 'Auto-Ollie 90° Vert';
          }
          this.pos.z = Math.max(sample.z, nextSample.z) + 0.18;

          this.grounded = false;
          this.pedaling = false;
          this.airTime = 0;
          this.vertCooldown = 0.32;
          this.trickClearTimer = 1.45;
          this.score += isPipeLaunch ? 180 : 220;
          callbacks?.onOllie?.();
          launchedVert = true;
        }
      }

      if (!launchedVert) {
        if (crossingDropSouth && vSpeed > 1.6) {
          // Perfect 45° forward transfer Auto-Ollie down the 16 ft drop ledge into the bowl
          const fwdSpeed = Math.max(5.8, Math.min(13.5, vSpeed * 0.9));
          this.vel.x *= 0.25;
          this.vel.y = -fwdSpeed;
          this.vel.z = Math.max(5.4, 4.2 + fwdSpeed * 0.32);
          this.heading = -Math.PI * 0.5;
          this.grounded = false;
          this.pedaling = false;
          this.airTime = 0;
          this.vertCooldown = 0.32;
          this.activeTrick = 'Auto-Ollie Ledge';
          this.trickClearTimer = 1.3;
          this.score += 190;
          callbacks?.onOllie?.();
        } else if (droppingOffStep) {
          // Clean Auto-Ollie arc off any step/deck discontinuity
          const hSpeed = Math.hypot(this.vel.x, this.vel.y);
          this.vel.z = Math.max(4.5, 3.4 + hSpeed * 0.28);
          this.grounded = false;
          this.pedaling = false;
          this.airTime = 0;
          this.vertCooldown = 0.25;
          this.activeTrick = 'Auto-Ollie Edge';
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
      this.vel.z -= GRAVITY * dt;

      const speed = Math.hypot(this.vel.x, this.vel.y, this.vel.z);
      if (speed > 0.1) {
        const drag = ((0.5 * 1.225 * 0.34 * speed * speed) / 75.0) * dt;
        const scale = Math.max(0, (speed - drag) / speed);
        this.vel.x *= scale;
        this.vel.y *= scale;
        this.vel.z *= scale;
      }

      // Open vertical air at 90° perpendicular once outside the bowl rim in midair (park only)
      if (!this.terrain.isSnakeRun && this.pos.y < COURSE_SPEC.bowlLengthM - 0.35) {
        const sdf = evalBowlSDF(this.pos.x, this.pos.y);
        if (sdf.dFromLip <= 0.14) {
          if (!this.verticalAir) {
            this.verticalAir = true;
            this.vertAirInward = { x: -sdf.outX, y: -sdf.outY };
            this.activeTrick = '90° Vert Air';
            this.trickClearTimer = 1.35;
          }
          // Stop outward horizontal drift so flight rises/drops strictly 90° perpendicular to the rim
          const vOut = this.vel.x * sdf.outX + this.vel.y * sdf.outY;
          if (vOut > 0) {
            this.vel.x -= vOut * sdf.outX;
            this.vel.y -= vOut * sdf.outY;
          }
          const damp = Math.exp(-9.0 * dt);
          this.vel.x *= damp;
          this.vel.y *= damp;
        }

        // Smooth inward re-entry into the bowl transition when descending below the 7 ft brick wall cap
        if (this.verticalAir && this.vel.z < 0 && this.pos.z < COURSE_SPEC.brickWallTopZ + 0.4 && sdf.dFromLip < 0.55) {
          const inX = this.vertAirInward.x || -sdf.outX;
          const inY = this.vertAirInward.y || -sdf.outY;
          this.pos.x += inX * dt * 2.2;
          this.pos.y += inY * dt * 2.2;
        }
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
        this.verticalAir = false;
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
    if (this.terrain.isSnakeRun) {
      const minY = SNAKE_SPEC.startBowlCenterY - SNAKE_SPEC.startBowlRadius + 0.8;
      const maxY = SNAKE_SPEC.finishBowlCenterY + SNAKE_SPEC.finishBowlRadius - 0.8;
      if (this.pos.y < minY) {
        this.pos.y = minY;
        this.vel.y = Math.abs(this.vel.y) * 0.45;
      } else if (this.pos.y > maxY) {
        this.pos.y = maxY;
        this.vel.y = -Math.abs(this.vel.y) * 0.45;
      }

      // Inside end bowls allow full bowl radius; inside chute hug banked walls cleanly
      const dStart = Math.hypot(this.pos.x - SNAKE_SPEC.centerBaseX, this.pos.y - SNAKE_SPEC.startBowlCenterY);
      const dFinish = Math.hypot(this.pos.x - SNAKE_SPEC.centerBaseX, this.pos.y - SNAKE_SPEC.finishBowlCenterY);
      if (this.pos.y <= SNAKE_SPEC.startBowlCenterY + 5.0 && dStart <= SNAKE_SPEC.startBowlRadius + 1.2) {
        const maxR = SNAKE_SPEC.startBowlRadius - 0.7;
        if (dStart > maxR) {
          const nx = (this.pos.x - SNAKE_SPEC.centerBaseX) / dStart;
          const ny = (this.pos.y - SNAKE_SPEC.startBowlCenterY) / dStart;
          this.pos.x = SNAKE_SPEC.centerBaseX + nx * maxR;
          this.pos.y = SNAKE_SPEC.startBowlCenterY + ny * maxR;
          const vOut = this.vel.x * nx + this.vel.y * ny;
          if (vOut > 0) {
            this.vel.x -= vOut * nx * 1.3;
            this.vel.y -= vOut * ny * 1.3;
          }
        }
        return;
      }
      if (this.pos.y >= SNAKE_SPEC.finishBowlCenterY - 5.0 && dFinish <= SNAKE_SPEC.finishBowlRadius + 1.2) {
        const maxR = SNAKE_SPEC.finishBowlRadius - 0.7;
        if (dFinish > maxR) {
          const nx = (this.pos.x - SNAKE_SPEC.centerBaseX) / dFinish;
          const ny = (this.pos.y - SNAKE_SPEC.finishBowlCenterY) / dFinish;
          this.pos.x = SNAKE_SPEC.centerBaseX + nx * maxR;
          this.pos.y = SNAKE_SPEC.finishBowlCenterY + ny * maxR;
          const vOut = this.vel.x * nx + this.vel.y * ny;
          if (vOut > 0) {
            this.vel.x -= vOut * nx * 1.3;
            this.vel.y -= vOut * ny * 1.3;
          }
        }
        return;
      }

      // Chute side walls
      const cx = getSnakeCenterX(this.pos.y);
      const maxOffset = SNAKE_SPEC.chuteHalfWidth + 0.3;
      const dx = this.pos.x - cx;
      if (dx < -maxOffset) {
        this.pos.x = cx - maxOffset;
        this.vel.x = Math.abs(this.vel.x) * 0.45 + 0.8;
      } else if (dx > maxOffset) {
        this.pos.x = cx + maxOffset;
        this.vel.x = -Math.abs(this.vel.x) * 0.45 - 0.8;
      }
      return;
    }

    const pad = COURSE_SPEC.deckPadM - 0.15;
    const inBowlSection = this.pos.y < COURSE_SPEC.bowlLengthM;
    // Below the 7 ft brick backboard cap, the enclosed brick wall inner face acts as a solid rebound barrier
    const brickClearance =
      inBowlSection && this.pos.z < COURSE_SPEC.brickWallTopZ
        ? COURSE_SPEC.brickWallThicknessM + 0.18
        : 0;
    const minX = -pad + brickClearance;
    const maxX = COURSE_SPEC.widthM + pad - brickClearance;
    const minY = -pad + brickClearance;
    const maxY = COURSE_SPEC.totalLengthM + pad;

    if (this.pos.x < minX) {
      this.pos.x = minX;
      this.vel.x = Math.abs(this.vel.x) * (brickClearance > 0 ? 0.42 : 0.55);
    } else if (this.pos.x > maxX) {
      this.pos.x = maxX;
      this.vel.x = -Math.abs(this.vel.x) * (brickClearance > 0 ? 0.42 : 0.55);
    }
    if (this.pos.y < minY) {
      this.pos.y = minY;
      this.vel.y = Math.abs(this.vel.y) * (brickClearance > 0 ? 0.42 : 0.55);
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
      grindingRail: this.grindingRail,
      verticalAir: this.verticalAir,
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
