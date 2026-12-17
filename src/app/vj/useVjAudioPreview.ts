"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type VjAudioSource =
  | { kind: "track"; id: string; label: string }
  | { kind: "file"; label: string }
  | { kind: "url"; label: string }
  | { kind: "soundcloud"; url: string; label: string }
  | { kind: "live"; deviceId: string; label: string };

/** A pickable input device for "Live input" — e.g. a mic, or a virtual
 *  loopback device like BlackHole 2ch carrying another app's (Traktor's,
 *  etc.) audio output. */
export interface VjInputDevice {
  deviceId: string;
  label: string;
}

/** SoundCloud track/set pages (and their on.soundcloud.com share links)
 *  aren't direct audio files — <audio src> can't play them at all. They
 *  get routed to SoundCloud's own embeddable widget player instead (see
 *  loadUrl below), which can play them but, being a separate cross-origin
 *  iframe, can't feed the room's AnalyserNode — so unlike other pasted
 *  links, a SoundCloud one never drives the visualizer, only plays audio
 *  alongside the room's ambient idle look. */
function isSoundCloudUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === "soundcloud.com" || host.endsWith(".soundcloud.com");
  } catch {
    return false;
  }
}

/**
 * A standalone, simple audio chain for the /vj preview only — deliberately
 * NOT the site's real gapless AudioBufferSourceNode engine (see
 * src/lib/audio-engine.ts): this just needs *something* feeding the
 * AnalyserNode so sliders like cue thresholds can be tuned against real
 * audio, not the site's actual playback behavior (no gapless looping,
 * no Media Session, no iOS silent-mode workaround).
 */
