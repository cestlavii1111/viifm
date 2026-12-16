"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";

export type TVPower = "off" | "static" | "video";

/**
 * The About page's screen: a flat 4:3 CRT picture drawn by one shader
 * (warm-up line, static, scanlines, a slight tube curve, the recording
 * centre-cropped to 4:3, channel cards, a burst of static on each channel
 * change and an on-screen label). It fills its canvas; there is no TV
 * model around it (the 3D sets were retired Dec 2026; see git history
 * for RetroTV.tsx if one comes back).
 */

const SCREEN_W = 1.6;
const SCREEN_H = 1.2;

const screenVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const screenFragment = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform float uPower;     // 0 = off, 1 = fully warmed up
uniform float uVideoMix;  // 0 = static, 1 = video
uniform sampler2D uVideo;
uniform float uHasVideo;
uniform float uScreenAspect;
uniform float uVideoAspect;
uniform sampler2D uChannelTex;
uniform float uChannelMix; // 0 = picture, 1 = channel card
uniform float uFlash;      // burst of static on a channel change
uniform sampler2D uOsdTex; // on-screen label over the picture (CH 00)
uniform float uOsd;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

// Bulge the picture a little, like curved CRT glass.
vec2 barrel(vec2 uv) {
  vec2 c = uv * 2.0 - 1.0;
  c *= 1.0 + 0.07 * dot(c, c);
  return c * 0.5 + 0.5;
}

