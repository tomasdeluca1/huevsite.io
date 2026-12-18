"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { useTranslations } from "next-intl";
import { ProjectBlockData, ProjectStatus } from "@/lib/profile-types";
import { getLaunchCountdownDays } from "@/lib/project-lifecycle";
import { withHuevsiteUtm } from "@/lib/utm";
import { hiResFaviconUrl } from "@/lib/favicon";
import { ExternalLink } from "lucide-react";
import { safeHref } from "@/lib/safe-url";

interface Props {
  data: ProjectBlockData;
  accentColor: string;
}

// Tinte suave (~8%) del accent. Hex de 3 o 6 dígitos: se normaliza y se le agrega alfa.
// Cualquier otro formato (rgb(), hsl(), nombres): color-mix, que no asume hex.
function accentTint(color: string): string {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec((color || "").trim());
  if (m) {
    const hex = m[1].length === 3 ? m[1].split("").map((c) => c + c).join("") : m[1];
    return `#${hex}14`;
  }
  return `color-mix(in srgb, ${color} 8%, transparent)`;
}

export function ProjectBlock({ data, accentColor }: Props) {
  const t = useTranslations('blocks');
  const title = data.title || t('project.fallbackTitle');
  const description = data.description || t('project.fallbackDescription');
  const link = data.link || "#";
  const metrics = data.metrics || "";
  // --- Cascada de la imagen de preview -------------------------------------
  // Escalones, en orden. Se usa el primero que no haya fallado al cargar:
  //   1. "og":      la imagen del proyecto (data.imageUrl). Solo si imageMode no es "favicon".
  //   2. "favicon": el favicon en alta (hiResFaviconUrl). Es el escalón inicial si
  //                 imageMode es "favicon", y el respaldo si la og falla.
  //   3. (nada):    sin ninguna imagen válida se renderiza el preview de código.
  // Un escalón "falla" cuando su <img> dispara onError; lo anotamos por URL en
  // failedSrcs, así que si el usuario cambia la imagen, ese escalón vuelve a intentarse.
  // Una og vacía NO cae al favicon: sin imagen cargada sigue valiendo el preview de código.
  const [failedSrcs, setFailedSrcs] = useState<string[]>([]);
  const faviconSrc =
    data.link || data.faviconUrl ? hiResFaviconUrl(data.link, data.faviconUrl) : "";
  const wantsFavicon = data.imageMode === "favicon";
  const steps: { kind: "og" | "favicon"; src: string }[] = [];
  if (!wantsFavicon && data.imageUrl) steps.push({ kind: "og", src: data.imageUrl });
  if ((wantsFavicon || data.imageUrl) && faviconSrc) steps.push({ kind: "favicon", src: faviconSrc });
  const active = steps.find((st) => !failedSrcs.includes(st.src));
  const imageUrl = active?.src;
  const markFailed = (src: string) => setFailedSrcs((prev) => (prev.includes(src) ? prev : [...prev, src]));
  const useFavicon = active?.kind === "favicon";
  const stack = data.stack || [];
  const status: ProjectStatus = data.status || "idea";
  const showStatus = data.showStatus !== false;

  // Vista media: la imagen ocupa el bloque, como Media, y el link queda visible.
  // Sin foto igual se muestra: título + link, sin el preview de código.
  if (data.display === "media") {
    const href = link !== "#" ? safeHref(withHuevsiteUtm(link, "profile"), "") : "";
    const liveHref = href && href !== "#" ? href : "";
    const Wrapper = liveHref ? "a" : "div";
    const host = liveHref ? linkHost(liveHref) : "";
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        className="huevsite-block block-media block-project-media relative h-auto md:h-full aspect-video md:aspect-auto !p-0 overflow-hidden group border"
        style={{ borderColor: "var(--border)" }}
      >
        <Wrapper
          {...(liveHref ? { href: liveHref, target: "_blank", rel: "noopener noreferrer" } : {})}
          className="absolute inset-0 block"
          aria-label={title}
        >
          {imageUrl && !useFavicon ? (
            <img
              key={imageUrl}
              src={imageUrl}
              alt={title}
              className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
              ref={(el) => {
                if (el && el.complete && el.naturalWidth === 0) markFailed(imageUrl);
              }}
              onError={() => markFailed(imageUrl)}
            />
          ) : (
            <div className="absolute inset-0 bg-white/[0.03]" />
          )}
          <div className="absolute inset-x-0 bottom-0 flex min-h-[58%] flex-col justify-end gap-2 bg-gradient-to-t from-black via-black/70 to-transparent p-4 md:p-5">
            {showStatus && <ProjectStatusPill status={status} launchDate={data.launchDate} accentColor={accentColor} />}
            <h3 className="text-base font-extrabold leading-tight text-white md:text-xl">{title}</h3>
            {host && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/80">
                <ExternalLink size={12} style={{ color: accentColor }} />
                {host}
              </span>
            )}
          </div>
        </Wrapper>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      className="huevsite-block block-project h-full !p-0 flex flex-col group overflow-hidden"
    >
      <div
        className="project-preview relative aspect-video w-full"
        style={useFavicon ? { backgroundColor: accentTint(accentColor) } : undefined}
      >
        {imageUrl ? (
          <img
            key={imageUrl}
            src={imageUrl}
            className={`w-full h-full opacity-80 transition-all duration-500 group-hover:opacity-100 ${
              useFavicon
                ? "object-contain p-6 md:p-10 group-hover:scale-105"
                : "object-cover group-hover:scale-110"
            }`}
            alt={title}
            // La página llega renderizada desde el server: si la imagen ya falló antes de
            // hidratar, onError no se dispara nunca. El ref lo detecta (complete sin pixeles).
            ref={(el) => {
              if (el && el.complete && el.naturalWidth === 0) markFailed(imageUrl);
            }}
            onError={() => markFailed(imageUrl)}
          />
        ) : (
          <div className="flex h-full items-end bg-white/[0.03] p-6">
            <span className="text-sm font-semibold text-white/35">{title}</span>
          </div>
        )}
      </div>

      <div className="project-info p-4 md:p-5 h-full flex flex-col">
        <div className="flex items-start justify-between gap-4 mb-2">
          <div className="flex flex-col gap-1.5">
            <h3 className="project-name text-xl md:text-2xl font-black text-white title-tracking leading-tight">{title}</h3>
            {showStatus && <ProjectStatusPill status={status} launchDate={data.launchDate} accentColor={accentColor} />}
          </div>
          {showStatus && link !== "#" && status === "launched" && (
            <div
              className="w-2 h-2 rounded-full animate-pulse shadow-[0_0_10px_rgba(200,255,0,0.5)]"
              style={{ backgroundColor: accentColor }}
            />
          )}
        </div>

        <p className="project-desc text-sm text-[var(--text-dim)] leading-relaxed mb-6 opacity-80">
          {description}
        </p>

        {stack.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-8">
            {stack.map((tech, i) => (
              <span key={`${tech}-${i}`} className="text-[10px] font-mono px-2 py-1 rounded-md bg-white/5 border border-white/10 text-white/50">
                {tech}
              </span>
            ))}
          </div>
        )}

        <div className="mt-auto pt-4 flex items-center justify-between border-t border-white/5">
          <div className="flex items-center gap-3">
            {metrics ? (
              <div className="flex gap-4">
                {metrics.split(',').map((m, i) => (
                  <div key={i} className="flex flex-col">
                    <span className="text-xs font-bold text-white tracking-tighter">{m.trim().split(' ')[0]}</span>
                    <span className="text-[9px] text-[var(--text-muted)] uppercase tracking-widest">{m.trim().split(' ').slice(1).join(' ')}</span>
                  </div>
                ))}
              </div>
            ) : null}
            {data.launch && data.launch.live > 0 && (
              <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-white/70">
                🚀 {t("project.liveInDirectories", { live: data.launch.live })}
              </span>
            )}
          </div>

          {link !== "#" && (
            <a
              href={withHuevsiteUtm(link, "profile")}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest hover:translate-x-1 transition-transform"
              style={{ color: accentColor }}
            >
              {t('project.viewDemo')} <ExternalLink size={12} />
            </a>
          )}
        </div>
      </div>
    </motion.div>
  );
}

