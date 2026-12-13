import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { getUserTestimonial } from "@/lib/testimonial-service";
import TestimonioForm from "@/components/TestimonioForm";
import { Logo } from "@/components/brand/Logo";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("testimonio");
  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
  };
}

export default async function TestimonioPage({
  searchParams,
}: {
  searchParams?: Record<string, string | string[] | undefined>;
}) {
  const t = await getTranslations("testimonio");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Sin sesión, directo al login: al terminar vuelve acá, al formulario.
  // Los utm_* de los mails viajan al login para no perder la atribución.
  if (!user) {
    const login = new URLSearchParams({ next: "/testimonio" });
    for (const [key, value] of Object.entries(searchParams ?? {})) {
      if (key.startsWith("utm_") && typeof value === "string") login.set(key, value.slice(0, 120));
    }
    redirect(`/login?${login.toString()}`);
  }

  const initial = await getUserTestimonial(user.id);

  return (
    <main className="min-h-screen flex items-center justify-center px-5 py-16 bg-[var(--bg)]">
      <div className="w-full max-w-lg">
        <Link href="/" className="inline-block mb-8">
          <Logo className="h-6 w-auto" />
        </Link>

        <div className="section-label mb-2">{t("sectionLabel")}</div>
        <h1 className="text-3xl font-extrabold tracking-tight mb-2">
          {t("title")}
        </h1>
        <p className="text-sm text-[var(--text-muted)] mb-8">
          {t("subtitle")}
        </p>

        <TestimonioForm initial={initial} />
      </div>
    </main>
  );
}
