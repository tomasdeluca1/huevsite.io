"use client";

import type { CSSProperties, ReactNode } from "react";
import { trackCrossPromoClick } from "@/lib/track";

type Props = {
  href: string;
  target: string;
  placement: string;
  className?: string;
  style?: CSSProperties;
  rel?: string;
  children: ReactNode;
};

/** Outbound family link. The href already carries UTM; the click is measured. */
export function CrossPromoLink({
  href,
  target,
  placement,
  className,
  style,
  rel = "noopener noreferrer",
  children,
}: Props) {
  return (
    <a
      href={href}
      target="_blank"
      rel={rel}
      className={className}
      style={style}
      data-cross-promo={placement}
      data-cross-promo-target={target}
      onClick={() => trackCrossPromoClick(target, placement)}
    >
      {children}
    </a>
  );
}
