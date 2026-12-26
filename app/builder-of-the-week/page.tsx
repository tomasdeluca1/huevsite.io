import { permanentRedirect } from "next/navigation";

// Alias en inglés. La canónica sigue siendo /builders-de-la-semana.
export default function BuilderOfTheWeekAlias() {
  permanentRedirect("/builders-de-la-semana");
}
