import { GLSL_NOISE_AND_MATH } from './noise.glsl';

/**
 * Full-Body 11-Bone Dual-Quaternion Skinned Mochi Chibi Vertex Shader:
 *  - Exact volume-preserving Dual-Quaternion Skinning (DQS) driven by hierarchical ChibiRig
 *  - Subtle organic breath puff & elastic squash-and-stretch impulse on hops/pokes
 *  - Live cursor proximity surface ripple, click shockwave, and Tense radial silhouette bristles
 */
export const CHIBI_VERTEX_SHADER = /* glsl */ `
in vec4 aSkinIdx;    // 4 bone indices [0..10]
in vec4 aSkinWeight; // 4 normalized anatomical + Laplacian bone weights (sum = 1.0)
in vec3 aRigMeta;    // x = baked 20-ray BVH AO, y = headMask, z = torsoW

uniform vec4 uBoneDQReal[11];
uniform vec4 uBoneDQDual[11];

uniform float uTime;
uniform float uBreathPhase;
uniform float uBreathAmp;
uniform vec3 uBodyOffset;
uniform float uBounce;
uniform float uJoy;
uniform float uSurprise;
uniform float uHold;
uniform float uSpikeAmp;
uniform float uSpikeFreq;
uniform float uJitterAmp;
uniform float uShimmerAmp;

uniform vec3 uPointerWorld;
uniform float uPointerActive;
uniform vec3 uTouchPoint;
uniform float uTouchRipple;
uniform float uTouchStrength;
uniform float uReleaseWave;
uniform float uReleaseStrength;

out vec3 vWorldPos;
out vec3 vWorldNormal;
out vec3 vRestPos;
out vec3 vHeadLocal;
out float vAo;
out float vHeadMask;
out float vSpikeVal;
out float vShimmerVal;

${GLSL_NOISE_AND_MATH}

vec3 quatRotate(vec4 q, vec3 v) {
  return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v);
}

void main() {
  vAo = aRigMeta.x;
  vHeadMask = aRigMeta.y;
  float torsoW = aRigMeta.z;

  vec3 pos = position;
  vec3 norm = normalize(normal);
  vRestPos = position;
  vHeadLocal = position;

  // 1. Subtle rest-space organic breathing puff & elastic squash-and-stretch
  float breath = sin(uBreathPhase) * uBreathAmp;
  float squash = uBounce * 0.095 + uSurprise * 0.065 + uJoy * 0.025 + breath * 0.012;
  pos.y *= (1.0 + squash);
  pos.xz *= (1.0 - squash * 0.42);
  pos.xz *= (1.0 + breath * 0.022 * torsoW);

  // 2. Volume-Preserving Dual-Quaternion Skinning (11-Bone Hierarchical Skeleton)
  int i0 = int(aSkinIdx.x + 0.5);
  int i1 = int(aSkinIdx.y + 0.5);
  int i2 = int(aSkinIdx.z + 0.5);
  int i3 = int(aSkinIdx.w + 0.5);

  vec4 r0 = uBoneDQReal[i0]; vec4 d0 = uBoneDQDual[i0];
  vec4 r1 = uBoneDQReal[i1]; vec4 d1 = uBoneDQDual[i1];
  vec4 r2 = uBoneDQReal[i2]; vec4 d2 = uBoneDQDual[i2];
  vec4 r3 = uBoneDQReal[i3]; vec4 d3 = uBoneDQDual[i3];

  if (dot(r0, r1) < 0.0) { r1 = -r1; d1 = -d1; }
  if (dot(r0, r2) < 0.0) { r2 = -r2; d2 = -d2; }
  if (dot(r0, r3) < 0.0) { r3 = -r3; d3 = -d3; }

  vec4 bReal = r0 * aSkinWeight.x + r1 * aSkinWeight.y + r2 * aSkinWeight.z + r3 * aSkinWeight.w;
  vec4 bDual = d0 * aSkinWeight.x + d1 * aSkinWeight.y + d2 * aSkinWeight.z + d3 * aSkinWeight.w;

  float invLen = 1.0 / max(length(bReal), 1e-6);
  bReal *= invLen;
  bDual *= invLen;
  bDual -= bReal * dot(bReal, bDual);

  vec3 skinTrans = 2.0 * (bReal.w * bDual.xyz - bDual.w * bReal.xyz + cross(bReal.xyz, bDual.xyz));
  vec3 skinnedPos = quatRotate(bReal, pos) + skinTrans;
  vec3 skinnedNorm = normalize(quatRotate(bReal, norm));

  // Gentle Press-and-Hold inward coherence around the chibi's live center
  vec3 liveCenter = vec3(0.0, 0.12, 0.0) + uBodyOffset;
  skinnedPos = liveCenter + (skinnedPos - liveCenter) * (1.0 - uHold * 0.028);

  // Tense rapid micro-shiver
  if (uJitterAmp > 0.005) {
    float jt = floor(uTime * 40.0);
    skinnedPos.x += sin(jt * 13.1 + position.y * 7.0) * 0.0052 * uJitterAmp;
    skinnedPos.y += cos(jt * 17.7 + position.x * 7.0) * 0.0038 * uJitterAmp;
  }

  // 3. Direct Interactive Surface Responses (cursor pressure, click ripples, Tense edge bristles)
  vec3 worldPos = (modelMatrix * vec4(skinnedPos, 1.0)).xyz;
  vec3 worldNorm = normalize(mat3(modelMatrix) * skinnedNorm);
  vec3 viewDir = normalize(cameraPosition - worldPos);
  float ndv = abs(dot(worldNorm, viewDir));

  if (uPointerActive > 0.005) {
    vec3 toP = worldPos - uPointerWorld;
    float dCur = length(vec3(toP.xy, toP.z * 0.55));
    float curInf = exp(-dCur * dCur * 4.5) * uPointerActive;
    float curRipple = sin(dCur * 18.0 - uTime * 6.5) * 0.0045 * curInf;
    worldPos += worldNorm * (curInf * 0.013 + curRipple);
  }

  if (uTouchStrength > 0.005) {
    float dT = length(worldPos - uTouchPoint);
    float wf = abs(dT - uTouchRipple * 2.1);
    worldPos += worldNorm * (exp(-wf * wf * 34.0) * uTouchStrength * 0.020);
  }

  float spikeVal = 0.0;
  if (uSpikeAmp > 0.005) {
    float rimMask = pow(clamp(1.0 - ndv, 0.0, 1.0), 1.60);
    vec3 axPt = vec3(0.0, clamp(position.y, -0.45, 0.50), 0.0);
    vec3 rDir = normalize(position - axPt + vec3(1e-5));
    vec3 rayCoord = rDir * (uSpikeFreq * 0.85) + vec3(0.0, position.y * 5.2, 0.0);
    float n1 = snoise(rayCoord + vec3(0.0, -uTime * 3.4, uTime * 1.8));
    float n2 = snoise(rayCoord * 2.05 + vec3(uTime * 4.1, 4.1, -uTime * 2.6));
    float ridge = pow(1.0 - abs(n1), 3.0) * 0.65 + pow(1.0 - abs(n2), 3.2) * 0.35;
    spikeVal = max(0.0, ridge - 0.16) * uSpikeAmp * rimMask;
    worldPos += worldNorm * (spikeVal * 0.065);
  }
  vSpikeVal = spikeVal;

  float shimmerVal = 0.0;
  if (uShimmerAmp > 0.005) {
    shimmerVal = (sin(length(worldPos - liveCenter) * 13.0 - uTime * 5.2) * 0.5 + 0.5) * uShimmerAmp;
  }
  if (uReleaseStrength > 0.005) {
    float dH = length(worldPos - liveCenter);
    float wR = abs(dH - uReleaseWave * 2.0);
    float rBand = exp(-wR * wR * 18.0) * uReleaseStrength;
    worldPos += worldNorm * (rBand * 0.015);
    shimmerVal += rBand * 1.2;
  }
  vShimmerVal = shimmerVal;

  vWorldPos = worldPos;
  vWorldNormal = worldNorm;
  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
}
`;