function ProjectStatusPill({
  status,
  launchDate,
  accentColor,
}: {
  status: ProjectStatus;
  launchDate?: string;
  accentColor: string;
}) {
  const t = useTranslations("blocks");
  const days = getLaunchCountdownDays(launchDate);

  let label: string;
  if (status === "launched") {
    label = launchDate
      ? t("project.launchedOn", { date: formatShort(launchDate) })
      : t("project.statusLaunched");
  } else if (status === "building") {
    label =
      days !== null && days > 0
        ? t("project.launchesInDays", { days })
        : days === 0
        ? t("project.launchesToday")
        : t("project.statusBuilding");
  } else {
    label = t("project.statusIdea");
  }

  const dim = status === "launched";
  return (
    <span
      className="inline-flex w-fit items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest"
      style={{
        color: dim ? accentColor : "rgba(255,255,255,0.6)",
        backgroundColor: dim ? `${accentColor}1A` : "rgba(255,255,255,0.06)",
        border: `1px solid ${dim ? `${accentColor}33` : "rgba(255,255,255,0.1)"}`,
      }}
    >
      {label}
    </span>
  );
}

function formatShort(iso: string): string {
  const d = new Date(iso + "T00:00:00");
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

function linkHost(href: string): string {
  try {
    return new URL(href).host.replace(/^www\./, "");
  } catch {
    return href.replace(/^https?:\/\//, "").slice(0, 42);
  }
}
