"use client";

/**
 * Browser-native Messenger notification chime (Web Audio API — zero external MP3 dependencies)
 * + Native Laptop Desktop Notifications (Web Notifications API) with global message deduplication.
 */

let sharedAudioCtx: AudioContext | null = null;
const notifiedMessageIds = new Set<string>();
let unlockListenersAttached = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  return sharedAudioCtx;
}

/**
 * Attaches one-time gesture listeners so Chrome/Edge unlock AudioContext cleanly.
 */
export function initChatAudioUnlock() {
  if (typeof window === "undefined" || unlockListenersAttached) return;
  unlockListenersAttached = true;
  const unlock = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
  };
  window.addEventListener("pointerdown", unlock, { passive: true });
  window.addEventListener("keydown", unlock, { passive: true });
}

export function isChatSoundMuted(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem("gocab_chat_sound_muted") === "1";
  } catch {
    return false;
  }
}

export function setChatSoundMuted(muted: boolean) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem("gocab_chat_sound_muted", muted ? "1" : "0");
  } catch {}
}

/**
 * Plays a pleasant Facebook Messenger–style two-tone chime (A5 -> C#6).
 */
export function playMessageNotificationSound() {
  if (typeof window === "undefined" || isChatSoundMuted()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;

    const playTone = (freq: number, startOffset: number, duration: number, peakGain: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(peakGain, now + startOffset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    // Crisp two-note Messenger pop
    playTone(880, 0, 0.14, 0.16);
    playTone(1174.66, 0.09, 0.18, 0.14);
  } catch {
    // Ignore audio context errors on restricted browsers
  }
}

export function getDesktopNotificationPermission(): NotificationPermission | "unsupported" {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  return Notification.permission;
}

export async function requestDesktopNotificationPermission(): Promise<
  NotificationPermission | "unsupported"
> {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  if (Notification.permission === "granted") return "granted";
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

/**
 * Fires a sound + native laptop desktop notification for a newly received message,
 * strictly deduplicated by messageId across all mounted chat components.
 */
export function notifyIncomingChatMessage(params: {
  messageId: string;
  title: string;
  body: string;
  tag?: string;
  onClick?: () => void;
}) {
  if (!params.messageId || notifiedMessageIds.has(params.messageId)) return;
  notifiedMessageIds.add(params.messageId);

  // 1. Always play the sound chime (unless muted)
  playMessageNotificationSound();

  // 2. Show native Windows / macOS desktop notification if granted
  if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
    try {
      const notif = new Notification(params.title, {
        body: params.body.slice(0, 140),
        tag: params.tag || `gocab-chat-${params.messageId}`,
        icon: "/favicon.ico",
        silent: true, // We already played our custom chime
      });
      notif.onclick = () => {
        try {
          window.focus();
          if (params.onClick) params.onClick();
          notif.close();
        } catch {}
      };
    } catch {
      // Fallback safely if OS blocks Notification constructor
    }
  }
}

export function markMessageAlreadySeen(messageId: string) {
  if (messageId) notifiedMessageIds.add(messageId);
}
