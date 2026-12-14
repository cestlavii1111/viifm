"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useThree, type ThreeEvent } from "@react-three/fiber";
import { ContactShadows } from "@react-three/drei";
import * as THREE from "three";
import RetroTV, { type TVPower } from "@/components/tv/RetroTV";

/** Swap this file for the real recording (any aspect; it's cropped to 4:3). */
const VIDEO_SRC = "/about/vii-tv.mp4";

export type Channel = { label: string; value: string; href: string };

/** Pull the camera back on narrow screens so the whole TV stays in frame. */
function FitCamera() {
  const { camera, size } = useThree();
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const aspect = size.width / size.height;
    const halfFov = THREE.MathUtils.degToRad(cam.fov / 2);
    const needW = 3.3; // TV width plus a little room
    const needH = 4.4; // includes the rabbit ears
    const zForW = needW / (2 * Math.tan(halfFov) * aspect);
    const zForH = needH / (2 * Math.tan(halfFov));
    cam.position.set(0, 0.6, Math.max(zForW, zForH));
    cam.lookAt(0, 0.6, 0);
    cam.updateProjectionMatrix();
  }, [camera, size]);
  return null;
}

const pad = (n: number) => String(n + 1).padStart(2, "0");

/**
 * The on-screen card for one channel: screen-blue, the channel number and
 * name in Vii Dot Round, the handle in Roboto Mono. Drawn once per channel
 * into a canvas (4:3, the screen's shape) after the fonts have loaded.
 */
function drawChannelCard(ch: Channel, i: number) {
  const W = 960;
  const H = 720;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  g.fillStyle = "#2f72b5";
  g.fillRect(0, 0, W, H);
  g.fillStyle = "#f6f6f1";
  g.textBaseline = "alphabetic";

  g.font = '400 84px "Vii Dot Round", monospace';
  g.textAlign = "left";
  g.fillText(`CH ${pad(i)}`, 90, 170);

  let size = 150;
  g.font = `500 ${size}px "Vii Dot Round", monospace`;
  while (g.measureText(ch.label).width > W - 180 && size > 60) {
    size -= 6;
    g.font = `500 ${size}px "Vii Dot Round", monospace`;
  }
  g.textAlign = "center";
  g.fillText(ch.label, W / 2, 410);

  g.font = '400 46px "Roboto Mono", monospace';
  g.fillText(ch.value, W / 2, 500);

  g.font = '400 30px "Roboto Mono", monospace';
  g.textAlign = "right";
  g.globalAlpha = 0.7;
  g.fillText("vii.fm", W - 90, H - 80);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace; // raw pass-through, like the video
  t.anisotropy = 4;
  return t;
}

/**
 * The About page's TV and its channel guide.
 *
 * TV — desktop: off until the mouse is over it, then static + a hint; click
 * plays the recording, click again pauses back to static; leaving it while
 * on static switches it off (a playing recording keeps playing).
 * Touch: first tap turns it on to static, the next tap plays, then pauses.
 *
 * Channels — the links under the TV. Hovering (or keyboard-focusing) one
 * flips the TV to that channel's card; clicking opens the link. On touch,
 * the first tap flips the channel and the second opens it. A recording
 * that was playing pauses while you browse channels and picks up again when
 * you leave them.
 */
