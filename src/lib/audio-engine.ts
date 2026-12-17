"use client";

import { useEffect, useRef, useState } from "react";
import type { Track } from "@/lib/tracks";

/**
 * Single shared AudioContext for the whole experience.
 * Created lazily — call getAudioContext() from inside a user-gesture
 * handler (the "Enter" button) so browsers don't block it.
 */
let sharedCtx: AudioContext | null = null;

// iPhone/iPad Safari (and iOS's other browsers, which all use WebKit) route
// Web Audio through the same audio session as the ringer by default — with
// the hardware mute switch flipped to silent, a raw AudioContext like the
// one below plays nothing at all, no matter what the in-page volume slider
// says. This is a real, long-standing iOS behavior (not a bug in this
// code), and there's no official API to opt an AudioContext itself out of
// it — but WebKit *does* put plain HTML5 `<audio>`/`<video>` elements on
// the separate "media" audio session instead, which the mute switch
// doesn't affect. Playing one continuously alongside the real AudioContext
// is what pulls the whole page's audio session over to "media" and lets
// the AudioContext's own sound through even in silent mode — the same
// technique used by widely-used unmute-ios-audio-type libraries. Content
// has to be actually present (near-silent, not literal digital zero —
// see silent-unlock.mp3, a ~1s tone mixed down to roughly -74dB, quiet
// enough to be inaudible under any real track but not so "silent" that
// WebKit optimizes the element's playback away and skips the session
// switch). It has no effect at all on desktop/Android, where there's no
// hardware mute switch to route around, so this is harmless to always run.
let unlockAudioEl: HTMLAudioElement | null = null;

function ensureSilentModeUnlock() {
  if (!unlockAudioEl) {
    unlockAudioEl = new Audio("/audio/silent-unlock.mp3");
    unlockAudioEl.loop = true;
    unlockAudioEl.volume = 1;
    // iOS also gates a bare <audio>.play() behind the same user-gesture
    // requirement as the AudioContext — fine here, since this only ever
    // runs from inside getAudioContext(), which itself only ever runs
    // from a gesture handler (see the comment on that function).
    unlockAudioEl.play().catch(() => undefined);
  } else if (unlockAudioEl.paused) {
    // Re-assert on every getAudioContext() call (also covers e.g. the tab
    // having been backgrounded and the element getting paused by the OS)
    // rather than only once, so a dropped session switch doesn't silently
    // stay dropped for the rest of the visit.
    unlockAudioEl.play().catch(() => undefined);
  }
}

/**
 * Chrome/Android and (independently of the silent-mode workaround above)
 * iOS Safari both suspend an AudioContext once its tab/page has been
 * hidden or backgrounded for a while, as a battery-saving measure — this
 * is a separate thing from the ringer/mute-switch routing handled above,
 * and it affects every platform, not just iOS. A suspended context stops
 * processing entirely: nothing plays, and any node scheduled to fire an
 * event (like an AudioBufferSourceNode's `onended`, which is what drives
 * auto-advancing to the next track below) simply never fires until the
 * context resumes. Re-requesting resume() the moment the page becomes
 * visible/focused again — rather than only doing it lazily the next time
 * getAudioContext() happens to be called from some other code path — is
 * what keeps a track that finished while the phone was locked from
 * getting stuck silent instead of rolling on to the next one the instant
 * the visitor comes back.
 */
function registerVisibilityResume(ctx: AudioContext) {
  const resume = () => {
    if (ctx.state === "suspended") {
      void ctx.resume();
    }
    // The OS can also pause the silent-mode-unlock element itself while
    // backgrounded — re-assert it here too so coming back from a locked
    // screen doesn't silently drop back into the ringer's audio session.
    ensureSilentModeUnlock();
  };
  document.addEventListener("visibilitychange", resume);
  window.addEventListener("pageshow", resume);
  window.addEventListener("focus", resume);
  return () => {
    document.removeEventListener("visibilitychange", resume);
    window.removeEventListener("pageshow", resume);
    window.removeEventListener("focus", resume);
  };
}

