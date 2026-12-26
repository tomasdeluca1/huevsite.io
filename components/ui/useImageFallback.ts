"use client";

import { useCallback, useState } from "react";

/**
 * Para imágenes de terceros que pueden no cargar. `ok` pasa a false si falla,
 * incluso si falló antes de hidratar (ahí `onError` ya no llega).
 */
export function useImageFallback(src: string | null | undefined) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const ref = useCallback(
    (img: HTMLImageElement | null) => {
      if (src && img?.complete && img.naturalWidth === 0) setFailedSrc(src);
    },
    [src],
  );
  return {
    ok: !!src && failedSrc !== src,
    imgProps: { ref, onError: () => setFailedSrc(src ?? null) },
  };
}