void main() {
  vec2 uv = barrel(vUv);
  // The curved tube's edge, softened over a few pixels so it isn't jagged.
  // Outside it the canvas is see-through: no black frame, just the tube.
  const float E = 0.004;
  float inside = smoothstep(0.0, E, uv.x) * smoothstep(0.0, E, 1.0 - uv.x)
               * smoothstep(0.0, E, uv.y) * smoothstep(0.0, E, 1.0 - uv.y);

  // Static: chunky grain refreshed 24x a second, with a slow rolling bar.
  float frame = floor(uTime * 24.0);
  float n = hash(floor(uv * vec2(200.0, 150.0)) + frame * 1.37);
  float roll = smoothstep(0.0, 0.08, abs(fract(uv.y * 0.6 - uTime * 0.18) - 0.5));
  vec3 staticCol = vec3(mix(0.06, 0.82, n)) * (0.7 + 0.3 * roll);

  // Video, centre-cropped to cover the 4:3 glass.
  vec2 vuv = uv;
  float r = uScreenAspect / uVideoAspect;
  if (r < 1.0) { vuv.x = (vuv.x - 0.5) * r + 0.5; }
  else { vuv.y = (vuv.y - 0.5) / r + 0.5; }
  vec3 vid = texture2D(uVideo, vuv).rgb * uHasVideo + (n - 0.5) * 0.04;

  vec3 col = mix(staticCol, vid, uVideoMix);
  col = mix(col, texture2D(uChannelTex, uv).rgb, uChannelMix);
  col = mix(col, staticCol, uFlash);
  vec4 osd = texture2D(uOsdTex, uv);
  col = mix(col, osd.rgb, osd.a * uOsd);
  col *= 0.88 + 0.12 * sin(uv.y * 720.0);       // scanlines
  vec2 d = uv - 0.5;
  col *= 1.0 - dot(d, d) * 1.2;                  // tube vignette

  // Warm-up: a bright horizontal line opens out to the full picture.
  float w = smoothstep(0.0, 0.3, uPower);
  float h = smoothstep(0.3, 1.0, uPower);
  float band = step(abs(uv.x - 0.5), w * 0.5) * step(abs(uv.y - 0.5), max(h * 0.5, 0.006));
  col = mix(vec3(1.0), col, h) * band;

  // Dark glass with a soft reflection when nothing is lit.
  vec3 glass = vec3(0.03, 0.033, 0.036)
    + 0.05 * smoothstep(0.55, 0.0, length((vUv - vec2(0.28, 0.78)) * vec2(1.0, 1.6)));
  col = max(col, glass * (1.0 - band * h));
  // Premultiplied: the tube's own colour, fading to nothing past its edge.
  gl_FragColor = vec4(col * inside, inside);
}`;

export default function CrtScreen({
  power,
  videoTexture,
  videoAspect,
  channel,
  channelTextures,
  osdTexture,
  osdVisible,
  onPointerOver,
  onPointerOut,
  onPointerDown,
  onClick,
}: {
  power: TVPower;
  videoTexture: THREE.Texture | null;
  videoAspect: number;
  channel: number | null;
  channelTextures: THREE.Texture[];
  osdTexture: THREE.Texture | null;
  osdVisible: boolean;
  onPointerOver: (e: ThreeEvent<PointerEvent>) => void;
  onPointerOut: (e: ThreeEvent<PointerEvent>) => void;
  onPointerDown: (e: ThreeEvent<PointerEvent>) => void;
  onClick: (e: ThreeEvent<MouseEvent>) => void;
}) {
  // The plane fills the (4:3) canvas exactly.
  const viewport = useThree((s) => s.viewport);
  const blank = useMemo(() => new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1), []);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: screenVertex,
        fragmentShader: screenFragment,
        transparent: true,
        premultipliedAlpha: true,
        depthWrite: false,
        uniforms: {
          uTime: { value: 0 },
          uPower: { value: 0 },
          uVideoMix: { value: 0 },
          uVideo: { value: blank },
          uHasVideo: { value: 0 },
          uScreenAspect: { value: SCREEN_W / SCREEN_H },
          uVideoAspect: { value: 4 / 3 },
          uChannelTex: { value: blank },
          uChannelMix: { value: 0 },
          uFlash: { value: 0 },
          uOsdTex: { value: blank },
          uOsd: { value: 0 },
        },
      }),
    [blank]
  );
  useEffect(() => () => material.dispose(), [material]);

  useEffect(() => {
    material.uniforms.uVideo.value = videoTexture ?? blank;
    material.uniforms.uHasVideo.value = videoTexture ? 1 : 0;
  }, [videoTexture, material, blank]);
  useEffect(() => {
    material.uniforms.uVideoAspect.value = videoAspect;
  }, [videoAspect, material]);

  useEffect(() => {
    material.uniforms.uOsdTex.value = osdTexture ?? blank;
  }, [osdTexture, material, blank]);

  // Each channel change (and leaving the channels) cuts through static.
  const firstChannel = useRef(true);
  useEffect(() => {
    if (channel !== null && channelTextures[channel]) material.uniforms.uChannelTex.value = channelTextures[channel];
    if (firstChannel.current) {
      firstChannel.current = false;
      return;
    }
    material.uniforms.uFlash.value = 1;
  }, [channel, channelTextures, material]);

  useFrame((_, dt) => {
    const u = material.uniforms;
    u.uTime.value += dt;
    const targetPower = power === "off" && channel === null ? 0 : 1;
    // Turning on takes ~0.6s, switching off snaps back a little faster.
    const speed = targetPower > u.uPower.value ? 1.8 : 3.2;
    u.uPower.value = THREE.MathUtils.clamp(
      u.uPower.value + Math.sign(targetPower - u.uPower.value) * speed * dt,
      0,
      1
    );
    const targetMix = power === "video" ? 1 : 0;
    u.uVideoMix.value = THREE.MathUtils.damp(u.uVideoMix.value, targetMix, 10, dt);
    u.uChannelMix.value = THREE.MathUtils.damp(u.uChannelMix.value, channel === null ? 0 : 1, 14, dt);
    u.uFlash.value = Math.max(0, u.uFlash.value - dt * 5);
    u.uOsd.value = THREE.MathUtils.damp(u.uOsd.value, osdVisible && osdTexture ? 1 : 0, 10, dt);
  });

  return (
    <mesh
      material={material}
      onPointerOver={onPointerOver}
      onPointerOut={onPointerOut}
      onPointerDown={onPointerDown}
      onClick={onClick}
    >
      <planeGeometry args={[viewport.width, viewport.height]} />
    </mesh>
  );
}
