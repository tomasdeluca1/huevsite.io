import type { Metadata } from "next";
import { TasteApplyForm } from "@/components/taste/TasteApplyForm";

export const metadata: Metadata = {
  title: "Taste Master",
  robots: { index: false, follow: false },
};

export default function TasteMasterPage() {
  return <TasteApplyForm />;
}