export function getAudioContext(): AudioContext {
  if (!sharedCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    // "playback" tells the browser this doesn't need low input-to-output
    // latency (there's no instrument or live input to respond to here) and
    // to prioritize a larger, more stable internal buffer instead. The
    // default "interactive" hint optimizes for the opposite trade-off —
    // small buffers for responsiveness — which leaves much less headroom
    // before a busy main thread (this room renders a full shader-driven
    // tunnel plus Bloom post-processing every frame) causes an audible
    // underrun: a brief dropout the audio clock then has to "catch up"
    // from, heard as a choppy stutter or a momentary speed/pitch wobble.
    // Nothing here needs sub-20ms latency, so there's no downside to
    // asking for the steadier buffer.
    sharedCtx = new Ctx({ latencyHint: "playback" });
  }
  if (sharedCtx.state === "suspended") {
    void sharedCtx.resume();
  }
  ensureSilentModeUnlock();
  return sharedCtx;
}

// Decoded-audio cache, keyed by resolved URL, so switching back to a track
// already played doesn't re-fetch or re-decode it. Decoding (not just
// fetching) up front is the actual point: a fully-decoded AudioBuffer
// played through an AudioBufferSourceNode loops sample-accurately, with
// none of the small re-decode gap an HTML <audio> element leaves at the
// loop point on an MP3 (its encoder/decoder frame padding means "loop"
// never quite lines back up seamlessly) — that gap is what was reading as
// an occasional choppy/clipped hiccup. It also removes the file's ongoing
// network/decode pipeline entirely from the picture once loaded, which is
// the other thing that pipeline could stutter on under load.
const bufferCache = new Map<string, Promise<AudioBuffer>>();

function loadBuffer(ctx: AudioContext, src: string): Promise<AudioBuffer> {
  const resolved = new URL(src, window.location.href).href;
  let pending = bufferCache.get(resolved);
  if (!pending) {
    pending = fetch(resolved)
      .then((res) => res.arrayBuffer())
      .then((data) => ctx.decodeAudioData(data));
    bufferCache.set(resolved, pending);
    // Don't cache a failed attempt — let a later play() retry instead of
    // permanently treating one transient network blip as this track being
    // broken for the rest of the session.
    pending.catch(() => bufferCache.delete(resolved));
  }
  return pending;
}

/**
 * Call this synchronously inside the real user-gesture handler (the
 * "Enter" click) for whichever track loads first. Kicks off that track's
 * fetch + decode as early as possible so the first real play() has a head
 * start rather than starting cold -- decoding a multi-megabyte MP3 can take
 * a noticeable moment, and doing that work while the visitor is still
 * looking at the landing gate is free.
 *
 * (An older version of this function primed an HTMLMediaElement's
 * autoplay gate instead -- Safari silently drops a `.play()` call that
 * isn't in the same call stack as the gesture that triggered it. Now that
 * playback goes through raw AudioBufferSourceNodes there's no such gate:
 * starting a buffer source only needs the AudioContext to be running,
 * which getAudioContext() above already resumes synchronously from this
 * same click.)
 *
 * Takes the whole Track (not just its src) so it can skip priming a
 * `stream: true` track entirely -- this is the exact bug that was
 * crashing the real Listening Room: this function unconditionally
 * fetched + decodeAudioData'd the *whole* file into a raw PCM
 * AudioBuffer on the very first tap, regardless of the track's own
 * `stream` flag, which the main engine (see useAudioEngine below) was
 * correctly routing around. On a ~51-minute track that is 1GB+ of
 * decode happening in the background a second or two after playback
 * (correctly, via the streaming path) already started -- blowing past
 * iOS Safari's per-tab memory ceiling and crashing the whole page, every
 * single time, shortly after the real streaming audio had already begun.
 * A streaming track's own native <audio> element already buffers
 * incrementally on its own; it doesn't need (or want) this at all.
 */
export function primeAudioPlayback(track: Pick<Track, "src" | "stream">) {
  if (track.stream) return;
  const ctx = getAudioContext();
  void loadBuffer(ctx, track.src).catch(() => undefined);
}

interface SynthVoice {
  oscillators: OscillatorNode[];
  filter: BiquadFilterNode;
  pulseGain: GainNode;
  lfo: OscillatorNode;
  lfoGain: GainNode;
}

// How long the gain ramp takes when starting/stopping a track — kept in
// one place since the "pause" path below needs to wait this long before
// actually tearing down the playing source (see stopSourceAfterFade).
const TRACK_FADE_SECONDS = 0.4;

/**
 * Drives the audio graph for the currently loaded track and exposes the
 * shared AnalyserNode so visual scenes can read frequency data in their
 * render loop.
 *
 * - If a track src is given, its fully-decoded AudioBuffer is played
 *   through a fresh AudioBufferSourceNode each time (a source node can
 *   only ever be started once — see stopCurrentSource for how pause/
 *   resume and track-switching work around that). Each track plays once
 *   (no looping) and calls the optional onTrackEnd callback when it
 *   finishes naturally, so the caller can advance to the next track in the
 *   playlist instead of the same one repeating forever.
 * - If not, a generative ambient pad (a few detuned oscillators through a
 *   slow-sweeping filter, plus a soft sub pulse) fills in so the room is
 *   still audio-reactive before there's a track loaded.
 */
