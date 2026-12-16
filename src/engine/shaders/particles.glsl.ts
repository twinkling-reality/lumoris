import { GLSL_NOISE_AND_MATH } from './noise.glsl';

const GLSL_PARTICLE_ANCHORS = /* glsl */ `
vec3 rodrigues(vec3 v, vec3 axis, float angle) {
  float c = cos(angle);
  float s = sin(angle);
  return v * c + cross(axis, v) * s + axis * dot(axis, v) * (1.0 - c);
}

vec3 orbitAxis(float ringId) {
  if (ringId < 1.5) return normalize(vec3(-0.28, 0.84, 0.46));
  if (ringId < 2.5) return normalize(vec3(0.38, 0.72, -0.58));
  return normalize(vec3(-0.26, 0.42, 0.87));
}

float ringOrbitSpeed(float ringId) {
  float signDir = (ringId > 1.5 && ringId < 2.5) ? -1.0 : 1.0;
  return signDir * (0.48 + (ringId - 1.0) * 0.16);
}

// Compact Saturn-like celestial thought-constellation rings hovering above the crown in Thinking
vec3 thinkCrownAnchor(float ringId, float angle, float seed, float t, vec3 bodyOff) {
  float r = ringId < 1.5 ? 0.39 : (ringId < 2.5 ? 0.49 : 0.59);
  float yOff = ringId < 1.5 ? 0.01 : (ringId < 2.5 ? 0.07 : 0.13);
  float spd = ringId < 1.5 ? 0.68 : (ringId < 2.5 ? -0.50 : 0.34);
  float a = angle + t * spd;

  float thick = (seed - 0.5) * 0.046;
  float yJitter = (fract(seed * 13.37) - 0.5) * 0.032;
  vec3 p = vec3(cos(a) * (r + thick), yJitter, sin(a) * (r + thick));

  float tiltX = ringId < 1.5 ? 0.32 : (ringId < 2.5 ? -0.28 : 0.36);
  float tiltZ = ringId < 1.5 ? 0.14 : (ringId < 2.5 ? -0.18 : -0.09);

  float cX = cos(tiltX), sX = sin(tiltX);
  p.yz = vec2(p.y * cX - p.z * sX, p.y * sX + p.z * cX);
  float cZ = cos(tiltZ), sZ = sin(tiltZ);
  p.xy = vec2(p.x * cZ - p.y * sZ, p.x * sZ + p.y * cZ);

  float bob = sin(t * 1.15 + ringId * 1.8) * 0.016;
  return vec3(0.0, 0.82 + yOff + bob, 0.0) + bodyOff + p;
}

// Smooth inward-flowing concentric acoustic sound-wave arcs driven by monotonic uListenPhase
vec3 listenWaveAnchor(float ringId, float angle, float seed, float listenPhase, float sideSign, float listenPulse, vec3 bodyOff, out float waveEnv) {
  float phase = fract(ringId * 0.3333 - listenPhase);
  float r = mix(0.16, 0.76 + listenPulse * 0.14, phase);
  float uArc = fract(angle / 6.2831853) - 0.5;
  float arcA = uArc * (1.72 + listenPulse * 0.24);
  float thick = (seed - 0.5) * (0.042 + listenPulse * 0.018);
  float eqWave = sin(uArc * 8.0 - listenPhase * 7.5 + ringId * 2.2) * (0.007 + listenPulse * 0.016);
  float zOff = (fract(seed * 17.31) - 0.5) * 0.15;
  float s = sideSign >= 0.0 ? 1.0 : -1.0;
  vec3 earOrigin = vec3(0.42 * s, 0.43, 0.06) + bodyOff;
  vec3 p = vec3(cos(arcA) * (r + thick + eqWave) * s, sin(arcA) * (r + thick + eqWave), zOff);
  waveEnv = pow(sin(phase * 3.14159265), 0.75) * smoothstep(0.5, 0.14, abs(uArc));
  return earOrigin + p;
}

// Outward-radiating warm bilateral vocal wave arcs (((  ))) driven by monotonic uSpeakPhase
vec3 speakWaveAnchor(float ringId, float angle, float seed, float speakPhase, float speakLevel, vec3 bodyOff, out float speakEnv) {
  float phase = fract(ringId * 0.3333 + speakPhase);
  float r = mix(0.14, 0.68 + speakLevel * 0.22, phase);
  float uArc = fract(angle / 6.2831853) - 0.5;
  float arcA = uArc * (1.42 + speakLevel * 0.32);
  float thick = (seed - 0.5) * (0.036 + speakLevel * 0.016);
  float voiceMod = sin(uArc * 6.0 + speakPhase * 6.4 + ringId * 2.1) * (0.006 + speakLevel * 0.016);
  float zOff = (fract(seed * 23.17) - 0.5) * 0.12;
  float side = fract(seed * 3.71) > 0.5 ? 1.0 : -1.0;
  vec3 mouthSideOrigin = vec3(0.38 * side, 0.36, 0.15) + bodyOff;
  vec3 p = vec3(cos(arcA) * (r + thick + voiceMod) * side, sin(arcA) * (r + thick + voiceMod), zOff);
  speakEnv = pow(sin(phase * 3.14159265), 0.72) * smoothstep(0.5, 0.14, abs(uArc)) * (0.48 + 0.52 * speakLevel);
  return mouthSideOrigin + p;
}

// Crisp luminous 3D figure-8 / dual-loop craft constellation actively weaving between paws in Working
vec3 workCraftAnchor(float ringId, float angle, float seed, float workPhase, vec3 bodyOff, out float workEnv) {
  vec3 craftCenter = vec3(0.0, -0.22, 0.46) + bodyOff;
  float thick = (seed - 0.5) * 0.020;
  float jitterY = (fract(seed * 19.43) - 0.5) * 0.016;

  vec3 p;
  if (ringId < 2.5) {
    float dir = ringId < 1.5 ? 1.0 : -1.0;
    float a = angle + workPhase * 2.1 * dir + (ringId - 1.0) * 1.57;
    float x = sin(a) * (0.25 + thick);
    float y = sin(a * 2.0) * 0.068 + cos(a) * 0.020 + jitterY;
    float z = cos(a) * 0.09 + thick * 0.4;
    p = vec3(x, y, z);
  } else {
    // Precision inner gyro ring orbiting the craft core
    float a = angle - workPhase * 2.8;
    float r = 0.132 + thick * 0.7;
    p = vec3(cos(a) * r, jitterY * 0.7, sin(a) * r);
    float tiltX = 0.62 + sin(workPhase * 1.1) * 0.18;
    float tiltZ = 0.42 * cos(workPhase * 0.9);
    float cX = cos(tiltX), sX = sin(tiltX);
    p.yz = vec2(p.y * cX - p.z * sX, p.y * sX + p.z * cX);
    float cZ = cos(tiltZ), sZ = sin(tiltZ);
    p.xy = vec2(p.x * cZ - p.y * sZ, p.x * sZ + p.y * cZ);
  }

  workEnv = 0.72 + 0.28 * sin(angle * 2.0 - workPhase * 3.6 + ringId * 1.9);
  return craftCenter + p;
}

// Slow-rising spiral dreamy lullaby wisps floating beside the sleeping head in Resting
vec3 restDreamAnchor(float ringId, float angle, float seed, float t, vec3 bodyOff, out float dreamEnv) {
  float rise = fract(t * (0.085 + ringId * 0.015) + seed);
  float swayX = sin(rise * 6.28 + seed * 12.0 + t * 0.6) * (0.08 + rise * 0.12);
  float swayZ = cos(rise * 5.0 + seed * 9.0) * 0.08;
  float baseSpread = (fract(angle * 3.17) - 0.5) * 0.14;
  vec3 startPt = vec3(0.28 + baseSpread, 0.52, 0.06) + bodyOff;
  vec3 p = startPt + vec3(swayX + rise * 0.14, rise * 0.62, swayZ);
  dreamEnv = sin(rise * 3.14159265) * smoothstep(0.30, 0.92, seed);
  return p;
}

vec3 computeLiveAnchor(
  vec4 ancData,
  vec4 meta,
  float uTime,
  float uThink,
  float uListen,
  float uListenSide,
  float uListenPulse,
  float uListenPhase,
  float uSpeak,
  float uSpeakLevel,
  float uSpeakPhase,
  float uWork,
  float uWorkPhase,
  float uRest,
  float uAhaPulse,
  vec3 uBodyOffset,
  out float listenWaveEnv,
  out float speakWaveEnv,
  out float workCraftEnv,
  out float restDreamEnv
) {
  float role = ancData.w;
  float seed = meta.x;
  float angle = meta.z;
  float ringId = meta.w;
  vec3 spCenter = vec3(0.0, 0.12, 0.0) + uBodyOffset;

  listenWaveEnv = 1.0;
  speakWaveEnv = 0.0;
  workCraftEnv = 0.0;
  restDreamEnv = 0.0;

  if (role > 0.5) {
    vec3 relOrb = ancData.xyz - vec3(0.0, 0.12, 0.0);
    vec3 calmOrb = spCenter + rodrigues(relOrb, orbitAxis(ringId), uTime * ringOrbitSpeed(ringId) * 0.42);
    vec3 crownHalo = thinkCrownAnchor(ringId, angle, seed, uTime, uBodyOffset);
    if (uAhaPulse > 0.01 && uThink > 0.1) {
      vec3 hc = vec3(0.0, 0.85, 0.0) + uBodyOffset;
      crownHalo = hc + (crownHalo - hc) * (1.0 + uAhaPulse * 0.28);
    }
    vec3 soundArc = listenWaveAnchor(ringId, angle, seed, uListenPhase, uListenSide, uListenPulse, uBodyOffset, listenWaveEnv);
    vec3 speakArc = speakWaveAnchor(ringId, angle, seed, uSpeakPhase, uSpeakLevel, uBodyOffset, speakWaveEnv);
    vec3 workLoop = workCraftAnchor(ringId, angle, seed, uWorkPhase, uBodyOffset, workCraftEnv);
    vec3 dreamWisp = restDreamAnchor(ringId, angle, seed, uTime, uBodyOffset, restDreamEnv);

    vec3 styledOrb = mix(calmOrb, crownHalo, uThink);
    styledOrb = mix(styledOrb, soundArc, uListen);
    styledOrb = mix(styledOrb, speakArc, uSpeak);
    styledOrb = mix(styledOrb, workLoop, uWork);
    return mix(styledOrb, dreamWisp, uRest);
  }

  vec3 bodyAnc = ancData.xyz + uBodyOffset;
  bodyAnc.y += sin(uTime * 0.45 + seed * 6.28) * 0.05;

  if (uThink > 0.01) {
    float rise = fract(uTime * (0.14 + seed * 0.10) + seed);
    vec3 ideaBase = vec3(
      cos(seed * 62.8 + uTime * 0.28) * (0.24 + 0.34 * fract(seed * 7.13)),
      0.78 + rise * 0.38,
      sin(seed * 62.8 + uTime * 0.28) * (0.24 + 0.34 * fract(seed * 7.13))
    ) + uBodyOffset;
    bodyAnc = mix(bodyAnc, ideaBase, uThink * smoothstep(0.76, 0.96, seed));
  }

  if (uListen > 0.01) {
    float rimAng = seed * 62.83 + uListenPhase * 1.15 * (seed > 0.5 ? 1.0 : -1.0);
    float rimR = 0.52 + 0.09 * sin(uListenPhase * 7.2 + seed * 19.0) + uListenPulse * 0.07;
    vec3 rimPt = vec3(cos(rimAng) * rimR, 0.44 + sin(rimAng) * rimR * 0.88, (fract(seed * 9.7) - 0.5) * 0.35) + uBodyOffset;
    bodyAnc = mix(bodyAnc, rimPt, uListen * smoothstep(0.60, 0.88, seed) * 0.85);
  }

  if (uWork > 0.01) {
    // Tiny bright craft sparks drifting gently upward from the workbench between the paws
    float sparkRise = fract(uWorkPhase * (0.24 + seed * 0.16) + seed);
    float sparkAng = seed * 62.83 + uWorkPhase * 1.6;
    float sparkR = 0.08 + sparkRise * 0.20;
    vec3 sparkPt = vec3(
      cos(sparkAng) * sparkR,
      -0.22 + sparkRise * 0.34,
      0.44 + sin(sparkAng) * 0.08
    ) + uBodyOffset;
    bodyAnc = mix(bodyAnc, sparkPt, uWork * smoothstep(0.78, 0.96, seed));
  }

  return bodyAnc;
}
`;

