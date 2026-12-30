"use client";

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { LandingTestimonial } from "@/lib/testimonial-service";
import { buildBoard, CTA_HREF, ticketQuote, WIDE_AT, type BoardFace, type FaceCutout } from "@/lib/testimonial-faces";
import { onFirstView } from "@/lib/reveal";
import { trackEvent } from "@/lib/track";
import styles from "./TestimonialFaceBoard.module.css";

type Origin = { id: string; cx: number; cy: number; w: number; h: number };
type Phase = "open" | "closing";

const PLIES = 22;
// Capas del canto de goma del dorso: se ven de costado durante el giro.
const RUBBER_PLIES = 9;
const SPARKS = 10;
const OPEN_MS = 1050;

export function TestimonialFaceBoard({ testimonials }: { testimonials: LandingTestimonial[] }) {
  const t = useTranslations("landing");
  const board = useMemo(() => buildBoard(testimonials), [testimonials]);
  const faces = board.faces;
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const nodes = useRef(new Map<string, HTMLButtonElement>());
  const restoreFocus = useRef<HTMLElement | null>(null);
  const openedAt = useRef(0);
  const openedByTouch = useRef(false);
  const slateRef = useRef<HTMLDivElement | null>(null);
  const [entry, setEntry] = useState<"idle" | "armed" | "live">("idle");
  const [shownCount, setShownCount] = useState(faces.length);
  const [landedId, setLandedId] = useState<string | null>(null);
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

  // Entrada: los imanes se pegan de a uno cuando la pizarra aparece en pantalla,
  // y el contador sube con ellos. Sin JS (o con reduced-motion) quedan quietos.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = slateRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    setEntry("armed");
    setShownCount(0);
    let raf = 0;
    // Si el observer no contesta, los imanes aparecen igual (lib/reveal.ts).
    const stop = onFirstView(
      el,
      () => {
        setEntry("live");
        const start = performance.now();
        const total = faces.length;
        const dur = 260 + total * 60;
        const tick = (now: number) => {
          const p = Math.min(1, (now - start - 180) / dur);
          setShownCount(Math.round(total * (p <= 0 ? 0 : 1 - Math.pow(1 - p, 3))));
          if (p < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      },
      { threshold: 0.25 },
    );
    return () => {
      stop();
      cancelAnimationFrame(raf);
    };
  }, [faces.length]);

  useEffect(() => {
    if (!landedId) return;
    const id = window.setTimeout(() => setLandedId(null), 560);
    return () => window.clearTimeout(id);
  }, [landedId]);

  useEffect(() => {
    if (phase !== "open" || reduce) return;
    const id = window.setTimeout(() => setSettled(true), OPEN_MS + 80);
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
    openedByTouch.current = touch;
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
    // "Clack": el imán vuelve a la pizarra con un rebote corto (y un toque en touch).
    if (origin) setLandedId(origin.id);
    if (openedByTouch.current) navigator.vibrate?.(6);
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
    <div className={`${styles.backdrop} ${phase === "closing" ? styles.backdropOut : ""}`} onClick={close}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${titleId}-open`}
        className={styles.dialog}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.fly} style={flyStyle}>
          {settled && !reduce && phase === "open" ? (
            <span className={styles.burst} aria-hidden>
              <span className={styles.ring} />
              {Array.from({ length: SPARKS }, (_, i) => (
                <i key={i} style={{ "--a": `${(360 / SPARKS) * i + (i % 2 ? 9 : 0)}deg`, "--d": `${i % 2 ? 150 : 190}px` } as CSSProperties} />
              ))}
            </span>
          ) : null}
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
        className={`${styles.slate} ${entry === "armed" ? styles.armed : ""} ${entry === "live" ? styles.live : ""}`}
        onPointerMove={onSheen}
        ref={(el) => {
          slateRef.current = el;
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
          <p className={styles.count}>{t("testimonialsBoardCount", { n: shownCount })}</p>
        </header>
        <div className={styles.stage}>
          <div
            className={styles.scaler}
            style={{ "--hw": `${board.wideH}px`, "--hn": `${board.narrowH}px` } as CSSProperties}
          >
            <div className={styles.canvas}>
              {faces.map((face, i) => (
                <Magnet
                  key={face.testimonial.id}
                  index={i}
                  landed={landedId === face.testimonial.id}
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
                style={{ ...slotVars(board.cta.wide, board.cta.narrow), "--i": faces.length } as CSSProperties}
                aria-label={t("testimonialsBoardCtaLabel")}
                onClick={() => trackEvent("testimonial_board_cta_click")}
              >
                <span className={styles.drop}>
                  <span className={styles.shadowSoft} aria-hidden />
                  <span className={styles.shadowHard} aria-hidden />
                  <span className={styles.float}>
                    <span className={styles.tilt}>
                      <span className={styles.ctaDisc} aria-hidden>
                        <span className={styles.ctaPlus}>+</span>
                        <span className={styles.ctaBig}>{t("testimonialsBoardCtaBig")}</span>
                        <span className={styles.ctaSmall}>{t("testimonialsBoardCtaSmall")}</span>
                      </span>
                    </span>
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

type Pose = { lift: number; scale: number; rx: number; ry: number };
const REST: Pose = { lift: 0, scale: 1, rx: 0, ry: 0 };
const POSE_KEYS = ["lift", "scale", "rx", "ry"] as const;

function Magnet({
  face,
  index,
  landed,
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
  index: number;
  landed: boolean;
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
  const vars = { ...slotVars(wide, narrow), "--i": index } as CSSProperties;
  const lastPointer = useRef<string>("mouse");
  const tiltRef = useRef<HTMLSpanElement | null>(null);
  // Resorte por imán: sigue al mouse con inercia y al soltar vuelve con un
  // rebote chico. Escribe el transform directo, sin re-render.
  const sim = useRef({ x: { ...REST }, v: { lift: 0, scale: 0, rx: 0, ry: 0 }, target: { ...REST }, rot: 0, raf: 0, last: 0 });

  useEffect(() => () => cancelAnimationFrame(sim.current.raf), []);

  const step = (now: number) => {
    const s = sim.current;
    const el = tiltRef.current;
    if (!el) {
      s.raf = 0;
      return;
    }
    const dt = Math.min(1 / 30, Math.max(1 / 240, (now - s.last) / 1000));
    s.last = now;
    let moving = false;
    for (const k of POSE_KEYS) {
      const stiffness = k === "scale" ? 260 : 190;
      const damping = k === "scale" ? 18 : 15;
      const a = (s.target[k] - s.x[k]) * stiffness - s.v[k] * damping;
      s.v[k] += a * dt;
      s.x[k] += s.v[k] * dt;
      const eps = k === "scale" ? 0.0005 : 0.02;
      if (Math.abs(s.v[k]) > eps || Math.abs(s.target[k] - s.x[k]) > eps) moving = true;
    }
    const resting = !moving && POSE_KEYS.every((k) => s.target[k] === REST[k]);
    if (resting) {
      s.x = { ...REST };
      el.style.transition = "";
      el.style.transform = "";
      s.raf = 0;
      return;
    }
    el.style.transition = "none";
    el.style.transform = `rotate(${s.rot}deg) translateY(${s.x.lift.toFixed(2)}px) rotateX(${s.x.rx.toFixed(2)}deg) rotateY(${s.x.ry.toFixed(2)}deg) scale(${s.x.scale.toFixed(4)})`;
    s.raf = moving ? requestAnimationFrame(step) : 0;
  };
  const kick = () => {
    const s = sim.current;
    if (s.raf) return;
    s.last = performance.now();
    s.raf = requestAnimationFrame(step);
  };
  const aim = (pose: Pose) => {
    sim.current.target = pose;
    kick();
  };
  const hoverPose = (nx: number, ny: number): Pose => ({ lift: -18, scale: 1.08, rx: -ny * 20, ry: nx * 24 });

  return (
    <button
      ref={setNode}
      type="button"
      className={`${styles.sticker} ${away ? styles.away : ""} ${landed ? styles.landed : ""}`}
      style={vars}
      aria-label={label}
      aria-expanded={away}
      onPointerDown={(e) => {
        lastPointer.current = e.pointerType;
        if (reduce || locked || e.pointerType !== "mouse") return;
        // Apretón: se hunde un poco antes de despegar.
        aim({ ...sim.current.target, lift: -6, scale: 0.95 });
      }}
      onClick={(e) => {
        // El imán despega: vuelve a la pizarra en reposo, no en pose de hover.
        const sm = sim.current;
        cancelAnimationFrame(sm.raf);
        sm.raf = 0;
        sm.x = { ...REST };
        sm.target = { ...REST };
        sm.v = { lift: 0, scale: 0, rx: 0, ry: 0 };
        if (tiltRef.current) {
          tiltRef.current.style.transition = "";
          tiltRef.current.style.transform = "";
        }
        // detail === 0 es teclado: nunca vibra.
        onOpen(e.detail > 0 && lastPointer.current === "touch");
      }}
      onPointerEnter={(e) => {
        if (e.pointerType !== "mouse") return;
        const wideNow = window.matchMedia(`(min-width: ${WIDE_AT}px)`).matches;
        sim.current.rot = wideNow ? wide.rot : narrow.rot;
      }}
      onPointerMove={(e) => {
        if (reduce || locked || e.pointerType !== "mouse") return;
        if (e.buttons) return;
        const r = e.currentTarget.getBoundingClientRect();
        aim(hoverPose((e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5));
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse") aim({ ...REST });
      }}
    >
      <span className={styles.drop}>
        <span className={styles.shadowSoft} aria-hidden />
        <span className={styles.shadowHard} aria-hidden />
        <span className={styles.float}>
          <span className={styles.tilt} ref={tiltRef}>
            <HeadBody cutout={cutout} broken={broken} initial={person.name.charAt(0)} onBroken={onBroken} />
          </span>
        </span>
      </span>
    </button>
  );
}
