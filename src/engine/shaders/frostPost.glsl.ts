import { GLSL_NOISE_AND_MATH } from './noise.glsl';

export const FULLSCREEN_QUAD_VERTEX = /* glsl */ `
out vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

/**
 * Separable 9-tap Optical Frost Diffusion blur with subtle prismatic chromatic dispersion.
 */
export const FROST_BLUR_FRAGMENT = /* glsl */ `
out vec4 fragColor;
in vec2 vUv;

uniform sampler2D tSource;
uniform vec2 uTexelSize;
uniform vec2 uDirection;
uniform float uRadius;
uniform float uChromatic;

void main() {
  const float w0 = 0.20416368871516755;
  const float w1 = 0.18017382291138087;
  const float w2 = 0.1238315368057753;
  const float w3 = 0.0662822452863612;
  const float w4 = 0.02763055063889883;

  vec2 stepVec = uDirection * uTexelSize * uRadius;
  vec2 caOffset = uDirection * uTexelSize * uChromatic;

  vec4 acc = vec4(0.0);
  vec4 c0 = texture(tSource, vUv);
  float r0 = texture(tSource, vUv - caOffset).r;
  float b0 = texture(tSource, vUv + caOffset).b;
  acc += vec4(mix(c0.r, r0, 0.55), c0.g, mix(c0.b, b0, 0.55), c0.a) * w0;

  vec2 o1 = stepVec * 1.4;
  vec2 o2 = stepVec * 3.1;
  vec2 o3 = stepVec * 5.0;
  vec2 o4 = stepVec * 7.2;

  acc += (texture(tSource, vUv + o1) + texture(tSource, vUv - o1)) * w1;
  acc += (texture(tSource, vUv + o2) + texture(tSource, vUv - o2)) * w2;
  acc += (texture(tSource, vUv + o3) + texture(tSource, vUv - o3)) * w3;
  acc += (texture(tSource, vUv + o4) + texture(tSource, vUv - o4)) * w4;

  fragColor = acc;
}
`;

/**
 * Frosted-Glass Optical Diffusion Composite & 24fps Fine Analog Film Grain.
 */
export const COMPOSITE_FROST_FRAGMENT = /* glsl */ `
out vec4 fragColor;
in vec2 vUv;

uniform sampler2D tBodyColor;
uniform sampler2D tFrostMed;
uniform sampler2D tFrostWide;

uniform vec2 uResolution;
uniform float uPixelRatio;
uniform float uTime;
uniform vec3 uBackdropColor;
uniform float uBackdropDarkness;

uniform float uOpticalFrost;
uniform float uStateFrostMult;
uniform float uFilmGrain;
uniform float uFramingFull;
uniform vec2 uGroundUv;
uniform float uGroundScale;
uniform float uReleaseWave;
uniform float uReleaseStrength;

uniform vec3 uRimAqua;
uniform vec3 uShadowPeriwinkle;

${GLSL_NOISE_AND_MATH}

void main() {
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 centered = (vUv - 0.5) * vec2(aspect, 1.0);
  float radialDist = length(centered);

  // 1. Clean Scandinavian Luminous Studio Backdrop
  vec3 bg = uBackdropColor;
  if (uBackdropDarkness > 0.04) {
    float studioGlow = exp(-radialDist * radialDist * 1.45);
    bg = mix(
      bg * (0.94 + 0.06 * (1.0 - uBackdropDarkness)),
      bg + vec3(0.08, 0.10, 0.12) * uBackdropDarkness,
      studioGlow * 0.72
    );
  }

  // Whisper-soft atmospheric ground light gliding smoothly beneath the chibi's feet
  if (uFramingFull > 0.05) {
    vec2 floorP = (vUv - uGroundUv) * vec2(aspect * 4.4, 24.0) / max(uGroundScale, 0.55);
    float floorMist = exp(-dot(floorP, floorP)) * uFramingFull;
    vec3 mistTone = mix(mix(uShadowPeriwinkle, uRimAqua, 0.55), vec3(0.94, 0.97, 1.0), uBackdropDarkness * 0.55);
    bg = mix(bg, mistTone, floorMist * mix(0.085, 0.12, uBackdropDarkness));
  }

  // 2. Frosted Acrylic Glass Optical Diffusion (figure's own palette, zero artificial halo ring)
  vec4 sharpBody = texture(tBodyColor, vUv);
  vec4 frostMed = texture(tFrostMed, vUv);
  vec4 frostWide = texture(tFrostWide, vUv);

  float frostAmt = clamp(uOpticalFrost * uStateFrostMult, 0.0, 1.45);
  float frostNorm = clamp(frostAmt, 0.0, 1.0);

  vec2 radialDir = normalize(centered + vec2(1e-5)) * (1.8 / max(uResolution.y, 1.0)) * frostAmt;
  float haloR = texture(tFrostMed, vUv - radialDir * 1.35).r;
  float haloB = texture(tFrostMed, vUv + radialDir * 1.35).b;
  vec4 frostMedPrism = vec4(
    mix(frostMed.r, haloR, 0.45),
    frostMed.g,
    mix(frostMed.b, haloB, 0.45),
    frostMed.a
  );

  float coreMask = smoothstep(0.08, 0.88, sharpBody.a);
  float edgeFrostMix = mix(clamp(0.45 + frostNorm * 0.42, 0.0, 0.88), clamp(frostNorm * 0.34, 0.0, 0.42), coreMask);
  vec4 bodyPremult = mix(sharpBody, frostMedPrism, edgeFrostMix);

  vec3 compColor = bg;

  vec4 softFeather = frostWide * clamp(0.06 + frostAmt * 0.16, 0.0, 0.28) * (1.0 - coreMask * 0.82);
  compColor = compColor * (1.0 - clamp(softFeather.a, 0.0, 0.45)) + softFeather.rgb;
  compColor = compColor * (1.0 - clamp(bodyPremult.a, 0.0, 1.0)) + bodyPremult.rgb;

  // Release expanding pearlescent light ring
  if (uReleaseStrength > 0.002) {
    float waveR = uReleaseWave * 0.68;
    float dWave = abs(radialDist - waveR);
    float shimmerBand = exp(-dWave * dWave * 240.0) * uReleaseStrength;
    vec3 shimmerTint = mix(uRimAqua, vec3(1.0, 0.99, 0.97), 0.58);
    compColor = mix(compColor, shimmerTint, shimmerBand * (0.20 + 0.35 * max(bodyPremult.a, frostWide.a)));
  }

  // 3. 24fps Fine Analog Photographic Film Grain
  if (uFilmGrain > 0.005) {
    float filmTick = floor(uTime * 24.0);
    vec2 gCoord = floor(gl_FragCoord.xy / max(uPixelRatio * 0.75, 1.0));
    float gMono = ign(gCoord + vec2(filmTick * 17.3, filmTick * 31.7)) - 0.5;
    float gTint = ign(gCoord + vec2(filmTick * 23.1 + 51.0, filmTick * 11.9)) - 0.5;
    vec3 grainVec = vec3(gMono + gTint * 0.18, gMono, gMono - gTint * 0.18);

    float figMask = clamp(max(sharpBody.a, frostWide.a) * 1.25, 0.0, 1.0);
    float grainEnv = mix(0.08 + 0.28 * uBackdropDarkness, 1.0, figMask);
    compColor += grainVec * (uFilmGrain * 0.068 * grainEnv);
  }

  fragColor = vec4(clamp(compColor, 0.0, 1.0), 1.0);
}
`;
