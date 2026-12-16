import * as THREE from 'three';
import { clamp, damp } from '../math/springs';

/**
 * Tracks live screen-to-world pointer projection, pointer velocity, idle duration,
 * and surface touch/release ripple wave lifecycles cleanly decoupled from character AI.
 */
export class PointerTracker {
  public readonly ndc = new THREE.Vector2(0, 0);
  public readonly world = new THREE.Vector3(0, 0.4, 0.18);
  public readonly velocity = new THREE.Vector3(0, 0, 0);
  public active = 0;
  public inside = false;
  public lastMoveTime = -10;
  public speed = 0;

  public readonly touchPoint = new THREE.Vector3(0, 0.3, 0.15);
  public touchRipple = 0;
  public touchStrength = 0;
  public touchBurst = 0;

  public releaseWave = 0;
  public releaseStrength = 0;
  public releaseBurst = 0;

  private readonly prevWorld = new THREE.Vector3(0, 0.4, 0.18);
  private readonly raycaster = new THREE.Raycaster();
  private readonly interactionPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.18);
  private readonly rayHit = new THREE.Vector3();

  /** Updates pointer NDC from DOM client coordinates; returns true if returning after an idle gap. */
  public updateFromClient(
    clientX: number,
    clientY: number,
    rect: DOMRect,
    elapsedTime: number
  ): boolean {
    if (rect.width <= 0 || rect.height <= 0) return false;

    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((clientY - rect.top) / rect.height) * 2 - 1);
    const returningFromIdle = !this.inside || elapsedTime - this.lastMoveTime > 3.6;

    this.ndc.set(clamp(nx, -1.2, 1.2), clamp(ny, -1.2, 1.2));
    this.inside = true;
    this.lastMoveTime = elapsedTime;
    return returningFromIdle;
  }

  public clear(): void {
    this.inside = false;
  }

  public triggerTouchRipple(): void {
    this.touchPoint.copy(this.world);
    this.touchRipple = 0;
    this.touchStrength = 1.0;
    this.touchBurst = 1.0;
  }

  public triggerReleaseWave(burstStrength = 1.0): void {
    this.releaseWave = 0;
    this.releaseStrength = 1.0;
    this.releaseBurst = burstStrength;
  }

  public step(dt: number, camera: THREE.PerspectiveCamera): void {
    this.active = damp(this.active, this.inside ? 1.0 : 0.0, 8.0, dt);

    if (this.inside) {
      this.raycaster.setFromCamera(this.ndc, camera);
      if (this.raycaster.ray.intersectPlane(this.interactionPlane, this.rayHit)) {
        this.prevWorld.copy(this.world);
        this.world.lerp(this.rayHit, 1 - Math.exp(-30 * dt));
        const safeDt = Math.max(dt, 0.004);
        this.velocity.subVectors(this.world, this.prevWorld).divideScalar(safeDt);
        if (this.velocity.length() > 7.5) {
          this.velocity.setLength(7.5);
        }
      }
    } else {
      this.velocity.multiplyScalar(Math.exp(-8 * dt));
    }

    this.speed = this.velocity.length();

    if (this.touchStrength > 0.001) {
      this.touchRipple += dt * 1.35;
      this.touchStrength = Math.max(0, this.touchStrength - dt * 0.95);
    }
    if (this.touchBurst > 0.001) {
      this.touchBurst = Math.max(0, this.touchBurst - dt * 5.2);
    }
    if (this.releaseStrength > 0.001) {
      this.releaseWave += dt * 1.18;
      this.releaseStrength = Math.max(0, this.releaseStrength - dt * 0.85);
    }
    if (this.releaseBurst > 0.001) {
      this.releaseBurst = Math.max(0, this.releaseBurst - dt * 4.4);
    }
  }
}
