import { redirect } from "next/navigation";

// La postulación se sacó de la UI. Los links viejos caen en Explorar.
export default function TasteMasterPage() {
  redirect("/explore");
}
