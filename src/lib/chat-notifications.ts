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
 * Plays a loud, bright, cut-through-music triple-chime (C6 -> E6 -> G6)
 * using dual oscillators + DynamicsCompressorNode so it stays crystal clear even over music.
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

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-12, now);
    compressor.knee.setValueAtTime(10, now);
    compressor.ratio.setValueAtTime(6, now);
    compressor.attack.setValueAtTime(0.003, now);
    compressor.release.setValueAtTime(0.15, now);
    compressor.connect(ctx.destination);

    const playPunchyNote = (freq: number, startOffset: number, duration: number, peakGain: number) => {
      // Fundamental triangle wave (cuts through music) + bright octave sine overtone
      const oscMain = ctx.createOscillator();
      const oscHarm = ctx.createOscillator();
      const gain = ctx.createGain();
      const harmGain = ctx.createGain();

      oscMain.type = "triangle";
      oscMain.frequency.setValueAtTime(freq, now + startOffset);

      oscHarm.type = "sine";
      oscHarm.frequency.setValueAtTime(freq * 2, now + startOffset);
      harmGain.gain.setValueAtTime(0.32, now + startOffset);

      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(peakGain, now + startOffset + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);

      oscMain.connect(gain);
      oscHarm.connect(harmGain);
      harmGain.connect(gain);
      gain.connect(compressor);

      oscMain.start(now + startOffset);
      oscHarm.start(now + startOffset);
      oscMain.stop(now + startOffset + duration + 0.03);
      oscHarm.stop(now + startOffset + duration + 0.03);
    };

    // Distinct loud 3-note chime (C6 -> E6 -> G6)
    playPunchyNote(1046.5, 0.0, 0.18, 0.85);
    playPunchyNote(1318.5, 0.11, 0.2, 0.85);
    playPunchyNote(1568.0, 0.22, 0.28, 0.9);
  } catch {
    // Ignore audio context errors on restricted browsers
  }
}

/**
 * Shared localStorage read-receipt map: ticketId -> ISO timestamp of last read message.
 */
const READ_MAP_KEY = "gocab_chat_last_read_map";

export function getChatReadMap(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(READ_MAP_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function markThreadRead(ticketId: string, latestIso?: string) {
  if (typeof window === "undefined" || !ticketId) return;
  try {
    const map = getChatReadMap();
    map[ticketId] = latestIso || new Date().toISOString();
    localStorage.setItem(READ_MAP_KEY, JSON.stringify(map));
    window.dispatchEvent(new CustomEvent("gocab_chat_read_updated"));
  } catch {}
}

export function getUnreadCountForThread(
  thread: { id: string; messages?: { sender_email?: string; message_type?: string; created_at: string }[] },
  myEmail: string,
  readMap: Record<string, string>
): number {
  const me = (myEmail || "").toLowerCase();
  const lastReadMs = readMap[thread.id] ? new Date(readMap[thread.id]).getTime() : 0;
  let unread = 0;
  for (const m of thread.messages || []) {
    if (m.message_type === "SYSTEM") continue;
    if (me && (m.sender_email || "").toLowerCase() === me) continue;
    const ts = new Date(m.created_at).getTime();
    if (ts > lastReadMs) unread++;
  }
  return unread;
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
