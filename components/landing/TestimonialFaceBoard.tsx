"use client";

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { LandingTestimonial } from "@/lib/testimonial-service";
import { buildBoard, CTA_HREF, ticketQuote, WIDE_AT, type BoardFace, type FaceCutout } from "@/lib/testimonial-faces";
import { trackEvent } from "@/lib/track";
import styles from "./TestimonialFaceBoard.module.css";

type Origin = { id: string; cx: number; cy: number; w: number; h: number };
type Phase = "open" | "closing";

const PLIES = 22;
// Capas del canto de goma del dorso: se ven de costado durante el giro.
const RUBBER_PLIES = 9;

export function TestimonialFaceBoard({ testimonials }: { testimonials: LandingTestimonial[] }) {
  const t = useTranslations("landing");
  const board = useMemo(() => buildBoard(testimonials), [testimonials]);
  const faces = board.faces;
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const nodes = useRef(new Map<string, HTMLButtonElement>());
  const restoreFocus = useRef<HTMLElement | null>(null);
  const openedAt = useRef(0);
  const [mounted, setMounted] = useState(false);
  const [broken, setBroken] = useState<Record<string, true>>({});
  const [reduce, setReduce] = useState(false);
  const [origin, setOrigin] = useState<Origin | null>(null);
  const [phase, setPhase] = useState<Phase | null>(null);
  const [settled, setSettled] = useState(false);
  const openFace = faces.find((f) => f.testimonial.id === origin?.id) ?? null;

  useEffect(() => {
    setMounted(true);
    setReduce(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  useEffect(() => {
    if (phase !== "open" || reduce) return;
    const id = window.setTimeout(() => setSettled(true), 980);
    return () => window.clearTimeout(id);
  }, [phase, reduce, origin?.id]);

  useEffect(() => {
    if (!phase || !dialogRef.current) return;
    const root = dialogRef.current;
    const closeBtn = root.querySelector<HTMLButtonElement>("[data-close]");
    closeBtn?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
        return;
      }
      if (e.key !== "Tab") return;
      const items = Array.from(root.querySelectorAll<HTMLElement>("a, button"));
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [phase]);

  if (!faces.length) return null;

  const open = (id: string, touch = false) => {
    const el = nodes.current.get(id);
    if (!el || phase) return;
    openedAt.current = Date.now();
    trackEvent("testimonial_magnet_open", { username: faces.find((f) => f.testimonial.id === id)?.testimonial.username });
    // Un toque corto al despegar, solo en touch y solo si el teléfono lo soporta.
    if (touch && !reduce) navigator.vibrate?.(8);
    const r = el.getBoundingClientRect();
    restoreFocus.current = el;
    setOrigin({ id, cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: r.width, h: r.height });
    setSettled(false);
    setPhase("open");
  };
  const close = () => {
    if (!phase || phase === "closing") return;
    trackEvent("testimonial_magnet_close", {
      username: openFace?.testimonial.username,
      seconds: Math.round((Date.now() - openedAt.current) / 1000),
    });
    if (reduce) {
      setPhase(null);
      setOrigin(null);
      setSettled(false);
      restoreFocus.current?.focus();
      return;
    }
    setSettled(false);
    setPhase("closing");
  };
  const onFlyEnd = () => {
    if (phase === "open") {
      setSettled(true);
      return;
    }
    if (phase !== "closing") return;
    setPhase(null);
    setOrigin(null);
    setSettled(false);
    restoreFocus.current?.focus();
  };
  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (phase) return;
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft" && e.key !== "Home" && e.key !== "End") return;
    const buttons = faces.map((f) => nodes.current.get(f.testimonial.id)).filter(Boolean) as HTMLButtonElement[];
    const i = buttons.findIndex((b) => b === document.activeElement);
    if (i < 0) return;
    e.preventDefault();
    const next = e.key === "Home" ? 0 : e.key === "End" ? buttons.length - 1 : e.key === "ArrowRight" ? (i + 1) % buttons.length : (i - 1 + buttons.length) % buttons.length;
    buttons[next]?.focus();
  };
  const onSheen = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", `${((e.clientX - r.left) / r.width) * 100}%`);
    e.currentTarget.style.setProperty("--my", `${((e.clientY - r.top) / r.height) * 100}%`);
  };

  const finalW = typeof window !== "undefined" ? Math.min(420, window.innerWidth * 0.88) : 420;
  const flyStyle = origin
    ? ({
        "--dx": `${origin.cx - window.innerWidth / 2}px`,
        "--dy": `${origin.cy - window.innerHeight * 0.48}px`,
        "--s": String(Math.max(0.18, Math.min(0.72, origin.w / (finalW * 0.78)))),
        width: `${finalW}px`,
      } as CSSProperties)
    : undefined;

  const dialog = phase && openFace ? (
    <div className={styles.backdrop} onClick={close}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${titleId}-open`}
        className={styles.dialog}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.fly} style={flyStyle}>
          {reduce ? (
            <div className={styles.backStatic}>
              <BackPlate face={openFace} titleId={titleId} closeLabel={t("testimonialsFaceClose")} onClose={close} />
            </div>
          ) : (
            <div
              className={`${styles.spin} ${phase === "closing" ? styles.closing : ""} ${phase === "open" && settled ? styles.settled : ""}`}
              onAnimationEnd={(e) => {
                if (e.target !== e.currentTarget) return;
                onFlyEnd();
              }}
            >
              {Array.from({ length: RUBBER_PLIES }, (_, i) => (
                <span
                  key={i}
                  className={styles.rubberPly}
                  style={{ transform: `translateZ(${-18 + i * 4}px)` }}
                  aria-hidden
                />
              ))}
              <div className={styles.frontFace}>
                <HeadBody
                  cutout={openFace.cutout}
                  broken={!!broken[openFace.testimonial.id]}
                  initial={openFace.testimonial.name.charAt(0)}
                  depth
                />
              </div>
              <div className={styles.backFace}>
                <BackPlate face={openFace} titleId={titleId} closeLabel={t("testimonialsFaceClose")} onClose={close} />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  ) : null;

  return (
    <div className={styles.board} onKeyDown={onKeyDown}>
      <div
        className={styles.slate}
        onPointerMove={onSheen}
        ref={(el) => {
          if (el) el.inert = !!phase;
        }}
      >
        <span className={styles.brush} aria-hidden />
        <span className={styles.sheen} aria-hidden />
        <header className={styles.heading}>
          <p className={styles.kicker}>
            {t("testimonialsBoardKicker")}
            <span className={styles.pin} aria-hidden />
          </p>
          <h2 id={titleId} className={styles.title}>
            {t("testimonialsBoardLead")}
            <span className={styles.mark}>{t("testimonialsBoardMark")}</span>
          </h2>
          <p className={styles.count}>{t("testimonialsBoardCount", { n: faces.length })}</p>
        </header>
        <div className={styles.stage}>
          <div
            className={styles.scaler}
            style={{ "--hw": `${board.wideH}px`, "--hn": `${board.narrowH}px` } as CSSProperties}
          >
            <div className={styles.canvas}>
              {faces.map((face) => (
                <Magnet
                  key={face.testimonial.id}
                  face={face}
                  broken={!!broken[face.testimonial.id]}
                  label={t("testimonialsFacePick", { name: face.testimonial.name })}
                  reduce={reduce}
                  locked={!!phase}
                  away={origin?.id === face.testimonial.id && !!phase}
                  onOpen={(touch) => open(face.testimonial.id, touch)}
                  onBroken={() => setBroken((s) => ({ ...s, [face.testimonial.id]: true }))}
                  setNode={(el) => {
                    if (el) nodes.current.set(face.testimonial.id, el);
                    else nodes.current.delete(face.testimonial.id);
                  }}
                />
              ))}
              <Link
                href={CTA_HREF}
                className={`${styles.sticker} ${styles.cta}`}
                style={slotVars(board.cta.wide, board.cta.narrow)}
                aria-label={t("testimonialsBoardCtaLabel")}
                onClick={() => trackEvent("testimonial_board_cta_click")}
              >
                <span className={styles.shadowSoft} aria-hidden />
                <span className={styles.shadowHard} aria-hidden />
                <span className={styles.tilt}>
                  <span className={styles.ctaDisc} aria-hidden>
                    <span className={styles.ctaPlus}>+</span>
                    <span className={styles.ctaBig}>{t("testimonialsBoardCtaBig")}</span>
                    <span className={styles.ctaSmall}>{t("testimonialsBoardCtaSmall")}</span>
                  </span>
                </span>
              </Link>
            </div>
          </div>
        </div>
        <p className={styles.hint}>{t("testimonialsFaceHint")}</p>
        <span className={styles.screw} style={{ top: 14, left: 14 }} aria-hidden />
        <span className={styles.screw} style={{ top: 14, right: 14 }} aria-hidden />
        <span className={styles.screw} style={{ bottom: 14, left: 14 }} aria-hidden />
        <span className={styles.screw} style={{ bottom: 14, right: 14 }} aria-hidden />
      </div>
      {mounted && dialog ? createPortal(dialog, document.body) : null}
    </div>
  );
}

function BackPlate({
  face,
  titleId,
  closeLabel,
  onClose,
}: {
  face: BoardFace;
  titleId: string;
  closeLabel: string;
  onClose: () => void;
}) {
  const person = face.testimonial;
  return (
    <div className={styles.backPlate}>
      <div className={styles.backTop}>
        <p className={styles.brand}><i aria-hidden />huevsite</p>
        <button type="button" data-close className={styles.close} onClick={onClose}>
          {closeLabel}
        </button>
      </div>
      <p id={`${titleId}-open`} className={styles.backQuote}>{ticketQuote(person.quote)}</p>
      <Link
        href={`/${person.username}`}
        className={styles.backWho}
        onClick={() => trackEvent("testimonial_magnet_profile_click", { username: person.username })}
      >
        <span>{person.name}</span>
        <span>@{person.username}</span>
      </Link>
    </div>
  );
}

function HeadBody({
  cutout,
  broken,
  initial,
  onBroken,
  depth = false,
}: {
  cutout: FaceCutout;
  broken: boolean;
  initial: string;
  onBroken?: () => void;
  depth?: boolean;
}) {
  return (
    <span className={styles.slab} style={{ "--cut": `url(${cutout.src})` } as CSSProperties}>
      {!broken && depth && Array.from({ length: PLIES }, (_, i) => (
        <span
          key={i}
          className={styles.ply}
          style={{ transform: `translateZ(${i * 1.6}px)` }}
          aria-hidden
        />
      ))}
      {broken ? (
        <span className={styles.mono}>{initial.toUpperCase()}</span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          className={depth ? styles.img : styles.boardImg}
          src={cutout.src}
          alt=""
          width={cutout.width}
          height={cutout.height}
          draggable={false}
          loading="lazy"
          decoding="async"
          style={{ aspectRatio: `${cutout.width} / ${cutout.height}` }}
          onError={onBroken}
        />
      )}
    </span>
  );
}

function slotVars(wide: BoardFace["wide"], narrow: BoardFace["narrow"]) {
  return {
    "--xw": wide.x,
    "--yw": wide.y,
    "--ww": wide.w,
    "--rotw": wide.rot,
    "--zw": wide.z,
    "--xn": narrow.x,
    "--yn": narrow.y,
    "--wn": narrow.w,
    "--rotn": narrow.rot,
    "--zn": narrow.z,
  } as CSSProperties;
}

function Magnet({
  face,
  broken,
  label,
  reduce,
  locked,
  away,
  onOpen,
  onBroken,
  setNode,
}: {
  face: BoardFace;
  broken: boolean;
  label: string;
  reduce: boolean;
  locked: boolean;
  away: boolean;
  onOpen: (touch: boolean) => void;
  onBroken: () => void;
  setNode: (el: HTMLButtonElement | null) => void;
}) {
  const { testimonial: person, cutout, wide, narrow } = face;
  const vars = slotVars(wide, narrow);
  const lastPointer = useRef<string>("mouse");

  const tiltTo = (el: HTMLButtonElement, nx: number, ny: number) => {
    const tilt = el.querySelector("[data-tilt]") as HTMLElement | null;
    if (!tilt) return;
    const wideNow = window.matchMedia(`(min-width: ${WIDE_AT}px)`).matches;
    const rot = wideNow ? wide.rot : narrow.rot;
    tilt.style.transition = "transform 0.12s ease-out";
    tilt.style.transform = `rotate(${rot}deg) translateY(-16px) rotateX(${(-ny * 18).toFixed(2)}deg) rotateY(${(nx * 22).toFixed(2)}deg) scale(1.08)`;
  };
  const reset = (el: HTMLButtonElement) => {
    const tilt = el.querySelector("[data-tilt]") as HTMLElement | null;
    if (!tilt) return;
    tilt.style.transition = "";
    tilt.style.transform = "";
  };

  return (
    <button
      ref={setNode}
      type="button"
      className={`${styles.sticker} ${away ? styles.away : ""}`}
      style={vars}
      aria-label={label}
      aria-expanded={away}
      onPointerDown={(e) => {
        lastPointer.current = e.pointerType;
      }}
      onClick={(e) => {
        // detail === 0 es teclado: nunca vibra.
        onOpen(e.detail > 0 && lastPointer.current === "touch");
      }}
      onPointerMove={(e) => {
        if (reduce || locked || e.pointerType !== "mouse") return;
        const r = e.currentTarget.getBoundingClientRect();
        tiltTo(e.currentTarget, (e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse") reset(e.currentTarget);
      }}
    >
      <span className={styles.shadowSoft} aria-hidden />
      <span className={styles.shadowHard} aria-hidden />
      <span className={styles.tilt} data-tilt>
        <HeadBody cutout={cutout} broken={broken} initial={person.name.charAt(0)} onBroken={onBroken} />
      </span>
    </button>
  );
}