export const GPGPU_VELOCITY_FRAGMENT = /* glsl */ `
out vec4 fragColor;
in vec2 vUv;

uniform sampler2D tVelocity;
uniform sampler2D tOffset;
uniform sampler2D tAnchor; // xyz = base floating anchor, w = role (0 = mist/swirl, 1 = orbital/state arc)
uniform sampler2D tMeta;   // x = seed, y = sizeMul, z = angle, w = ringId

uniform float uDt;
uniform float uTime;
uniform float uThink;
uniform float uListen;
uniform float uListenSide;
uniform float uListenPulse;
uniform float uListenPhase;
uniform float uSpeak;
uniform float uSpeakLevel;
uniform float uSpeakPhase;
uniform float uWork;
uniform float uWorkPhase;
uniform float uRest;
uniform float uAhaPulse;
uniform vec3 uBodyOffset;
uniform float uHold;
uniform float uReleaseBurst;
uniform float uParticleDrift;
uniform float uParticleEnergy;
uniform float uParticleScatter;

uniform vec3 uPointerWorld;
uniform vec3 uPointerVel;
uniform float uPointerActive;
uniform vec3 uTouchPoint;
uniform float uTouchBurst;

${GLSL_NOISE_AND_MATH}
${GLSL_PARTICLE_ANCHORS}

void main() {
  vec4 velData = texture(tVelocity, vUv);
  vec4 offData = texture(tOffset, vUv);
  vec4 ancData = texture(tAnchor, vUv);
  vec4 meta = texture(tMeta, vUv);

  vec3 vel = velData.xyz;
  vec3 offset = offData.xyz;
  float energy = velData.w;

  float role = ancData.w;
  float seed = meta.x;
  vec3 spCenter = vec3(0.0, 0.12, 0.0) + uBodyOffset;

  float uL, uS, uW, uR;
  vec3 anchor = computeLiveAnchor(
    ancData, meta, uTime, uThink, uListen, uListenSide, uListenPulse, uListenPhase,
    uSpeak, uSpeakLevel, uSpeakPhase, uWork, uWorkPhase, uRest, uAhaPulse, uBodyOffset,
    uL, uS, uW, uR
  );

  vec3 worldPos = anchor + offset;
  vec3 radOut = normalize(worldPos - spCenter + vec3(1e-4));

  // 1. Silky curl-noise atmospheric drift
  float ringTight = max(max(uThink, uListen), max(max(uSpeak, uWork), uRest * 0.7));
  float driftScale = uParticleDrift * uParticleEnergy * (1.0 - uHold * 0.85);
  vec3 curl = curlNoise(worldPos * 1.45 + vec3(0.0, -uTime * 0.24, uTime * 0.18));
  float roleDrift = role < 0.5 ? mix(0.38, 0.16, ringTight) : mix(0.22, 0.035, ringTight);
  vec3 acc = curl * (driftScale * roleDrift);

  if (abs(uParticleScatter) > 0.01) {
    float sn = snoise(worldPos * 6.5 + vec3(uTime * 4.5, seed * 19.0, -uTime * 3.0));
    acc += radOut * (uParticleScatter * (0.32 + 0.82 * max(0.0, sn)));
  }

  // 2. Calligraphic fluid cursor vortex swirl (smooth vorticity, zero vertical midline seam)
  float pEnergy = 0.0;
  if (uPointerActive > 0.001) {
    vec3 toP = worldPos - uPointerWorld;
    float dist = length(vec3(toP.xy, toP.z * 0.5));
    float pSpeed = length(uPointerVel.xy);
    float inf = exp(-dist * dist * 5.2) * uPointerActive;

    if (inf > 0.002) {
      vec3 dir = normalize(toP + vec3(1e-4, 1e-4, 0.0));
      vec3 repel = dir * (2.4 + min(pSpeed, 4.5) * 3.2) * inf;

      vec2 vDir = pSpeed > 0.04 ? (uPointerVel.xy / pSpeed) : vec2(0.0, 1.0);
      float wakeCross = (toP.x * vDir.y - toP.y * vDir.x);
      float moveBlend = smoothstep(0.04, 0.35, pSpeed);
      float smoothSide = mix(1.0, clamp(wakeCross * 8.0, -1.0, 1.0), moveBlend);
      vec3 tang = normalize(cross(vec3(0.0, 0.0, 1.0), dir) + vec3(1e-4)) * smoothSide;

      vec3 swirl = tang * (min(pSpeed, 4.5) * 5.2 + 0.85 * moveBlend + 0.25) * inf;
      vec3 wake = vec3(uPointerVel.xy * 2.3, -0.35 * min(pSpeed, 3.0)) * inf;

      acc += (repel * (0.28 + 0.72 * moveBlend) + swirl + wake) * 0.95;
      pEnergy = clamp(inf * (0.35 + pSpeed * 0.85), 0.0, 1.0);
    }
  }

  // 3. Direct Click Impulse + Press-and-Hold Spiral Coherence + Calm Release Shimmer
  if (uTouchBurst > 0.001) {
    vec3 fromT = worldPos - uTouchPoint;
    float dT = length(fromT);
    float tInf = exp(-dT * dT * 4.2) * uTouchBurst;
    acc += normalize(fromT + vec3(1e-4)) * (tInf * 5.0);
    pEnergy = max(pEnergy, tInf);
  }

  if (uHold > 0.001) {
    vec3 swirlHold = normalize(cross(vec3(0.0, 1.0, 0.0), radOut) + vec3(1e-4));
    acc += (-radOut * 1.45 + swirlHold * 1.1) * uHold;
    pEnergy = max(pEnergy, uHold * 0.65);
  }

  if (uReleaseBurst > 0.001) {
    acc += radOut * (uReleaseBurst * 3.6);
    pEnergy = max(pEnergy, uReleaseBurst);
  }

  // 4. Spring-damped return to live anchor
  float stiffness = mix(4.2, mix(5.2, 10.2, ringTight), role) * (1.0 + uHold * 2.8) * mix(1.0, 1.35, ringTight);
  float damping = mix(3.1, mix(3.6, 5.2, ringTight), role) * (1.0 + uHold * 0.55);
  acc += -stiffness * offset - damping * vel;

  float dt = min(uDt, 0.033);
  vel += acc * dt;
  float spd = length(vel);
  if (spd > 4.4) vel = (vel / spd) * 4.4;

  float nextE = clamp(mix(energy, max(pEnergy, spd * 0.42), min(1.0, dt * 10.0)) - dt * 0.42, 0.0, 1.0);
  fragColor = vec4(vel, nextE);
}
`;

