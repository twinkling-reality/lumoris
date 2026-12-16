import * as THREE from 'three';
import type { RgbTuple } from '../../types';

/**
 * Second-order damped harmonic spring for organic motion inertia.
 */
export class SpringScalar {
  public value: number;
  public velocity = 0;
  public target: number;
  public stiffness: number;
  public damping: number;

  constructor(initial: number, stiffness = 36, damping = 10.8) {
    this.value = initial;
    this.target = initial;
    this.stiffness = stiffness;
    this.damping = damping;
  }

  public step(dt: number): number {
    const force = (this.target - this.value) * this.stiffness;
    this.velocity += (force - this.velocity * this.damping) * dt;
    this.value += this.velocity * dt;
    return this.value;
  }

  public snap(v: number): void {
    this.value = v;
    this.target = v;
    this.velocity = 0;
  }
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Frame-rate independent exponential smoothing. */
export function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

export function dampColor(
  current: THREE.Color,
  targetRgb: RgbTuple,
  lambda: number,
  dt: number
): void {
  const f = 1 - Math.exp(-lambda * dt);
  current.r += (targetRgb[0] - current.r) * f;
  current.g += (targetRgb[1] - current.g) * f;
  current.b += (targetRgb[2] - current.b) * f;
}

/** Deterministic PRNG for reproducible particle cloud seeding. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
