import { FOUNDER_NEXT_PRICE_USD, FOUNDER_PRICE_CUTOFF, type FounderOffer } from "./founder-offer";

const date = new Intl.DateTimeFormat("es-AR", {
  timeZone: "America/Argentina/Buenos_Aires",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

export function founderEmailCopy({ price, launchPriceActive }: FounderOffer) {
  const current = `US$ ${price}`;
  const priceLabel = launchPriceActive
    ? `${current} hasta el ${date.format(FOUNDER_PRICE_CUTOFF - 1)}`
    : current;
  const detail = launchPriceActive
    ? `${priceLabel}. Desde el ${date.format(FOUNDER_PRICE_CUTOFF)}, US$ ${FOUNDER_NEXT_PRICE_USD}.`
    : `${current} en un solo pago, sin mensualidad.`;
  return { current, priceLabel, detail };
}
