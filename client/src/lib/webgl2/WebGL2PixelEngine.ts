/**
 * WebGL2PixelEngine.ts — Native `#version 300 es` Multi-Pass WebGL2 HD-2D Pixel Art GPU Renderer
 *
 * Implements a true hardware-accelerated 3-pass WebGL2 pipeline inspired by `xikhar/pixelcore`:
 *   Pass 1 (Bright-Pass Extract FBO): Extracts luminous emissive pixels (lanterns, fireplaces,
 *          neon signs, spells, bioluminescence) into a half-res GPU framebuffer.
 *   Pass 2 (Dual-Pass Separable Kawase GPU Bloom): Ping-pongs bloom FBOs horizontally & vertically
 *          for wide, velvety, zero-lag hardware halation.
 *   Pass 3 (Pixelcore Master HD-2D Composite & Present):
 *          - Crisp `NEAREST`-filtered pixel-art sampling (zero blurry upscaling!)
 *          - Real-time GPU Sobel 3×3 micro-normal relief lighting (gives bricks, wood planks,
 *            foliage & sprites tangible HD-2D bevel depth!)
 *          - Quantized Pixelcore bloom + 4×4 Bayer ordered dithering (eliminates muddy gradients!)
 *          - Animated GPU water-band ripple & specular shimmer for coastal/river scenes
 *          - Subtle diagonal volumetric GPU light shafts
 *          - Cool-shadow / warm-highlight filmic grade + subtle horror edge chromatic aberration
 */

import type { WebGL2SceneShaderParams } from './webgl2Config';
import {
  EMPTY_LUT,
  EMPTY_TRANSITION,
  type WebGL2LutRamp,
  type WebGL2TransitionUniforms,
} from './webgl2EffectsState';

const FULLSCREEN_VERT = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  // Fullscreen triangle covering clip space [-1, 1] with 3 vertices (no VBO needed!)
  vec2 pos = vec2((gl_VertexID & 1) * 4 - 1, (gl_VertexID & 2) * 2 - 1);
  vUv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.0, 1.0);
}
`;

const BLOOM_EXTRACT_FRAG = `#version 300 es
precision highp float;
uniform sampler2D uScene;
uniform float uThreshold;
in vec2 vUv;
out vec4 fragColor;

void main() {
  // Flip Y because Canvas2D row 0 is top while WebGL UV 0 is bottom
  vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
  vec4 src = texture(uScene, uv);
  vec3 c = src.rgb * src.a;
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float maxCh = max(c.r, max(c.g, c.b));
  float minCh = min(c.r, min(c.g, c.b));
  float sat = maxCh - minCh;
  // Pixelcore emissive isolation:
  // Only bloom genuinely vivid light sources (lanterns, fire, neon, spells, bioluminescence) —
  // suppress flat desaturated white/cream walls, clouds, snow & sunlit sand so daytime stays crisp!
  float chromaGate = smoothstep(0.14, 0.42, sat);
  float ultraPeak = smoothstep(0.95, 0.995, luma) * 0.45;
  float emissiveWeight = max(chromaGate, ultraPeak);
  float energy = luma * 0.58 + maxCh * 0.42;
  float knee = 0.14;
  float soft = smoothstep(uThreshold - knee, uThreshold + knee, energy);
  vec3 emissive = c * soft * emissiveWeight * (0.75 + sat * 0.85);
  fragColor = vec4(emissive, 1.0);
}
`;

const BLOOM_BLUR_FRAG = `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform vec2 uDir;
in vec2 vUv;
out vec4 fragColor;

void main() {
  // 9-tap separable Gaussian/Kawase kernel for wide silky GPU bloom
  vec3 sum = texture(uTex, vUv).rgb * 0.227027;
  sum += texture(uTex, vUv + uDir * 1.384615).rgb * 0.316216;
  sum += texture(uTex, vUv - uDir * 1.384615).rgb * 0.316216;
  sum += texture(uTex, vUv + uDir * 3.230769).rgb * 0.070270;
  sum += texture(uTex, vUv - uDir * 3.230769).rgb * 0.070270;
  fragColor = vec4(sum, 1.0);
}
`;

const MASTER_COMPOSITE_FRAG = `#version 300 es
precision highp float;

uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform vec2 uSrcSize;
uniform vec2 uOutSize;
uniform vec4 uUvRect;         // xy = top-down UV origin, zw = top-down UV span (object-fit / object-position)
uniform float uTime;

uniform float uBloomStrength;
uniform float uBloomSteps;
uniform float uReliefStrength;
uniform vec2 uLightDir;
uniform vec3 uShadowTint;
uniform vec3 uHighlightTint;
uniform float uContrast;
uniform float uSaturation;
uniform float uVignette;
uniform float uChromaticAberration;
uniform vec3 uWaterBand;      // x=minY, y=maxY, z=strength (in top-down UV)
uniform float uGodRayStrength;
uniform vec3 uGodRayColor;
uniform float uBayerDither;

// LutLight2D 3-stop palette-preserving ramp
uniform vec3 uLutShadow;
uniform vec3 uLutMid;
uniform vec3 uLutHighlight;
uniform float uLutStrength;

// Optional retro pixel CRT scanline/phosphor filter (0 = off, 0.42 = subtle, 0.85 = classic)
uniform float uCrtStrength;

// Universal-Transition-Shader (8 true-pixel retro recipes, CC0-inspired)
uniform int uTransType;
uniform float uTransProgress;
uniform vec2 uTransOrigin;
uniform vec3 uTransFill;
uniform vec3 uTransEdge;

in vec2 vUv;
out vec4 fragColor;

