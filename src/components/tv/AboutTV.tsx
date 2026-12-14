"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useThree, type ThreeEvent } from "@react-three/fiber";
import { ContactShadows } from "@react-three/drei";
import * as THREE from "three";
import RetroTV, { type TVPower } from "@/components/tv/RetroTV";

/** Swap this file for the real recording (any aspect; it's cropped to 4:3). */
const VIDEO_SRC = "/about/vii-tv.mp4";

export type Channel = { label: string; value: string; href: string };

const pad = (n: number) => String(n).padStart(2, "0");

/** Pull the camera back on narrow screens so the whole TV stays in frame. */
function FitCamera() {
  const { camera, size } = useThree();
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const aspect = size.width / size.height;
    const halfFov = THREE.MathUtils.degToRad(cam.fov / 2);
    const needW = 3.75; // TV width plus room for its lean
    const needH = 3.35; // shell + pedestal + a little floor
    const zForW = needW / (2 * Math.tan(halfFov) * aspect);
    const zForH = needH / (2 * Math.tan(halfFov));
    cam.position.set(0, -0.05, Math.max(zForW, zForH));
    cam.lookAt(0, -0.2, 0);
    cam.updateProjectionMatrix();
  }, [camera, size]);
  return null;
}

function newCard() {
  const c = document.createElement("canvas");
  c.width = 960;
  c.height = 720;
  return { c, g: c.getContext("2d")! };
}
function toTexture(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace; // raw pass-through, like the video
  t.anisotropy = 4;
  return t;
}

/** A link channel's card: screen-blue, number + name in Vii Dot Round, handle in mono. */
function drawChannelCard(ch: Channel, number: number) {
  const { c, g } = newCard();
  const W = c.width;
  const H = c.height;
  g.fillStyle = "#2f72b5";
  g.fillRect(0, 0, W, H);
  g.fillStyle = "#f6f6f1";
  g.font = '400 84px "Vii Dot Round", monospace';
  g.textAlign = "left";
  g.fillText(`CH ${pad(number)}`, 90, 170);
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
  return toTexture(c);
}

/** "CH 00" laid over the recording, on a transparent canvas. */
function drawRecordingOsd() {
  const { c, g } = newCard();
  g.font = '400 84px "Vii Dot Round", monospace';
  // A flat night tab behind the label so it reads over bright footage.
  const w = g.measureText("CH 00").width;
  g.fillStyle = "rgba(14, 12, 16, 0.85)";
  g.fillRect(66, 88, w + 48, 108);
  g.fillStyle = "#f6f6f1";
  g.fillText("CH 00", 90, 170);
  return toTexture(c);
}

/**
 * The About page's TV and its remote.
 *
 * Channels: CH 00 is the recording, CH 01+ are the links (handles show only
 * on the TV). Change channel with the remote's number keys or ◀ ▶, a
 * left/right swipe on the TV (touch), or the arrow / number keys.
 * The screen is the "OK" button: on static it plays the recording, on CH 00
 * it plays/pauses, on a link channel it opens the link. Pressing the key of
 * the channel you're already on does the same.
 *
 * Desktop: off until the mouse is over the TV, then static + a hint; moving
 * off it while on untuned static switches it off. Touch: first tap turns it
 * on. The recording ending drops back to static.
 */
