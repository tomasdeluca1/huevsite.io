import { redirect } from "next/navigation";
import { discoveryHref } from "@/lib/discovery-nav";

// La postulación se sacó de la UI. Los links viejos caen en Explorar.
export default function TasteMasterPage() {
  redirect(discoveryHref("explore"));
}