// 4x4 Ordered Bayer Dither Matrix (Pixelcore exact signature!)
float bayer4(vec2 px) {
  int x = int(floor(px.x)) & 3;
  int y = int(floor(px.y)) & 3;
  int idx = y * 4 + x;
  const float m[16] = float[16](
     0.0,  8.0,  2.0, 10.0,
    12.0,  4.0, 14.0,  6.0,
     3.0, 11.0,  1.0,  9.0,
    15.0,  7.0, 13.0,  5.0
  );
  return (m[idx] + 0.5) / 16.0 - 0.5;
}

float lumaOf(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

void main() {
  // Top-down UV matching Canvas2D coordinate space, mapped through CSS object-fit / object-position
  vec2 outUv = vec2(vUv.x, 1.0 - vUv.y);
  vec2 uv = uUvRect.xy + outUv * uUvRect.zw;
  // Clip out-of-bounds pixels to transparent black for object-fit: contain / scale-down
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    fragColor = vec4(0.0);
    return;
  }
  vec2 texel = 1.0 / max(uSrcSize, vec2(1.0));
  // Pixel-grid coordinate on logical source pixel art
  vec2 gridPx = floor(uv * uSrcSize);

  // 1. Optional GPU Animated Water-Band Pixel Ripple Distortion (coastal/lagoon/river scenes)
  vec2 sampleUv = uv;
  float waterSparkle = 0.0;
  if (uWaterBand.z > 0.001 && uv.y >= uWaterBand.x && uv.y <= uWaterBand.y) {
    float bandFade = smoothstep(uWaterBand.x, uWaterBand.x + 0.03, uv.y)
                   * (1.0 - smoothstep(uWaterBand.y - 0.03, uWaterBand.y, uv.y));
    float rowWave = sin(gridPx.y * 0.38 + uTime * 2.4 + sin(gridPx.x * 0.04) * 2.0);
    // Quantize ripple shift to whole source pixels so pixel art stays razor-crisp!
    float pxShift = floor(rowWave * 1.35 * uWaterBand.z * bandFade + 0.5);
    sampleUv.x = clamp(uv.x + pxShift * texel.x, texel.x, 1.0 - texel.x);
    float crest = smoothstep(0.76, 0.98, sin(gridPx.x * 0.14 - uTime * 1.9 + gridPx.y * 0.52) * rowWave);
    waterSparkle = crest * bandFade * uWaterBand.z * 0.11;
  }

  // 2. Sample Crisp Source Pixel Art (with optional subtle edge chromatic aberration for horror scenes)
  vec4 src = texture(uScene, sampleUv);
  float srcAlpha = clamp(src.a, 0.0, 1.0);
  vec3 baseCol;
  if (uChromaticAberration > 0.00005) {
    vec2 centered = uv - 0.5;
    float edgeFactor = dot(centered, centered) * 2.8;
    vec2 caOff = centered * uChromaticAberration * edgeFactor;
    float r = texture(uScene, clamp(sampleUv + caOff, 0.0, 1.0)).r;
    float g = src.g;
    float b = texture(uScene, clamp(sampleUv - caOff, 0.0, 1.0)).b;
    baseCol = vec3(r, g, b);
  } else {
    baseCol = src.rgb;
  }

  // 3. GPU Sobel 3x3 Micro-Normal Relief Lighting (gives pixel bricks, planks & sprites HD-2D tactile depth!)
  if (uReliefStrength > 0.001 && srcAlpha > 0.001) {
    vec4 sL = texture(uScene, sampleUv + vec2(-texel.x, 0.0));
    vec4 sR = texture(uScene, sampleUv + vec2( texel.x, 0.0));
    vec4 sU = texture(uScene, sampleUv + vec2(0.0, -texel.y));
    vec4 sD = texture(uScene, sampleUv + vec2(0.0,  texel.y));
    float lL = lumaOf(sL.rgb) * sL.a;
    float lR = lumaOf(sR.rgb) * sR.a;
    float lU = lumaOf(sU.rgb) * sU.a;
    float lD = lumaOf(sD.rgb) * sD.a;
    vec2 grad = vec2(lL - lR, lU - lD);
    // Clamp high-contrast UI/text borders softly so text never halos harshly
    float gradMag = length(grad);
    float edgeGuard = 1.0 - smoothstep(0.32, 0.68, gradMag);
    float ndotl = clamp(dot(grad, uLightDir) * 2.4, -0.45, 0.55) * edgeGuard;
    baseCol *= (1.0 + ndotl * uReliefStrength);
  }

  // Add subtle water crest specular glint
  baseCol += vec3(0.75, 0.94, 1.0) * waterSparkle * srcAlpha;

  // 4. Pixelcore Cool-Shadow / Warm-Highlight Color Grade
  float luma = lumaOf(baseCol);
  float shadowMask = pow(max(1e-5, 1.0 - clamp(luma, 0.0, 1.0)), 1.6);
  float hiMask = smoothstep(0.45, 0.95, luma);
  vec3 graded = baseCol;
  // Cool indigo/plum shadow lift (prevents muddy grey darks!)
  graded = mix(graded, graded + uShadowTint * 0.45, shadowMask * 0.55);
  // Warm highlight kiss
  graded = mix(graded, graded * uHighlightTint, hiMask * 0.65);

  // Subtle saturation & contrast polish
  float gLuma = lumaOf(graded);
  graded = mix(vec3(gLuma), graded, uSaturation);
  graded = (graded - 0.5) * uContrast + 0.5;
  graded = clamp(graded, 0.0, 1.0);

  // 4B. LutLight2D Palette-Preserving 3-Stop Biome Color Ramp
  if (uLutStrength > 0.001) {
    float lutLuma = clamp(lumaOf(graded), 0.0, 1.0);
    // Stepped 10-band luminance lookup with micro Bayer dither keeps pixel ramps clean
    float qLuma = clamp((floor(lutLuma * 10.0 + bayer4(gridPx) * 0.4 + 0.5)) / 10.0, 0.0, 1.0);
    vec3 rampCol = qLuma < 0.5
      ? mix(uLutShadow, uLutMid, qLuma * 2.0)
      : mix(uLutMid, uLutHighlight, (qLuma - 0.5) * 2.0);
    // Blend while preserving original luminance & high-chroma emissives
    float satKeep = max(graded.r, max(graded.g, graded.b)) - min(graded.r, min(graded.g, graded.b));
    float lutWeight = uLutStrength * (1.0 - satKeep * 0.35);
    vec3 tinted = mix(graded, graded * (0.62 + rampCol * 0.72) + rampCol * 0.14, lutWeight);
    graded = clamp(tinted, 0.0, 1.0);
  }

  // 5. Pixelcore Quantized GPU Bloom (separable FBO bloom + Bayer stepped levels!)
  vec2 bloomUv = vec2(uv.x, 1.0 - uv.y);
  vec3 bloom = texture(uBloom, bloomUv).rgb;
  float bDith = bayer4(gridPx);
  if (uBloomSteps > 1.5) {
    float bLuma = max(0.0001, lumaOf(bloom));
    float stepped = floor((bLuma * uBloomSteps) + bDith * 0.65 + 0.5) / uBloomSteps;
    bloom *= min(2.5, stepped / bLuma);
  }
  // Screen-like gentle additive blend so bloom never blows out highlights to ugly flat white
  // Gate by srcAlpha so transparent pixels remain strictly transparent
  vec3 bloomAdd = bloom * uBloomStrength * (1.0 - graded * 0.42) * srcAlpha;
  graded = clamp(graded + bloomAdd, 0.0, 1.0);

  // 6. Subtle Diagonal GPU Volumetric Light Shafts (pixel-dithered, gentle atmospheric sheen)
  if (uGodRayStrength > 0.001) {
    float diag = uv.x * 5.2 - uv.y * 2.4;
    float rayA = 0.5 + 0.5 * sin(diag * 3.14159 + uTime * 0.22);
    float rayB = 0.5 + 0.5 * sin(diag * 7.4 - uTime * 0.14 + 1.3);
    float shaft = pow(max(1e-5, rayA * 0.65 + rayB * 0.35), 3.2);
    float topFade = (1.0 - smoothstep(0.1, 0.95, uv.y)) * smoothstep(0.0, 0.18, uv.x);
    float steppedShaft = floor(shaft * topFade * 5.0 + bDith * 0.5 + 0.5) / 5.0;
    graded = clamp(graded + uGodRayColor * steppedShaft * uGodRayStrength * srcAlpha, 0.0, 1.0);
  }

  // 7. Crisp Stepped Cinema Vignette
  if (uVignette > 0.001) {
    vec2 vc = (uv - 0.5) * vec2(1.15, 1.05);
    float dist = dot(vc, vc);
    float vig = smoothstep(0.24, 0.86, dist);
    float steppedVig = floor(vig * 6.0 + bDith * 0.45 + 0.5) / 6.0;
    graded *= (1.0 - steppedVig * uVignette * srcAlpha);
  }

  // 8. Final subtle 4x4 Bayer micro-dither for crisp 16-bit Pixelcore cohesion
  if (uBayerDither > 0.0001) {
    graded = clamp(graded + bDith * uBayerDither * srcAlpha, 0.0, 1.0);
  }

  // 8B. Optional Crisp Pixel-Row CRT Filter (logical pixel rows, Nyquist-attenuated against Moiré!)
  if (uCrtStrength > 0.001) {
    float logicalRows = max(1.0, uSrcSize.y * 0.5);
    // Quarter-cycle phase shift aligns pixel centers at 720p (2 out px / logical row) to exact
    // alternating bright/dark peaks and gives uniform 3-px rows at 1080p with zero period-3 Moiré!
    float scanWave = 0.5 + 0.5 * cos((uv.y * logicalRows - 0.25) * 6.2831853);
    float outSpanY = max(1.0, uOutSize.y / max(uUvRect.w, 0.001));
    float nyquistGain = smoothstep(logicalRows * 1.1, logicalRows * 2.0, outSpanY);
    float scanMask = 1.0 - (1.0 - scanWave) * (0.22 * uCrtStrength * nyquistGain);
    // Subtle RGB phosphor aperture grille aligned to output pixels
    float subX = mod(floor(gl_FragCoord.x), 3.0);
    vec3 grille = vec3(
      subX < 0.5 ? 1.04 : 0.97,
      (subX >= 0.5 && subX < 1.5) ? 1.04 : 0.97,
      subX >= 1.5 ? 1.04 : 0.97
    );
    graded *= mix(vec3(1.0), grille, 0.55 * uCrtStrength * srcAlpha);
    graded *= mix(1.0, scanMask, srcAlpha);
    // Gentle arcade bezel vignette around outer corners
    vec2 crtC = (uv - 0.5) * 2.0;
    float corner = dot(crtC * crtC, crtC * crtC);
    graded *= (1.0 - smoothstep(0.55, 1.45, corner) * 0.24 * uCrtStrength * srcAlpha);
    graded = clamp(graded, 0.0, 1.0);
  }

  // 9. Universal-Transition-Shader (8 True-Pixel Retro Wipes, quantized to logical pixel blocks!)
  float outAlpha = srcAlpha;
  if (uTransType > 0 && uTransProgress > 0.001) {
    float p = clamp(uTransProgress, 0.0, 1.0);
    // Quantize transition sampling to crisp 4x4 logical pixel blocks for authentic 16-bit edges
    vec2 qPx = floor(gridPx / 4.0) * 4.0 + 2.0;
    vec2 qUv = qPx / max(uSrcSize, vec2(1.0));
    float aspect = uSrcSize.x / max(uSrcSize.y, 1.0);
    float threshold = 1.0;

    if (uTransType == 1) {
      // 1: Diamond Grid (classic GBA/SNES staggered diamond checkerboard sweep)
      float cellSize = 24.0;
      vec2 cellUv = fract(qPx / cellSize) - 0.5;
      float diamond = abs(cellUv.x) + abs(cellUv.y); // 0 at center, 1 at corners
      float sweep = (qUv.x * 0.65 + qUv.y * 0.35);
      threshold = diamond * 0.55 + sweep * 0.45;
    } else if (uTransType == 2) {
      // 2: Pixel Iris (pixelated circular aperture centered on uTransOrigin)
      vec2 d = (qUv - uTransOrigin) * vec2(aspect, 1.0);
      float maxDist = length(vec2(max(uTransOrigin.x, 1.0 - uTransOrigin.x) * aspect, max(uTransOrigin.y, 1.0 - uTransOrigin.y)));
      threshold = 1.0 - clamp(length(d) / max(0.001, maxDist), 0.0, 1.0);
    } else if (uTransType == 3) {
      // 3: Pixel Dissolve (4x4 ordered Bayer matrix sand/stardust dissolve)
      float bVal = bayer4(floor(gridPx / 3.0)) + 0.5;
      threshold = clamp(bVal * 0.82 + qUv.y * 0.18, 0.0, 1.0);
    } else if (uTransType == 4) {
      // 4: Pixel Blinds (stepped horizontal venetian shutter)
      float band = fract(qUv.y * 12.0);
      threshold = clamp(band * 0.72 + qUv.x * 0.28, 0.0, 1.0);
    } else if (uTransType == 5) {
      // 5: Pixel Clock (radial radar sweep from 12 o'clock)
      vec2 d = qUv - uTransOrigin;
      float ang = (dot(d, d) < 1e-8) ? 0.0 : atan(d.x, -d.y); // -PI..PI, 0 at top
      float normAng = fract(ang / 6.2831853 + 1.0);
      threshold = normAng;
    } else if (uTransType == 6) {
      // 6: Pixel Curtain (symmetrical twin stage curtains)
      float edgeDist = min(qUv.x, 1.0 - qUv.x) * 2.0; // 0 at sides, 1 at center
      threshold = clamp(edgeDist * 0.88 + abs(qUv.y - 0.5) * 0.24, 0.0, 1.0);
    } else if (uTransType == 7) {
      // 7: Pixel Zigzag (arcade sawtooth battle wipe)
      float tooth = abs(fract(qUv.y * 10.0) - 0.5) * 0.22;
      threshold = clamp(qUv.x * 0.82 + tooth, 0.0, 1.0);
    } else {
      // 8: Pixel Star (8-point star iris burst)
      vec2 d = (qUv - uTransOrigin) * vec2(aspect, 1.0);
      float r = length(d);
      float a = (r < 1e-5) ? 0.0 : atan(d.y, d.x);
      float starWave = 0.78 + 0.22 * cos(a * 5.0 - p * 2.6);
      float maxCorner = length(vec2(max(uTransOrigin.x, 1.0 - uTransOrigin.x) * aspect, max(uTransOrigin.y, 1.0 - uTransOrigin.y)));
      float maxDist = maxCorner / 0.56;
      threshold = 1.0 - clamp(r / max(0.001, maxDist * starWave), 0.0, 1.0);
    }

    // Map p smoothly across [0, 1] with a bright 1-band accent frontier!
    float cutoff = p * 1.08;
    float edgeBand = 0.055;
    if (threshold <= cutoff) {
      if (p < 0.992 && threshold > cutoff - edgeBand) {
        graded = mix(uTransEdge, vec3(1.0), 0.25);
      } else {
        graded = uTransFill;
      }
      outAlpha = 1.0;
    }
  }

  // Output premultiplied alpha matching WebGL2 context (premultipliedAlpha: true)
  fragColor = vec4(graded * outAlpha, outAlpha);
}
`;

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const sh = gl.createShader(type);
  if (!sh) throw new Error('WebGL2: failed to create shader');
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh) || 'unknown compile error';
    gl.deleteShader(sh);
    throw new Error(`WebGL2 shader compile error: ${log}`);
  }
  return sh;
}

function createProgram(gl: WebGL2RenderingContext, vertSrc: string, fragSrc: string): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertSrc);
  let fs: WebGLShader | null = null;
  try {
    fs = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
    const prog = gl.createProgram();
    if (!prog) throw new Error('WebGL2: failed to create program');
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(prog) || 'unknown link error';
      gl.deleteProgram(prog);
      throw new Error(`WebGL2 program link error: ${log}`);
    }
    return prog;
  } finally {
    gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
  }
}

interface BloomTarget {
  fbo: WebGLFramebuffer;
  tex: WebGLTexture;
  w: number;
  h: number;
}

function createBloomTarget(gl: WebGL2RenderingContext, w: number, h: number): BloomTarget {
  const tex = gl.createTexture();
  const fbo = gl.createFramebuffer();
  if (!tex || !fbo) {
    if (tex) gl.deleteTexture(tex);
    if (fbo) gl.deleteFramebuffer(fbo);
    throw new Error('WebGL2: failed to create bloom target');
  }

  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);

  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.bindTexture(gl.TEXTURE_2D, null);
  if (status !== gl.FRAMEBUFFER_COMPLETE) {
    gl.deleteFramebuffer(fbo);
    gl.deleteTexture(tex);
    throw new Error(`WebGL2: bloom framebuffer incomplete (0x${status.toString(16)})`);
  }

  return { fbo, tex, w, h };
}

function safeFinite(v: number, fallback: number): number {
  return Number.isFinite(v) ? v : fallback;
}

export class WebGL2PixelEngine {
  private readonly canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private sceneTex: WebGLTexture | null = null;
  private srcW = 0;
  private srcH = 0;

  private extractProg: WebGLProgram | null = null;
  private blurProg: WebGLProgram | null = null;
  private compositeProg: WebGLProgram | null = null;

  private bloomA: BloomTarget | null = null;
  private bloomB: BloomTarget | null = null;

  private uExtractScene: WebGLUniformLocation | null = null;
  private uExtractThreshold: WebGLUniformLocation | null = null;

  private uBlurTex: WebGLUniformLocation | null = null;
  private uBlurDir: WebGLUniformLocation | null = null;

  private uCompScene: WebGLUniformLocation | null = null;
  private uCompBloom: WebGLUniformLocation | null = null;
  private uCompSrcSize: WebGLUniformLocation | null = null;
  private uCompOutSize: WebGLUniformLocation | null = null;
  private uCompUvRect: WebGLUniformLocation | null = null;
  private uCompTime: WebGLUniformLocation | null = null;
  private uCompBloomStrength: WebGLUniformLocation | null = null;
  private uCompBloomSteps: WebGLUniformLocation | null = null;
  private uCompReliefStrength: WebGLUniformLocation | null = null;
  private uCompLightDir: WebGLUniformLocation | null = null;
  private uCompShadowTint: WebGLUniformLocation | null = null;
  private uCompHighlightTint: WebGLUniformLocation | null = null;
  private uCompContrast: WebGLUniformLocation | null = null;
  private uCompSaturation: WebGLUniformLocation | null = null;
  private uCompVignette: WebGLUniformLocation | null = null;
  private uCompCA: WebGLUniformLocation | null = null;
  private uCompWaterBand: WebGLUniformLocation | null = null;
  private uCompGodRayStrength: WebGLUniformLocation | null = null;
  private uCompGodRayColor: WebGLUniformLocation | null = null;
  private uCompBayerDither: WebGLUniformLocation | null = null;
  private uCompLutShadow: WebGLUniformLocation | null = null;
  private uCompLutMid: WebGLUniformLocation | null = null;
  private uCompLutHighlight: WebGLUniformLocation | null = null;
  private uCompLutStrength: WebGLUniformLocation | null = null;
  private uCompCrtStrength: WebGLUniformLocation | null = null;
  private uCompTransType: WebGLUniformLocation | null = null;
  private uCompTransProgress: WebGLUniformLocation | null = null;
  private uCompTransOrigin: WebGLUniformLocation | null = null;
  private uCompTransFill: WebGLUniformLocation | null = null;
  private uCompTransEdge: WebGLUniformLocation | null = null;

  private contextLost = false;
  private disposed = false;
  private maxTexSize = 2048;
  private maxViewportW = 2048;
  private maxViewportH = 2048;
  public rendererName = 'WebGL2 GPU';

  constructor(outputCanvas: HTMLCanvasElement) {
    this.canvas = outputCanvas;
    this.init();
    this.canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false);
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
    this.bloomA = null;
    this.bloomB = null;
  };

  private handleContextRestored = () => {
    if (this.disposed) return;
    this.contextLost = false;
    this.init();
  };

  public get isReady(): boolean {
    return Boolean(!this.disposed && !this.contextLost && this.gl && this.compositeProg && this.sceneTex);
  }

  private init(): void {
    this.bloomA = null;
    this.bloomB = null;
    this.vao = null;
    this.sceneTex = null;
    this.extractProg = null;
    this.blurProg = null;
    this.compositeProg = null;
    this.srcW = 0;
    this.srcH = 0;

    const gl = this.canvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    });
    if (!gl || gl.isContextLost()) {
      this.gl = null;
      this.contextLost = Boolean(gl);
      return;
    }

    try {
      this.gl = gl;
      const rawMaxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE);
      this.maxTexSize =
        typeof rawMaxTex === 'number' && Number.isFinite(rawMaxTex) && rawMaxTex >= 256
          ? Math.floor(rawMaxTex)
          : 2048;
      const rawMaxVp = gl.getParameter(gl.MAX_VIEWPORT_DIMS);
      const vpW =
        rawMaxVp && typeof rawMaxVp.length === 'number' && rawMaxVp.length >= 2
          ? Number(rawMaxVp[0])
          : NaN;
      const vpH =
        rawMaxVp && typeof rawMaxVp.length === 'number' && rawMaxVp.length >= 2
          ? Number(rawMaxVp[1])
          : NaN;
      this.maxViewportW = Number.isFinite(vpW) && vpW >= 16 ? Math.floor(vpW) : this.maxTexSize;
      this.maxViewportH = Number.isFinite(vpH) && vpH >= 16 ? Math.floor(vpH) : this.maxTexSize;
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        const rawName = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL);
        if (typeof rawName === 'string' && rawName.trim()) {
          this.rendererName = rawName.trim().slice(0, 256);
        }
      }

      this.vao = gl.createVertexArray();
      this.sceneTex = gl.createTexture();
      if (!this.vao || !this.sceneTex) {
        throw new Error('WebGL2: failed to allocate VAO or scene texture');
      }
      gl.bindTexture(gl.TEXTURE_2D, this.sceneTex);
      // Crisp NEAREST filtering preserves exact 16-bit pixel edges!
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindTexture(gl.TEXTURE_2D, null);

      this.extractProg = createProgram(gl, FULLSCREEN_VERT, BLOOM_EXTRACT_FRAG);
      this.blurProg = createProgram(gl, FULLSCREEN_VERT, BLOOM_BLUR_FRAG);
      this.compositeProg = createProgram(gl, FULLSCREEN_VERT, MASTER_COMPOSITE_FRAG);

      this.uExtractScene = gl.getUniformLocation(this.extractProg, 'uScene');
      this.uExtractThreshold = gl.getUniformLocation(this.extractProg, 'uThreshold');

      this.uBlurTex = gl.getUniformLocation(this.blurProg, 'uTex');
      this.uBlurDir = gl.getUniformLocation(this.blurProg, 'uDir');

      this.uCompScene = gl.getUniformLocation(this.compositeProg, 'uScene');
      this.uCompBloom = gl.getUniformLocation(this.compositeProg, 'uBloom');
      this.uCompSrcSize = gl.getUniformLocation(this.compositeProg, 'uSrcSize');
      this.uCompOutSize = gl.getUniformLocation(this.compositeProg, 'uOutSize');
      this.uCompUvRect = gl.getUniformLocation(this.compositeProg, 'uUvRect');
      this.uCompTime = gl.getUniformLocation(this.compositeProg, 'uTime');
      this.uCompBloomStrength = gl.getUniformLocation(this.compositeProg, 'uBloomStrength');
      this.uCompBloomSteps = gl.getUniformLocation(this.compositeProg, 'uBloomSteps');
      this.uCompReliefStrength = gl.getUniformLocation(this.compositeProg, 'uReliefStrength');
      this.uCompLightDir = gl.getUniformLocation(this.compositeProg, 'uLightDir');
      this.uCompShadowTint = gl.getUniformLocation(this.compositeProg, 'uShadowTint');
      this.uCompHighlightTint = gl.getUniformLocation(this.compositeProg, 'uHighlightTint');
      this.uCompContrast = gl.getUniformLocation(this.compositeProg, 'uContrast');
      this.uCompSaturation = gl.getUniformLocation(this.compositeProg, 'uSaturation');
      this.uCompVignette = gl.getUniformLocation(this.compositeProg, 'uVignette');
      this.uCompCA = gl.getUniformLocation(this.compositeProg, 'uChromaticAberration');
      this.uCompWaterBand = gl.getUniformLocation(this.compositeProg, 'uWaterBand');
      this.uCompGodRayStrength = gl.getUniformLocation(this.compositeProg, 'uGodRayStrength');
      this.uCompGodRayColor = gl.getUniformLocation(this.compositeProg, 'uGodRayColor');
      this.uCompBayerDither = gl.getUniformLocation(this.compositeProg, 'uBayerDither');
      this.uCompLutShadow = gl.getUniformLocation(this.compositeProg, 'uLutShadow');
      this.uCompLutMid = gl.getUniformLocation(this.compositeProg, 'uLutMid');
      this.uCompLutHighlight = gl.getUniformLocation(this.compositeProg, 'uLutHighlight');
      this.uCompLutStrength = gl.getUniformLocation(this.compositeProg, 'uLutStrength');
      this.uCompCrtStrength = gl.getUniformLocation(this.compositeProg, 'uCrtStrength');
      this.uCompTransType = gl.getUniformLocation(this.compositeProg, 'uTransType');
      this.uCompTransProgress = gl.getUniformLocation(this.compositeProg, 'uTransProgress');
      this.uCompTransOrigin = gl.getUniformLocation(this.compositeProg, 'uTransOrigin');
      this.uCompTransFill = gl.getUniformLocation(this.compositeProg, 'uTransFill');
      this.uCompTransEdge = gl.getUniformLocation(this.compositeProg, 'uTransEdge');

      this.srcW = 0;
      this.srcH = 0;
    } catch (err) {
      console.warn('[WebGL2PixelEngine] init failed, falling back to 2D:', err);
      if (!gl.isContextLost()) {
        try {
          if (this.sceneTex) gl.deleteTexture(this.sceneTex);
          if (this.vao) gl.deleteVertexArray(this.vao);
          if (this.extractProg) gl.deleteProgram(this.extractProg);
          if (this.blurProg) gl.deleteProgram(this.blurProg);
          if (this.compositeProg) gl.deleteProgram(this.compositeProg);
        } catch {
          // Ignore cleanup errors on lost or invalid context
        }
        try {
          gl.getExtension('WEBGL_lose_context')?.loseContext();
        } catch {
          // Ignore unsupported extension
        }
      }
      this.sceneTex = null;
      this.vao = null;
      this.extractProg = null;
      this.blurProg = null;
      this.compositeProg = null;
      this.bloomA = null;
      this.bloomB = null;
      this.gl = null;
    }
  }

  private destroyBloomTargets(gl: WebGL2RenderingContext): void {
    const contextAlive = !gl.isContextLost();
    if (this.bloomA) {
      if (contextAlive) {
        try {
          gl.deleteFramebuffer(this.bloomA.fbo);
          gl.deleteTexture(this.bloomA.tex);
        } catch {
          // Ignore cleanup errors on lost or invalid context
        }
      }
      this.bloomA = null;
    }
    if (this.bloomB) {
      if (contextAlive) {
        try {
          gl.deleteFramebuffer(this.bloomB.fbo);
          gl.deleteTexture(this.bloomB.tex);
        } catch {
          // Ignore cleanup errors on lost or invalid context
        }
      }
      this.bloomB = null;
    }
  }

  private ensureBloomTargets(gl: WebGL2RenderingContext, bw: number, bh: number): void {
    if (this.bloomA && this.bloomB && this.bloomA.w === bw && this.bloomA.h === bh) return;
    this.destroyBloomTargets(gl);
    try {
      this.bloomA = createBloomTarget(gl, bw, bh);
      this.bloomB = createBloomTarget(gl, bw, bh);
    } catch (err) {
      this.destroyBloomTargets(gl);
      throw err;
    }
  }

  public renderFromSource(
    sourceCanvas: HTMLCanvasElement,
    timeSec: number,
    params: WebGL2SceneShaderParams,
    displayWidth?: number,
    displayHeight?: number,
    extras?: {
      lut?: WebGL2LutRamp;
      crtStrength?: number;
      transition?: WebGL2TransitionUniforms;
      uvRect?: [number, number, number, number];
    }
  ): boolean {
    if (!this.isReady) return false;
    const gl = this.gl!;
    if (gl.isContextLost()) {
      this.contextLost = true;
      this.bloomA = null;
      this.bloomB = null;
      return false;
    }
    const sw = sourceCanvas.width;
    const sh = sourceCanvas.height;
    if (sw < 16 || sh < 16 || sw > this.maxTexSize || sh > this.maxTexSize) return false;

    try {
      // Resize output WebGL2 canvas cleanly to match DPR-aware display size (avoid per-frame forced layout reflow!)
      const cssW = displayWidth && displayWidth > 0 ? displayWidth : this.canvas.offsetWidth || sw;
      const cssH = displayHeight && displayHeight > 0 ? displayHeight : this.canvas.offsetHeight || sh;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const maxW = Math.min(2560, this.maxTexSize, this.maxViewportW);
      const maxH = Math.min(1440, this.maxTexSize, this.maxViewportH);
      const targetW = Math.min(maxW, Math.max(Math.min(sw, maxW), Math.round(cssW * dpr)));
      const targetH = Math.min(maxH, Math.max(Math.min(sh, maxH), Math.round(cssH * dpr)));
      if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
        this.canvas.width = targetW;
        this.canvas.height = targetH;
      }
      const outW = gl.drawingBufferWidth;
      const outH = gl.drawingBufferHeight;
      if (outW <= 0 || outH <= 0) return false;

      // Upload Canvas2D pixel buffer to WebGL2 RGBA8 texture
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.sceneTex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
      if (this.srcW !== sw || this.srcH !== sh) {
        for (let i = 0; i < 8 && gl.getError() !== gl.NO_ERROR; i++) {
          // Drain any queued pre-existing GL error flags before validating texImage2D.
        }
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvas);
        if (gl.getError() === gl.NO_ERROR) {
          this.srcW = sw;
          this.srcH = sh;
        } else {
          this.srcW = 0;
          this.srcH = 0;
          return false;
        }
      } else {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvas);
      }

      // Quarter-res bloom FBOs (super smooth wide glow at minimal GPU bandwidth!)
      const bw = Math.max(64, Math.min(480, Math.round(sw * 0.35)));
      const bh = Math.max(36, Math.min(270, Math.round(sh * 0.35)));
      this.ensureBloomTargets(gl, bw, bh);

      gl.bindVertexArray(this.vao);
      gl.disable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);

      // ---- PASS 1: Emissive Bright-Pass Extract -> bloomA ----
      // Unbind TEXTURE1 before binding bloomA.fbo so bloomA.tex can never form a
      // Texture-Framebuffer feedback loop, and ensure sceneTex is bound on TEXTURE0
      // (createBloomTarget unbinds TEXTURE0 when reallocating bloom targets).
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.sceneTex);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomA!.fbo);
      gl.viewport(0, 0, bw, bh);
      gl.useProgram(this.extractProg);
      gl.uniform1i(this.uExtractScene, 0);
      gl.uniform1f(this.uExtractThreshold, safeFinite(params.bloomThreshold, 0.72));
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // ---- PASS 2A: Horizontal Blur (bloomA -> bloomB) ----
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.bloomA!.tex);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomB!.fbo);
      gl.useProgram(this.blurProg);
      gl.uniform1i(this.uBlurTex, 0);
      gl.uniform2f(this.uBlurDir, 1.35 / bw, 0.0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // ---- PASS 2B: Vertical Blur (bloomB -> bloomA) ----
      // Bind bloomB.tex BEFORE binding bloomA.fbo so bloomA.tex is unbound first
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.bloomB!.tex);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomA!.fbo);
      gl.uniform2f(this.uBlurDir, 0.0, 1.35 / bh);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // ---- PASS 3: Pixelcore Master HD-2D Composite -> Screen ----
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, outW, outH);
      gl.useProgram(this.compositeProg);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.sceneTex);
      gl.uniform1i(this.uCompScene, 0);

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.bloomA!.tex);
      gl.uniform1i(this.uCompBloom, 1);

      gl.uniform2f(this.uCompSrcSize, sw, sh);
      gl.uniform2f(this.uCompOutSize, outW, outH);
      const rawUvRect = extras?.uvRect;
      const uvX = rawUvRect ? safeFinite(rawUvRect[0], 0) : 0;
      const uvY = rawUvRect ? safeFinite(rawUvRect[1], 0) : 0;
      const uvW = Math.max(1e-4, rawUvRect ? safeFinite(rawUvRect[2], 1) : 1);
      const uvH = Math.max(1e-4, rawUvRect ? safeFinite(rawUvRect[3], 1) : 1);
      gl.uniform4f(this.uCompUvRect, uvX, uvY, uvW, uvH);
      gl.uniform1f(this.uCompTime, safeFinite(timeSec, 0));
      gl.uniform1f(this.uCompBloomStrength, safeFinite(params.bloomStrength, 0));
      gl.uniform1f(this.uCompBloomSteps, Math.max(1, safeFinite(params.bloomSteps, 4)));
      gl.uniform1f(this.uCompReliefStrength, safeFinite(params.reliefStrength, 0));
      gl.uniform2f(
        this.uCompLightDir,
        safeFinite(params.lightDir[0], 0.6),
        safeFinite(params.lightDir[1], -0.8)
      );
      gl.uniform3f(
        this.uCompShadowTint,
        safeFinite(params.shadowTint[0], 0),
        safeFinite(params.shadowTint[1], 0),
        safeFinite(params.shadowTint[2], 0)
      );
      gl.uniform3f(
        this.uCompHighlightTint,
        safeFinite(params.highlightTint[0], 1),
        safeFinite(params.highlightTint[1], 1),
        safeFinite(params.highlightTint[2], 1)
      );
      gl.uniform1f(this.uCompContrast, safeFinite(params.contrast, 1));
      gl.uniform1f(this.uCompSaturation, safeFinite(params.saturation, 1));
      gl.uniform1f(this.uCompVignette, safeFinite(params.vignette, 0));
      gl.uniform1f(this.uCompCA, safeFinite(params.chromaticAberration, 0));
      gl.uniform3f(
        this.uCompWaterBand,
        safeFinite(params.waterBand[0], 1),
        safeFinite(params.waterBand[1], 1),
        safeFinite(params.waterBand[2], 0)
      );
      gl.uniform1f(this.uCompGodRayStrength, safeFinite(params.godRayStrength, 0));
      gl.uniform3f(
        this.uCompGodRayColor,
        safeFinite(params.godRayColor[0], 1),
        safeFinite(params.godRayColor[1], 0.95),
        safeFinite(params.godRayColor[2], 0.85)
      );
      gl.uniform1f(this.uCompBayerDither, safeFinite(params.bayerDither, 0));

      const lut = extras?.lut ?? EMPTY_LUT;
      gl.uniform3f(
        this.uCompLutShadow,
        safeFinite(lut.shadow[0], EMPTY_LUT.shadow[0]),
        safeFinite(lut.shadow[1], EMPTY_LUT.shadow[1]),
        safeFinite(lut.shadow[2], EMPTY_LUT.shadow[2])
      );
      gl.uniform3f(
        this.uCompLutMid,
        safeFinite(lut.mid[0], EMPTY_LUT.mid[0]),
        safeFinite(lut.mid[1], EMPTY_LUT.mid[1]),
        safeFinite(lut.mid[2], EMPTY_LUT.mid[2])
      );
      gl.uniform3f(
        this.uCompLutHighlight,
        safeFinite(lut.highlight[0], EMPTY_LUT.highlight[0]),
        safeFinite(lut.highlight[1], EMPTY_LUT.highlight[1]),
        safeFinite(lut.highlight[2], EMPTY_LUT.highlight[2])
      );
      gl.uniform1f(this.uCompLutStrength, Math.max(0, Math.min(1, safeFinite(lut.strength, 0))));
      const rawCrt = extras?.crtStrength;
      const safeCrt = rawCrt !== undefined && Number.isFinite(rawCrt) ? Math.max(0, rawCrt) : 0;
      gl.uniform1f(this.uCompCrtStrength, safeCrt);

      const tr = extras?.transition ?? EMPTY_TRANSITION;
      gl.uniform1i(this.uCompTransType, Math.max(0, Math.round(safeFinite(tr.typeId, 0))));
      gl.uniform1f(this.uCompTransProgress, Math.max(0, Math.min(1, safeFinite(tr.progress, 0))));
      gl.uniform2f(
        this.uCompTransOrigin,
        Math.max(0, Math.min(1, safeFinite(tr.origin[0], 0.5))),
        Math.max(0, Math.min(1, safeFinite(tr.origin[1], 0.5)))
      );
      gl.uniform3f(
        this.uCompTransFill,
        safeFinite(tr.fillColor[0], EMPTY_TRANSITION.fillColor[0]),
        safeFinite(tr.fillColor[1], EMPTY_TRANSITION.fillColor[1]),
        safeFinite(tr.fillColor[2], EMPTY_TRANSITION.fillColor[2])
      );
      gl.uniform3f(
        this.uCompTransEdge,
        safeFinite(tr.edgeColor[0], EMPTY_TRANSITION.edgeColor[0]),
        safeFinite(tr.edgeColor[1], EMPTY_TRANSITION.edgeColor[1]),
        safeFinite(tr.edgeColor[2], EMPTY_TRANSITION.edgeColor[2])
      );

      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, null);
      return true;
    } catch {
      if (gl.isContextLost()) {
        this.contextLost = true;
      }
      this.destroyBloomTargets(gl);
      return false;
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
    const gl = this.gl;
    if (!gl) return;
    try {
      this.destroyBloomTargets(gl);
      const contextAlive = !gl.isContextLost();
      try {
        if (this.sceneTex && contextAlive) gl.deleteTexture(this.sceneTex);
        if (this.vao && contextAlive) gl.deleteVertexArray(this.vao);
        if (this.extractProg && contextAlive) gl.deleteProgram(this.extractProg);
        if (this.blurProg && contextAlive) gl.deleteProgram(this.blurProg);
        if (this.compositeProg && contextAlive) gl.deleteProgram(this.compositeProg);
      } catch {
        // Ignore cleanup errors on lost or invalid context
      } finally {
        this.sceneTex = null;
        this.vao = null;
        this.extractProg = null;
        this.blurProg = null;
        this.compositeProg = null;
      }
      // Eagerly release GPU WebGL2 context slot so rapid scene switching never hits browser/WebView context limits
      if (contextAlive && !gl.isContextLost()) {
        try {
          gl.getExtension('WEBGL_lose_context')?.loseContext();
        } catch {
          // Ignore unsupported extension
        }
      }
    } finally {
      this.gl = null;
    }
  }
}

export function isWebGL2Supported(): boolean {
  if (typeof document === 'undefined') return false;
  const c = document.createElement('canvas');
  try {
    const gl = c.getContext('webgl2');
    if (!gl) return false;
    try {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {
      // Ignore
    }
    return true;
  } catch {
    return false;
  } finally {
    c.width = 0;
    c.height = 0;
  }
}