export function useAudioEngine(
  audioSrc: string | undefined,
  isPlaying: boolean,
  volume: number,
  onTrackEnd?: () => void,
  // See the `stream` field on Track (tracks.ts) — true for a long single
  // mix that should stream through a native <audio> element instead of
  // being fully decoded into an in-memory AudioBuffer (which is what
  // gives the buffer path below its perfectly sample-accurate gapless
  // looping, but at a memory cost that scales with duration alone and can
  // crash a mobile tab on a long track).
  useStreaming = false
) {
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  // Always call the latest onTrackEnd from inside the source's `onended`
  // handler without needing to re-run the track-switching effect (and
  // therefore re-subscribe) every time the caller passes a fresh function
  // reference.
  const onTrackEndRef = useRef(onTrackEnd);
  onTrackEndRef.current = onTrackEnd;

  const masterGainRef = useRef<GainNode | null>(null);
  const audioGainRef = useRef<GainNode | null>(null);
  const synthRef = useRef<SynthVoice | null>(null);
  const synthGainRef = useRef<GainNode | null>(null);

  // Buffer-source playback bookkeeping for the current track. An
  // AudioBufferSourceNode has no pause/resume of its own — once stopped it
  // can't be restarted — so "pausing" means stopping it while remembering
  // how far in we were (offsetRef), and "resuming" means creating a fresh
  // node and starting it at that remembered offset.
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const currentSrcRef = useRef<string | undefined>(undefined);
  const offsetRef = useRef(0);
  const startedAtRef = useRef(0);
  const pendingStopRef = useRef<number | undefined>(undefined);
  // AudioBufferSourceNode fires `ended` both when a track finishes playing
  // out naturally AND when we call .stop() on it ourselves (pausing,
  // switching tracks, or unmounting). Only the former should advance to
  // the next track — this flag is set right before every deliberate
  // .stop() so the handler can tell the two apart.
  const intentionalStopRef = useRef(false);

  // Streaming-path bookkeeping (see useStreaming above) — deliberately
  // much simpler than the buffer path's offset/startedAt dance, since a
  // native <audio> element already tracks its own position and supports
  // pause()/play() directly; nothing here needs to compute or restore an
  // offset by hand.
  const streamElRef = useRef<HTMLAudioElement | null>(null);
  const streamNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  const streamEndedHandlerRef = useRef<(() => void) | null>(null);

  // --- one-time graph setup -------------------------------------------------
  useEffect(() => {
    const ctx = getAudioContext();
    const unregisterVisibilityResume = registerVisibilityResume(ctx);

    const masterGain = ctx.createGain();
    masterGain.gain.value = volume;
    const analyserNode = ctx.createAnalyser();
    analyserNode.fftSize = 256;
    analyserNode.smoothingTimeConstant = 0.82;

    masterGain.connect(analyserNode);
    analyserNode.connect(ctx.destination);
    masterGainRef.current = masterGain;
    setAnalyser(analyserNode);

    const audioGain = ctx.createGain();
    audioGain.gain.value = 0;
    audioGain.connect(masterGain);
    audioGainRef.current = audioGain;

    const synthGain = ctx.createGain();
    synthGain.gain.value = 0;
    synthGainRef.current = synthGain;
    synthGain.connect(masterGain);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 800;
    filter.Q.value = 0.6;
    filter.connect(synthGain);

    const freqs = [55, 55.5, 82.4, 110.2];
    const oscillators = freqs.map((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = i % 2 === 0 ? "sawtooth" : "sine";
      osc.frequency.value = f;
      const voiceGain = ctx.createGain();
      voiceGain.gain.value = 0.18 / freqs.length;
      osc.connect(voiceGain);
      voiceGain.connect(filter);
      osc.start();
      return osc;
    });

    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.06;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 500;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();

    const pulseGain = ctx.createGain();
    pulseGain.gain.value = 1;

    synthRef.current = { oscillators, filter, pulseGain, lfo, lfoGain };

    // slow pulse so the synth pad still has movement for visuals to grab onto
    let pulseTimer: number | undefined;
    const schedulePulse = () => {
      const now = ctx.currentTime;
      filter.frequency.cancelScheduledValues(now);
      filter.frequency.setTargetAtTime(1400, now, 0.4);
      filter.frequency.setTargetAtTime(700, now + 1.2, 0.9);
      pulseTimer = window.setTimeout(schedulePulse, 2600);
    };
    schedulePulse();

    return () => {
      unregisterVisibilityResume();
      if (pulseTimer) window.clearTimeout(pulseTimer);
      if (pendingStopRef.current) window.clearTimeout(pendingStopRef.current);
      oscillators.forEach((o) => {
        try {
          o.stop();
        } catch {
          /* already stopped */
        }
      });
      try {
        lfo.stop();
      } catch {
        /* already stopped */
      }
      if (sourceRef.current) {
        intentionalStopRef.current = true;
        try {
          sourceRef.current.stop();
        } catch {
          /* already stopped */
        }
        sourceRef.current.disconnect();
        sourceRef.current = null;
      }
      if (streamElRef.current) {
        if (streamEndedHandlerRef.current) {
          streamElRef.current.removeEventListener("ended", streamEndedHandlerRef.current);
        }
        streamElRef.current.pause();
        streamElRef.current.removeAttribute("src");
        streamElRef.current.load();
        streamElRef.current = null;
      }
      streamNodeRef.current?.disconnect();
      streamNodeRef.current = null;
      masterGain.disconnect();
      analyserNode.disconnect();
      audioGain.disconnect();
      synthGain.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- react to volume changes ----------------------------------------------
  useEffect(() => {
    if (masterGainRef.current) {
      masterGainRef.current.gain.setTargetAtTime(
        volume,
        getAudioContext().currentTime,
        0.05
      );
    }
  }, [volume]);

  // --- react to the active track: switch between track and synth pad -------
  useEffect(() => {
    const ctx = getAudioContext();
    const audioGain = audioGainRef.current;
    const synthGain = synthGainRef.current;
    if (!audioGain || !synthGain) return;

    // Actually tears the currently-playing source down, banking how far
    // into the track it had gotten so a later resume picks up from there
    // instead of restarting at 0. Cancels any fade-out-then-stop that was
    // already pending (see the isPlaying=false branch below) so this never
    // double-stops a node that's already gone.
    const stopCurrentSource = () => {
      if (pendingStopRef.current) {
        window.clearTimeout(pendingStopRef.current);
        pendingStopRef.current = undefined;
      }
      const source = sourceRef.current;
      if (source) {
        offsetRef.current += ctx.currentTime - startedAtRef.current;
        intentionalStopRef.current = true;
        try {
          source.stop();
        } catch {
          /* already stopped */
        }
        source.disconnect();
        sourceRef.current = null;
      }
    };

    // Streaming-path equivalent of stopCurrentSource — full teardown
    // (remove the `ended` listener, pause, clear the element's source,
    // disconnect the node). Used when switching away from a streaming
    // track entirely; a plain pause (see the isPlaying=false branch
    // below) just calls .pause() directly instead, since unlike an
    // AudioBufferSourceNode this element can actually resume on its own.
    const stopCurrentStream = () => {
      if (pendingStopRef.current) {
        window.clearTimeout(pendingStopRef.current);
        pendingStopRef.current = undefined;
      }
      const el = streamElRef.current;
      if (el) {
        if (streamEndedHandlerRef.current) {
          el.removeEventListener("ended", streamEndedHandlerRef.current);
          streamEndedHandlerRef.current = null;
        }
        el.pause();
        el.removeAttribute("src");
        el.load();
      }
      streamNodeRef.current?.disconnect();
      streamNodeRef.current = null;
      streamElRef.current = null;
    };

    const usingTrack = Boolean(audioSrc);
    let cancelled = false;

    if (usingTrack) {
      synthGain.gain.setTargetAtTime(0, ctx.currentTime, 0.4);

      if (currentSrcRef.current !== audioSrc) {
        // Switching tracks (or switching between the buffer and
        // streaming paths) — whatever was playing is now the wrong file,
        // so there's nothing to preserve position for. Tear down both;
        // only one is ever actually populated at a time, so the other
        // call is always a no-op.
        stopCurrentSource();
        stopCurrentStream();
        offsetRef.current = 0;
        currentSrcRef.current = audioSrc;
      }

      if (useStreaming) {
        // --- streaming path: a native <audio> element, incrementally
        // buffered by the browser rather than fully decoded up front —
        // see the `stream` field on Track and useStreaming above for why.
        if (isPlaying) {
          if (pendingStopRef.current) {
            window.clearTimeout(pendingStopRef.current);
            pendingStopRef.current = undefined;
          }
          if (!streamElRef.current) {
            const el = new Audio();
            el.crossOrigin = null; // same-origin site asset — no CORS needed
            el.preload = "auto";
            el.src = audioSrc!;
            const node = ctx.createMediaElementSource(el);
            node.connect(audioGain);
            // Fires only on a genuine natural end — pausing or tearing
            // this element down (stopCurrentStream above) never triggers
            // it, so unlike the buffer path's onended there's no need to
            // distinguish a deliberate stop from a real one here.
            const onEnded = () => onTrackEndRef.current?.();
            el.addEventListener("ended", onEnded);
            streamEndedHandlerRef.current = onEnded;
            streamElRef.current = el;
            streamNodeRef.current = node;
          }
          // Resuming after a real pause is just .play() — the element
          // remembers its own position natively, no offset math needed.
          streamElRef.current.play().catch(() => undefined);
          audioGain.gain.setTargetAtTime(1, ctx.currentTime, TRACK_FADE_SECONDS);
        } else {
          audioGain.gain.setTargetAtTime(0, ctx.currentTime, TRACK_FADE_SECONDS);
          if (streamElRef.current && !pendingStopRef.current) {
            pendingStopRef.current = window.setTimeout(() => {
              pendingStopRef.current = undefined;
              streamElRef.current?.pause();
            }, TRACK_FADE_SECONDS * 1000 * 3);
          }
        }
      } else if (isPlaying) {
        // A pause-then-quick-resume before the fade-out below finished
        // tearing the node down means it's still playing — just cancel
        // that pending stop and ramp the gain back up, rather than
        // restarting the buffer from a recomputed offset for no reason.
        if (pendingStopRef.current) {
          window.clearTimeout(pendingStopRef.current);
          pendingStopRef.current = undefined;
        }
        if (!sourceRef.current) {
          void loadBuffer(ctx, audioSrc!)
            .then((buffer) => {
              // Stale by the time it resolved — the track or play state
              // changed again while this was decoding.
              if (cancelled || currentSrcRef.current !== audioSrc || sourceRef.current) return;
              const source = ctx.createBufferSource();
              source.buffer = buffer;
              // Play through once and advance to the next track rather than
              // looping the same one forever. `ended` also fires for our own
              // deliberate .stop() calls (pause, track switch, unmount) —
              // intentionalStopRef distinguishes those from a real, natural
              // end-of-track so only the latter calls onTrackEnd.
              source.loop = false;
              source.onended = () => {
                if (intentionalStopRef.current) {
                  intentionalStopRef.current = false;
                  return;
                }
                if (sourceRef.current === source) {
                  sourceRef.current = null;
                }
                offsetRef.current = 0;
                onTrackEndRef.current?.();
              };
              source.connect(audioGain);
              const offset = buffer.duration > 0 ? offsetRef.current % buffer.duration : 0;
              source.start(0, offset);
              startedAtRef.current = ctx.currentTime;
              sourceRef.current = source;
            })
            .catch(() => {
              // A flaky fetch or a decode failure here used to leave the
              // room stuck: audioGain had already been ramped up below, but
              // with no source node ever created there was nothing to play
              // and nothing left to retry it later — this promise had
              // already settled, so the effect would never run again on
              // its own. That's what read as "the music stops entirely
              // after a track ends" — silence until the visitor manually
              // clicked an arrow, which works only because switching
              // tracks changes audioSrc and forces this whole effect (and
              // therefore a fresh load attempt) to re-run. Instead, treat a
              // failed load the same as a track that finished playing —
              // skip ahead on its own rather than waiting for a person to
              // notice and intervene.
              if (cancelled || currentSrcRef.current !== audioSrc) return;
              offsetRef.current = 0;
              onTrackEndRef.current?.();
            });
        }
        audioGain.gain.setTargetAtTime(1, ctx.currentTime, TRACK_FADE_SECONDS);
      } else {
        audioGain.gain.setTargetAtTime(0, ctx.currentTime, TRACK_FADE_SECONDS);
        // Wait for the fade to actually finish before stopping the node —
        // stopping it immediately would cut the tail of that fade off as
        // an audible click instead of a smooth silence.
        if (sourceRef.current && !pendingStopRef.current) {
          pendingStopRef.current = window.setTimeout(() => {
            pendingStopRef.current = undefined;
            stopCurrentSource();
          }, TRACK_FADE_SECONDS * 1000 * 3);
        }
      }
    } else {
      stopCurrentSource();
      stopCurrentStream();
      currentSrcRef.current = undefined;
      offsetRef.current = 0;
      audioGain.gain.setTargetAtTime(0, ctx.currentTime, 0.4);
      synthGain.gain.setTargetAtTime(isPlaying ? 1 : 0, ctx.currentTime, 0.6);
    }

    return () => {
      cancelled = true;
    };
  }, [audioSrc, isPlaying, useStreaming]);

  return { analyser };
}

/**
 * Publishes now-playing info and transport controls through the Media
 * Session API — the mechanism browsers use to show lock-screen/control-
 * center "now playing" cards and hardware/Bluetooth media-key controls,
 * and (more importantly here) the standard way a site tells the OS this
 * really is an active media session worth keeping alive in the
 * background. There's no guarantee this makes background/lock-screen
 * playback bulletproof on every device — that's ultimately up to each
 * browser/OS's own power-management policy, and a plain website can't
 * force it the way a native app with a background-audio entitlement can
 * — but this is the correct, standard way to ask for it, and it's what
 * every other web-based music player relies on for the same behavior.
 *
 * The play/pause/previous/next handlers here double as a recovery path:
 * a tap on the lock-screen or Bluetooth-headset controls is its own
 * trusted user gesture as far as the OS is concerned (separate from any
 * gesture on the page itself), so resuming the AudioContext from inside
 * these handlers can revive a context the OS had suspended while the
 * screen was locked, in cases where simply coming back to the tab
 * doesn't already do it (see registerVisibilityResume above).
 */
export function useMediaSessionControls(
  track: { title: string; artist?: string } | undefined,
  isPlaying: boolean,
  handlers: {
    onPlay: () => void;
    onPause: () => void;
    onNext: () => void;
    onPrev: () => void;
  }
) {
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    navigator.mediaSession.metadata = track
      ? new MediaMetadata({
          title: track.title,
          artist: track.artist ?? "Vii*",
          artwork: [{ src: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
        })
      : null;
    navigator.mediaSession.playbackState = isPlaying ? "playing" : "paused";
  }, [track, isPlaying]);

  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    const ms = navigator.mediaSession;
    ms.setActionHandler("play", () => {
      void getAudioContext().resume();
      handlersRef.current.onPlay();
    });
    ms.setActionHandler("pause", () => handlersRef.current.onPause());
    ms.setActionHandler("previoustrack", () => {
      void getAudioContext().resume();
      handlersRef.current.onPrev();
    });
    ms.setActionHandler("nexttrack", () => {
      void getAudioContext().resume();
      handlersRef.current.onNext();
    });
    return () => {
      ms.setActionHandler("play", null);
      ms.setActionHandler("pause", null);
      ms.setActionHandler("previoustrack", null);
      ms.setActionHandler("nexttrack", null);
    };
  }, []);
}

export interface FrequencyBands {
  bass: number;
  mid: number;
  treble: number;
  overall: number;
}

/**
 * Call once per scene and reuse the returned Uint8Array across frames to
 * avoid allocating garbage inside useFrame.
 */
export function createFrequencyBuffer(
  analyser: AnalyserNode
): Uint8Array<ArrayBuffer> {
  return new Uint8Array(analyser.frequencyBinCount);
}

/** Reads normalized (0..1) low/mid/high energy for the current frame. */
export function readFrequencyBands(
  analyser: AnalyserNode,
  buffer: Uint8Array<ArrayBuffer>
): FrequencyBands {
  analyser.getByteFrequencyData(buffer);
  const n = buffer.length;
  const bassEnd = Math.max(1, Math.floor(n * 0.15));
  const midEnd = Math.max(bassEnd + 1, Math.floor(n * 0.5));

  let bassSum = 0;
  for (let i = 0; i < bassEnd; i++) bassSum += buffer[i];
  let midSum = 0;
  for (let i = bassEnd; i < midEnd; i++) midSum += buffer[i];
  let trebleSum = 0;
  for (let i = midEnd; i < n; i++) trebleSum += buffer[i];
  let totalSum = 0;
  for (let i = 0; i < n; i++) totalSum += buffer[i];

  return {
    bass: bassSum / bassEnd / 255,
    mid: midSum / (midEnd - bassEnd) / 255,
    treble: trebleSum / (n - midEnd || 1) / 255,
    overall: totalSum / n / 255,
  };
}
