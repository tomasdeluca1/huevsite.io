"use client";

import { useImageFallback } from "@/components/ui/useImageFallback";
import { getContrastColor } from "@/lib/profile-types";

/** Foto del builder, o su inicial sobre su color si no hay o no carga. */
export function BuilderAvatar({
  name,
  image,
  accentColor = "#C8FF00",
  size,
  className = "rounded-full",
}: {
  name: string;
  image?: string | null;
  accentColor?: string | null;
  /** Lado en px. */
  size: number;
  className?: string;
}) {
  const { ok, imgProps } = useImageFallback(image);
  const box = { width: size, height: size };

  if (ok) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        {...imgProps}
        src={image!}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        style={box}
        className={`shrink-0 bg-[var(--surface2)] object-cover outline outline-1 -outline-offset-1 outline-white/10 ${className}`}
      />
    );
  }
  const color = accentColor || "#C8FF00";
  return (
    <span
      aria-hidden
      style={{ ...box, background: color, color: getContrastColor(color), fontSize: Math.round(size * 0.42) }}
      className={`grid shrink-0 place-items-center font-extrabold leading-none ${className}`}
    >
      {(Array.from(name.trim())[0] || "?").toUpperCase()}
    </span>
  );
}