/**
 * Full-Body Frosted Acrylic Prism Mochi Chibi Fragment Shader:
 *  - Domain-warped 4-stop subsurface frosted glass aurora (gold -> coral -> periwinkle -> frosted pearl rim)
 *  - Low-set wide optical-parallax kawaii eyes + translucent rosy cheek blush (PAD mood-driven)
 *  - Monotonic acoustic body shimmer in Listening, warm vocal radiance in Speaking,
 *    glowing craft under-light in Working, and golden crown idea glow in Thinking
 *  - Surface-locked tactile micro-grain & highlight pearl speckles
 */
export const CHIBI_FRAGMENT_SHADER = /* glsl */ `
out vec4 fragColor;

in vec3 vWorldPos;
in vec3 vWorldNormal;
in vec3 vRestPos;
in vec3 vHeadLocal;
in float vAo;
in float vHeadMask;
in float vSpikeVal;
in float vShimmerVal;

uniform float uTime;
uniform float uContrast;
uniform float uStippleDensity;
uniform float uStateStippleMult;
uniform float uSaturation;
uniform float uPresenceAlpha;
uniform float uBackdropDarkness;

uniform vec4 uHeadWorldQuat;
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
uniform float uAhaPulse;

uniform vec3 uRimAqua;
uniform vec3 uCoreGold;
uniform vec3 uAccentCoral;
uniform vec3 uShadowPeriwinkle;

uniform float uEyesOpacity;
uniform float uEyeOpen;
uniform float uEyeBrowTilt;
uniform float uEyeGlow;
uniform vec2 uEyeGaze;
uniform float uCuriosity;
uniform float uEyeAsym;
uniform float uJoy;
uniform float uBlushBoost;
uniform float uSurprise;
uniform float uDizzy;

uniform vec3 uPointerWorld;
uniform float uPointerActive;
uniform vec3 uTouchPoint;
uniform float uTouchRipple;
uniform float uTouchStrength;

${GLSL_NOISE_AND_MATH}

vec3 quatRotate(vec4 q, vec3 v) {
  return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v);
}

vec3 adjustSat(vec3 c, float s) {
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  return mix(vec3(l), c, s);
}

vec3 evalChibiEyes(
  vec3 qHead,
  vec3 rdHead,
  out float eyeAlpha,
  out float orbitalShade,
  out float cheekBlush
) {
  eyeAlpha = 0.0;
  orbitalShade = 0.0;
  cheekBlush = 0.0;

  float vis = uEyesOpacity * uEyeGlow;
  if (qHead.z < 0.04) return vec3(0.0);

  // Real optical parallax inside the frosted translucent mochi face
  vec3 qIn = qHead + rdHead * 0.036;
  vec3 hCent = vec3(0.0, 0.378, 0.025);
  vec3 rel = qIn - hCent;
  float rLen = length(rel) + 1e-5;
  float yaw = atan(rel.x, rel.z);
  float pitch = asin(clamp(rel.y / rLen, -1.0, 1.0));

  float gYaw = clamp(uEyeGaze.x * 0.25, -0.28, 0.28);
  float gPitch = clamp(uEyeGaze.y * 0.18, -0.20, 0.20);
  vec2 fCoord = vec2(yaw - gYaw, pitch - gPitch);

  float frontGuard = smoothstep(0.06, 0.18, qHead.z);
  float sideSign = fCoord.x >= 0.0 ? 1.0 : -1.0;

  // Warm rosy mochi cheek blush tucked directly below outer eye corners
  vec2 blushPos = vec2(abs(fCoord.x) - 0.50, fCoord.y + 0.155);
  float blushD = length(blushPos * vec2(4.2, 6.0));
  cheekBlush = exp(-blushD * blushD) * frontGuard * (0.44 + uCuriosity * 0.26 + uJoy * 0.52 + uBlushBoost * 0.65);

  if (vis < 0.004) return vec3(0.0);

  float eyeSpacing = 0.340;
  vec2 ep = vec2(abs(fCoord.x) - eyeSpacing, fCoord.y);

  float asymSide = sideSign * uEyeAsym;
  ep.y -= asymSide * 0.018;

  float dizzyTilt = uDizzy * sin(uTime * 11.0 + sideSign * 1.6) * 0.16;
  float tilt = sideSign * 0.055 + dizzyTilt;
  float ct = cos(tilt), st = sin(tilt);
  ep = vec2(ct * ep.x - st * ep.y, st * ep.x + ct * ep.y);

  float openVal = clamp(uEyeOpen * (1.0 + asymSide * 0.13 + uSurprise * 0.28) * (1.0 - uDizzy * 0.32), 0.06, 1.48);
  float restClose = 1.0 - smoothstep(0.08, 0.36, uEyeOpen);
  float joyArc = clamp(uJoy, 0.0, 1.0) * (1.0 - restClose);

  float perEyeDist = length(ep * vec2(4.2, 3.2));
  orbitalShade = exp(-perEyeDist * perEyeDist) * frontGuard * uEyesOpacity * (1.0 - restClose);

  float dilate = 1.0 + uCuriosity * 0.15 + uSurprise * 0.14;
  float rx = mix(0.106 * dilate, 0.152, max(restClose, joyArc * 0.66));
  float ry = mix(0.154 * openVal * dilate * (1.0 - joyArc * 0.58), 0.024, restClose);

  float nx = ep.x / max(rx, 0.005);
  vec2 q = ep;
  // Peaceful downward porcelain arc in Resting (u u)
  q.y -= restClose * 0.044 * (nx * nx - 0.38);
  // Radiant joyful upward crescent smile (^ ^) on Hold / Petting / Delighted / Cheer
  q.y += joyArc * 0.068 * (nx * nx - 0.36);

  vec2 normE = vec2(q.x / rx, q.y / max(ry, 0.010));
  float dOval = pow(pow(abs(normE.x), 2.35) + pow(abs(normE.y), 2.35), 1.0 / 2.35);

  float browCut = 0.0;
  float effBrow = uEyeBrowTilt - asymSide * 0.14;
  if (effBrow > 0.05 && restClose < 0.5 && joyArc < 0.6) {
    float innerX = -sideSign * (fCoord.x - sideSign * eyeSpacing);
    float lidY = (0.148 - effBrow * 0.092) - innerX * effBrow * 0.52;
    browCut = smoothstep(lidY - 0.024, lidY + 0.016, ep.y) * (1.0 - restClose) * (1.0 - joyArc);
  }

  float coreEye = (1.0 - smoothstep(0.70, 1.04, dOval)) * (1.0 - browCut);
  float internalBloom = exp(-dOval * dOval * 1.15) * (1.0 - browCut * 0.65);

  float glintD = length((ep - vec2(-0.028 * sideSign, 0.042)) * vec2(18.0, 18.0));
  float glint = exp(-glintD * glintD) * (1.0 - restClose) * (1.0 - joyArc * 0.7) * (0.45 + uCuriosity * 0.6 + uSurprise * 0.9 + uAhaPulse * 1.1);

  vec3 openWhite = vec3(1.0, 1.0, 1.0);
  vec3 closedPearl = vec3(0.99, 0.995, 1.0);
  vec3 bloomCol = mix(openWhite, mix(uAccentCoral * 1.14, uCoreGold * 1.14, 0.52), 0.22 + uCuriosity * 0.22 + uJoy * 0.18);

  vec3 col = mix(bloomCol, openWhite, clamp(coreEye + glint * 0.4, 0.0, 1.0));
  col = mix(col, closedPearl, restClose * 0.85);

  eyeAlpha = clamp((coreEye * mix(1.0, 0.88, restClose) + internalBloom * mix(0.52, 0.34, restClose)) * frontGuard * vis, 0.0, 1.0);
  return col;
}

void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float NdotV = clamp(dot(N, V), 0.0, 1.0);
  float fresnel = pow(1.0 - NdotV, 2.2);
  float rimSoft = pow(1.0 - NdotV, 1.25);

  vec3 Lkey = normalize(vec3(0.38, 0.56, 0.74));
  vec3 Lrim = normalize(vec3(-0.68, 0.62, -0.38));
  float wrapKey = clamp((dot(N, Lkey) + 0.58) / 1.58, 0.0, 1.0);
  float backRim = clamp((dot(N, Lrim) + 0.35) / 1.35, 0.0, 1.0);

  // 1. Domain-Warped Frosted Acrylic Prism Subsurface Aurora
  vec3 flowBase = vRestPos * 1.15;

  float curGlow = 0.0;
  vec3 curWarp = vec3(0.0);
  if (uPointerActive > 0.005) {
    vec3 toC = vWorldPos - uPointerWorld;
    float dC = length(vec3(toC.xy, toC.z * 0.55));
    curGlow = exp(-dC * dC * 3.5) * uPointerActive;
    curWarp = -normalize(toC + vec3(1e-4)) * (curGlow * 0.24);
  }

  vec3 qFlow = flowBase + curWarp;
  vec3 warp = vec3(
    snoise(qFlow * 1.15 + vec3(0.0, -uTime * 0.22, uTime * 0.14)),
    snoise(qFlow * 1.15 + vec3(11.3, uTime * 0.18, -uTime * 0.16)),
    snoise(qFlow * 1.15 + vec3(-7.4, uTime * 0.15, uTime * 0.20))
  );
  float flowA = snoise((qFlow + warp * 0.34) * 1.20 + vec3(0.0, -uTime * 0.16, 0.0)) * 0.5 + 0.5;
  float flowB = snoise((qFlow - warp * 0.28) * 1.40 + vec3(5.2, uTime * 0.14, -3.1)) * 0.5 + 0.5;

  float dFaceSun = length((vRestPos - vec3(0.04, 0.44, 0.30)) * vec3(1.55, 1.75, 1.50));
  float dTummyHeart = length((vRestPos - vec3(-0.02, -0.14, 0.22)) * vec3(2.2, 2.3, 1.9));
  float faceWarmth = exp(-dFaceSun * dFaceSun * 0.85);
  float tummyWarmth = exp(-dTummyHeart * dTummyHeart * 0.92) * 0.68;
  float limbCool = smoothstep(0.04, -0.54, vRestPos.y);
  float sunHeat = clamp(faceWarmth * 1.06 + tummyWarmth, 0.0, 1.0);
  float coreHeat = sunHeat * (0.60 + 0.40 * wrapKey);

  float formShade = clamp((1.0 - wrapKey) * 0.50 + (1.0 - vAo) * 0.88, 0.0, 1.0);
  formShade = pow(formShade, mix(1.05, 0.80, clamp(uContrast - 0.7, 0.0, 1.0)));

  float bandT = clamp(
    (1.0 - coreHeat) * 0.52 + formShade * 0.44 + limbCool * 0.42 + (flowB - 0.5) * 0.20,
    0.0,
    1.0
  );

  vec3 warmCore = mix(uCoreGold, uAccentCoral, smoothstep(0.08, 0.78, flowA * 0.45 + (1.0 - wrapKey) * 0.48 + smoothstep(0.04, 0.36, vRestPos.x) * 0.26));
  vec3 coolDepth = mix(uShadowPeriwinkle, mix(uShadowPeriwinkle * 0.88, uRimAqua, 0.48), smoothstep(0.22, 0.88, flowB * 0.50 + backRim * 0.50));

  vec3 color;
  if (bandT < 0.46) {
    color = mix(warmCore, uAccentCoral, smoothstep(0.08, 0.46, bandT) * 0.80);
  } else {
    color = mix(uAccentCoral, coolDepth, smoothstep(0.42, 0.84, bandT));
  }

  float crownZone = smoothstep(0.28, 0.85, vRestPos.y);
  vec3 frostedPearl = mix(vec3(0.96, 0.965, 1.0), uRimAqua, 0.36);
  vec3 edgeGlass = mix(mix(uShadowPeriwinkle * 1.12, frostedPearl, 0.56), frostedPearl, clamp(crownZone * 0.84 + backRim * 0.48, 0.0, 1.0));
  color = mix(color, edgeGlass, clamp(fresnel * 0.72 + rimSoft * crownZone * 0.30, 0.0, 0.86));

  float sunlitCore = coreHeat * wrapKey * pow(NdotV, 0.85);
  color = mix(color, mix(uCoreGold, vec3(1.0, 0.97, 0.84), 0.44), sunlitCore * 0.44);

  // 2. Live Reactive Light Phenomena
  vec3 curBloom = mix(uAccentCoral * 1.08, mix(uCoreGold, vec3(1.0, 0.95, 0.88), 0.42), 0.50);
  color = mix(color, curBloom, clamp(curGlow * 0.55, 0.0, 0.62));

  float touchRing = 0.0;
  if (uTouchStrength > 0.005) {
    float dT = length(vWorldPos - uTouchPoint);
    float wf = abs(dT - uTouchRipple * 2.1);
    touchRing = exp(-wf * wf * 42.0) * uTouchStrength;
    color = mix(color, mix(uCoreGold * 1.15, vec3(1.0, 0.99, 0.96), 0.62), touchRing * 0.65);
  }

  color = mix(color, mix(uRimAqua * 1.18, vec3(0.98, 1.0, 0.99), 0.35), clamp(vShimmerVal * (0.14 + 0.34 * fresnel), 0.0, 0.46));
  color = mix(color, mix(uShadowPeriwinkle * 0.72, uAccentCoral * 1.18, 0.42), clamp(vSpikeVal * 1.35, 0.0, 0.78));
  color = mix(color, mix(uCoreGold, uAccentCoral, 0.38) * 1.10, uJoy * 0.24 * (0.45 + 0.55 * fresnel));

  // Radiant golden "aha!" crown idea-glow in Thinking
  float crownIdea = smoothstep(0.32, 0.86, vRestPos.y);
  color = mix(color, mix(uCoreGold * 1.15, vec3(1.0, 0.98, 0.85), 0.58), clamp((uThink * 0.14 + uAhaPulse * 0.55) * crownIdea, 0.0, 0.72));

  // Monotonic spring-mint acoustic shimmer wave in Listening
  if (uListen > 0.01) {
    float ls = uListenSide >= 0.0 ? 1.0 : -1.0;
    vec3 earRest = vec3(0.42 * ls, 0.42, 0.06);
    float dEar = length(vRestPos - earRest);
    float sonicWave = pow(0.5 + 0.5 * sin(dEar * 11.5 - uListenPhase * 11.0), 3.0);
    float sonicEnv = exp(-dEar * 0.85) * (0.22 + 0.55 * uListenPulse + 0.35 * fresnel);
    vec3 mintPulseCol = mix(uRimAqua * 1.12, vec3(0.72, 1.0, 0.95), 0.48);
    color = mix(color, mintPulseCol, clamp(uListen * sonicWave * sonicEnv * 0.85, 0.0, 0.62));
    color = mix(color, mix(uRimAqua, vec3(0.78, 1.0, 0.96), 0.38), clamp(uListen * fresnel * (0.36 + uListenPulse * 0.38), 0.0, 0.65));
  }

  // Monotonic warm coral-gold vocal cadence radiance in Speaking
  if (uSpeak > 0.01) {
    vec3 voiceCore = vec3(0.0, 0.20, 0.28);
    float dVoice = length(vRestPos - voiceCore);
    float vocalWave = pow(0.5 + 0.5 * sin(dVoice * 9.5 - uSpeakPhase * 9.0), 2.6);
    float vocalEnv = exp(-dVoice * 1.05) * (0.18 + 0.52 * uSpeakLevel);
    vec3 warmVoiceCol = mix(uCoreGold * 1.14, mix(uAccentCoral * 1.12, vec3(1.0, 0.96, 0.88), 0.5), 0.38);
    color = mix(color, warmVoiceCol, clamp(uSpeak * vocalWave * vocalEnv * 0.72, 0.0, 0.54));
    color = mix(color, mix(uCoreGold * 1.08, vec3(1.0, 0.95, 0.86), 0.42), clamp(uSpeak * fresnel * (0.22 + uSpeakLevel * 0.36), 0.0, 0.52));
  }

  // Monotonic opalescent craft workbench under-light bounce in Working
  if (uWork > 0.01) {
    vec3 craftSpot = vec3(0.0, -0.18, 0.40);
    float dCraft = length(vRestPos - craftSpot);
    float craftPulse = 0.78 + 0.22 * sin(uWorkPhase * 4.4);
    float craftBounce = exp(-dCraft * dCraft * 2.4) * craftPulse * (0.45 + 0.55 * clamp(dot(N, normalize(vec3(0.0, -0.35, 0.92))), 0.0, 1.0));
    vec3 craftLightCol = mix(uRimAqua * 1.16, mix(uCoreGold * 1.12, vec3(1.0, 0.99, 0.96), 0.52), 0.45);
    color = mix(color, craftLightCol, clamp(uWork * craftBounce * 0.52, 0.0, 0.46));
  }

  // 3. Low-Set Optical-Parallax Eyes & Rosy Cheek Blush
  if (vHeadMask > 0.05) {
    vec4 invHeadQ = vec4(-uHeadWorldQuat.xyz, uHeadWorldQuat.w);
    vec3 rdHead = quatRotate(invHeadQ, -V);

    float eyeAlpha = 0.0;
    float orbitalShade = 0.0;
    float cheekBlush = 0.0;
    vec3 eyeCol = evalChibiEyes(vHeadLocal, normalize(rdHead), eyeAlpha, orbitalShade, cheekBlush);

    color = mix(color, mix(uAccentCoral, vec3(1.0, 0.44, 0.55), 0.48), clamp(cheekBlush * 0.46, 0.0, 0.72) * vHeadMask);
    color = mix(color, mix(uShadowPeriwinkle * 0.74, uAccentCoral * 0.76, 0.32), orbitalShade * 0.18 * vHeadMask);
    color = mix(color, eyeCol, eyeAlpha * vHeadMask);
  }

  // 4. Surface-Locked Frosted-Glass Micro-Grain & Highlight Pearl Speckles
  float texPower = clamp(uStippleDensity * uStateStippleMult, 0.0, 1.4);
  if (texPower > 0.01) {
    vec3 gCoord = flowBase * 72.0 + warp * 1.5 + vec3(0.0, -uTime * 0.22, uTime * 0.12);
    float sA = snoise(gCoord);
    float sB = snoise(gCoord * 1.9 + vec3(17.3, -9.2, 5.4));

    float hiZone = clamp(wrapKey * 0.58 + fresnel * 0.45 + curGlow * 0.55 + touchRing * 0.65, 0.0, 1.0);
    float whiteSpecks = smoothstep(0.56, 0.86, sA * 0.6 + sB * 0.4) * hiZone;
    color = mix(color, vec3(1.0, 0.996, 0.988), whiteSpecks * texPower * 0.30);

    float gradBand = clamp(formShade * (1.0 - formShade) * 4.0 + fresnel * 0.50, 0.0, 1.0);
    float sand = (sA * 0.5 + sB * 0.5) * gradBand * texPower * 0.068;
    color += vec3(sand * 0.96, sand * 0.96, sand * 1.04);
  }

  if (uBackdropDarkness > 0.05) {
    vec3 deepLum = mix(
      color * 1.08 + vec3(0.05, 0.05, 0.07),
      mix(frostedPearl, uCoreGold * 1.10, 0.25),
      fresnel * 0.42
    );
    color = mix(color, min(deepLum, vec3(0.98)), uBackdropDarkness * 0.52);
  }

  color = adjustSat(color, uSaturation);

  float finalAlpha = clamp(uPresenceAlpha, 0.0, 1.0);
  fragColor = vec4(color * finalAlpha, finalAlpha);
}
`;