export function useVjAudioPreview() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const liveStreamRef = useRef<MediaStream | null>(null);
  const liveSourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);

  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [source, setSource] = useState<VjAudioSource | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [devices, setDevices] = useState<VjInputDevice[]>([]);
  // Scrub bar state — only meaningful for a track/file/url source (a
  // real <audio> element with a timeline); live input and SoundCloud have
  // no comparable seekable position, so the panel just doesn't show the
  // scrubber for those.
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  // Built lazily, inside a user gesture (a click handler calling loadX),
  // so the browser's autoplay/AudioContext policies don't block it.
  function ensureChain(): { audio: HTMLAudioElement; ctx: AudioContext } {
    if (!audioRef.current) {
      const audio = new Audio();
      audio.addEventListener("play", () => setIsPlaying(true));
      audio.addEventListener("pause", () => setIsPlaying(false));
      audio.addEventListener("ended", () => setIsPlaying(false));
      audio.addEventListener("error", () =>
        setError("Couldn't load or play that audio — check the file or link.")
      );
      audio.addEventListener("timeupdate", () => setCurrentTime(audio.currentTime));
      audio.addEventListener("loadedmetadata", () =>
        setDuration(Number.isFinite(audio.duration) ? audio.duration : 0)
      );
      audioRef.current = audio;
    }
    if (!ctxRef.current) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const node = ctx.createMediaElementSource(audioRef.current);
      const analyserNode = ctx.createAnalyser();
      node.connect(analyserNode);
      analyserNode.connect(ctx.destination);
      ctxRef.current = ctx;
      sourceNodeRef.current = node;
      analyserRef.current = analyserNode;
      setAnalyser(analyserNode);
    }
    return { audio: audioRef.current, ctx: ctxRef.current };
  }

  function revokePreviousObjectUrl() {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }

  function stopLiveInput() {
    liveSourceNodeRef.current?.disconnect();
    liveSourceNodeRef.current = null;
    liveStreamRef.current?.getTracks().forEach((t) => t.stop());
    liveStreamRef.current = null;
  }

  const loadTrack = useCallback((id: string, src: string, label: string) => {
    setError(null);
    setCurrentTime(0);
    setDuration(0);
    stopLiveInput();
    revokePreviousObjectUrl();
    const { audio, ctx } = ensureChain();
    audio.crossOrigin = null; // same-origin site track — no CORS needed
    audio.src = src;
    ctx.resume();
    audio.play().catch(() => setError("Tap play again — playback needs a click first."));
    setSource({ kind: "track", id, label });
  }, []);

  const loadFile = useCallback((file: File) => {
    setError(null);
    setCurrentTime(0);
    setDuration(0);
    stopLiveInput();
    revokePreviousObjectUrl();
    const { audio, ctx } = ensureChain();
    const url = URL.createObjectURL(file);
    objectUrlRef.current = url;
    audio.crossOrigin = null; // blob: URL — same-origin regardless
    audio.src = url;
    ctx.resume();
    audio.play().catch(() => setError("Tap play again — playback needs a click first."));
    setSource({ kind: "file", label: file.name });
  }, []);

  const loadUrl = useCallback((url: string) => {
    setError(null);
    setCurrentTime(0);
    setDuration(0);
    stopLiveInput();

    if (isSoundCloudUrl(url)) {
      // Not a direct audio file — hand it to SoundCloud's own widget
      // instead of the <audio> element, and stop whatever that element
      // was doing (its analyser would otherwise just go on reading
      // silence from a paused track).
      audioRef.current?.pause();
      setSource({ kind: "soundcloud", url, label: url });
      return;
    }

    revokePreviousObjectUrl();
    const { audio, ctx } = ensureChain();
    // Pasted links need the remote server's OK (CORS) for the analyser to
    // read anything — without it the track still plays, but the visualizer
    // won't react (the browser silently zeroes out "tainted" audio data).
    audio.crossOrigin = "anonymous";
    audio.src = url;
    ctx.resume();
    audio.play().catch(() =>
      setError("Couldn't play that link — it may not allow cross-origin playback.")
    );
    setSource({ kind: "url", label: url });
  }, []);

  // Asks for mic/input permission (needed before device *labels* are
  // visible — browsers hide them until a grant exists) and lists every
  // available input, so a loopback device like "BlackHole 2ch" can be
  // picked out from a laptop's built-in mic rather than defaulting to it.
  const requestDevices = useCallback(async () => {
    setError(null);
    try {
      const perm = await navigator.mediaDevices.getUserMedia({ audio: true });
      perm.getTracks().forEach((t) => t.stop()); // just needed it for the permission grant
      const all = await navigator.mediaDevices.enumerateDevices();
      const inputs = all
        .filter((d) => d.kind === "audioinput")
        .map((d) => ({ deviceId: d.deviceId, label: d.label || "Input device" }));
      setDevices(inputs);
    } catch {
      setError("Couldn't access audio input devices — check mic/input permission in your browser settings.");
    }
  }, []);

  // Live input (a mic, or a virtual loopback device like BlackHole 2ch
  // carrying Traktor's or another app's output) — feeds the same
  // AnalyserNode as every other source, but is deliberately NOT connected
  // to ctx.destination: this is for driving the visualizer only, not
  // playback, since the point is to watch the room react to audio you're
  // already hearing through your own speakers/interface, not pipe it back
  // out through the browser tab too (which would just echo/double it).
  const loadLiveInput = useCallback((deviceId: string, label: string) => {
    setError(null);
    setCurrentTime(0);
    setDuration(0);
    revokePreviousObjectUrl();
    audioRef.current?.pause();
    stopLiveInput();
    const { ctx } = ensureChain();

    navigator.mediaDevices
      .getUserMedia({
        audio: {
          deviceId: { exact: deviceId },
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      })
      .then((stream) => {
        ctx.resume();
        const node = ctx.createMediaStreamSource(stream);
        if (analyserRef.current) node.connect(analyserRef.current);
        liveStreamRef.current = stream;
        liveSourceNodeRef.current = node;
        setSource({ kind: "live", deviceId, label });
        setIsPlaying(true);
      })
      .catch(() => setError("Couldn't open that input device."));
  }, []);

  // Scrubbing — jumps the underlying <audio> element directly. A no-op
  // for sources with nothing to seek (no source loaded yet, a live input,
  // or SoundCloud's own iframe, which this hook doesn't control).
  const seek = useCallback((time: number) => {
    const audio = audioRef.current;
    if (!audio || !audio.src || !Number.isFinite(time)) return;
    const clamped = Math.min(Math.max(time, 0), audio.duration || time);
    audio.currentTime = clamped;
    setCurrentTime(clamped);
  }, []);

  const togglePlay = useCallback(() => {
    // There's no meaningful "pause" for a live input feed — the one
    // action available is to stop listening to it entirely.
    setSource((current) => {
      if (current?.kind === "live") {
        stopLiveInput();
        setIsPlaying(false);
        return null;
      }
      return current;
    });
    const audio = audioRef.current;
    if (!audio || !audio.src) return;
    if (audio.paused) {
      ctxRef.current?.resume();
      audio.play().catch(() => setError("Tap play again — playback needs a click first."));
    } else {
      audio.pause();
    }
  }, []);

  useEffect(() => {
    return () => {
      revokePreviousObjectUrl();
      stopLiveInput();
      audioRef.current?.pause();
      ctxRef.current?.close().catch(() => {});
    };
  }, []);

  return {
    analyser,
    source,
    isPlaying,
    error,
    devices,
    currentTime,
    duration,
    loadTrack,
    loadFile,
    loadUrl,
    loadLiveInput,
    requestDevices,
    togglePlay,
    seek,
  };
}
