import * as THREE from 'three';
import type { LabTuning } from '../../types';
import type { StateInterpolator } from '../behavior/StateInterpolator';
import type { PointerTracker } from '../input/PointerTracker';
import { mulberry32 } from '../math/springs';
import { FULLSCREEN_QUAD_VERTEX } from '../shaders/frostPost.glsl';
import {
  GPGPU_OFFSET_FRAGMENT,
  GPGPU_VELOCITY_FRAGMENT,
  PARTICLE_RENDER_FRAGMENT,
  PARTICLE_RENDER_VERTEX,
} from '../shaders/particles.glsl';

export interface ParticleStepParams {
  dt: number;
  elapsedTime: number;
  holdVal: number;
  listenSide: number;
  listenPulse: number;
  listenPhase: number;
  speakLevel: number;
  speakPhase: number;
  workPhase: number;
  ahaPulse: number;
  shimmerAmp: number;
  spikeAmp: number;
}

/**
 * Self-contained GPGPU Ping-Pong Particle System (112x112 = 12,544 pinpoint particles):
 *  - Role 0 (62%): ambient mist embers, cursor vortex wake, Listening rim shimmer, Working craft sparks
 *  - Role 1 (38%): Idle orbital ribbon, Thinking crown halo, Listening inward arcs,
 *                  Speaking outward bilateral waves, Working figure-8 craft loop, Resting dream wisps
 */
export class ParticleField {
  public readonly texSize: number;
  public readonly count: number;

  private readonly simScene = new THREE.Scene();
  private readonly simQuad: THREE.Mesh;
  private readonly velMat: THREE.ShaderMaterial;
  private readonly offMat: THREE.ShaderMaterial;
  private readonly velRTs: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private readonly offRTs: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private readonly seedTextures: THREE.DataTexture[] = [];
  private pingPong = 0;

  private readonly renderScene = new THREE.Scene();
  private readonly renderGeo: THREE.BufferGeometry;
  private readonly renderMat: THREE.ShaderMaterial;

