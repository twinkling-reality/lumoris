import * as THREE from 'three';
import type { Activity } from '../../types';
import type { PointerTracker } from '../input/PointerTracker';
import { SpringScalar, clamp, damp } from '../math/springs';

/**
 * Owns 3D spatial roaming, click-to-walk navigation, distance-synced gait phase,
 * activity/mood-specific movement personalities (Thinking pacing, Working planted crafting,
 * Tense sidestep, Resting return), and live foot-to-screen ground shadow UV projection.
 */
export class LocomotionController {
  public readonly bodyOffset = new THREE.Vector3(0, 0, 0);
  public readonly groundUv = new THREE.Vector2(0.5, 0.16);
  public walkPhase = 0;
  public walkSpeed = 0;

  private readonly posX = new SpringScalar(0, 11.5, 5.8);
  private readonly posZ = new SpringScalar(0, 11.5, 5.8);
  private readonly groundProjected = new THREE.Vector3(0, -0.62, 0);

  private wanderTargetX = 0;
  private wanderTargetZ = 0;
  private nextWanderAt = 3.8;
  private clickMoveUntil = -10;

  public get x(): number {
    return this.posX.value;
  }

  public get z(): number {
    return this.posZ.value;
  }

  public get velX(): number {
    return this.posX.velocity;
  }

  public get velZ(): number {
    return this.posZ.velocity;
  }

  public isClickNavigating(elapsedTime: number): boolean {
    return elapsedTime < this.clickMoveUntil;
  }

  public commandWalkTo(
    worldX: number,
    worldZ: number,
    maxRoamX: number,
    elapsedTime: number,
    duration = 3.6
  ): void {
    this.wanderTargetX = clamp(worldX, -maxRoamX, maxRoamX);
    this.wanderTargetZ = clamp(worldZ, -0.30, 0.32);
    this.clickMoveUntil = elapsedTime + duration;
  }

  public commandSidestepAway(
    pointerWorldX: number,
    maxRoamX: number,
    elapsedTime: number
  ): void {
    const dodgeDir = this.posX.value >= pointerWorldX ? 1 : -1;
    this.wanderTargetX = clamp(this.posX.value + dodgeDir * 0.56, -maxRoamX, maxRoamX);
    this.clickMoveUntil = elapsedTime + 1.2;
  }

  public step(
    dt: number,
    elapsedTime: number,
    activity: Activity,
    tenseFactor: number,
    isIdle: boolean,
    isHeldOrPetted: boolean,
    maxRoamX: number,
    pointer: PointerTracker,
    camera: THREE.PerspectiveCamera
  ): void {
    const isTense = tenseFactor > 0.45;

    if (activity === 'resting') {
      this.posX.target = 0.0;
      this.posZ.target = 0.0;
    } else if (activity === 'working') {
      if (elapsedTime < this.clickMoveUntil) {
        this.posX.target = clamp(this.wanderTargetX, -maxRoamX, maxRoamX);
        this.posZ.target = this.wanderTargetZ;
      } else {
        // Planted centered workbench stance with very subtle craft sway
        this.posX.target = Math.sin(elapsedTime * 0.38) * Math.min(0.10, maxRoamX * 0.22);
        this.posZ.target = 0.10;
      }
    } else if (activity === 'thinking') {
      if (elapsedTime < this.clickMoveUntil) {
        this.posX.target = clamp(this.wanderTargetX, -maxRoamX, maxRoamX);
        this.posZ.target = this.wanderTargetZ;
      } else {
        this.posX.target = Math.sin(elapsedTime * 0.42) * Math.min(0.36, maxRoamX * 0.72);
        this.posZ.target = Math.sin(elapsedTime * 0.84) * 0.08;
      }
    } else if (isHeldOrPetted) {
      this.posX.target = clamp(this.posX.value, -maxRoamX, maxRoamX);
      this.posZ.target = this.posZ.value;
    } else if (elapsedTime < this.clickMoveUntil) {
      this.posX.target = clamp(this.wanderTargetX, -maxRoamX, maxRoamX);
      this.posZ.target = this.wanderTargetZ;
    } else if (isTense && pointer.inside) {
      const dxC = this.posX.value - pointer.world.x;
      if (Math.abs(dxC) < 0.55) {
        const dodgeDir = dxC >= 0 ? 1 : -1;
        this.posX.target = clamp(this.posX.value + dodgeDir * 0.48, -maxRoamX, maxRoamX);
        this.posZ.target = -0.15;
      }
    } else if (activity === 'speaking') {
      // Warm engaged speaking presence near front-center, gently shifting toward user cursor
      const desiredX =
        pointer.inside && !isIdle
          ? clamp(pointer.world.x * 0.24, -Math.min(0.34, maxRoamX), Math.min(0.34, maxRoamX))
          : Math.sin(elapsedTime * 0.35) * Math.min(0.12, maxRoamX * 0.25);
      this.posX.target = desiredX;
      this.posZ.target = 0.14;
    } else if (!isIdle && pointer.inside) {
      const followGain = activity === 'listening' ? 0.34 : 0.36;
      const listenMargin = activity === 'listening' ? Math.max(0.06, maxRoamX - 0.14) : maxRoamX;
      const desiredX = clamp(pointer.world.x * followGain, -listenMargin, listenMargin);
      const desiredZ = activity === 'listening' ? 0.18 : clamp(pointer.world.y * 0.12, -0.18, 0.22);
      if (Math.abs(pointer.world.x - this.posX.value) > 0.52) {
        this.posX.target = desiredX;
        this.posZ.target = desiredZ;
      }
    } else {
      if (elapsedTime >= this.nextWanderAt) {
        this.wanderTargetX = (Math.random() - 0.5) * 1.48 * Math.min(1.0, maxRoamX / 0.85);
        this.wanderTargetZ = (Math.random() - 0.5) * 0.34;
        this.nextWanderAt = elapsedTime + 4.4 + Math.random() * 3.8;
      }
      this.posX.target = clamp(this.wanderTargetX, -maxRoamX, maxRoamX);
      this.posZ.target = this.wanderTargetZ;
    }

    const bx = this.posX.step(dt);
    const bz = this.posZ.step(dt);
    this.bodyOffset.set(bx, 0, bz);

    const moveSpeedRaw = Math.hypot(this.posX.velocity, this.posZ.velocity);
    this.walkSpeed = damp(this.walkSpeed, clamp(moveSpeedRaw * 1.15, 0, 1.0), 9.0, dt);
    if (this.walkSpeed > 0.02) {
      this.walkPhase += dt * (3.2 + moveSpeedRaw * 7.2);
    }

    this.groundProjected.set(bx, -0.62, bz).project(camera);
    this.groundUv.set(
      clamp(this.groundProjected.x * 0.5 + 0.5, 0.05, 0.95),
      clamp(this.groundProjected.y * 0.5 + 0.5, 0.05, 0.95)
    );
  }
}
