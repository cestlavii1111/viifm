"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import * as THREE from "three";

export type TVPower = "off" | "static" | "video";

/**
 * The About page's TV: an original retro-futurist set built from primitives
 * (Vanessa likes things that look retro and futuristic at once): a soft
 * warm-white shell, a flush smoked-glass front, one big channel dial, a
 * round-hole speaker grid and a swivel pedestal. No antennas. When a model of Vanessa's own TV
 * exists (.glb), swap the cabinet meshes for it and keep <Screen> — the
 * screen shader is what does the power-on / static / video work.
 *
 * Screen is 4:3. The video is centre-cropped to fill it, so a 16:9 or
 * vertical recording still covers the glass.
 */

const SCREEN_W = 1.6;
const SCREEN_H = 1.2;
const SCREEN_X = -0.42;
const SCREEN_Y = 0.06;
const FRONT_Z = 0.95;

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
  float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);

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
  gl_FragColor = vec4(mix(glass, col, inside), 1.0);
}`;

function Screen({
  power,
  videoTexture,
  videoAspect,
  channel,
  channelTextures,
  osdTexture,
  osdVisible,
}: {
  power: TVPower;
  videoTexture: THREE.Texture | null;
  videoAspect: number;
  channel: number | null;
  channelTextures: THREE.Texture[];
  osdTexture: THREE.Texture | null;
  osdVisible: boolean;
}) {
  const blank = useMemo(() => new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1), []);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: screenVertex,
        fragmentShader: screenFragment,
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

  const lightRef = useRef<THREE.PointLight>(null);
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
    if (lightRef.current) {
      // The tube lights the room in front of it, flickering with the static.
      const flicker = power === "static" && channel === null ? 0.85 + Math.random() * 0.3 : 1;
      lightRef.current.intensity = u.uPower.value * 2.2 * flicker;
      lightRef.current.color.lerpColors(SCREEN_WHITE, SCREEN_BLUE, u.uChannelMix.value);
    }
  });

  return (
    <group position={[SCREEN_X, SCREEN_Y, FRONT_Z + 0.012]}>
      <mesh material={material}>
        <planeGeometry args={[SCREEN_W, SCREEN_H]} />
      </mesh>
      <pointLight ref={lightRef} position={[0, 0, 0.9]} color="#cfdcf0" distance={4.5} decay={1.6} intensity={0} />
    </group>
  );
}

const SCREEN_WHITE = new THREE.Color("#cfdcf0");
const SCREEN_BLUE = new THREE.Color("#2f72b5");
const SHELL = "#e3dfd5"; // warm white
const SHELL_SHADE = "#d2cdc1";
const GLASS = "#121115"; // smoked glass front
const DARK = "#1d1b1e";

/** Body, in scene units: the front face sits at z = FRONT_Z. */
const BODY_W = 3.1;
const BODY_H = 2.3;
const BODY_D = 1.9;
const COL_X = 0.94; // centre of the control column right of the glass

function ChannelDial({ turn }: { turn: number }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.z = THREE.MathUtils.damp(ref.current.rotation.z, turn, 8, dt);
  });
  return (
    <group position={[COL_X, 0.42, FRONT_Z]}>
      {/* recessed ring */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.005]}>
        <cylinderGeometry args={[0.3, 0.3, 0.01, 48]} />
        <meshStandardMaterial color={SHELL_SHADE} roughness={0.7} />
      </mesh>
      <group ref={ref}>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.06]}>
          <cylinderGeometry args={[0.25, 0.25, 0.1, 48]} />
          <meshStandardMaterial color="#ece8df" roughness={0.45} />
        </mesh>
        {/* indicator line */}
        <mesh position={[0, 0.15, 0.112]}>
          <boxGeometry args={[0.022, 0.14, 0.004]} />
          <meshStandardMaterial color={DARK} roughness={0.5} />
        </mesh>
      </group>
      {/* four tick marks: channels 00–03 */}
      {[0, 1, 2, 3].map((i) => {
        const a = -(i + 1) * (Math.PI / 4);
        return (
          <mesh
            key={i}
            position={[Math.sin(-a) * 0.36, Math.cos(a) * 0.36, 0.012]}
            rotation={[0, 0, a]}
          >
            <boxGeometry args={[0.014, 0.05, 0.004]} />
            <meshStandardMaterial color="#8d887e" />
          </mesh>
        );
      })}
    </group>
  );
}

export default function RetroTV({
  power,
  videoTexture,
  videoAspect,
  channel,
  channelTextures,
  osdTexture,
  osdVisible,
  channelKnob,
  pointer,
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
  /** Which channel the dial points at (0 = the recording); null = not tuned. */
  channelKnob: number | null;
  pointer: React.RefObject<{ x: number; y: number }>;
  onPointerOver: (e: ThreeEvent<PointerEvent>) => void;
  onPointerOut: (e: ThreeEvent<PointerEvent>) => void;
  onPointerDown: (e: ThreeEvent<PointerEvent>) => void;
  onClick: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const group = useRef<THREE.Group>(null);

  // Faces the camera; only a slight lean toward the pointer.
  useFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    const p = pointer.current ?? { x: 0.5, y: 0.5 };
    g.rotation.y = THREE.MathUtils.damp(g.rotation.y, (p.x - 0.5) * 0.16, 3, dt);
    g.rotation.x = THREE.MathUtils.damp(g.rotation.x, (p.y - 0.5) * 0.06, 3, dt);
  });

  const ledOn = power !== "off" || channel !== null;
  const dialTurn =
    channelKnob !== null ? -(channelKnob + 1) * (Math.PI / 4) : power === "static" ? -Math.PI / 10 : 0;

  return (
    <group
      ref={group}
      onPointerOver={onPointerOver}
      onPointerOut={onPointerOut}
      onPointerDown={onPointerDown}
      onClick={onClick}
    >
      {/* shell */}
      <RoundedBox args={[BODY_W, BODY_H, BODY_D]} radius={0.2} smoothness={6}>
        <meshStandardMaterial color={SHELL} roughness={0.5} />
      </RoundedBox>

      {/* flush smoked-glass front around the tube */}
      <RoundedBox
        args={[SCREEN_W + 0.26, SCREEN_H + 0.3, 0.04]}
        radius={0.018}
        smoothness={3}
        position={[SCREEN_X, SCREEN_Y, FRONT_Z - 0.012]}
      >
        <meshStandardMaterial color={GLASS} roughness={0.14} metalness={0.25} />
      </RoundedBox>
      <Screen
        power={power}
        videoTexture={videoTexture}
        videoAspect={videoAspect}
        channel={channel}
        channelTextures={channelTextures}
        osdTexture={osdTexture}
        osdVisible={osdVisible}
      />

      {/* controls: channel dial, power button + light, round-hole speaker */}
      <ChannelDial turn={dialTurn} />
      <group position={[COL_X, -0.06, FRONT_Z]}>
        <mesh position={[-0.12, 0, 0.02]}>
          <boxGeometry args={[0.2, 0.09, 0.04]} />
          <meshStandardMaterial color={DARK} roughness={0.5} />
        </mesh>
        <mesh position={[0.14, 0, 0.006]}>
          <circleGeometry args={[0.026, 24]} />
          <meshStandardMaterial
            color={ledOn ? "#f6f6f1" : "#7a766e"}
            emissive={ledOn ? "#f6f6f1" : "#000000"}
            emissiveIntensity={ledOn ? 1.6 : 0}
          />
        </mesh>
      </group>
      {Array.from({ length: 20 }, (_, i) => {
        const col = i % 4;
        const row = Math.floor(i / 4);
        return (
          <mesh key={i} position={[COL_X - 0.21 + col * 0.14, -0.3 - row * 0.13, FRONT_Z + 0.002]}>
            <circleGeometry args={[0.032, 20]} />
            <meshStandardMaterial color={DARK} roughness={0.8} />
          </mesh>
        );
      })}

      {/* swivel pedestal */}
      <mesh position={[0, -BODY_H / 2 - 0.13, 0]}>
        <cylinderGeometry args={[0.3, 0.38, 0.26, 48]} />
        <meshStandardMaterial color={SHELL_SHADE} roughness={0.55} />
      </mesh>
      <mesh position={[0, -BODY_H / 2 - 0.29, 0]}>
        <cylinderGeometry args={[0.95, 0.98, 0.06, 64]} />
        <meshStandardMaterial color={SHELL} roughness={0.5} />
      </mesh>
    </group>
  );
}