export const GPGPU_OFFSET_FRAGMENT = /* glsl */ `
out vec4 fragColor;
in vec2 vUv;

uniform sampler2D tOffset;
uniform sampler2D tVelocity;
uniform float uDt;

void main() {
  vec4 offData = texture(tOffset, vUv);
  vec4 velData = texture(tVelocity, vUv);
  float dt = min(uDt, 0.033);
  vec3 offset = offData.xyz + velData.xyz * dt;
  float mag = length(offset);
  if (mag > 1.35) offset = (offset / mag) * 1.35;
  fragColor = vec4(offset, velData.w);
}
`;

export const PARTICLE_RENDER_VERTEX = /* glsl */ `
in vec2 aParticleUv;

uniform sampler2D tOffset;
uniform sampler2D tAnchor;
uniform sampler2D tMeta;

uniform float uTime;
uniform float uPixelRatio;
uniform float uThink;
uniform float uListen;
uniform float uListenSide;
uniform float uListenPulse;
uniform float uListenPhase;
uniform float uSpeak;
uniform float uSpeakLevel;
uniform float uSpeakPhase;
uniform float uWork;
uniform float uWorkPhase;
uniform float uRest;
uniform float uAhaPulse;
uniform vec3 uBodyOffset;
uniform float uHold;
uniform float uPresenceAlpha;
uniform float uParticleDrift;
uniform float uShimmerAmp;
uniform float uSpikeAmp;

out float vAlpha;
out float vEnergy;
out float vRole;
out float vSeed;
out float vWarmTint;

${GLSL_NOISE_AND_MATH}
${GLSL_PARTICLE_ANCHORS}

void main() {
  vec4 offData = texture(tOffset, aParticleUv);
  vec4 ancData = texture(tAnchor, aParticleUv);
  vec4 meta = texture(tMeta, aParticleUv);

  float role = ancData.w;
  float seed = meta.x;
  float sizeMul = meta.y;
  float angle = meta.z;
  float ringId = meta.w;

  float listenWaveEnv = 1.0;
  float speakWaveEnv = 0.0;
  float workCraftEnv = 0.0;
  float restDreamEnv = 0.0;
  vec3 anchor = computeLiveAnchor(
    ancData, meta, uTime, uThink, uListen, uListenSide, uListenPulse, uListenPhase,
    uSpeak, uSpeakLevel, uSpeakPhase, uWork, uWorkPhase, uRest, uAhaPulse, uBodyOffset,
    listenWaveEnv, speakWaveEnv, workCraftEnv, restDreamEnv
  );

  vec3 finalPos = anchor + offData.xyz;
  vec4 mvPos = modelViewMatrix * vec4(finalPos, 1.0);
  gl_Position = projectionMatrix * mvPos;

  float energy = offData.w;

  vec3 cView = (modelViewMatrix * vec4(vec3(uBodyOffset.x, finalPos.y, uBodyOffset.z), 1.0)).xyz;
  float relZ = mvPos.z - cView.z;
  float depthVeil = mix(0.28, 1.0, smoothstep(-0.26, 0.14, relZ));

  float arcMode = max(max(uThink, uListen), max(uSpeak, uWork));
  float alpha = 0.0;
  if (role < 0.5) {
    float sparseRest = smoothstep(0.72, 0.98, seed) * (0.18 + 0.26 * uParticleDrift);
    float ideaSpark = uThink * smoothstep(0.80, 0.97, seed) * (0.62 + uAhaPulse * 0.35);
    float listenRim = uListen * smoothstep(0.62, 0.92, seed) * (0.42 + uListenPulse * 0.48);
    float workSpark = uWork * smoothstep(0.76, 0.95, seed) * 0.72;
    float stateWake = uShimmerAmp * 0.22 + uSpikeAmp * 0.52 + ideaSpark + listenRim + workSpark;
    float cursorFlare = energy * 0.96 + uHold * 0.35;
    alpha = max(sparseRest * (1.0 - max(max(uThink, uRest), uWork) * 0.72), max(stateWake, cursorFlare));
  } else {
    float arcGate = ringId < 1.5 ? (0.35 * uParticleDrift + energy * 0.8) : smoothstep(0.10, 0.65, arcMode);
    float comet = pow(0.5 + 0.5 * sin(angle - uTime * 1.15 + ringId * 2.1), 2.1);
    float thinkAlpha = (0.18 + 0.82 * comet) * mix(arcGate, 0.86 + uAhaPulse * 0.14, uThink);
    float listenAlpha = (0.35 + 0.65 * listenWaveEnv) * listenWaveEnv * (0.94 + uListenPulse * 0.28);
    float speakAlpha = (0.32 + 0.68 * speakWaveEnv) * speakWaveEnv * (0.86 + uSpeakLevel * 0.36);
    float craftComet = pow(0.5 + 0.5 * sin(angle * 2.0 - uWorkPhase * 4.2 + ringId * 2.1), 1.65);
    float workAlpha = (0.14 + 0.72 * craftComet) * workCraftEnv * 0.78;
    float restAlpha = restDreamEnv * 0.58 * (ringId < 1.5 ? 1.0 : 0.45);

    float baseOrbAlpha = mix(thinkAlpha, listenAlpha, uListen);
    baseOrbAlpha = mix(baseOrbAlpha, speakAlpha, uSpeak);
    baseOrbAlpha = mix(baseOrbAlpha, workAlpha, uWork);
    alpha = mix(baseOrbAlpha, restAlpha, uRest) + energy * 0.72;
  }

  float twinkle = 0.76 + 0.24 * sin(uTime * (2.2 + seed * 2.4) + seed * 62.8);
  vAlpha = clamp(alpha * depthVeil * twinkle * uPresenceAlpha, 0.0, 0.95);

  float perspective = clamp(4.8 / max(-mvPos.z, 0.9), 0.85, 2.25);
  float activeBoost = uAhaPulse * 0.55 + uListenPulse * 0.45 + uSpeakLevel * 0.42 + uWork * 0.22;
  float ptSize = (role < 0.5 ? 1.55 : mix(1.70, 2.16 + activeBoost, max(arcMode, uRest * 0.6))) * sizeMul * (1.0 + energy * 0.72) * perspective * uPixelRatio;
  gl_PointSize = clamp(ptSize, 1.05 * uPixelRatio, 5.8 * uPixelRatio);

  float motifEnergy = max(
    max(uThink, uAhaPulse),
    max(
      max(uListen * (0.64 + uListenPulse * 0.36), uSpeak * (0.68 + uSpeakLevel * 0.32)),
      max(uWork * 0.88, uRest * 0.45)
    )
  );
  vEnergy = max(energy, motifEnergy * (role > 0.5 ? 1.0 : smoothstep(0.76, 0.96, seed) * 0.76));
  vRole = role;
  vSeed = seed;
  vWarmTint = clamp(uSpeak * (0.65 + 0.35 * uSpeakLevel) + uAhaPulse * 0.55, 0.0, 1.0);
}
`;

