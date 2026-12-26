import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { getLocale } from "@/lib/locale";
import { pageMetadata } from "@/lib/seo";
import { TasteApplyForm } from "@/components/taste/TasteApplyForm";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("taste");
  return {
    ...pageMetadata({
      path: "/taste-master",
      title: t("metaTitle"),
      description: t("metaDescription"),
      locale: await getLocale(),
    }),
    robots: { index: false, follow: false },
  };
}

export default function TasteMasterPage() {
  return <TasteApplyForm />;
}
