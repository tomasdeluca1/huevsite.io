"use client";

import { Rocket } from "lucide-react";
import { useImageFallback } from "@/components/ui/useImageFallback";
import { hiResFaviconUrl } from "@/lib/favicon";

const SIZE = {
  sm: { box: "h-10 w-10 rounded-lg p-1.5", img: "rounded-sm", px: 28, text: "text-base", icon: 16 },
  md: { box: "h-12 w-12 rounded-xl p-2", img: "rounded", px: 32, text: "text-lg", icon: 18 },
  lg: { box: "h-14 w-14 rounded-xl p-2", img: "rounded", px: 40, text: "text-xl", icon: 20 },
};

/**
 * El favicon de un producto. El fondo es claro porque la mayoría de los íconos
 * transparentes son oscuros y se perderían contra la tarjeta. Si no hay ícono o
 * no carga, va la inicial del producto, y si tampoco hay título, el cohete.
 */
export function ProductFavicon({
  title,
  link,
  faviconUrl,
  size = "md",
  className = "",
}: {
  title: string;
  link?: string | null;
  faviconUrl?: string | null;
  size?: keyof typeof SIZE;
  className?: string;
}) {
  const src = hiResFaviconUrl(link, faviconUrl);
  const { ok, imgProps } = useImageFallback(src);
  const s = SIZE[size];
  const initial = Array.from(title.trim())[0]?.toUpperCase();

  return (
    <span
      className={`grid shrink-0 place-items-center overflow-hidden ${s.box} ${
        ok ? "bg-[#E9E9EB]" : "border border-white/10 bg-[var(--surface2)] text-white/70"
      } ${className}`}
    >
      {ok ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img {...imgProps} src={src} alt="" width={s.px} height={s.px} loading="lazy" className={`h-full w-full object-contain ${s.img}`} />
      ) : initial ? (
        <span aria-hidden className={`font-extrabold leading-none ${s.text}`}>{initial}</span>
      ) : (
        <Rocket size={s.icon} aria-hidden />
      )}
    </span>
  );
}