export const PARTICLE_RENDER_FRAGMENT = /* glsl */ `
out vec4 fragColor;

in float vAlpha;
in float vEnergy;
in float vRole;
in float vSeed;
in float vWarmTint;

uniform vec3 uRimAqua;
uniform vec3 uCoreGold;
uniform vec3 uAccentCoral;
uniform vec3 uShadowPeriwinkle;
uniform float uBackdropDarkness;
uniform float uSaturation;

vec3 adjustSat(vec3 c, float s) {
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  return mix(vec3(l), c, s);
}

void main() {
  if (vAlpha < 0.015) discard;
  vec2 d = gl_PointCoord - 0.5;
  float r = length(d);
  if (r > 0.5) discard;

  float disc = smoothstep(0.5, 0.14, r);
  float core = smoothstep(0.24, 0.02, r);

  vec3 basePin = mix(uShadowPeriwinkle * 0.78, uRimAqua * 0.72, smoothstep(0.15, 0.85, vSeed));
  vec3 swirlPin = mix(mix(uShadowPeriwinkle * 0.88, uRimAqua * 0.82, 0.48), mix(uCoreGold * 0.90, uAccentCoral * 0.94, 0.44), vSeed * 0.65);
  vec3 lightCol = mix(basePin, swirlPin, clamp(vEnergy * 0.88 + vRole * 0.34, 0.0, 0.95));

  // Warm sunlit coral-gold radiance for Speaking vocal arcs & Working craft sparks
  vec3 warmVocal = mix(uAccentCoral * 0.92, uCoreGold * 0.96, 0.42 + 0.45 * vSeed);
  lightCol = mix(lightCol, warmVocal, vWarmTint * (0.48 + 0.32 * vRole));
  lightCol = mix(lightCol, mix(uCoreGold, vec3(1.0, 0.98, 0.94), 0.45), core * 0.36);

  vec3 darkCol = mix(
    mix(uRimAqua * 1.25, vec3(0.98, 0.99, 1.0), 0.55),
    mix(uCoreGold * 1.12, vec3(1.0, 0.98, 0.94), 0.52),
    clamp(vEnergy * 0.58 + vSeed * 0.28 + vWarmTint * 0.35, 0.0, 1.0)
  );

  vec3 col = mix(lightCol, darkCol, uBackdropDarkness);
  col = adjustSat(col, uSaturation);

  fragColor = vec4(col, disc * vAlpha);
}
`;
