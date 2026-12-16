import * as THREE from 'three';
import { CAMERA_FOV_DEG, FRAMING_PRESETS } from '../../config/framing';
import type { CameraFraming } from '../../types';
import { SpringScalar, clamp, damp } from '../math/springs';

/**
 * Manages the perspective camera, spring-smoothed framing presets (Full / Close / Wide),
 * portrait pullback, wheel zoom, horizontal roam-panning, and viewport-safe roam clamping.
 */
export class CameraRig {
  public readonly camera: THREE.PerspectiveCamera;
  public framing: CameraFraming;
  public groundPoolAlpha: number;

  private readonly camX = new SpringScalar(0, 14, 7.6);
  private readonly camY: SpringScalar;
  private readonly camZ: SpringScalar;
  private readonly lookY: SpringScalar;
  private readonly target = new THREE.Vector3();

  private targetGroundPool: number;
  private zoomBias = 0;
  private width = 1;
  private height = 1;

  constructor(initialFraming: CameraFraming, width: number, height: number) {
    this.framing = initialFraming;
    this.width = Math.max(width, 1);
    this.height = Math.max(height, 1);

    const preset = FRAMING_PRESETS[initialFraming];
    this.camY = new SpringScalar(preset.camY, 24, 9.6);
    this.camZ = new SpringScalar(preset.camZ, 24, 9.6);
    this.lookY = new SpringScalar(preset.lookY, 24, 9.6);
    this.groundPoolAlpha = preset.groundPool;
    this.targetGroundPool = preset.groundPool;

    this.camera = new THREE.PerspectiveCamera(
      CAMERA_FOV_DEG,
      this.width / this.height,
      0.1,
      24
    );
    this.applyPose();
  }

  public setFraming(framing: CameraFraming): void {
    this.framing = framing;
    this.zoomBias = 0;
    const preset = FRAMING_PRESETS[framing];
    this.camY.target = preset.camY;
    this.camZ.target = preset.camZ;
    this.lookY.target = preset.lookY;
    this.targetGroundPool = preset.groundPool;
  }

  public adjustWheelZoom(deltaY: number): void {
    this.zoomBias = clamp(this.zoomBias + deltaY * 0.0025, -1.8, 1.8);
  }

  public resize(width: number, height: number): void {
    this.width = Math.max(width, 1);
    this.height = Math.max(height, 1);
    this.applyPose();
  }

  /** Computes safe horizontal roaming radius so the chibi never clips off narrow viewports. */
  public getMaxRoamX(): number {
    const aspect = this.width / Math.max(this.height, 1);
    const halfH = Math.tan((CAMERA_FOV_DEG * 0.5 * Math.PI) / 180) * this.camera.position.z;
    const halfW = halfH * aspect;
    return clamp(halfW - 0.68, 0.08, 1.04);
  }

  public step(dt: number, bodyX: number): void {
    this.camX.target = this.framing === 'close' ? bodyX * 0.88 : bodyX * 0.12;
    this.camX.step(dt);
    this.camY.step(dt);
    this.camZ.step(dt);
    this.lookY.step(dt);
    this.groundPoolAlpha = damp(this.groundPoolAlpha, this.targetGroundPool, 5.0, dt);
    this.applyPose();
  }

  private applyPose(): void {
    const aspect = this.width / Math.max(this.height, 1);
    this.camera.aspect = aspect;
    const portraitPullback =
      aspect < 0.85 ? (0.85 / Math.max(aspect, 0.50)) * 0.94 : 1.0;

    const zVal = clamp(this.camZ.value + this.zoomBias, 1.55, 5.8) * portraitPullback;
    const cx = this.camX.value;
    this.camera.position.set(cx, this.camY.value, zVal);
    this.target.set(cx, this.lookY.value, 0);
    this.camera.lookAt(this.target);
    this.camera.updateProjectionMatrix();
  }
}
