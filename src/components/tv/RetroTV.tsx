"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import * as THREE from "three";

export type TVPower = "off" | "static" | "video";

/**
 * Stand-in retro CRT for the About page, built from primitives so the page
 * works before the real TV is modelled. When a model of Vanessa's own TV
 * exists (.glb), swap the cabinet meshes for it and keep <Screen> — the
 * screen shader is what does the power-on / static / video work.
 *
 * Screen is 4:3. The video is centre-cropped to fill it, so a 16:9 or
 * vertical recording still covers the glass.
 */

const SCREEN_W = 1.6;
const SCREEN_H = 1.2;
const SCREEN_X = -0.34;
const SCREEN_Y = 0.06;
const FRONT_Z = 0.85;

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
const CABINET = "#cbbfa9"; // warm putty plastic
const TRIM = "#1d1b1e";

function Knob({ y, turn }: { y: number; turn: number }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.z = THREE.MathUtils.damp(ref.current.rotation.z, turn, 8, dt);
  });
  return (
    <group ref={ref} position={[0.93, y, FRONT_Z + 0.04]}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.15, 0.17, 0.09, 32]} />
        <meshStandardMaterial color={TRIM} roughness={0.5} />
      </mesh>
      {/* pointer notch */}
      <mesh position={[0, 0.09, 0.05]}>
        <boxGeometry args={[0.025, 0.09, 0.012]} />
        <meshStandardMaterial color="#e9e3d6" roughness={0.6} />
      </mesh>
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
  /** Which channel the knob points at (0 = the recording); null = not tuned. */
  channelKnob: number | null;
  pointer: React.RefObject<{ x: number; y: number }>;
  onPointerOver: (e: ThreeEvent<PointerEvent>) => void;
  onPointerOut: (e: ThreeEvent<PointerEvent>) => void;
  onPointerDown: (e: ThreeEvent<PointerEvent>) => void;
  onClick: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const group = useRef<THREE.Group>(null);

  // Lean gently toward the pointer.
  useFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    const p = pointer.current ?? { x: 0.5, y: 0.5 };
    // Faces the camera; only a slight lean toward the pointer.
    g.rotation.y = THREE.MathUtils.damp(g.rotation.y, (p.x - 0.5) * 0.18, 3, dt);
    g.rotation.x = THREE.MathUtils.damp(g.rotation.x, (p.y - 0.5) * 0.08, 3, dt);
  });

  const ledOn = power !== "off" || channel !== null;

  return (
    <group
      ref={group}
      onPointerOver={onPointerOver}
      onPointerOut={onPointerOut}
      onPointerDown={onPointerDown}
      onClick={onClick}
    >
      {/* cabinet */}
      <RoundedBox args={[2.7, 2.0, 1.7]} radius={0.1} smoothness={4}>
        <meshStandardMaterial color={CABINET} roughness={0.62} />
      </RoundedBox>

      {/* screen bezel */}
      <mesh position={[SCREEN_X, SCREEN_Y, FRONT_Z - 0.01]}>
        <boxGeometry args={[SCREEN_W + 0.2, SCREEN_H + 0.2, 0.04]} />
        <meshStandardMaterial color={TRIM} roughness={0.45} />
      </mesh>
      <Screen
        power={power}
        videoTexture={videoTexture}
        videoAspect={videoAspect}
        channel={channel}
        channelTextures={channelTextures}
        osdTexture={osdTexture}
        osdVisible={osdVisible}
      />

      {/* control panel: channel + volume knobs, power LED, speaker slats */}
      <mesh position={[0.93, 0, FRONT_Z + 0.005]}>
        <boxGeometry args={[0.6, 1.62, 0.01]} />
        <meshStandardMaterial color="#b8ac96" roughness={0.7} />
      </mesh>
      <Knob
        y={0.5}
        turn={
          channelKnob !== null
            ? -(channelKnob + 1) * (Math.PI / 4)
            : power === "static"
              ? -Math.PI / 9
              : 0
        }
      />
      <Knob y={0.08} turn={power === "video" ? Math.PI / 4 : 0} />
      <mesh position={[0.93, -0.24, FRONT_Z + 0.02]}>
        <circleGeometry args={[0.03, 20]} />
        <meshStandardMaterial
          color={ledOn ? "#f6f6f1" : "#3a3836"}
          emissive={ledOn ? "#f6f6f1" : "#000000"}
          emissiveIntensity={ledOn ? 1.6 : 0}
        />
      </mesh>
      {Array.from({ length: 6 }, (_, i) => (
        <mesh key={i} position={[0.93, -0.42 - i * 0.075, FRONT_Z + 0.015]}>
          <boxGeometry args={[0.42, 0.028, 0.012]} />
          <meshStandardMaterial color={TRIM} roughness={0.6} />
        </mesh>
      ))}

      {/* rabbit ears */}
      <mesh position={[0.15, 1.04, -0.2]}>
        <sphereGeometry args={[0.16, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color={TRIM} roughness={0.5} />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side} position={[0.15, 1.1, -0.2]} rotation={[0, 0, side * -0.52]}>
          <mesh position={[0, 0.75, 0]}>
            <cylinderGeometry args={[0.012, 0.018, 1.5, 8]} />
            <meshStandardMaterial color="#9a9894" metalness={0.8} roughness={0.3} />
          </mesh>
          <mesh position={[0, 1.5, 0]}>
            <sphereGeometry args={[0.03, 12, 12]} />
            <meshStandardMaterial color="#9a9894" metalness={0.8} roughness={0.3} />
          </mesh>
        </group>
      ))}

      {/* feet */}
      {[
        [-1.1, -0.6],
        [1.1, -0.6],
        [-1.1, 0.6],
        [1.1, 0.6],
      ].map(([x, z]) => (
        <mesh key={`${x}${z}`} position={[x, -1.08, z]}>
          <cylinderGeometry args={[0.06, 0.04, 0.16, 12]} />
          <meshStandardMaterial color={TRIM} roughness={0.5} />
        </mesh>
      ))}
    </group>
  );
}
