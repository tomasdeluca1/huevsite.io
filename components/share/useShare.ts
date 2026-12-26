"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  copyToClipboard,
  nativeShare,
  supportsNativeShare,
  xIntentUrl,
  type NativeShareResult,
  type ShareChannel,
  type SharePayload,
} from "@/lib/share-utils";

export type CopyState = "idle" | "copied" | "failed";

const FEEDBACK_MS = 2000;

/** Estado y acciones de compartir. Lo usan la barra, el menú y el modal del perfil. */
export function useShare({ url, text, title }: SharePayload, onShare?: (channel: ShareChannel) => void) {
  const [copyState, setCopyState] = useState<CopyState>("idle");
  // Arranca en false y se resuelve en el cliente: el server no sabe si hay Web Share.
  const [canNative, setCanNative] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    setCanNative(supportsNativeShare());
    return () => clearTimeout(timer.current);
  }, []);

  const copy = useCallback(async () => {
    const ok = await copyToClipboard(url);
    if (ok) onShare?.("copy");
    setCopyState(ok ? "copied" : "failed");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopyState("idle"), FEEDBACK_MS);
  }, [url, onShare]);

  const shareNative = useCallback(async (): Promise<NativeShareResult> => {
    const result = await nativeShare({ url, text, title });
    if (result === "shared") onShare?.("native");
    return result;
  }, [url, text, title, onShare]);

  return {
    copyState,
    copy,
    canNative,
    shareNative,
    xHref: xIntentUrl({ text, url }),
    onX: () => onShare?.("x"),
  };
}
