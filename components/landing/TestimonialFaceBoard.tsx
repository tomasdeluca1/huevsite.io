"use client";

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { LandingTestimonial } from "@/lib/testimonial-service";
import { boardFaces, ticketQuote, WIDE_AT, type BoardFace } from "@/lib/testimonial-faces";
import styles from "./TestimonialFaceBoard.module.css";

type Origin = { id: string; cx: number; cy: number; w: number; h: number };
type Phase = "open" | "closing";

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

export function TestimonialFaceBoard({ testimonials }: { testimonials: LandingTestimonial[] }) {
  const t = useTranslations("landing");
  const faces = useMemo(() => boardFaces(testimonials), [testimonials]);
  const titleId = useId();
  const boardRef = useRef<HTMLDivElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const nodes = useRef(new Map<string, HTMLButtonElement>());
  const restoreFocus = useRef<HTMLElement | null>(null);
  const [broken, setBroken] = useState<Record<string, true>>({});
  const [reduce, setReduce] = useState(false);
  const [origin, setOrigin] = useState<Origin | null>(null);
  const [phase, setPhase] = useState<Phase | null>(null);
  const [settled, setSettled] = useState(false);
  const openFace = faces.find((f) => f.testimonial.id === origin?.id) ?? null;

  useEffect(() => {
    setReduce(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  useEffect(() => {
    if (phase !== "open" || reduce) return;
    const id = window.setTimeout(() => setSettled(true), 920);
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

  const open = (id: string) => {
    const el = nodes.current.get(id);
    if (!el || phase) return;
    const r = el.getBoundingClientRect();
    restoreFocus.current = el;
    setOrigin({ id, cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: r.width, h: r.height });
    setSettled(false);
    setPhase("open");
  };
  const close = () => {
    if (!phase || phase === "closing") return;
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

  const finalW = typeof window !== "undefined" ? Math.min(380, window.innerWidth * 0.88) : 380;
  const flyStyle = origin
    ? ({
        "--dx": `${origin.cx - window.innerWidth / 2}px`,
        "--dy": `${origin.cy - window.innerHeight * 0.46}px`,
        "--s": String(Math.max(0.22, origin.w / finalW)),
        width: `${finalW}px`,
      } as CSSProperties)
    : undefined;

  return (
    <div ref={boardRef} className={styles.board} onKeyDown={onKeyDown}>
      <div
        className={styles.slate}
        ref={(el) => {
          if (el) el.inert = !!phase;
        }}
      >
        <header className={styles.heading}>
          <p className="section-label">{t("testimonialsLabelClean")}</p>
          <h2 id={titleId} className={styles.title}>{t("testimonialsTitle")}</h2>
          <p className={styles.count}>{t("testimonialsCount", { n: testimonials.length })}</p>
        </header>
        <div className={styles.stage}>
          <div className={styles.scaler}>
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
                  onOpen={() => open(face.testimonial.id)}
                  onBroken={() => setBroken((s) => ({ ...s, [face.testimonial.id]: true }))}
                  setNode={(el) => {
                    if (el) nodes.current.set(face.testimonial.id, el);
                    else nodes.current.delete(face.testimonial.id);
                  }}
                />
              ))}
            </div>
          </div>
        </div>
        <p className={styles.hint}>{t("testimonialsFaceHint")}</p>
        <span className={styles.screw} style={{ top: 14, left: 14 }} aria-hidden />
        <span className={styles.screw} style={{ top: 14, right: 14 }} aria-hidden />
        <span className={styles.screw} style={{ bottom: 14, left: 14 }} aria-hidden />
        <span className={styles.screw} style={{ bottom: 14, right: 14 }} aria-hidden />
      </div>

      {phase && openFace && (
        <div className={styles.backdrop} onClick={close}>
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={`${titleId}-open`}
            className={styles.dialog}
            onClick={(e) => e.stopPropagation()}
          >
            {reduce ? (
              <div className={styles.fly} style={flyStyle}>
                <div className={styles.backStatic}>
                  <BackCard face={openFace} titleId={titleId} closeLabel={t("testimonialsFaceClose")} onClose={close} />
                </div>
              </div>
            ) : (
              <div className={styles.fly} style={flyStyle}>
                <div
                  className={`${styles.spin} ${phase === "closing" ? styles.closing : ""} ${phase === "open" && settled ? styles.settled : ""}`}
                  onAnimationEnd={(e) => {
                    if (e.target !== e.currentTarget) return;
                    onFlyEnd();
                  }}
                >
                  <div className={styles.thickness} aria-hidden />
                  <div className={styles.front}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={openFace.cutout.src} alt="" width={openFace.cutout.width} height={openFace.cutout.height} />
                  </div>
                  <div className={styles.back}>
                    <BackCard face={openFace} titleId={titleId} closeLabel={t("testimonialsFaceClose")} onClose={close} />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function BackCard({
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
    <div className={styles.backCard}>
      <button type="button" data-close className={styles.close} onClick={onClose}>
        {closeLabel}
      </button>
      <p id={`${titleId}-open`} className={styles.backQuote}>{ticketQuote(person.quote)}</p>
      <Link href={`/${person.username}`} className={styles.backWho}>
        <span>{person.name}</span>
        <span>@{person.username}</span>
      </Link>
    </div>
  );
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
  onOpen: () => void;
  onBroken: () => void;
  setNode: (el: HTMLButtonElement | null) => void;
}) {
  const { testimonial: person, cutout, wide, narrow } = face;
  const vars = {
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

  const tiltTo = (el: HTMLButtonElement, nx: number, ny: number) => {
    const tilt = el.querySelector("[data-tilt]") as HTMLElement | null;
    if (!tilt) return;
    const wideNow = window.matchMedia(`(min-width: ${WIDE_AT}px)`).matches;
    const rot = wideNow ? wide.rot : narrow.rot;
    tilt.style.transition = "transform 0.12s ease-out";
    tilt.style.transform = `rotate(${rot}deg) translateY(-22px) rotateX(${(-ny * 22).toFixed(2)}deg) rotateY(${(nx * 26).toFixed(2)}deg) scale(1.12)`;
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
      onClick={onOpen}
      onPointerMove={(e) => {
        if (reduce || locked || e.pointerType !== "mouse") return;
        const r = e.currentTarget.getBoundingClientRect();
        tiltTo(e.currentTarget, (e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse") reset(e.currentTarget);
      }}
    >
      <span className={styles.contact} aria-hidden />
      <span className={styles.tilt} data-tilt>
        {broken ? (
          <span className={styles.mono}>{person.name.charAt(0).toUpperCase()}</span>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            className={styles.img}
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
    </button>
  );
}
