import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import SuccessContent from "./SuccessContent";
import { HuevLoader } from "@/components/ui/HuevLoader";

export async function generateMetadata(): Promise<Metadata> {
    const t = await getTranslations("checkout");
    return {
        title: t("metaTitle"),
    };
}

export default async function SuccessPage() {
    const t = await getTranslations("checkout");
    return (
        <div className="min-h-screen bg-[#050505] text-white flex flex-col items-center justify-center p-4">
            <Suspense fallback={<HuevLoader label={t("loading")} />}>
                <SuccessContent />
            </Suspense>
        </div>
    );
}
