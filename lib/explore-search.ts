import { normalizeGender, type Gender } from "@/lib/gender";

export function getInitialExploreSearch(query: string | undefined, readStoredSearch: () => string | null) {
  return query ?? readStoredSearch() ?? "";
}

export function getUpdatedExploreSearchUrl(href: string, search: string) {
  const url = new URL(href);
  if (url.searchParams.get("q") === (search || null)) return null;
  if (search) {
    url.searchParams.set("q", search);
  } else {
    url.searchParams.delete("q");
  }
  return url;
}

/** Gender filter of the URL (?gender=male|female). Anything else means "all". */
export function getInitialExploreGender(param: string | undefined, readStoredGender: () => string | null): Gender | null {
  return normalizeGender(param ?? readStoredGender());
}

export function getUpdatedExploreGenderUrl(href: string, gender: Gender | null) {
  const url = new URL(href);
  if (url.searchParams.get("gender") === gender) return null;
  if (gender) {
    url.searchParams.set("gender", gender);
  } else {
    url.searchParams.delete("gender");
  }
  return url;
}
