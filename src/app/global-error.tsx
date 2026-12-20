"use client";

import { useEffect, useState } from "react";
import { isChunkLoadError, triggerSafeChunkReload } from "@/lib/dom-patch";

export default function RootGlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [isAutoReloading, setIsAutoReloading] = useState(false);
  const chunkError = isChunkLoadError(error);

  useEffect(() => {
    if (isChunkLoadError(error)) {
      if (triggerSafeChunkReload()) {
        setIsAutoReloading(true);
      }
    }
  }, [error]);

  return (
    <html lang="fr">
      <body className="flex min-h-screen w-full flex-col items-center justify-center p-4 bg-[#f4f6fb] text-slate-900">
        {isAutoReloading ? (
          <div className="rounded-3xl bg-white p-8 text-center shadow-xl border border-gray-100 max-w-sm w-full space-y-4">
            <p className="text-sm font-bold text-gray-900">
              Mise à jour détectée — chargement de la nouvelle version…
            </p>
          </div>
        ) : (
          <div className="rounded-3xl bg-white p-8 text-center shadow-xl border border-gray-100 max-w-lg w-full space-y-5">
            <h2 className="text-xl font-black text-gray-900">
              Une erreur inattendue est survenue
            </h2>
            <p className="text-xs text-gray-500">
              Une nouvelle version est peut-être disponible. Actualisez la page pour continuer.
            </p>
            <div className="flex gap-2.5 pt-2">
              <button
                onClick={() => {
                  if (chunkError && typeof window !== "undefined") {
                    window.location.reload();
                    return;
                  }
                  reset();
                }}
                className="flex-1 rounded-xl bg-slate-900 px-4 py-2.5 text-xs text-white font-bold cursor-pointer"
              >
                🔄 Actualiser la page
              </button>
            </div>
          </div>
        )}
      </body>
    </html>
  );
}
