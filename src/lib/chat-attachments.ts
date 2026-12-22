export interface ChatAttachment {
  name: string;
  type: string;
  size: number;
  dataUrl: string;
}

export const MAX_CHAT_FILE_BYTES = 3 * 1024 * 1024;
export const MAX_CHAT_FILES_PER_BATCH = 5;
export const CHAT_FILE_ACCEPT =
  "image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.zip";

export function isChatImage(
  mime?: string | null,
  url?: string | null
): boolean {
  const m = (mime || "").toLowerCase();
  const u = (url || "").toLowerCase();
  return (
    m.startsWith("image/") ||
    u.startsWith("data:image/") ||
    /\.(png|jpe?g|webp|gif|bmp)(\?|$)/i.test(u)
  );
}

export function isChatPdf(
  mime?: string | null,
  name?: string | null,
  url?: string | null
): boolean {
  const m = (mime || "").toLowerCase();
  const n = (name || "").toLowerCase();
  const u = (url || "").toLowerCase();
  return (
    m === "application/pdf" ||
    n.endsWith(".pdf") ||
    u.startsWith("data:application/pdf") ||
    /\.pdf(\?|$)/i.test(u)
  );
}

export function formatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0 || !Number.isFinite(bytes)) return "";
  if (bytes < 1024) return `${Math.round(bytes)} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error(`Impossible de lire "${file.name}".`));
    };
    reader.onerror = () =>
      reject(new Error(`Erreur de lecture pour "${file.name}".`));
    reader.readAsDataURL(file);
  });
}

function estimateDataUrlBytes(dataUrl: string): number {
  const idx = dataUrl.indexOf(",");
  if (idx === -1) return dataUrl.length;
  const base64 = dataUrl.slice(idx + 1);
  return Math.max(0, Math.floor((base64.length * 3) / 4));
}

function compressImageToDataUrl(
  file: File,
  maxDim = 1600,
  quality = 0.82
): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      try {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const scale = maxDim / Math.max(width, height);
          width = Math.max(1, Math.round(width * scale));
          height = Math.max(1, Math.round(height * scale));
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Compression image indisponible."));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`Image invalide : "${file.name}".`));
    };
    img.src = objectUrl;
  });
}

export async function prepareChatAttachment(
  file: File
): Promise<ChatAttachment> {
  const isImage =
    file.type.startsWith("image/") && file.type !== "image/gif";

  if (isImage && file.size > 900 * 1024) {
    let dataUrl = await compressImageToDataUrl(file, 1600, 0.82);
    if (dataUrl.length > 2_600_000) {
      dataUrl = await compressImageToDataUrl(file, 1280, 0.65);
    }
    if (dataUrl.length > 4_200_000) {
      throw new Error(`Le fichier "${file.name}" dépasse la limite de 3 Mo.`);
    }
    const baseName = file.name.replace(/\.[^.]+$/, "") || "image";
    return {
      name: `${baseName}.jpg`.slice(0, 120),
      type: "image/jpeg",
      size: estimateDataUrlBytes(dataUrl),
      dataUrl,
    };
  }

  if (file.size > MAX_CHAT_FILE_BYTES) {
    throw new Error(`Le fichier "${file.name}" dépasse la limite de 3 Mo.`);
  }

  const dataUrl = await readFileAsDataUrl(file);
  if (dataUrl.length > 4_200_000) {
    throw new Error(`Le fichier "${file.name}" dépasse la limite de 3 Mo.`);
  }

  return {
    name: (file.name || "Fichier").slice(0, 120),
    type: file.type || "application/octet-stream",
    size: file.size,
    dataUrl,
  };
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx === -1) {
    return new Blob([], { type: "application/octet-stream" });
  }
  const header = dataUrl.slice(0, commaIdx);
  const body = dataUrl.slice(commaIdx + 1);
  const mimeMatch = header.match(/data:([^;]+)/i);
  const mime = mimeMatch ? mimeMatch[1] : "application/octet-stream";
  const isBase64 = /;base64/i.test(header);

  if (!isBase64) {
    return new Blob([decodeURIComponent(body)], { type: mime });
  }

  const binary = atob(body);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export function downloadChatAttachment(att: {
  name: string;
  dataUrl: string;
}): void {
  const fileName = att.name || "fichier";
  if (att.dataUrl.startsWith("data:")) {
    const blob = dataUrlToBlob(att.dataUrl);
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = objectUrl;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
    return;
  }

  const a = document.createElement("a");
  a.href = att.dataUrl;
  a.download = fileName;
  a.target = "_blank";
  a.rel = "noreferrer";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function openChatAttachmentInNewTab(att: {
  name: string;
  dataUrl: string;
}): void {
  if (att.dataUrl.startsWith("data:")) {
    const blob = dataUrlToBlob(att.dataUrl);
    const objectUrl = URL.createObjectURL(blob);
    window.open(objectUrl, "_blank", "noopener,noreferrer");
    setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
    return;
  }
  window.open(att.dataUrl, "_blank", "noopener,noreferrer");
}
