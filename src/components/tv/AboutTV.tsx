"use client";

import { SPIRAL_CELLS } from "@/lib/spiral-cells";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import CrtScreen, { type TVPower } from "@/components/tv/CrtScreen";

/** Swap this file for the real recording (any aspect; it's cropped to 4:3). */
const VIDEO_SRC = "/about/vii-tv.mp4";

export type Channel = { label: string; value: string; href: string };

const pad = (n: number) => String(n).padStart(2, "0");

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

/** The spiral mark, drawn from its cell data at `size` px wide (tight
 *  bounds), top-left at (x, y), in the current fill colour. */
function drawSpiral(g: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const k = size / 810.3;
  const cell = 34.7 * k;
  const r = 9.6 * k;
  for (const [col, row] of SPIRAL_CELLS) {
    const cx = x + (38 + col * 36.93 - 38) * k;
    const cy = y + (38 + row * 36.93 - 185.7) * k;
    g.beginPath();
    if (typeof g.roundRect === "function") g.roundRect(cx, cy, cell, cell, r);
    else g.rect(cx, cy, cell, cell);
    g.fill();
  }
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
  // The small spiral in the corner (stands in for the name).
  g.globalAlpha = 0.7;
  drawSpiral(g, W - 90 - 56, H - 80 - 46, 56);
  g.globalAlpha = 1;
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

  // ---- light spill ---------------------------------------------------------
  // The picture lights the dark page around it, like a TV in a dark room:
  // cool grey flicker on static, screen-blue on a link channel, and the
  // recording's own average colour on CH 00 (sampled from a tiny copy of
  // the frame a few times a second). Off = no light.
  const spillRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = spillRef.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const sample = document.createElement("canvas");
    sample.width = 16;
    sample.height = 12;
    const sg = sample.getContext("2d", { willReadFrequently: true });
    const cur = { r: 0, g: 0, b: 0, a: 0 };
    const vid = { r: 120, g: 120, b: 120 };
    let frame = 0;
    let flicker = 1;
    let raf = 0;
    const tick = () => {
      frame++;
      let t = { r: 0, g: 0, b: 0, a: 0 };
      const c = channelRef.current;
      if (onRef.current) {
        if (c !== null && c > 0) {
          t = { r: 47, g: 114, b: 181, a: 0.5 };
        } else if (c === 0 && video && video.readyState >= 2) {
          if (sg && frame % 8 === 0) {
            try {
              sg.drawImage(video, 0, 0, 16, 12);
              const d = sg.getImageData(0, 0, 16, 12).data;
              let r = 0, g = 0, b = 0;
              for (let i = 0; i < d.length; i += 4) {
                r += d[i];
                g += d[i + 1];
                b += d[i + 2];
              }
              const n = d.length / 4;
              Object.assign(vid, { r: r / n, g: g / n, b: b / n });
            } catch {
              /* frame not readable yet */
            }
          }
          t = { ...vid, a: 0.45 };
        } else {
          if (!reduce && frame % 3 === 0) flicker = 0.75 + Math.random() * 0.5;
          t = { r: 196, g: 202, b: 214, a: 0.26 * flicker };
        }
      }
      const k = 0.12;
      cur.r += (t.r - cur.r) * k;
      cur.g += (t.g - cur.g) * k;
      cur.b += (t.b - cur.b) * k;
      cur.a += (t.a - cur.a) * (t.a > cur.a ? 0.1 : 0.16);
      const rgb = `${cur.r | 0}, ${cur.g | 0}, ${cur.b | 0}`;
      el.style.background = `radial-gradient(closest-side, rgba(${rgb}, ${cur.a.toFixed(3)}), rgba(${rgb}, 0))`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [video]);

  // ---- what the TV shows --------------------------------------------------
  const tvPower: TVPower = !on ? "off" : channel === 0 ? "video" : "static";
  const card = channel !== null && channel > 0 && cards.length ? channel - 1 : null;
  const tap = canHover ? "Click" : "Tap";
  const hint = !on
    ? canHover
      ? "Point at the screen to switch it on"
      : "Tap to switch on"
    : channel === null
      ? canHover
        ? "Click the screen to play · or change the channel"
        : "Tap to play · swipe for channels"
      : channel === 0
        ? `${tap} to ${playing ? "pause" : "play"}`
        : canHover
          ? `Click the screen to open ${channels[channel - 1].label}`
          : `Tap to open ${channels[channel - 1].label}`;

  // The hint lives inside the screen, like a TV's on-screen menu: always
  // shown while the screen is off (it's the only cue), otherwise shown for
  // a few seconds after each change and then faded out.
  const [hintShown, setHintShown] = useState(true);
  useEffect(() => {
    setHintShown(true);
    if (!on) return;
    const t = setTimeout(() => setHintShown(false), 3500);
    return () => clearTimeout(t);
  }, [hint, on]);

  const keyBase =
    "flex h-[38px] min-w-[38px] items-center justify-center border px-3 transition-colors focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-glow";

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col items-center">
      {/* The screen takes whatever height is left (a size container), at 4:3. */}
      <div className="relative flex min-h-0 w-full flex-1 items-center justify-center [container-type:size]">
      <div
        className="relative aspect-[4/3] w-[min(100cqw,calc(100cqh*4/3))] touch-pan-y"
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
        {/* light the screen throws onto the page (see "light spill" above) */}
        <div
          ref={spillRef}
          aria-hidden
          className="pointer-events-none absolute -inset-x-[45%] -inset-y-[40%] blur-3xl"
        />
        <Canvas
          className="!absolute inset-0"
          dpr={[1, 2]}
          orthographic
          camera={{ position: [0, 0, 5], zoom: 1 }}
          onPointerMissed={() => {
            if (channelRef.current === null) setPower(false);
          }}
          aria-label="A TV screen. Channel 00 plays a recording from Vii; the other channels are where to find her."
        >
          <CrtScreen
            power={tvPower}
            videoTexture={texture}
            videoAspect={videoAspect}
            channel={card}
            channelTextures={cards}
            osdTexture={osd}
            osdVisible={on && channel === 0 && (osdFresh || !playing)}
            onPointerOver={handleOver}
            onPointerOut={handleOut}
            onPointerDown={handleDown}
            onClick={handleClick}
          />
        </Canvas>

        {/* on-screen hint (a real button that acts as OK) */}
        <button
          type="button"
          onClick={ok}
          aria-live="polite"
          className={`type-meta absolute inset-x-0 bottom-[7%] z-10 mx-auto w-fit max-w-[86%] bg-night/80 max-sm:text-[11px] px-3 py-1.5 text-center text-glow/80 transition-opacity duration-500 hover:text-glow focus-visible:opacity-100 ${
            hintShown ? "opacity-100" : "pointer-events-none opacity-0"
          }`}
        >
          {hint}
        </button>
      </div>
      </div>


      {/* The remote: ◀ 00 01 02 03 ▶ */}
      <div role="group" aria-label="Remote" className="mt-4 flex shrink-0 items-center gap-2 font-mono text-[14px]">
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
