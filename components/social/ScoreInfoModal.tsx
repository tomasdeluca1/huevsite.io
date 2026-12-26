"use client";

import { X } from "lucide-react";
import { createPortal } from "react-dom";
import { useEffect, useId, useMemo, useRef, useState, type MouseEvent, type RefObject } from "react";
import { useTranslations } from "next-intl";
import { motion, AnimatePresence } from "framer-motion";
import { createClient } from "@/lib/supabase/client";
import { ScoreBreakdown } from "@/components/social/ScoreBreakdown";
import { FOCUS_RING, PRIMARY_BUTTON } from "@/components/ui/classes";
import { HuevLoader } from "@/components/ui/HuevLoader";
import { normalizeScoreBreakdown } from "@/lib/builder-score-breakdown";
import { isPlatformHost } from "@/lib/platform-host";
import { SITE_URL } from "@/lib/site-url";

interface Props {
    isOpen: boolean;
    onClose: () => void;
    returnFocusRef: RefObject<HTMLButtonElement>;
    accentColor?: string;
    /** Sin perfil (Explorar) se muestra la fórmula. */
    profileId?: string;
    /** El puntaje guardado que se ve en pantalla: el desglose suma exactamente esto. */
    score?: number;
    isOwner?: boolean;
    /** Solo en el dashboard, donde un link a /dashboard?tab= no cambia de página: abre la pestaña. */
    onDashboardLink?: (tab: "profile" | "stats") => void;
}

export function ScoreInfoModal({ isOpen, onClose, returnFocusRef, accentColor = "#C8FF00", profileId, score, isOwner = false, onDashboardLink }: Props) {
    const t = useTranslations('shared');
    const [mounted, setMounted] = useState(false);
    const [payload, setPayload] = useState<unknown>(null);
    const [loading, setLoading] = useState(false);
    const titleId = useId();
    const dialogRef = useRef<HTMLDivElement>(null);
    const closeRef = useRef<HTMLButtonElement>(null);
    const gotItRef = useRef<HTMLButtonElement>(null);
    const supabase = createClient();
    const breakdown = useMemo(() => normalizeScoreBreakdown(payload, { isOwner, score }), [payload, isOwner, score]);

    useEffect(() => { setMounted(true); }, []);

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!isOpen || !dialog) return;

        const opener = returnFocusRef.current;
        dialog.removeAttribute("inert");
        closeRef.current?.focus({ preventScroll: true });

        return () => {
            dialog.setAttribute("inert", "");
            if (opener?.isConnected) {
                opener.focus({ preventScroll: true });
            }
        };
    }, [isOpen, mounted, returnFocusRef]);

    useEffect(() => {
        if (!isOpen || !mounted) return;

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.defaultPrevented) return;

            if (event.key === "Escape") {
                event.preventDefault();
                onClose();
            } else if (event.key === "Tab") {
                const active = document.activeElement;
                const boundary = event.shiftKey ? closeRef.current : gotItRef.current;
                if (active === boundary || !dialogRef.current?.contains(active)) {
                    event.preventDefault();
                    (event.shiftKey ? gotItRef.current : closeRef.current)?.focus();
                }
            }
        };

        document.addEventListener("keydown", handleKeyDown);
        return () => document.removeEventListener("keydown", handleKeyDown);
    }, [isOpen, mounted, onClose]);

    useEffect(() => {
        if (!isOpen || !profileId) return;
        let active = true;
        setLoading(true);
        supabase.rpc('get_builder_score_breakdown', { target_user_id: profileId })
            .then(({ data, error }) => {
                if (!active) return;
                setPayload(error ? null : data);
                setLoading(false);
            }, () => {
                if (active) setLoading(false);
            });
        return () => { active = false; };
    }, [isOpen, profileId]);

    if (!mounted) return null;

    const handleNavigate = (event: MouseEvent<HTMLAnchorElement>, href: string) => {
        // Abrir en otra pestaña no cierra lo que se está leyendo.
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        if (onDashboardLink && href.startsWith("/dashboard")) {
            event.preventDefault();
            onDashboardLink(href.includes("tab=insights") ? "stats" : "profile");
        }
        onClose();
    };

    return createPortal(
        <AnimatePresence>
            {isOpen && (
                <div className="fixed inset-0 z-[10000] flex items-center justify-center p-0 md:p-4">
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="absolute inset-0 bg-black/90 backdrop-blur-xl"
                        onClick={onClose}
                    />
                    <motion.div
                        ref={dialogRef}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby={titleId}
                        initial={{ opacity: 0, scale: 0.9, y: 30 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.9, y: 30 }}
                        className="relative w-full max-w-xl bg-[var(--surface)] border border-white/10 rounded-t-3xl md:rounded-3xl overflow-hidden flex flex-col z-10 max-h-[92vh] mt-auto md:mt-0"
                        style={{ "--accent": accentColor } as React.CSSProperties}
                    >
                        {/* Mobile Drag Handle */}
                        <div className="md:hidden flex justify-center pt-4 shrink-0">
                            <div className="w-12 h-1.5 bg-white/10 rounded-full" />
                        </div>

                        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-white/10 px-5 pb-4 pt-5 md:px-7 md:pt-6">
                            <div className="min-w-0">
                                <h2 id={titleId} className="text-2xl font-extrabold tracking-tight text-white">Builder Score</h2>
                                <p className="mt-1 text-pretty text-sm text-white/65">{t('scoreInfo.subtitle')}</p>
                            </div>
                            <button
                                ref={closeRef}
                                type="button"
                                aria-label={t('scoreInfo.close')}
                                onClick={onClose}
                                className={`-mr-2 -mt-1 grid h-11 w-11 shrink-0 place-items-center rounded-full text-white/65 transition-colors hover:bg-white/[0.06] hover:text-white ${FOCUS_RING}`}
                            >
                                <X size={20} aria-hidden />
                            </button>
                        </div>

                        <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-6 md:px-7">
                            {loading && !breakdown ? (
                                <HuevLoader label={t('scoreInfo.calculating')} />
                            ) : (
                                <ScoreBreakdown
                                    breakdown={breakdown}
                                    score={score}
                                    baseUrl={isPlatformHost(window.location.host) ? "" : SITE_URL}
                                    onNavigate={handleNavigate}
                                />
                            )}
                        </div>

                        <div className="shrink-0 border-t border-white/10 px-5 py-4 md:px-7">
                            <button ref={gotItRef} type="button" onClick={onClose} className={`${PRIMARY_BUTTON} w-full`}>
                                {t('scoreInfo.gotIt')}
                            </button>
                        </div>
                    </motion.div>
                </div>
            )}
        </AnimatePresence>,
        document.body
    );
}
