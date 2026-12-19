"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Share2 } from "lucide-react";
import { ShareProfileModal } from "@/components/share/ShareProfileModal";
import { Logo } from "@/components/brand/Logo";

interface Props {
  accentColor: string;
  currentUserId?: string | null;
  username: string;
  isCustomDomain?: boolean;
  /** Embed chrome-less (iframe en nordelta.tech): oculta la barra superior. */
  embed?: boolean;
}

/**
 * Barra del perfil: logo, explorar, compartir y el acceso al propio huevsite.
 * El panel de sub-sitios salió de acá: no encajaba con la UI actual.
 */
export function ProfileHeader({
  accentColor,
  currentUserId,
  username,
  isCustomDomain = false,
  embed = false,
}: Props) {
  const [isShareOpen, setIsShareOpen] = useState(false);
  const shareButtonRef = useRef<HTMLButtonElement>(null);

  if (isCustomDomain || embed) return null;

  return (
    <header className="relative z-[100] mb-6 md:mb-8">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-4">
          <Link href="/" className="shrink-0" aria-label="huevsite.io">
            <Logo className="h-6 w-auto md:h-7" />
          </Link>
          <Link
            href="/explore"
            className="hidden text-sm font-semibold text-white/45 transition-colors hover:text-white sm:inline"
          >
            Explorar
          </Link>
        </div>

        <div className="flex items-center gap-2">
          <button
            ref={shareButtonRef}
            onClick={() => setIsShareOpen(true)}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/10 px-3 text-sm font-bold text-white/80 transition-colors hover:border-white/20 hover:text-white"
            aria-label="Compartir este huevsite"
          >
            <Share2 size={15} className="text-[var(--accent)]" />
            <span className="hidden sm:inline">Compartir</span>
          </button>

          <Link
            href={currentUserId ? "/dashboard" : "/login"}
            className="inline-flex min-h-11 items-center rounded-xl border border-white/10 px-3 text-sm font-bold text-white/80 transition-colors hover:border-white/20 hover:text-white"
          >
            {currentUserId ? "Mi huevsite" : "Crear el mío"}
          </Link>
        </div>
      </div>

      <ShareProfileModal
        isOpen={isShareOpen}
        onClose={() => setIsShareOpen(false)}
        returnFocusRef={shareButtonRef}
        username={username}
        accentColor={accentColor}
      />
    </header>
  );
}
