"use client";

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { LandingTestimonial } from "@/lib/testimonial-service";
import { boardFaces, ticketQuote, type BoardFace } from "@/lib/testimonial-faces";
import styles from "./TestimonialFaceBoard.module.css";

const WIDE_AT = 640;

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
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
  const [tip, setTip] = useState(50);
  const [reduce, setReduce] = useState(false);
  const defaultId = faces.find((f) => f.testimonial.username === "tomidelu")?.testimonial.id ?? faces[0]?.testimonial.id ?? "";
  const [activeId, setActiveId] = useState(defaultId);
  const active = faces.find((f) => f.testimonial.id === activeId) ?? faces[0];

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

  useEffect(() => {
    const board = boardRef.current;
    const el = active ? nodes.current.get(active.testimonial.id) : null;
    if (!board || !el) return;
    const place = () => {
      const br = board.getBoundingClientRect();
      const sr = el.getBoundingClientRect();
      if (!br.width) return;
      setTip(clamp(((sr.left + sr.width / 2 - br.left) / br.width) * 100, 8, 92));
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [active, faces.length]);

  if (!active) return null;

  const select = (id: string) => setActiveId(id);
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft" && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const i = faces.findIndex((f) => f.testimonial.id === active.testimonial.id);
    const next = e.key === "Home" ? 0 : e.key === "End" ? faces.length - 1 : e.key === "ArrowRight" ? (i + 1) % faces.length : (i - 1 + faces.length) % faces.length;
    const id = faces[next].testimonial.id;
    select(id);
    nodes.current.get(id)?.focus();
  };

  return (
    <div ref={boardRef} className={styles.board} onKeyDown={onKeyDown}>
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
              pressed={face.testimonial.id === active.testimonial.id}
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

      <figure id={quoteId} className={styles.ticket} style={{ ["--tip" as string]: `${tip}%` }} aria-live="polite">
        <blockquote key={active.testimonial.id} className={reduce ? styles.quoteStill : styles.quote}>{ticketQuote(active.testimonial.quote)}</blockquote>
        <Link href={`/${active.testimonial.username}`} className={styles.who}>
          <span className={styles.name}>{active.testimonial.name}</span>
          <span className={styles.at}>@{active.testimonial.username}</span>
        </Link>
      </figure>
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
    </button>
  );
}
