export interface Track {
  id: string;
  /** Displayed as the song name in the player nav */
  title: string;
  /** Optional — shown alongside the title as "ARTIST — TITLE" */
  artist?: string;
  /** Path under /public pointing to an audio file, e.g. "/audio/set-01.mp3" */
  src: string;
  /** Set this for a long single mix (roughly 15+ minutes). The engine
   *  normally fully decodes a track into raw PCM for perfectly
   *  sample-accurate gapless looping (see audio-engine.ts) — great for a
   *  short loop, but decoded PCM size scales with duration alone (not
   *  the source file's compressed size), so a long mix can balloon to a
   *  gigabyte or more of memory and crash mobile Safari's tab. `stream:
   *  true` instead plays it through a native streaming <audio> element,
   *  which the browser buffers incrementally rather than decoding whole
   *  — safe at any length, at the cost of a barely-noticeable gap/re-
   *  sync at the loop point instead of a perfectly seamless one. */
  stream?: boolean;
}

/**
 * The room's playlist. The player nav (see TrackPlayer.tsx) cycles through
 * these independently of which visual room is active — right now there's
 * only one room, but the tracks aren't tied to it, so more can be added
 * here without touching the visuals at all.
 */
export const TRACKS: Track[] = [
  {
    id: "tunes-for-time-travel-001",
    title: "Tunes For Time Travel 001",
    src: "/audio/tunes-for-time-travel-001-trimmed.mp3",
    // ~51 minutes — see the `stream` field's own comment on Track above.
    stream: true,
  },
];
