"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useThree, type ThreeEvent } from "@react-three/fiber";
import { ContactShadows } from "@react-three/drei";
import * as THREE from "three";
import RetroTV, { type TVPower } from "@/components/tv/RetroTV";

/** Swap this file for the real recording (any aspect; it's cropped to 4:3). */
const VIDEO_SRC = "/about/vii-tv.mp4";

/** Pull the camera back on narrow screens so the whole TV stays in frame. */
function FitCamera() {
  const { camera, size } = useThree();
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const aspect = size.width / size.height;
    const halfFov = THREE.MathUtils.degToRad(cam.fov / 2);
    const needW = 3.4; // TV width plus breathing room
    const needH = 4.1; // includes the rabbit ears
    const zForW = needW / (2 * Math.tan(halfFov) * aspect);
    const zForH = needH / (2 * Math.tan(halfFov));
    cam.position.set(0, 0.45, Math.max(zForW, zForH));
    cam.lookAt(0, 0.35, 0);
    cam.updateProjectionMatrix();
  }, [camera, size]);
  return null;
}

/**
 * The About page's TV.
 *
 * Desktop: off until the mouse is over it, then static + a hint; click plays
 * the recording, click again pauses back to static; leaving it while on
 * static switches it off (a playing recording keeps playing).
 * Touch: first tap turns it on to static, the next tap plays, then pauses.
 * Tapping outside the TV switches it off unless the recording is playing.
 * The hint underneath is a real button, so keyboards get the same steps.
 */
export default function AboutTV() {
  const [power, setPower] = useState<TVPower>("off");
  const [canHover, setCanHover] = useState(true);
  const [videoAspect, setVideoAspect] = useState(4 / 3);
  const hovering = useRef(false);
  const lastPointerType = useRef<string>("mouse");
  const pointer = useRef({ x: 0.5, y: 0.5 });
  const powerRef = useRef<TVPower>("off");
  powerRef.current = power;

  useEffect(() => {
    const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
    const update = () => setCanHover(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const { video, texture } = useMemo(() => {
    if (typeof document === "undefined") return { video: null, texture: null };
    const v = document.createElement("video");
    v.src = VIDEO_SRC;
    v.playsInline = true;
    v.preload = "metadata";
    v.crossOrigin = "anonymous";
    const t = new THREE.VideoTexture(v);
    // Raw pass-through: the screen shader writes these values straight out.
    t.colorSpace = THREE.NoColorSpace;
    return { video: v, texture: t };
  }, []);

  useEffect(() => {
    if (!video) return;
    const onMeta = () => video.videoWidth && setVideoAspect(video.videoWidth / video.videoHeight);
    const onEnded = () => {
      video.currentTime = 0;
      setPower(hovering.current || lastPointerType.current !== "mouse" ? "static" : "off");
    };
    video.addEventListener("loadedmetadata", onMeta);
    video.addEventListener("ended", onEnded);
    return () => {
      video.removeEventListener("loadedmetadata", onMeta);
      video.removeEventListener("ended", onEnded);
      video.pause();
      video.removeAttribute("src");
      video.load();
      texture?.dispose();
    };
  }, [video, texture]);

  const play = useCallback(() => {
    if (!video) return;
    // Called straight from the click/tap so browsers allow sound.
    video.play().then(
      () => setPower("video"),
      () => setPower("static")
    );
    setPower("video");
  }, [video]);

  const pause = useCallback(
    (thenOff: boolean) => {
      video?.pause();
      setPower(thenOff ? "off" : "static");
    },
    [video]
  );

  /** One step through off → static → video → static, for taps, clicks and keys. */
  const step = useCallback(() => {
    const p = powerRef.current;
    if (p === "off") setPower("static");
    else if (p === "static") play();
    else pause(false);
  }, [play, pause]);

  const handleOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    hovering.current = true;
    if (e.pointerType === "mouse") {
      document.body.style.cursor = "pointer";
      if (powerRef.current === "off") setPower("static");
    }
  };
  const handleOut = (e: ThreeEvent<PointerEvent>) => {
    hovering.current = false;
    if (e.pointerType === "mouse") {
      document.body.style.cursor = "";
      if (powerRef.current === "static") setPower("off");
    }
  };
  const handleDown = (e: ThreeEvent<PointerEvent>) => {
    lastPointerType.current = e.pointerType;
  };
  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (lastPointerType.current === "mouse" && powerRef.current === "off") {
      // Clicked without a hover first (e.g. after the recording ended): play.
      play();
      return;
    }
    step();
  };

  useEffect(() => () => void (document.body.style.cursor = ""), []);

  const hint = {
    off: canHover ? "Point at the TV to switch it on" : "Tap the TV to switch it on",
    static: canHover ? "Click the screen to play the recording" : "Tap again to play the recording",
    video: canHover ? "Click to pause" : "Tap to pause",
  }[power];

  return (
    <div className="flex flex-col items-center">
      <div
        className="relative h-[58dvh] min-h-[360px] w-full max-w-[1080px] touch-pan-y"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          pointer.current = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
        }}
        onPointerLeave={() => (pointer.current = { x: 0.5, y: 0.5 })}
      >
        <Canvas
          dpr={[1, 2]}
          camera={{ fov: 32, position: [0, 0.45, 8] }}
          onPointerMissed={() => {
            if (powerRef.current === "static") setPower("off");
          }}
          aria-label="A retro TV. Turn it on to watch a recording from Vii."
        >
          <color attach="background" args={["#0e0c10"]} />
          <FitCamera />
          <ambientLight intensity={0.35} />
          <directionalLight position={[-3, 4, 5]} intensity={1.4} color="#fff2df" />
          <directionalLight position={[4, 2, -3]} intensity={0.5} color="#9fb4d6" />
          <RetroTV
            power={power}
            videoTexture={texture}
            videoAspect={videoAspect}
            pointer={pointer}
            onPointerOver={handleOver}
            onPointerOut={handleOut}
            onPointerDown={handleDown}
            onClick={handleClick}
          />
          <ContactShadows position={[0, -1.17, 0]} opacity={0.55} scale={7} blur={2.4} far={2} />
        </Canvas>
      </div>
      <button
        type="button"
        onClick={step}
        aria-live="polite"
        className="type-meta mt-4 min-h-11 px-3 text-glow/60 transition-colors hover:text-glow focus-visible:text-glow"
      >
        {hint}
      </button>
    </div>
  );
}