  constructor(
    renderer: THREE.WebGLRenderer,
    quadGeo: THREE.PlaneGeometry,
    simRTType: THREE.TextureDataType,
    pixelRatio: number,
    stateInterp: StateInterpolator,
    pointer: PointerTracker,
    bodyOffset: THREE.Vector3,
    initialTuning: LabTuning,
    texSize = 112
  ) {
    this.texSize = texSize;
    this.count = texSize * texSize;

    const { anchorData, metaData } = this.createSeeds(texSize);
    const makeSeedTex = (arr: Float32Array): THREE.DataTexture => {
      const tex = new THREE.DataTexture(arr, texSize, texSize, THREE.RGBAFormat, THREE.FloatType);
      tex.minFilter = THREE.NearestFilter;
      tex.magFilter = THREE.NearestFilter;
      tex.generateMipmaps = false;
      tex.needsUpdate = true;
      this.seedTextures.push(tex);
      return tex;
    };

    const tAnchor = makeSeedTex(anchorData);
    const tMeta = makeSeedTex(metaData);

    const simOpts: THREE.RenderTargetOptions = {
      type: simRTType,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: false,
      stencilBuffer: false,
    };
    this.velRTs = [
      new THREE.WebGLRenderTarget(texSize, texSize, simOpts),
      new THREE.WebGLRenderTarget(texSize, texSize, simOpts),
    ];
    this.offRTs = [
      new THREE.WebGLRenderTarget(texSize, texSize, simOpts),
      new THREE.WebGLRenderTarget(texSize, texSize, simOpts),
    ];

    renderer.setClearColor(0x000000, 0);
    for (const rt of [...this.velRTs, ...this.offRTs]) {
      renderer.setRenderTarget(rt);
      renderer.clear(true, false, false);
    }
    renderer.setRenderTarget(null);

    this.velMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_QUAD_VERTEX,
      fragmentShader: GPGPU_VELOCITY_FRAGMENT,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tVelocity: { value: this.velRTs[0].texture },
        tOffset: { value: this.offRTs[0].texture },
        tAnchor: { value: tAnchor },
        tMeta: { value: tMeta },
        uDt: { value: 0.016 },
        uTime: { value: 0 },
        uThink: { value: 0 },
        uListen: { value: 0 },
        uListenSide: { value: 1 },
        uListenPulse: { value: 0 },
        uListenPhase: { value: 0 },
        uSpeak: { value: 0 },
        uSpeakLevel: { value: 0 },
        uSpeakPhase: { value: 0 },
        uWork: { value: 0 },
        uWorkPhase: { value: 0 },
        uRest: { value: 0 },
        uAhaPulse: { value: 0 },
        uBodyOffset: { value: bodyOffset },
        uHold: { value: 0 },
        uReleaseBurst: { value: 0 },
        uParticleDrift: { value: initialTuning.particleDrift },
        uParticleEnergy: { value: 0.72 },
        uParticleScatter: { value: 0 },
        uPointerWorld: { value: pointer.world },
        uPointerVel: { value: pointer.velocity },
        uPointerActive: { value: 0 },
        uTouchPoint: { value: pointer.touchPoint },
        uTouchBurst: { value: 0 },
      },
    });

    this.offMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_QUAD_VERTEX,
      fragmentShader: GPGPU_OFFSET_FRAGMENT,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tOffset: { value: this.offRTs[0].texture },
        tVelocity: { value: this.velRTs[1].texture },
        uDt: { value: 0.016 },
      },
    });

    this.simQuad = new THREE.Mesh(quadGeo, this.velMat);
    this.simScene.add(this.simQuad);

    this.renderGeo = new THREE.BufferGeometry();
    const dummyPos = new Float32Array(this.count * 3);
    const pUvs = new Float32Array(this.count * 2);
    for (let y = 0; y < texSize; y++) {
      for (let x = 0; x < texSize; x++) {
        const i = y * texSize + x;
        pUvs[i * 2] = (x + 0.5) / texSize;
        pUvs[i * 2 + 1] = (y + 0.5) / texSize;
      }
    }
    this.renderGeo.setAttribute('position', new THREE.BufferAttribute(dummyPos, 3));
    this.renderGeo.setAttribute('aParticleUv', new THREE.BufferAttribute(pUvs, 2));

    this.renderMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: PARTICLE_RENDER_VERTEX,
      fragmentShader: PARTICLE_RENDER_FRAGMENT,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: {
        tOffset: { value: this.offRTs[0].texture },
        tAnchor: { value: tAnchor },
        tMeta: { value: tMeta },
        uTime: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uThink: { value: 0 },
        uListen: { value: 0 },
        uListenSide: { value: 1 },
        uListenPulse: { value: 0 },
        uListenPhase: { value: 0 },
        uSpeak: { value: 0 },
        uSpeakLevel: { value: 0 },
        uSpeakPhase: { value: 0 },
        uWork: { value: 0 },
        uWorkPhase: { value: 0 },
        uRest: { value: 0 },
        uAhaPulse: { value: 0 },
        uBodyOffset: { value: bodyOffset },
        uHold: { value: 0 },
        uPresenceAlpha: { value: 1.0 },
        uParticleDrift: { value: initialTuning.particleDrift },
        uShimmerAmp: { value: 0.10 },
        uSpikeAmp: { value: 0 },
        uRimAqua: { value: stateInterp.rimAqua },
        uCoreGold: { value: stateInterp.coreGold },
        uAccentCoral: { value: stateInterp.accentCoral },
        uShadowPeriwinkle: { value: stateInterp.shadowPeriwinkle },
        uBackdropDarkness: { value: 0.0 },
        uSaturation: { value: initialTuning.colorSaturation },
      },
    });

    const points = new THREE.Points(this.renderGeo, this.renderMat);
    points.frustumCulled = false;
    this.renderScene.add(points);
  }

  public setPixelRatio(pixelRatio: number): void {
    this.renderMat.uniforms.uPixelRatio.value = pixelRatio;
  }

  public syncUniforms(
    params: ParticleStepParams,
    interp: StateInterpolator,
    pointer: PointerTracker,
    tuning: LabTuning
  ): void {
    const vu = this.velMat.uniforms;
    vu.uDt.value = params.dt;
    vu.uTime.value = params.elapsedTime;
    vu.uThink.value = interp.thinkAmount;
    vu.uListen.value = interp.listenAmount;
    vu.uListenSide.value = params.listenSide;
    vu.uListenPulse.value = params.listenPulse;
    vu.uListenPhase.value = params.listenPhase;
    vu.uSpeak.value = interp.speakAmount;
    vu.uSpeakLevel.value = params.speakLevel;
    vu.uSpeakPhase.value = params.speakPhase;
    vu.uWork.value = interp.workAmount;
    vu.uWorkPhase.value = params.workPhase;
    vu.uRest.value = interp.restAmount;
    vu.uAhaPulse.value = params.ahaPulse;
    vu.uHold.value = params.holdVal;
    vu.uReleaseBurst.value = pointer.releaseBurst;
    vu.uParticleDrift.value = tuning.particleDrift;
    vu.uParticleEnergy.value = interp.particleEnergy;
    vu.uParticleScatter.value = interp.particleScatter;
    vu.uPointerActive.value = pointer.active;
    vu.uTouchBurst.value = pointer.touchBurst;

    this.offMat.uniforms.uDt.value = params.dt;

    const ru = this.renderMat.uniforms;
    ru.uTime.value = params.elapsedTime;
    ru.uThink.value = interp.thinkAmount;
    ru.uListen.value = interp.listenAmount;
    ru.uListenSide.value = params.listenSide;
    ru.uListenPulse.value = params.listenPulse;
    ru.uListenPhase.value = params.listenPhase;
    ru.uSpeak.value = interp.speakAmount;
    ru.uSpeakLevel.value = params.speakLevel;
    ru.uSpeakPhase.value = params.speakPhase;
    ru.uWork.value = interp.workAmount;
    ru.uWorkPhase.value = params.workPhase;
    ru.uRest.value = interp.restAmount;
    ru.uAhaPulse.value = params.ahaPulse;
    ru.uHold.value = params.holdVal;
    ru.uPresenceAlpha.value = interp.presenceAlpha;
    ru.uParticleDrift.value = tuning.particleDrift;
    ru.uShimmerAmp.value = params.shimmerAmp;
    ru.uSpikeAmp.value = params.spikeAmp;
    ru.uBackdropDarkness.value = interp.backdropDarkness;
    ru.uSaturation.value = tuning.colorSaturation;
  }

  public stepAndRender(
    renderer: THREE.WebGLRenderer,
    orthoCam: THREE.OrthographicCamera,
    camera: THREE.PerspectiveCamera
  ): void {
    const readIdx = this.pingPong;
    const writeIdx = 1 - this.pingPong;

    this.velMat.uniforms.tVelocity.value = this.velRTs[readIdx].texture;
    this.velMat.uniforms.tOffset.value = this.offRTs[readIdx].texture;
    this.simQuad.material = this.velMat;
    renderer.setRenderTarget(this.velRTs[writeIdx]);
    renderer.render(this.simScene, orthoCam);

    this.offMat.uniforms.tOffset.value = this.offRTs[readIdx].texture;
    this.offMat.uniforms.tVelocity.value = this.velRTs[writeIdx].texture;
    this.simQuad.material = this.offMat;
    renderer.setRenderTarget(this.offRTs[writeIdx]);
    renderer.render(this.simScene, orthoCam);

    this.pingPong = writeIdx;
    this.renderMat.uniforms.tOffset.value = this.offRTs[writeIdx].texture;

    renderer.setRenderTarget(null);
    renderer.render(this.renderScene, camera);
  }

  private createSeeds(texSize: number): {
    anchorData: Float32Array;
    metaData: Float32Array;
  } {
    const count = texSize * texSize;
    const rand = mulberry32(20261217);
    const anchorData = new Float32Array(count * 4);
    const metaData = new Float32Array(count * 4);
    const mistCount = Math.floor(count * 0.62);

    for (let i = 0; i < count; i++) {
      const p4 = i * 4;
      const isOrbit = i >= mistCount;

      if (!isOrbit) {
        const band = rand();
        const theta = rand() * Math.PI * 2.0;
        let x = 0, y = 0, z = 0;

        if (band < 0.50) {
          const phi = Math.acos(1 - 2 * rand());
          const r = 0.44 + Math.pow(rand(), 1.7) * 0.36;
          x = Math.sin(phi) * Math.cos(theta) * r * 1.04;
          y = 0.44 + Math.cos(phi) * r * 0.92;
          z = Math.sin(phi) * Math.sin(theta) * r * 0.94;
        } else {
          y = -0.64 + rand() * 0.80;
          const rSpread = (0.42 + 0.30 * rand()) * (0.72 + 0.46 * Math.pow(rand(), 1.2));
          x = Math.cos(theta) * rSpread;
          z = Math.sin(theta) * rSpread * 0.65;
        }

        anchorData[p4] = x;
        anchorData[p4 + 1] = y;
        anchorData[p4 + 2] = z;
        anchorData[p4 + 3] = 0.0;

        metaData[p4] = rand();
        metaData[p4 + 1] = 0.65 + rand() * 0.72;
        metaData[p4 + 2] = theta;
        metaData[p4 + 3] = 0.0;
      } else {
        const orbIdx = i - mistCount;
        const ringId = orbIdx % 3;
        const angle = rand() * Math.PI * 2.0;

        const gA = (rand() + rand() + rand() - 1.5) * 0.62;
        const gB = (rand() + rand() + rand() - 1.5) * 0.62;
        const arcR = 0.84 + ringId * 0.14 + gA * 0.08;
        const thick = gB * 0.065;

        const lx = Math.cos(angle) * arcR;
        const ly = thick;
        const lz = Math.sin(angle) * arcR;

        const tiltX = ringId === 0 ? 0.48 : ringId === 1 ? -0.62 : 1.05;
        const tiltZ = ringId === 0 ? 0.30 : ringId === 1 ? -0.46 : 0.58;

        const cX = Math.cos(tiltX), sX = Math.sin(tiltX);
        const y1 = ly * cX - lz * sX;
        const z1 = ly * sX + lz * cX;
        const cZ = Math.cos(tiltZ), sZ = Math.sin(tiltZ);
        const x2 = lx * cZ - y1 * sZ;
        const y2 = lx * sZ + y1 * cZ;

        anchorData[p4] = x2;
        anchorData[p4 + 1] = 0.12 + y2;
        anchorData[p4 + 2] = z1;
        anchorData[p4 + 3] = 1.0;

        metaData[p4] = rand();
        metaData[p4 + 1] = 0.72 + rand() * 0.68;
        metaData[p4 + 2] = angle;
        metaData[p4 + 3] = ringId + 1.0;
      }
    }

    return { anchorData, metaData };
  }

  public dispose(): void {
    this.renderGeo.dispose();
    this.velMat.dispose();
    this.offMat.dispose();
    this.renderMat.dispose();
    this.velRTs[0].dispose();
    this.velRTs[1].dispose();
    this.offRTs[0].dispose();
    this.offRTs[1].dispose();
    for (const tex of this.seedTextures) {
      tex.dispose();
    }
  }
}
