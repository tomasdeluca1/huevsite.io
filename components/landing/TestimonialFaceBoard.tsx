"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { LandingTestimonial } from "@/lib/testimonial-service";
import { boardFaces, ticketQuote, WIDE_AT, type BoardFace } from "@/lib/testimonial-faces";
import styles from "./TestimonialFaceBoard.module.css";

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

// Globo al lado de la boca (mentón). En mobile va arriba o abajo para no salir de la pantalla.
function placeBubble(head: HTMLElement, bubble: HTMLElement, board: HTMLElement) {
  const br = board.getBoundingClientRect();
  const hr = head.getBoundingClientRect();
  const mouthX = hr.left + hr.width / 2 - br.left;
  const mouthY = hr.top + hr.height * 0.84 - br.top;
  const pad = 12;
  const bw = Math.min(300, br.width - pad * 2);
  bubble.style.width = `${bw}px`;
  const bh = bubble.offsetHeight;
  let left = clamp(mouthX - bw / 2, pad, Math.max(pad, br.width - bw - pad));
  let top: number;
  let tail: "top" | "bottom";
  const viewTop = Math.max(pad, -br.top + 8);
  const viewBottom = Math.min(br.height - pad, window.innerHeight - br.top - 8);
  const below = mouthY + 8;
  if (below + bh <= viewBottom - 4) {
    top = below;
    tail = "top";
  } else if (mouthY - bh - 10 >= viewTop) {
    top = mouthY - bh - 10;
    tail = "bottom";
  } else {
    top = clamp(viewBottom - bh, viewTop, Math.max(viewTop, viewBottom - bh));
    tail = top + bh * 0.5 < mouthY ? "top" : "bottom";
  }
  const tailAt = clamp(mouthX - left, 22, Math.max(22, bw - 22));
  bubble.style.left = `${left}px`;
  bubble.style.top = `${top}px`;
  bubble.dataset.tail = tail;
  bubble.style.setProperty("--tail", `${tailAt}px`);
}