export default function AboutTV({ channels }: { channels: Channel[] }) {
  const COUNT = channels.length + 1; // + CH 00, the recording
  const [on, setOn] = useState(false);
  const [channel, setChannelState] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [osdFresh, setOsdFresh] = useState(false);
  const [canHover, setCanHover] = useState(true);
  const [videoAspect, setVideoAspect] = useState(4 / 3);
  const [cards, setCards] = useState<THREE.Texture[]>([]);
  const [osd, setOsd] = useState<THREE.Texture | null>(null);

  const onRef = useRef(false);
  const channelRef = useRef<number | null>(null);
  const hovering = useRef(false);
  const lastPointerType = useRef<string>("mouse");
  const pointer = useRef({ x: 0.5, y: 0.5 });
  const swipe = useRef<{ x: number; y: number; t: number } | null>(null);
  const swallowClickUntil = useRef(0);
  const osdTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const setPower = (v: boolean) => {
    onRef.current = v;
    setOn(v);
  };

  useEffect(() => {
    const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
    const update = () => setCanHover(mq.matches);
    update();
    mq.addEventListener("change", update);
    // Any real touch means tap hints, whatever the media query says.
    const onDown = (e: PointerEvent) => e.pointerType !== "mouse" && setCanHover(false);
    document.addEventListener("pointerdown", onDown);
    return () => {
      mq.removeEventListener("change", update);
      document.removeEventListener("pointerdown", onDown);
    };
  }, []);

  // Cards need the site fonts, so draw them once those are in.
  useEffect(() => {
    let cancelled = false;
    let made: THREE.Texture[] = [];
    let osdTex: THREE.Texture | null = null;
    Promise.all([
      document.fonts.load('400 84px "Vii Dot Round"'),
      document.fonts.load('500 150px "Vii Dot Round"'),
      document.fonts.load('400 46px "Roboto Mono"'),
    ])
      .catch(() => undefined)
      .then(() => {
        if (cancelled) return;
        made = channels.map((ch, i) => drawChannelCard(ch, i + 1));
        osdTex = drawRecordingOsd();
        setCards(made);
        setOsd(osdTex);
      });
    return () => {
      cancelled = true;
      made.forEach((t) => t.dispose());
      osdTex?.dispose();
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

  // Called from inside a click/tap/key so browsers allow sound.
  const play = useCallback(() => {
    if (!video) return;
    setPlaying(true);
    video.play().catch(() => setPlaying(false));
  }, [video]);
  const pause = useCallback(() => {
    video?.pause();
    setPlaying(false);
  }, [video]);

  const setChannel = useCallback(
    (c: number | null) => {
      if (c === channelRef.current) return;
      channelRef.current = c;
      setChannelState(c);
      clearTimeout(osdTimer.current);
      if (c === 0) {
        setOsdFresh(true);
        osdTimer.current = setTimeout(() => setOsdFresh(false), 2200);
        play();
      } else {
        pause();
      }
    },
    [play, pause]
  );

  useEffect(() => {
    if (!video) return;
    const onMeta = () => video.videoWidth && setVideoAspect(video.videoWidth / video.videoHeight);
    const onEnded = () => {
      video.currentTime = 0;
      setPlaying(false);
      setChannel(null); // back to static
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
      clearTimeout(osdTimer.current);
    };
  }, [video, texture, setChannel]);

  const open = useCallback(
    (i: number) => {
      const ch = channels[i - 1];
      if (!ch) return;
      if (ch.href.startsWith("http")) window.open(ch.href, "_blank", "noopener,noreferrer");
      else window.location.href = ch.href;
    },
    [channels]
  );

  /** Tune to a channel (turning the TV on if needed). */
  const tune = useCallback(
    (c: number) => {
      setPower(true);
      setChannel(c);
    },
    [setChannel]
  );
  const surf = useCallback(
    (dir: 1 | -1) => {
      const cur = channelRef.current;
      const next = cur === null ? (dir === 1 ? 0 : COUNT - 1) : (cur + dir + COUNT) % COUNT;
      tune(next);
    },
    [COUNT, tune]
  );

  /** The screen as the "OK" button. */
  const ok = useCallback(() => {
    const c = channelRef.current;
    if (!onRef.current) {
      setPower(true);
      return;
    }
    if (c === null) tune(0);
    else if (c === 0) {
      if (video && !video.paused) pause();
      else play();
    } else open(c);
  }, [tune, video, pause, play, open]);

  // Remote key: tune to it, or "OK" if it's already the channel you're on.
  const pressKey = (c: number) => {
    if (onRef.current && channelRef.current === c) ok();
    else tune(c);
  };

  // Keyboard: ← → surf, 0–9 tune.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, [contenteditable=true]")) return;
      if (e.key === "ArrowRight") surf(1);
      else if (e.key === "ArrowLeft") surf(-1);
      else if (/^[0-9]$/.test(e.key) && Number(e.key) < COUNT) tune(Number(e.key));
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [surf, tune, COUNT]);

  // ---- TV pointer handlers ----------------------------------------------
  const handleOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    hovering.current = true;
    if (e.pointerType === "mouse") {
      document.body.style.cursor = "pointer";
      if (!onRef.current) setPower(true);
    }
  };
  const handleOut = (e: ThreeEvent<PointerEvent>) => {
    hovering.current = false;
    if (e.pointerType === "mouse") {
      document.body.style.cursor = "";
      if (channelRef.current === null) setPower(false);
    }
  };
  const handleDown = (e: ThreeEvent<PointerEvent>) => {
    lastPointerType.current = e.pointerType;
  };
  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (performance.now() < swallowClickUntil.current) return; // was a swipe
    ok();
  };

  useEffect(() => () => void (document.body.style.cursor = ""), []);

  // ---- what the TV shows --------------------------------------------------
  const tvPower: TVPower = !on ? "off" : channel === 0 ? "video" : "static";
  const card = channel !== null && channel > 0 && cards.length ? channel - 1 : null;
  const tap = canHover ? "Click" : "Tap";
  const hint = !on
    ? canHover
      ? "Point at the TV to switch it on"
      : "Tap the TV to switch it on"
    : channel === null
      ? canHover
        ? "Click the screen to play · or change the channel"
        : "Tap the screen to play · swipe to change channels"
      : channel === 0
        ? `${tap} to ${playing ? "pause" : "play"}`
        : `${tap} the screen to open ${channels[channel - 1].label}`;

  const keyBase =
    "flex h-11 min-w-11 items-center justify-center border px-3 transition-colors focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-glow";

  return (
    <div className="flex flex-col items-center">
      <div
        className="relative h-[clamp(320px,100vw,74dvh)] w-full max-w-[1200px] touch-pan-y sm:h-[72dvh] sm:min-h-[460px]"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          pointer.current = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
        }}
        onPointerLeave={() => (pointer.current = { x: 0.5, y: 0.5 })}
        // Swipe left/right on the TV to change channels (touch and pen).
        onPointerDown={(e) => {
          if (e.pointerType !== "mouse") swipe.current = { x: e.clientX, y: e.clientY, t: performance.now() };
        }}
        onPointerUp={(e) => {
          const s = swipe.current;
          swipe.current = null;
          if (!s || e.pointerType === "mouse") return;
          const dx = e.clientX - s.x;
          const dy = e.clientY - s.y;
          if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) {
            swallowClickUntil.current = performance.now() + 400;
            surf(dx < 0 ? 1 : -1);
          }
        }}
        onPointerCancel={() => (swipe.current = null)}
      >
        <Canvas
          dpr={[1, 2]}
          camera={{ fov: 32, position: [0, 0.6, 8] }}
          onPointerMissed={() => {
            if (channelRef.current === null) setPower(false);
          }}
          aria-label="A retro TV. Channel 00 plays a recording from Vii; the other channels are where to find her."
        >
          <color attach="background" args={["#0e0c10"]} />
          <FitCamera />
          <ambientLight intensity={0.35} />
          <directionalLight position={[-3, 4, 5]} intensity={1.4} color="#fff2df" />
          <directionalLight position={[4, 2, -3]} intensity={0.5} color="#9fb4d6" />
          <RetroTV
            power={tvPower}
            videoTexture={texture}
            videoAspect={videoAspect}
            channel={card}
            channelTextures={cards}
            osdTexture={osd}
            osdVisible={on && channel === 0 && (osdFresh || !playing)}
            channelKnob={on ? channel : null}
            pointer={pointer}
            onPointerOver={handleOver}
            onPointerOut={handleOut}
            onPointerDown={handleDown}
            onClick={handleClick}
          />
          <ContactShadows position={[0, -1.47, 0]} opacity={0.55} scale={7} blur={2.4} far={2} />
        </Canvas>
      </div>

      <button
        type="button"
        onClick={ok}
        aria-live="polite"
        className="type-meta mt-3 min-h-11 px-3 text-glow/60 transition-colors hover:text-glow focus-visible:text-glow"
      >
        {hint}
      </button>

      {/* The remote: ◀ 00 01 02 03 ▶ */}
      <div role="group" aria-label="Remote" className="mt-6 flex items-center gap-2 font-mono text-[14px]">
        <button
          type="button"
          aria-label="Channel down"
          onClick={() => surf(-1)}
          className={`${keyBase} border-glow/20 text-glow/60 hover:border-glow/60 hover:text-glow`}
        >
          ◀
        </button>
        {Array.from({ length: COUNT }, (_, c) => {
          const active = on && channel === c;
          const name = c === 0 ? "Recording from Vii" : `${channels[c - 1].label}, ${channels[c - 1].value}`;
          return (
            <button
              key={c}
              type="button"
              aria-label={`Channel ${c}: ${name}`}
              aria-pressed={active}
              onClick={() => pressKey(c)}
              className={`${keyBase} ${
                active
                  ? "border-screen-blue bg-screen-blue text-glow"
                  : "border-glow/20 text-glow/60 hover:border-glow/60 hover:text-glow"
              }`}
            >
              {pad(c)}
            </button>
          );
        })}
        <button
          type="button"
          aria-label="Channel up"
          onClick={() => surf(1)}
          className={`${keyBase} border-glow/20 text-glow/60 hover:border-glow/60 hover:text-glow`}
        >
          ▶
        </button>
      </div>

      {/* The same links, plainly, for screen readers. */}
      <nav aria-label="Find me" className="sr-only">
        <ul>
          {channels.map((ch) => (
            <li key={ch.label}>
              <a href={ch.href}>
                {ch.label}: {ch.value}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
