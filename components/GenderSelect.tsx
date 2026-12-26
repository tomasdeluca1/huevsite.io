"use client";

import { useTranslations } from "next-intl";
import { Select } from "@/components/ui/Select";
import { GENDERS } from "@/lib/gender";

/**
 * Picker for the optional profile gender. It powers the Explore filter and is
 * never shown on the profile. Empty value = not set / prefers not to say.
 */
export default function GenderSelect({
  value,
  onChange,
  ariaLabel,
  className = "",
}: {
  value?: string | null;
  onChange: (value: string) => void;
  ariaLabel?: string;
  className?: string;
}) {
  const t = useTranslations("shared.genderSelect");

  return (
    <Select
      options={[...GENDERS.map((gender) => ({ value: gender, label: t(gender) })), { value: "", label: t("unspecified") }]}
      value={value ?? ""}
      onChange={onChange}
      placeholder={t("unspecified")}
      ariaLabel={ariaLabel}
      className={className}
    />
  );
}