export default function AboutTV({ channels }: { channels: Channel[] }) {
  const [power, setPower] = useState<TVPower>("off");
  const [channel, setChannelState] = useState<number | null>(null);
  const [canHover, setCanHover] = useState(true);
  const [videoAspect, setVideoAspect] = useState(4 / 3);
  const [channelTextures, setChannelTextures] = useState<THREE.Texture[]>([]);
  const hovering = useRef(false);
  const lastPointerType = useRef<string>("mouse");
  const pointer = useRef({ x: 0.5, y: 0.5 });
  const powerRef = useRef<TVPower>("off");
  const channelRef = useRef<number | null>(null);
  const resumeAfterChannels = useRef(false);
  const guideRef = useRef<HTMLElement>(null);
  powerRef.current = power;

  const setChannel = (c: number | null) => {
    channelRef.current = c;
    setChannelState(c);
  };

  useEffect(() => {
    const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
    const update = () => setCanHover(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  // Channel cards need the site fonts, so draw them once those are in.
  useEffect(() => {
    let cancelled = false;
    let made: THREE.Texture[] = [];
    Promise.all([
      document.fonts.load('400 84px "Vii Dot Round"'),
      document.fonts.load('500 150px "Vii Dot Round"'),
      document.fonts.load('400 46px "Roboto Mono"'),
    ])
      .catch(() => undefined)
      .then(() => {
        if (cancelled) return;
        made = channels.map(drawChannelCard);
        setChannelTextures(made);
      });
    return () => {
      cancelled = true;
      made.forEach((t) => t.dispose());
    };
  }, [channels]);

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
    setPower("video");
    video.play().catch(() => setPower("static"));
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

  // ---- channels ----------------------------------------------------------
  const enterChannel = (i: number) => {
    if (channelRef.current === i) return;
    if (powerRef.current === "video") {
      video?.pause();
      resumeAfterChannels.current = true;
      setPower("static");
    }
    setChannel(i);
  };
  const leaveChannels = useCallback(() => {
    if (channelRef.current === null) return;
    setChannel(null);
    if (resumeAfterChannels.current) {
      resumeAfterChannels.current = false;
      setPower("video");
      video?.play().catch(() => setPower("static"));
    } else if (!hovering.current) {
      setPower("off");
    }
  }, [video]);

  // On touch, a tap anywhere outside the guide (and the TV) leaves channels.
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === "mouse") return;
      setCanHover(false);
      const t = e.target as Node;
      if (guideRef.current?.contains(t) || (t as Element).tagName === "CANVAS") return;
      leaveChannels();
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [leaveChannels]);

  // ---- TV pointer handlers ----------------------------------------------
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
    if (channelRef.current !== null) {
      // Tapping the TV while on a channel goes back to the picture.
      setChannel(null);
      resumeAfterChannels.current = false;
      if (powerRef.current === "off") setPower("static");
      return;
    }
    if (lastPointerType.current === "mouse" && powerRef.current === "off") {
      play();
      return;
    }
    step();
  };

  useEffect(() => () => void (document.body.style.cursor = ""), []);

  const hint =
    channel !== null
      ? canHover
        ? `Click to open ${channels[channel].label}`
        : `Tap again to open ${channels[channel].label}`
      : {
          off: canHover ? "Point at the TV to switch it on" : "Tap the TV to switch it on",
          static: canHover ? "Click the screen to play the recording" : "Tap again to play the recording",
          video: canHover ? "Click to pause" : "Tap to pause",
        }[power];

  return (
    <div className="flex flex-col items-center">
      <div
        className="relative h-[54dvh] min-h-[340px] w-full max-w-[1080px] touch-pan-y"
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
            if (powerRef.current === "static" && channelRef.current === null) setPower("off");
          }}
          aria-label="A retro TV. Turn it on to watch a recording from Vii, or flip through the channels below."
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
            channel={channelTextures.length ? channel : null}
            channelTextures={channelTextures}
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
        onClick={() => (channelRef.current !== null ? leaveChannels() : step())}
        aria-live="polite"
        className="type-meta mt-3 min-h-11 px-3 text-glow/60 transition-colors hover:text-glow focus-visible:text-glow"
      >
        {hint}
      </button>

      {/* The channel guide: the links, as channels on the TV. */}
      <nav
        ref={guideRef}
        aria-label="Find me"
        // Mouse only: phones fire a compatibility mouseleave right after a tap.
        onPointerLeave={(e) => e.pointerType === "mouse" && leaveChannels()}
        className="mt-10 w-full max-w-[880px] border-t border-glow/20"
      >
        <ul className="grid grid-cols-1 sm:grid-cols-3">
          {channels.map((ch, i) => {
            const active = channel === i;
            const external = ch.href.startsWith("http");
            return (
              <li key={ch.label} className="border-b border-glow/10 sm:border-b-0">
                <a
                  href={ch.href}
                  target={external ? "_blank" : undefined}
                  rel={external ? "noopener noreferrer" : undefined}
                  onPointerEnter={(e) => e.pointerType === "mouse" && enterChannel(i)}
                  onPointerDown={(e) => (lastPointerType.current = e.pointerType)}
                  onFocus={(e) => e.currentTarget.matches(":focus-visible") && enterChannel(i)}
                  onBlur={(e) => {
                    // Keyboard/mouse only; on touch, a tap elsewhere leaves channels.
                    if (lastPointerType.current !== "mouse") return;
                    if (!guideRef.current?.contains(e.relatedTarget as Node)) leaveChannels();
                  }}
                  onClick={(e) => {
                    // Touch: the first tap flips to the channel, the second opens it.
                    if (lastPointerType.current !== "mouse" && channelRef.current !== i) {
                      e.preventDefault();
                      enterChannel(i);
                    }
                  }}
                  className={`group relative flex items-baseline justify-between gap-4 py-5 transition-colors sm:flex-col sm:items-center sm:gap-2 sm:py-7 ${
                    active ? "text-glow" : "text-glow/55 hover:text-glow"
                  }`}
                >
                  {/* a bar on the top rule marks the channel you're on */}
                  <span
                    aria-hidden
                    className={`absolute -top-px left-0 hidden h-px w-full bg-screen-blue transition-opacity sm:block ${
                      active ? "opacity-100" : "opacity-0"
                    }`}
                  />
                  <span className="type-meta w-14 shrink-0 text-glow/45 sm:w-auto">CH {pad(i)}</span>
                  <span className="flex-1 sm:flex-none">
                    {/* w-fit so the brackets hug the word */}
                    <span className="type-label relative block w-fit text-[24px] leading-tight">
                      <span aria-hidden className={`absolute right-full transition-opacity ${active ? "opacity-100" : "opacity-0"}`}>[</span>
                      {ch.label}
                      <span aria-hidden className={`absolute left-full transition-opacity ${active ? "opacity-100" : "opacity-0"}`}>]</span>
                    </span>
                  </span>
                  <span className="text-[14px] normal-case">{ch.value}</span>
                </a>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
