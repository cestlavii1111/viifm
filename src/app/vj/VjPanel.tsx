"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import RoomCanvas from "@/components/RoomCanvas";
import { ROOMS } from "@/lib/rooms";
import { useExperience } from "@/lib/store";
import { useVJStore, type VJParams, type WallId } from "@/lib/vj-params";
import { Slider, BandPicker, Section } from "./controls";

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
  const setGlobal = useVJStore((s) => s.setGlobal);

  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");

  // Seed the live-editing store from whatever's actually saved right now
  // (not the module's hardcoded DEFAULT_VJ_PARAMS), and mark it clean —
  // the panel opens showing the real current live look, not "unsaved
  // changes" against it.
  useEffect(() => {
    load(savedParams);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The preview renders the Room with no real audio — force "playing" so
  // it doesn't ease to white, and clean up on unmount so it doesn't leak
  // into any other page sharing this same global store.
  useEffect(() => {
    useExperience.getState().setIsPlaying(true);
    return () => useExperience.getState().setIsPlaying(false);
  }, []);

  async function handleSave() {
    setSaveState("saving");
    try {
      const res = await fetch("/api/vj/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params),
      });
      if (!res.ok) throw new Error(await res.text());
      markSaved();
      setSaveState("saved");
      setTimeout(() => setSaveState((s) => (s === "saved" ? "idle" : s)), 2000);
    } catch (err) {
      console.error(err);
      setSaveState("error");
    }
  }

  async function handleLogout() {
    await fetch("/api/vj/logout", { method: "POST" });
    router.refresh();
  }

  return (
    <main className="ground-night flex min-h-dvh w-full flex-col bg-night text-glow lg:flex-row">
      {/* Live preview — ambient look only (no real audio feed): confirms
          colors, ripple, camera and post-processing react to the sliders,
          but won't fire bass/mid/treble cues the way a real track would.
          Open /listening-room itself to true-audio-check a saved look. */}
      <div className="relative h-[42vh] w-full shrink-0 border-b border-paper-2/15 lg:h-dvh lg:flex-1 lg:border-b-0 lg:border-r">
        <RoomCanvas room={ROOMS[0]} analyser={null} vjParams={params} />
        <p className="type-meta pointer-events-none absolute bottom-4 left-4 normal-case text-paper-2/50">
          live preview — ambient, no audio feed
        </p>
      </div>

      {/* Controls */}
      <div className="flex w-full flex-col lg:h-dvh lg:w-[380px] lg:shrink-0 lg:overflow-y-auto">
        <header className="flex items-center justify-between border-b border-paper-2/15 px-5 py-4">
          <h1 className="type-display text-lg font-bold normal-case">vj</h1>
          <div className="flex items-center gap-3">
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
                />
                <div>
                  <p className="type-meta mb-1 text-paper-2/70">Reacts to</p>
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
          />
          <Slider
            label="Mid threshold"
            value={params.cues.midThreshold}
            min={0.5}
            max={0.99}
            step={0.01}
            format={PCT}
            onChange={(v) => setCue("midThreshold", v)}
          />
          <Slider
            label="Treble threshold"
            value={params.cues.trebleThreshold}
            min={0.5}
            max={0.99}
            step={0.01}
            format={PCT}
            onChange={(v) => setCue("trebleThreshold", v)}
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
          />
          <Slider
            label="Hit speed boost"
            value={params.ripple.hitSpeedGain}
            min={0}
            max={6}
            step={0.1}
            onChange={(v) => setRipple("hitSpeedGain", v)}
          />
          <Slider
            label="Max strength"
            value={params.ripple.maxStrength}
            min={0.1}
            max={1}
            step={0.01}
            format={PCT}
            onChange={(v) => setRipple("maxStrength", v)}
          />
          <Slider
            label="Ring width (base)"
            value={params.ripple.ringWidthBase}
            min={0}
            max={0.4}
            step={0.01}
            onChange={(v) => setRipple("ringWidthBase", v)}
          />
          <Slider
            label="Ring width (on hit)"
            value={params.ripple.ringWidthGain}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => setRipple("ringWidthGain", v)}
          />
          <Slider
            label="Full-ring odds"
            value={params.ripple.fullRingOdds}
            min={0}
            max={1}
            step={0.01}
            format={PCT}
            onChange={(v) => setRipple("fullRingOdds", v)}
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
          />
          <Slider
            label="Drift period"
            value={params.camera.driftPeriod}
            min={10}
            max={120}
            step={1}
            format={(v) => `${v.toFixed(0)}s`}
            onChange={(v) => setCamera("driftPeriod", v)}
          />
          <Slider
            label="Look sensitivity"
            value={params.camera.lookSensitivity}
            min={0}
            max={0.2}
            step={0.005}
            onChange={(v) => setCamera("lookSensitivity", v)}
          />
          <Slider
            label="Yaw range"
            value={params.camera.yawRange}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => setCamera("yawRange", v)}
          />
          <Slider
            label="Pitch range"
            value={params.camera.pitchRange}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => setCamera("pitchRange", v)}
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
          />
          <Slider
            label="Bloom intensity"
            value={params.global.bloomIntensity}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => setGlobal("bloomIntensity", v)}
          />
          <Slider
            label="Bloom threshold"
            value={params.global.bloomThreshold}
            min={0.5}
            max={1}
            step={0.01}
            onChange={(v) => setGlobal("bloomThreshold", v)}
          />
          <Slider
            label="Vignette darkness"
            value={params.global.vignetteDarkness}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => setGlobal("vignetteDarkness", v)}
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
    </main>
  );
}
