"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type VjAudioSource =
  | { kind: "track"; id: string; label: string }
  | { kind: "file"; label: string }
  | { kind: "url"; label: string }
  | { kind: "soundcloud"; url: string; label: string };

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

  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [source, setSource] = useState<VjAudioSource | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  const loadTrack = useCallback((id: string, src: string, label: string) => {
    setError(null);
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

  const togglePlay = useCallback(() => {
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
      audioRef.current?.pause();
      ctxRef.current?.close().catch(() => {});
    };
  }, []);

  return { analyser, source, isPlaying, error, loadTrack, loadFile, loadUrl, togglePlay };
}
