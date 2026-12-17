"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import RoomCanvas from "@/components/RoomCanvas";
import { ROOMS } from "@/lib/rooms";
import { TRACKS } from "@/lib/tracks";
import { useExperience } from "@/lib/store";
import { useVJStore, type VJParams, type WallId } from "@/lib/vj-params";
import { Slider, BandPicker, Section, InfoTip } from "./controls";
import { useVjAudioPreview } from "./useVjAudioPreview";

const WALL_LABELS: Record<WallId, string> = {
  back: "Back wall",
  left: "Left wall",
  right: "Right wall",
  ceiling: "Ceiling",
  floor: "Floor",
};
const WALL_IDS: WallId[] = ["back", "left", "right", "ceiling", "floor"];

const PCT = (v: number) => `${Math.round(v * 100)}%`;
const DEG = (v: number) => `${Math.round(v)}°`;
const TIME = (s: number) => {
  if (!Number.isFinite(s) || s < 0) s = 0;
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
};

export default function VjPanel({ savedParams }: { savedParams: VJParams }) {
  const router = useRouter();
  const params = useVJStore((s) => s.params);
  const dirty = useVJStore((s) => s.dirty);
  const load = useVJStore((s) => s.load);
  const markSaved = useVJStore((s) => s.markSaved);
  const resetToDefaults = useVJStore((s) => s.resetToDefaults);
  const setWall = useVJStore((s) => s.setWall);
  const setHueDriftSpeed = useVJStore((s) => s.setHueDriftSpeed);
  const setCue = useVJStore((s) => s.setCue);
  const setRipple = useVJStore((s) => s.setRipple);
  const setCamera = useVJStore((s) => s.setCamera);
  const setCameraLocked = useVJStore((s) => s.setCameraLocked);
  const setGlobal = useVJStore((s) => s.setGlobal);

  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [urlInput, setUrlInput] = useState("");
  // "Focus mode": hides the whole control panel so the room fills the
  // screen, and (where the browser allows it) requests real fullscreen
  // too — for watching the visuals live while actually DJing, not for
  // tuning sliders.
  const [focusMode, setFocusMode] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const audio = useVjAudioPreview();

  const exitFocusMode = useCallback(() => {
    setFocusMode(false);
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
  }, []);

  const enterFocusMode = useCallback(() => {
    setFocusMode(true);
    // Best-effort — fullscreen can be unsupported/denied (e.g. inside an
    // iframe); the panel still hides either way, which is the part that
    // always works.
    mainRef.current?.requestFullscreen?.().catch(() => {});
  }, []);

  // Keep the two in sync in both directions: pressing Escape or using the
  // browser's own "exit fullscreen" control should also bring the panel
  // back, and Escape should work even when fullscreen itself never
  // actually engaged.
  useEffect(() => {
    function onFullscreenChange() {
      if (!document.fullscreenElement) setFocusMode(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setFocusMode(false);
        return;
      }
      // Spacebar toggles the loaded preview source — same convention as
      // the live Listening Room. Guarded against INPUT/TEXTAREA/SELECT so
      // it doesn't fight the sliders, the URL field, or the file picker;
      // preventDefault stops the page scrolling and a double-toggle if a
      // button itself happens to be focused.
      if (e.code === "Space") {
        const targetTag = (e.target as HTMLElement | null)?.tagName;
        if (targetTag === "INPUT" || targetTag === "TEXTAREA" || targetTag === "SELECT") return;
        e.preventDefault();
        audio.togglePlay();
      }
    }
    document.addEventListener("fullscreenchange", onFullscreenChange);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [audio.togglePlay]);

  // Seed the live-editing store from whatever's actually saved right now
  // (not the module's hardcoded DEFAULT_VJ_PARAMS), and mark it clean —
  // the panel opens showing the real current live look, not "unsaved
  // changes" against it.
  useEffect(() => {
    load(savedParams);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Mirrors the preview's own transport (see useVjAudioPreview) into the
  // shared store CubeRoom reads liveness from, so pausing the loaded
  // track actually eases the preview to white like the real Room does.
  // Cleans up on unmount so it doesn't leak into any other page sharing
  // this same global store.
  useEffect(() => {
    useExperience.getState().setIsPlaying(audio.isPlaying);
    return () => useExperience.getState().setIsPlaying(false);
  }, [audio.isPlaying]);

  async function handleSave() {
    setSaveState("saving");
    setSaveError(null);
    try {
      const res = await fetch("/api/vj/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.detail || body?.error || `HTTP ${res.status}`);
      }
      markSaved();
      setSaveState("saved");
      setTimeout(() => setSaveState((s) => (s === "saved" ? "idle" : s)), 2000);
    } catch (err) {
      console.error(err);
      setSaveError(err instanceof Error ? err.message : String(err));
      setSaveState("error");
    }
  }

  async function handleLogout() {
    await fetch("/api/vj/logout", { method: "POST" });
    router.refresh();
  }

  return (
    <main
      ref={mainRef}
      className="ground-night flex min-h-dvh w-full flex-col bg-night text-glow lg:flex-row"
    >
      {/* Live preview — plays whatever's loaded via the Source bar below
          through the same AnalyserNode CubeRoom reads, so cues/ripple/colors
          react to real audio while tuning. No source loaded yet = ambient
          only (no cues firing), same as before this was added. */}
      <div
        className={`relative flex w-full shrink-0 flex-col ${
          focusMode
            ? "h-dvh"
            : "h-[50vh] border-b border-paper-2/15 lg:h-dvh lg:flex-1 lg:border-b-0 lg:border-r"
        }`}
      >
        <div className="relative flex-1">
          <RoomCanvas room={ROOMS[0]} analyser={audio.analyser} vjParams={params} />
          <p className="type-meta pointer-events-none absolute bottom-4 left-4 normal-case text-paper-2/50">
            {audio.source
              ? audio.source.kind === "soundcloud"
                ? "playing via SoundCloud — visualizer stays ambient"
                : audio.source.kind === "live"
                  ? `listening live — ${audio.source.label}`
                  : `${audio.isPlaying ? "playing" : "paused"} — ${audio.source.label}`
              : "live preview — load a source below to hear it react"}
          </p>
          {focusMode && (
            <button
              type="button"
              onClick={exitFocusMode}
              className="type-meta absolute right-4 top-4 border border-paper-2/30 bg-night/60 px-3 py-1.5 normal-case text-paper-2/60 hover:border-screen-blue hover:text-glow"
            >
              show controls (esc)
            </button>
          )}
        </div>

        {/* Source bar */}
        {!focusMode && (
        <div className="border-t border-paper-2/15 bg-night/80 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={audio.togglePlay}
              disabled={!audio.source || audio.source.kind === "soundcloud"}
              className="type-meta border border-paper-2/30 px-3 py-1.5 normal-case text-glow hover:border-screen-blue disabled:opacity-30"
            >
              {audio.source?.kind === "live" ? "stop" : audio.isPlaying ? "pause" : "play"}
            </button>
            {TRACKS.map((track) => (
              <button
                key={track.id}
                type="button"
                onClick={() => audio.loadTrack(track.id, track.src, track.artist ? `${track.artist} — ${track.title}` : track.title)}
                className={`type-meta border px-3 py-1.5 normal-case transition-colors ${
                  audio.source?.kind === "track" && audio.source.id === track.id
                    ? "border-screen-blue bg-screen-blue text-glow"
                    : "border-paper-2/30 text-paper-2/70 hover:border-paper-2/60"
                }`}
              >
                {track.title}
              </button>
            ))}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="type-meta border border-paper-2/30 px-3 py-1.5 normal-case text-paper-2/70 hover:border-paper-2/60"
            >
              upload a file…
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) audio.loadFile(file);
                e.target.value = "";
              }}
            />
            <form
              className="flex items-center gap-1"
              onSubmit={(e) => {
                e.preventDefault();
                if (urlInput.trim()) audio.loadUrl(urlInput.trim());
              }}
            >
              <input
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="or paste a link (incl. SoundCloud)…"
                className="w-56 border border-paper-2/30 bg-transparent px-2 py-1.5 font-mono text-xs text-glow placeholder:text-paper-2/40 focus:border-screen-blue focus:outline-none"
              />
              <button
                type="submit"
                className="type-meta border border-paper-2/30 px-3 py-1.5 normal-case text-paper-2/70 hover:border-paper-2/60"
              >
                load
              </button>
            </form>
            <button
              type="button"
              onClick={() => audio.requestDevices()}
              className="type-meta border border-paper-2/30 px-3 py-1.5 normal-case text-paper-2/70 hover:border-paper-2/60"
            >
              listen to a live input…
            </button>
            {audio.devices.length > 0 && (
              <select
                value={audio.source?.kind === "live" ? audio.source.deviceId : ""}
                onChange={(e) => {
                  const dev = audio.devices.find((d) => d.deviceId === e.target.value);
                  if (dev) audio.loadLiveInput(dev.deviceId, dev.label);
                }}
                className="type-meta border border-paper-2/30 bg-night px-2 py-1.5 normal-case text-glow focus:border-screen-blue focus:outline-none"
              >
                <option value="" disabled>
                  choose an input…
                </option>
                {audio.devices.map((d) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label}
                  </option>
                ))}
              </select>
            )}
          </div>
          {audio.source &&
            audio.source.kind !== "live" &&
            audio.source.kind !== "soundcloud" && (
              <div className="mt-2 flex items-center gap-2">
                <span className="type-meta w-9 shrink-0 text-right normal-case text-paper-2/50">
                  {TIME(audio.currentTime)}
                </span>
                <input
                  type="range"
                  min={0}
                  max={audio.duration || 0}
                  step={0.1}
                  value={Math.min(audio.currentTime, audio.duration || audio.currentTime)}
                  onChange={(e) => audio.seek(Number(e.target.value))}
                  disabled={!audio.duration}
                  className="h-1 flex-1 accent-screen-blue disabled:opacity-30"
                />
                <span className="type-meta w-9 shrink-0 normal-case text-paper-2/50">
                  {TIME(audio.duration)}
                </span>
              </div>
            )}
          {audio.error && (
            <p className="type-meta mt-2 normal-case text-signal-red">{audio.error}</p>
          )}
          {audio.source?.kind === "url" && !audio.error && (
            <p className="type-meta mt-2 normal-case text-paper-2/40">
              pasted links only drive the visualizer if that host allows cross-origin audio — it'll still play either way
            </p>
          )}
          {audio.source?.kind === "live" && (
            <p className="type-meta mt-2 normal-case text-paper-2/40">
              listening to &ldquo;{audio.source.label}&rdquo; live — for Traktor or another app's audio, route its output to a virtual input device (e.g. BlackHole 2ch) first, then pick that device here instead of a physical mic
            </p>
          )}
          {audio.source?.kind === "soundcloud" && (
            <>
              <p className="type-meta mt-2 normal-case text-paper-2/40">
                plays through SoundCloud's own player — it can't feed the room's visualizer (no direct audio access from another site's embed), so the room stays in its ambient idle look while this plays
              </p>
              {/* SoundCloud's widget, not our own audio element — this is
                  what actually plays the track. Re-mounted (via key) on
                  every new URL so it doesn't keep an old track queued. */}
              <iframe
                key={audio.source.url}
                title="SoundCloud player"
                width="100%"
                height="80"
                scrolling="no"
                allow="autoplay"
                className="mt-2 border-0"
                src={`https://w.soundcloud.com/player/?url=${encodeURIComponent(
                  audio.source.url
                )}&auto_play=true&hide_related=true&show_comments=false&show_user=true&show_reposts=false&visual=false`}
              />
            </>
          )}
        </div>
        )}
      </div>

      {/* Controls */}
      {!focusMode && (
      <div className="flex w-full flex-col lg:h-dvh lg:w-[380px] lg:shrink-0 lg:overflow-y-auto">
        <header className="flex items-center justify-between border-b border-paper-2/15 px-5 py-4">
          <h1 className="type-display text-lg font-bold normal-case">vj</h1>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setCameraLocked(!params.camera.locked)}
              title="Keep the camera dead center, ignoring mouse/touch movement — everywhere this room renders, including the live Listening Room, once saved"
              className={`type-label border px-3 py-1.5 text-xs normal-case transition-colors ${
                params.camera.locked
                  ? "border-screen-blue bg-screen-blue text-glow"
                  : "border-paper-2/30 text-paper-2/70 hover:border-screen-blue hover:text-glow"
              }`}
            >
              {params.camera.locked ? "camera locked" : "lock camera"}
            </button>
            <button
              type="button"
              onClick={enterFocusMode}
              title="Hide all controls and fill the screen with just the room — Esc to come back"
              className="type-label border border-paper-2/30 px-3 py-1.5 text-xs normal-case text-paper-2/70 transition-colors hover:border-screen-blue hover:text-glow"
            >
              fullscreen
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saveState === "saving"}
              className={`type-label border px-3 py-1.5 text-xs normal-case transition-colors ${
                dirty
                  ? "border-screen-blue bg-screen-blue text-glow hover:opacity-90"
                  : "border-paper-2/30 text-paper-2/50"
              } disabled:opacity-50`}
            >
              {saveState === "saving"
                ? "saving…"
                : saveState === "saved"
                  ? "saved ✓"
                  : saveState === "error"
                    ? "save failed"
                    : "save as live default"}
            </button>
          </div>
        </header>

        {saveState === "error" && saveError && (
          <p className="type-meta border-b border-paper-2/15 px-5 py-2 normal-case text-signal-red">
            {saveError}
          </p>
        )}

        <Section title="Walls">
          {WALL_IDS.map((id) => {
            const wall = params.walls[id];
            return (
              <div key={id} className="space-y-2 border border-paper-2/15 p-3">
                <p className="type-meta text-paper-2/70">{WALL_LABELS[id]}</p>
                <Slider
                  label="Hue"
                  value={wall.hue}
                  min={0}
                  max={360}
                  step={1}
                  format={DEG}
                  onChange={(v) => setWall(id, { hue: v })}
                  info="The wall's base color, as a position on the color wheel (0° = red, 120° = green, 240° = blue). This is the color it leans toward when the music swells."
                />
                <div>
                  <p className="type-meta mb-1 inline-flex items-center text-paper-2/70">
                    Reacts to
                    <InfoTip>
                      Which part of the music makes this wall brighten and shift color the most: bass
                      (kick/sub-bass), mid (vocals, snare), treble (hi-hats, cymbals, sparkle), or overall
                      (the whole mix&apos;s loudness).
                    </InfoTip>
                  </p>
                  <BandPicker value={wall.band} onChange={(band) => setWall(id, { band })} />
                </div>
                <Slider
                  label="Variance"
                  value={wall.variance}
                  min={0}
                  max={1}
                  step={0.01}
                  format={PCT}
                  onChange={(v) => setWall(id, { variance: v })}
                  info="How much this wall follows its own band (above) versus leaning on the room's shared, whole-room pulse. Higher = reacts more on its own; lower = moves more in sync with everything else."
                />
              </div>
            );
          })}
          <Slider
            label="Global hue drift speed"
            value={params.hueDriftSpeed}
            min={0}
            max={5}
            step={0.05}
            format={(v) => `${v.toFixed(2)}°/s`}
            onChange={setHueDriftSpeed}
            info="How fast the room's overall color slowly rotates around the color wheel over time, independent of the music. Higher = faster color cycling; 0 = colors stay put."
          />
        </Section>

        <Section title="Cues">
          <Slider
            label="Bass threshold"
            value={params.cues.bassThreshold}
            min={0.5}
            max={0.99}
            step={0.01}
            format={PCT}
            onChange={(v) => setCue("bassThreshold", v)}
            info="How loud a bass hit needs to be, relative to the track's own recent volume, before it triggers a color jump and a ripple pulse. Lower = smaller bass hits trigger it more often; higher = only the biggest drops do."
          />
          <Slider
            label="Mid threshold"
            value={params.cues.midThreshold}
            min={0.5}
            max={0.99}
            step={0.01}
            format={PCT}
            onChange={(v) => setCue("midThreshold", v)}
            info="Same idea as Bass threshold, but for mid-range hits (vocals, snare). Lower = triggers more often."
          />
          <Slider
            label="Treble threshold"
            value={params.cues.trebleThreshold}
            min={0.5}
            max={0.99}
            step={0.01}
            format={PCT}
            onChange={(v) => setCue("trebleThreshold", v)}
            info="Same idea again, but for treble hits (hi-hats, cymbals, sparkle). These fire much more often than bass/mid since treble transients repeat faster."
          />
        </Section>

        <Section title="Ripple / cascade">
          <Slider
            label="Idle speed"
            value={params.ripple.idleSpeed}
            min={0}
            max={0.1}
            step={0.001}
            onChange={(v) => setRipple("idleSpeed", v)}
            info="How fast the light ripple travels down the tunnel on its own, even during quiet moments with no hits."
          />
          <Slider
            label="Hit speed boost"
            value={params.ripple.hitSpeedGain}
            min={0}
            max={6}
            step={0.1}
            onChange={(v) => setRipple("hitSpeedGain", v)}
            info="How much faster the ripple speeds up right after a bass/mid/treble hit (see Cues above). Higher = hits make it surge forward noticeably."
          />
          <Slider
            label="Max strength"
            value={params.ripple.maxStrength}
            min={0.1}
            max={1}
            step={0.01}
            format={PCT}
            onChange={(v) => setRipple("maxStrength", v)}
            info="How bright the ripple can get at its very brightest, on the biggest hits."
          />
          <Slider
            label="Ring width (base)"
            value={params.ripple.ringWidthBase}
            min={0}
            max={0.4}
            step={0.01}
            onChange={(v) => setRipple("ringWidthBase", v)}
            info="How thick the glowing ripple band is while it's idling along (no hit happening)."
          />
          <Slider
            label="Ring width (on hit)"
            value={params.ripple.ringWidthGain}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => setRipple("ringWidthGain", v)}
            info="How much thicker the ripple band gets on top of its base width (above) when a hit fires."
          />
          <Slider
            label="Full-ring odds"
            value={params.ripple.fullRingOdds}
            min={0}
            max={1}
            step={0.01}
            format={PCT}
            onChange={(v) => setRipple("fullRingOdds", v)}
            info="How often a bass hit lights up the entire tunnel cross-section (ceiling + floor + both side walls) at once, versus narrowing to just one side. Higher = more often the whole room lights up together."
          />
        </Section>

        <Section title="Camera">
          <Slider
            label="Drift span"
            value={params.camera.driftSpan}
            min={0}
            max={40}
            step={1}
            format={(v) => `${v.toFixed(0)}u`}
            onChange={(v) => setCamera("driftSpan", v)}
            info="How far the camera slowly drifts forward and back along the tunnel, on its own. 0 = camera holds still (aside from look-around)."
          />
          <Slider
            label="Drift period"
            value={params.camera.driftPeriod}
            min={10}
            max={120}
            step={1}
            format={(v) => `${v.toFixed(0)}s`}
            onChange={(v) => setCamera("driftPeriod", v)}
            info="How long one full forward-and-back drift cycle takes. Lower = the drift feels quicker/more restless; higher = slower and more subtle."
          />
          <Slider
            label="Look sensitivity"
            value={params.camera.lookSensitivity}
            min={0}
            max={0.2}
            step={0.005}
            onChange={(v) => setCamera("lookSensitivity", v)}
            info="How quickly the camera turns to follow the visitor's cursor or finger. Higher = snappier, more responsive turning; lower = a slower, dreamier follow."
          />
          <Slider
            label="Yaw range"
            value={params.camera.yawRange}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => setCamera("yawRange", v)}
            info="How far left/right the camera can turn as the visitor moves their cursor to the edges of the screen."
          />
          <Slider
            label="Pitch range"
            value={params.camera.pitchRange}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => setCamera("pitchRange", v)}
            info="How far up/down the camera can tilt as the visitor moves their cursor toward the top/bottom of the screen."
          />
        </Section>

        <Section title="Global / post">
          <Slider
            label="Exposure"
            value={params.global.exposure}
            min={0.5}
            max={1.8}
            step={0.01}
            onChange={(v) => setGlobal("exposure", v)}
            info="Overall brightness of the whole room."
          />
          <Slider
            label="Frostedness"
            value={params.global.frostedness}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => setGlobal("frostedness", v)}
            info="0.50 (the middle) is the room's original look, unchanged. Drag toward 1 to fade the seams, soften the color toward milky white, and spread the light ripple into a wider glow — frosted glass. Drag toward 0 to go the other way: sharper seams, deeper color, more contrast — clearer and more vivid than the room's original design ever was."
          />
          <Slider
            label="Haze"
            value={params.global.haze}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => setGlobal("haze", v)}
            info="A separate, independent glow in the air on top of the room — like atmospheric fog or stage haze. Higher = more soft light bleeding off the brightest spots; lower = a cleaner, haze-free room. Works the same whether frostedness is high or low."
          />
          <Slider
            label="Vignette darkness"
            value={params.global.vignetteDarkness}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => setGlobal("vignetteDarkness", v)}
            info="How much the corners and edges of the view darken, framing the room like a camera vignette."
          />
          <Slider
            label="Color wash speed"
            value={params.global.colorWashSpeed}
            min={0.2}
            max={4}
            step={0.05}
            onChange={(v) => setGlobal("colorWashSpeed", v)}
            info="A color change now gradually washes in rather than cutting instantly — this sets how quickly. Low = a slow, lingering gradient wash between colors; high = a quicker wash (still gradual, never a hard cut). The room automatically washes faster right after a big hit (bass) and slower after a small one (treble) on top of whatever this is set to."
          />
          <Slider
            label="Panel count"
            value={params.global.panelCount}
            min={15}
            max={150}
            step={1}
            onChange={(v) => setGlobal("panelCount", v)}
            info="How many square picture-frame seams tile the length of the tunnel. Higher = more panels, packed closer together — tighter, busier seams. Lower = fewer panels, spread further apart — sparser, calmer. Doesn't change the tunnel's actual size, just how finely it's divided up."
          />
          <Slider
            label="Mobile fill"
            value={params.global.narrowScreenZoom}
            min={0}
            max={3}
            step={0.1}
            onChange={(v) => setGlobal("narrowScreenZoom", v)}
            info="How much the camera zooms in on narrow/portrait screens (phones held upright) so the tunnel fills the frame instead of reading as a small square surrounded by background. 0 = no zoom adjustment at all (how it used to look on phones). Higher = more aggressive zoom-in on narrow screens — fills more of the screen, but a very high value starts to lose the 'receding tunnel' look in favor of a flatter close-up. Doesn't affect landscape/desktop windows at all — only kicks in once a screen is taller than it is wide. Preview this one on your actual phone, not just by resizing this window."
          />
        </Section>

        <div className="flex items-center justify-between px-5 py-4">
          <button
            type="button"
            onClick={() => resetToDefaults()}
            className="type-meta normal-case text-paper-2/50 underline hover:text-paper-2"
          >
            reset to original
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="type-meta normal-case text-paper-2/50 underline hover:text-paper-2"
          >
            lock
          </button>
        </div>
      </div>
      )}
    </main>
  );
}