export function TestimonialFaceBoard({ testimonials }: { testimonials: LandingTestimonial[] }) {
  const t = useTranslations("landing");
  const faces = useMemo(() => boardFaces(testimonials), [testimonials]);
  const groupId = useId();
  const quoteId = `${groupId}-quote`;
  const hintId = `${groupId}-hint`;
  const boardRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<HTMLDivElement | null>(null);
  const nodes = useRef(new Map<string, HTMLButtonElement>());
  const facesRef = useRef(faces);
  facesRef.current = faces;
  const suppressClick = useRef(false);
  const [broken, setBroken] = useState<Record<string, true>>({});
  const [reduce, setReduce] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const active = faces.find((f) => f.testimonial.id === activeId) ?? null;
  const bubbleRef = useRef<HTMLDivElement | null>(null);
  const activeIdRef = useRef<string | null>(null);
  activeIdRef.current = activeId;
  const clearTimer = useRef<number>(0);

  useEffect(() => {
    const board = boardRef.current;
    const stage = stageRef.current;
    const world = worldRef.current;
    if (!board || !stage || !world) return;
    const reduceMq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduce(reduceMq.matches);
    if (reduceMq.matches) return;

    const fineMq = window.matchMedia("(pointer: fine)");
    let wide = board.clientWidth >= WIDE_AT;
    let live = false;
    let raf = 0;
    let running = false;
    let last = 0;
    const cur = { x: 0, y: 0 };
    const target = { x: 0, y: 0 };
    let gesture: { x: number; y: number; mode: "undecided" | "tilt" | "scroll" } | null = null;

    const apply = () => {
      world.style.transform = `rotateX(${(-cur.y * 9).toFixed(3)}deg) rotateY(${(cur.x * 14).toFixed(3)}deg)`;
      for (const face of facesRef.current) {
        const tilt = nodes.current.get(face.testimonial.id)?.querySelector("[data-tilt]") as HTMLElement | null;
        if (!tilt) continue;
        const slot = wide ? face.wide : face.narrow;
        const px = cur.x * slot.z * 0.42;
        const py = cur.y * slot.z * 0.28;
        tilt.style.transform = `translate3d(${px.toFixed(2)}px, ${py.toFixed(2)}px, ${slot.z}px) rotate(${slot.rot}deg)`;
      }
      const id = activeIdRef.current;
      const head = id ? nodes.current.get(id) : null;
      if (head && bubbleRef.current) placeBubble(head, bubbleRef.current, board);
    };

    const tick = (now: number) => {
      const dt = Math.min(34, now - last);
      last = now;
      const lerp = 1 - Math.exp(-dt / 140);
      cur.x += (target.x - cur.x) * lerp;
      cur.y += (target.y - cur.y) * lerp;
      apply();
      if (Math.abs(target.x - cur.x) < 0.002 && Math.abs(target.y - cur.y) < 0.002) {
        running = false;
        raf = 0;
        return;
      }
      raf = window.requestAnimationFrame(tick);
    };
    const kick = () => {
      if (!live || running) return;
      running = true;
      last = performance.now();
      raf = window.requestAnimationFrame(tick);
    };
    const aim = (clientX: number, clientY: number) => {
      const r = stage.getBoundingClientRect();
      target.x = clamp((clientX - r.left) / r.width - 0.5, -0.5, 0.5) * 2;
      target.y = clamp((clientY - r.top) / r.height - 0.5, -0.5, 0.5) * 2;
      kick();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === "mouse") {
        if (!fineMq.matches) return;
        aim(e.clientX, e.clientY);
        return;
      }
      if (!gesture) return;
      const dx = e.clientX - gesture.x;
      const dy = e.clientY - gesture.y;
      if (gesture.mode === "undecided") {
        if (Math.hypot(dx, dy) < 12) return;
        if (Math.abs(dy) > Math.abs(dx)) {
          gesture.mode = "scroll";
          return;
        }
        gesture.mode = "tilt";
        stage.setPointerCapture(e.pointerId);
      }
      if (gesture.mode === "tilt") {
        e.preventDefault();
        aim(e.clientX, e.clientY);
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === "mouse") return;
      suppressClick.current = false;
      gesture = { x: e.clientX, y: e.clientY, mode: "undecided" };
    };
    const onPointerUp = (e: PointerEvent) => {
      if (gesture && Math.hypot(e.clientX - gesture.x, e.clientY - gesture.y) > 12) suppressClick.current = true;
      if (gesture?.mode === "tilt") {
        target.x = 0;
        target.y = 0;
        kick();
      }
      gesture = null;
    };
    const onPointerLeave = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      target.x = 0;
      target.y = 0;
      kick();
    };
    const onOrient = (e: DeviceOrientationEvent) => {
      if (fineMq.matches || gesture?.mode === "tilt" || e.gamma == null) return;
      target.x = clamp(e.gamma / 24, -1, 1);
      target.y = clamp(((e.beta ?? 40) - 40) / 30, -1, 1);
      kick();
    };
    const io = new IntersectionObserver(([entry]) => {
      live = entry.isIntersecting;
      board.classList.toggle(styles.live, live);
      if (!live) {
        target.x = 0;
        target.y = 0;
        cur.x = 0;
        cur.y = 0;
        apply();
      }
    }, { threshold: 0.2 });

    io.observe(stage);
    stage.addEventListener("pointerdown", onPointerDown);
    stage.addEventListener("pointermove", onPointerMove, { passive: false });
    stage.addEventListener("pointerup", onPointerUp);
    stage.addEventListener("pointercancel", onPointerUp);
    stage.addEventListener("pointerleave", onPointerLeave);
    window.addEventListener("deviceorientation", onOrient);
    const onResize = () => {
      wide = board.clientWidth >= WIDE_AT;
      apply();
    };
    window.addEventListener("resize", onResize);

    return () => {
      io.disconnect();
      if (raf) window.cancelAnimationFrame(raf);
      stage.removeEventListener("pointerdown", onPointerDown);
      stage.removeEventListener("pointermove", onPointerMove);
      stage.removeEventListener("pointerup", onPointerUp);
      stage.removeEventListener("pointercancel", onPointerUp);
      stage.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("deviceorientation", onOrient);
      window.removeEventListener("resize", onResize);
      world.style.transform = "";
      for (const face of facesRef.current) {
        const tilt = nodes.current.get(face.testimonial.id)?.querySelector("[data-tilt]") as HTMLElement | null;
        if (tilt) tilt.style.transform = "";
      }
      board.classList.remove(styles.live);
    };
  }, [faces.length]);

  useLayoutEffect(() => {
    const board = boardRef.current;
    const el = active ? nodes.current.get(active.testimonial.id) : null;
    const bubble = bubbleRef.current;
    if (!board || !el || !bubble) return;
    const place = () => placeBubble(el, bubble, board);
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [active, faces.length]);

  if (!faces.length) return null;

  const select = (id: string) => {
    window.clearTimeout(clearTimer.current);
    setActiveId(id);
  };
  const scheduleClear = () => {
    window.clearTimeout(clearTimer.current);
    clearTimer.current = window.setTimeout(() => {
      if (boardRef.current?.contains(document.activeElement)) return;
      setActiveId(null);
    }, 160);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      setActiveId(null);
      return;
    }
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft" && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const i = active ? faces.findIndex((f) => f.testimonial.id === active.testimonial.id) : -1;
    const next = e.key === "Home" || i < 0 ? 0 : e.key === "End" ? faces.length - 1 : e.key === "ArrowRight" ? (i + 1) % faces.length : (i - 1 + faces.length) % faces.length;
    const id = faces[next].testimonial.id;
    select(id);
    nodes.current.get(id)?.focus();
  };

  return (
    <div
      ref={boardRef}
      className={styles.board}
      onKeyDown={onKeyDown}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse") scheduleClear();
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setActiveId(null);
      }}
      onClick={(e) => {
        const target = e.target as HTMLElement;
        if (!target.closest("button") && !target.closest("[data-bubble]")) setActiveId(null);
      }}
    >
      <div
        ref={stageRef}
        className={styles.stage}
        role="group"
        aria-label={t("testimonialsFaces")}
        aria-describedby={hintId}
      >
        <div className={styles.scaler}>
          <div className={styles.canvas}>
        <div ref={worldRef} className={styles.world}>
          <div className={styles.glow} aria-hidden />
          <div className={styles.ground} aria-hidden />
          {faces.map((face, i) => (
            <Sticker
              key={face.testimonial.id}
              face={face}
              index={i}
              pressed={face.testimonial.id === active?.testimonial.id}
              broken={!!broken[face.testimonial.id]}
              label={t("testimonialsFacePick", { name: face.testimonial.name })}
              quoteId={quoteId}
              onBroken={() => setBroken((s) => ({ ...s, [face.testimonial.id]: true }))}
              onHover={() => select(face.testimonial.id)}
              onSelect={() => {
                if (suppressClick.current) {
                  suppressClick.current = false;
                  return;
                }
                select(face.testimonial.id);
              }}
              setNode={(el) => {
                if (el) nodes.current.set(face.testimonial.id, el);
                else nodes.current.delete(face.testimonial.id);
              }}
            />
          ))}
        </div>
          </div>
        </div>
      </div>

      {active && (
        <div
          ref={bubbleRef}
          id={quoteId}
          data-bubble
          data-tail="left"
          className={reduce ? styles.bubbleStill : styles.bubble}
          role="status"
          onPointerEnter={() => window.clearTimeout(clearTimer.current)}
        >
          <p className={styles.bubbleText}>{ticketQuote(active.testimonial.quote)}</p>
          <Link href={`/${active.testimonial.username}`} className={styles.who}>
            <span className={styles.name}>{active.testimonial.name}</span>
            <span className={styles.at}>@{active.testimonial.username}</span>
          </Link>
        </div>
      )}
      <p id={hintId} className={styles.hint}>{t("testimonialsFaceHint")}</p>
    </div>
  );
}

