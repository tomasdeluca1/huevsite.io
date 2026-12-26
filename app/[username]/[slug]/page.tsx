import { headers } from "next/headers";
import { notFound, permanentRedirect } from "next/navigation";
import { legacySubSiteTarget } from "@/lib/legacy-sub-site";

interface Props {
  params: { username: string; slug: string };
}

// Los sub-sitios se sacaron. Los links viejos (y los indexados) van al perfil del builder.
export default function LegacySubSitePage({ params }: Props) {
  const target = legacySubSiteTarget(params.username, headers().get("host"));
  if (!target) notFound();
  permanentRedirect(target);
}
