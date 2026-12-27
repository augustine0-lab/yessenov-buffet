import type { StorageLike } from "./studentProfile.ts";

export const SOUND_STORAGE_KEY = "yu-sound-fx-v1";

export type SoundFxName =
  | "pop"
  | "whoosh"
  | "pour"
  | "crack"
  | "fanfare"
  | "pet"
  | "alarm"
  | "ding"
  | "coin"
  | "hit";

type AudioContextCtor = typeof AudioContext;

let cachedCtx: AudioContext | null = null;

function resolveStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage !== undefined) return storage;
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

export function isSoundEnabled(storage?: StorageLike | null): boolean {
  const target = resolveStorage(storage);
  if (!target) return true;
  try {
    const raw = target.getItem(SOUND_STORAGE_KEY);
    if (raw === "0" || raw === "false") return false;
    return true;
  } catch {
    return true;
  }
}

export function setSoundEnabled(
  enabled: boolean,
  storage?: StorageLike | null
): boolean {
  const target = resolveStorage(storage);
  if (target) {
    try {
      target.setItem(SOUND_STORAGE_KEY, enabled ? "1" : "0");
    } catch {
      // ignore storage quota errors
    }
  }
  return enabled;
}

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const win = window as Window & {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  const Ctor = win.AudioContext || win.webkitAudioContext;
  if (!Ctor) return null;

  try {
    if (!cachedCtx || cachedCtx.state === "closed") {
      cachedCtx = new Ctor();
    }
    if (cachedCtx.state === "suspended") {
      void cachedCtx.resume().catch(() => undefined);
    }
    return cachedCtx;
  } catch {
    return null;
  }
}

function scheduleTone(
  ctx: AudioContext,
  opts: {
    startOffsetSec: number;
    durationSec: number;
    freqStart: number;
    freqEnd?: number;
    type?: OscillatorType;
    peakGain?: number;
  }
) {
  const now = ctx.currentTime + opts.startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = opts.type ?? "sine";
  osc.frequency.setValueAtTime(opts.freqStart, now);
  if (opts.freqEnd && opts.freqEnd !== opts.freqStart) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(40, opts.freqEnd),
      now + opts.durationSec
    );
  }
  const peak = Math.min(0.14, opts.peakGain ?? 0.08);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peak, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + opts.durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + opts.durationSec + 0.015);
}

export function playSound(name: SoundFxName): void {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    switch (name) {
      case "pop":
        scheduleTone(ctx, {
          startOffsetSec: 0,
          durationSec: 0.08,
          freqStart: 420,
          freqEnd: 760,
          type: "sine",
          peakGain: 0.08,
        });
        break;
      case "whoosh":
        scheduleTone(ctx, {
          startOffsetSec: 0,
          durationSec: 0.13,
          freqStart: 480,
          freqEnd: 170,
          type: "triangle",
          peakGain: 0.07,
        });
        break;
      case "pour":
        scheduleTone(ctx, {
          startOffsetSec: 0,
          durationSec: 0.07,
          freqStart: 540,
          freqEnd: 680,
          type: "sine",
          peakGain: 0.06,
        });
        scheduleTone(ctx, {
          startOffsetSec: 0.06,
          durationSec: 0.07,
          freqStart: 660,
          freqEnd: 820,
          type: "sine",
          peakGain: 0.06,
        });
        scheduleTone(ctx, {
          startOffsetSec: 0.12,
          durationSec: 0.11,
          freqStart: 880,
          freqEnd: 1040,
          type: "triangle",
          peakGain: 0.07,
        });
        break;
      case "crack":
        scheduleTone(ctx, {
          startOffsetSec: 0,
          durationSec: 0.05,
          freqStart: 920,
          freqEnd: 260,
          type: "square",
          peakGain: 0.05,
        });
        scheduleTone(ctx, {
          startOffsetSec: 0.04,
          durationSec: 0.11,
          freqStart: 1240,
          freqEnd: 1520,
          type: "triangle",
          peakGain: 0.06,
        });
        break;
      case "fanfare":
        [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
          scheduleTone(ctx, {
            startOffsetSec: idx * 0.075,
            durationSec: idx === 3 ? 0.24 : 0.11,
            freqStart: freq,
            type: "triangle",
            peakGain: 0.08,
          });
        });
        break;
      case "pet":
        scheduleTone(ctx, {
          startOffsetSec: 0,
          durationSec: 0.09,
          freqStart: 580,
          freqEnd: 880,
          type: "sine",
          peakGain: 0.07,
        });
        scheduleTone(ctx, {
          startOffsetSec: 0.095,
          durationSec: 0.12,
          freqStart: 740,
          freqEnd: 1120,
          type: "sine",
          peakGain: 0.08,
        });
        break;
      case "alarm":
        scheduleTone(ctx, {
          startOffsetSec: 0,
          durationSec: 0.08,
          freqStart: 780,
          freqEnd: 980,
          type: "triangle",
          peakGain: 0.07,
        });
        scheduleTone(ctx, {
          startOffsetSec: 0.1,
          durationSec: 0.1,
          freqStart: 980,
          freqEnd: 1180,
          type: "triangle",
          peakGain: 0.08,
        });
        break;
      case "ding":
        scheduleTone(ctx, {
          startOffsetSec: 0,
          durationSec: 0.28,
          freqStart: 880,
          freqEnd: 1320,
          type: "sine",
          peakGain: 0.07,
        });
        break;
      case "coin":
        scheduleTone(ctx, {
          startOffsetSec: 0,
          durationSec: 0.06,
          freqStart: 987.77,
          type: "triangle",
          peakGain: 0.07,
        });
        scheduleTone(ctx, {
          startOffsetSec: 0.055,
          durationSec: 0.14,
          freqStart: 1318.51,
          type: "triangle",
          peakGain: 0.08,
        });
        break;
      case "hit":
        scheduleTone(ctx, {
          startOffsetSec: 0,
          durationSec: 0.14,
          freqStart: 190,
          freqEnd: 75,
          type: "sawtooth",
          peakGain: 0.07,
        });
        break;
    }
  } catch {
    // ignore Web Audio autoplay / headless restrictions
  }
}
