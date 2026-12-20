/**
 * GoCab CRM — DOM Compatibility Polyfill for Google Translate & Browser Extensions
 *
 * Solves React Issue #11538 & #17256:
 * "Failed to execute 'removeChild' on 'Node': The node to be removed is not a child of this node."
 * "Failed to execute 'insertBefore' on 'Node': The node before which the new node is to be inserted is not a child of this node."
 *
 * When translation engines (Google Chrome Translate) or browser extensions wrap or replace text nodes
 * in the DOM with <font> or wrapper tags, React's reconciler encounters detached or re-parented nodes
 * during unmounts, transitions, or state updates. This patch intercepts removeChild and insertBefore
 * to gracefully handle DOM mismatches without throwing fatal DOMExceptions.
 */

export function isChunkLoadError(errOrMsg: unknown): boolean {
  const msg =
    typeof errOrMsg === "string"
      ? errOrMsg
      : (errOrMsg as any)?.message || (errOrMsg as any)?.name || "";
  const name = (errOrMsg as any)?.name || "";
  const combined = `${name} ${msg}`.toLowerCase();
  return (
    combined.includes("chunkloaderror") ||
    combined.includes("failed to load chunk") ||
    combined.includes("loading chunk") ||
    combined.includes("loading css chunk") ||
    combined.includes("failed to fetch dynamically imported module") ||
    combined.includes("importing a module script failed") ||
    combined.includes("/_next/static/")
  );
}

export function triggerSafeChunkReload(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const key = "gocab_chunk_reload_ts";
    const last = Number(sessionStorage.getItem(key) || "0");
    const now = Date.now();
    // Guard against infinite reload loops (allow at most 1 auto-reload per 15s)
    if (now - last < 15000) {
      return false;
    }
    sessionStorage.setItem(key, String(now));
  } catch {
    // Ignore storage restrictions
  }
  window.location.reload();
  return true;
}

export function installDomPatch() {
  if (typeof window === "undefined" || typeof Node === "undefined" || !Node.prototype) {
    return;
  }

  // Prevent multiple installations
  if ((Node.prototype as any).__gocab_dom_patch_installed) {
    return;
  }

  // Global listener for stale Next.js / Turbopack chunk 404s after a new Vercel deployment
  window.addEventListener(
    "error",
    (event: ErrorEvent | Event) => {
      const target = (event as any)?.target as HTMLScriptElement | HTMLLinkElement | null;
      const assetUrl = (target as any)?.src || (target as any)?.href || "";
      if (assetUrl && String(assetUrl).includes("/_next/static/")) {
        triggerSafeChunkReload();
        return;
      }
      const err = (event as ErrorEvent)?.error || (event as ErrorEvent)?.message;
      if (err && isChunkLoadError(err)) {
        triggerSafeChunkReload();
      }
    },
    true
  );

  window.addEventListener("unhandledrejection", (event: PromiseRejectionEvent) => {
    if (event?.reason && isChunkLoadError(event.reason)) {
      if (triggerSafeChunkReload()) {
        event.preventDefault();
      }
    }
  });

  const originalRemoveChild = Node.prototype.removeChild;
  Node.prototype.removeChild = function <T extends Node>(child: T): T {
    if (child.parentNode !== this) {
      if (typeof console !== "undefined" && console.warn) {
        console.warn(
          "[GoCab DOM Patch] Handled removeChild mismatch (Google Translate / extension mutation):",
          { parent: this, child, actualParent: child.parentNode }
        );
      }
      // If the child actually has a parent (e.g. Google Translate <font> tag), remove it from its actual parent
      if (child.parentNode) {
        try {
          return child.parentNode.removeChild(child);
        } catch {
          // Suppress error
        }
      }
      return child;
    }
    return originalRemoveChild.call(this, child) as T;
  };

  const originalInsertBefore = Node.prototype.insertBefore;
  Node.prototype.insertBefore = function <T extends Node>(newNode: T, referenceNode: Node | null): T {
    if (referenceNode && referenceNode.parentNode !== this) {
      if (typeof console !== "undefined" && console.warn) {
        console.warn(
          "[GoCab DOM Patch] Handled insertBefore mismatch (Google Translate / extension mutation):",
          { parent: this, referenceNode, actualParent: referenceNode.parentNode }
        );
      }
      // If referenceNode has an actual parent, insert before it in that parent
      if (referenceNode.parentNode) {
        try {
          return referenceNode.parentNode.insertBefore(newNode, referenceNode);
        } catch {
          // Fall through to appendChild
        }
      }
      return this.appendChild(newNode);
    }
    return originalInsertBefore.call(this, newNode, referenceNode) as T;
  };

  (Node.prototype as any).__gocab_dom_patch_installed = true;
}

// Auto-run if imported on client
if (typeof window !== "undefined") {
  installDomPatch();
}