function Sticker({
  face,
  index,
  pressed,
  broken,
  label,
  quoteId,
  onBroken,
  onHover,
  onSelect,
  setNode,
}: {
  face: BoardFace;
  index: number;
  pressed: boolean;
  broken: boolean;
  label: string;
  quoteId: string;
  onBroken: () => void;
  onHover: () => void;
  onSelect: () => void;
  setNode: (el: HTMLButtonElement | null) => void;
}) {
  const { testimonial: person, cutout, wide, narrow } = face;
  const vars = {
    "--xw": wide.x,
    "--yw": wide.y,
    "--ww": wide.w,
    "--rotw": wide.rot,
    "--zw": String(wide.z),
    "--xn": narrow.x,
    "--yn": narrow.y,
    "--wn": narrow.w,
    "--rotn": narrow.rot,
    "--zn": String(narrow.z),
    "--dur": `${5.6 + (index % 5) * 0.45}s`,
    "--delay": `${(index % 7) * -0.45}s`,
  } as CSSProperties;

  return (
    <button
      ref={setNode}
      type="button"
      className={`${styles.sticker} ${pressed ? styles.on : ""}`}
      style={vars}
      aria-pressed={pressed}
      aria-controls={quoteId}
      aria-label={label}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") onHover();
      }}
      onFocus={() => onHover()}
      onClick={onSelect}
    >
      <span className={styles.tilt} data-tilt>
        <span className={styles.lift}>
        {broken ? (
          <span className={styles.mono} aria-hidden>{person.name.charAt(0).toUpperCase()}</span>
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
      </span>
    </button>
  );
}
