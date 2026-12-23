const currencyFormats = new Map<string, Intl.NumberFormat>();
const shortDate = new Intl.DateTimeFormat("en-ZA", {day:"2-digit",month:"short",year:"numeric"});

export const money = (
  value: number | null | undefined,
  currency = "ZAR"
) => {
  const safeCurrency = /^[A-Z]{3}$/.test(currency) ? currency : "ZAR";
  let format = currencyFormats.get(safeCurrency);
  if (!format) {
    format = new Intl.NumberFormat("en-ZA", {
      style: "currency", currency: safeCurrency, maximumFractionDigits: 2,
    });
    if (currencyFormats.size >= 16) currencyFormats.clear();
    currencyFormats.set(safeCurrency, format);
  }
  return format.format(Number.isFinite(Number(value)) ? Number(value) : 0);
};

export const formatDate = (date?: string | null) => {
  if (!date) return "—";
  const parsed = new Date(date + (date.length === 10 ? "T00:00:00" : ""));
  return Number.isFinite(parsed.getTime()) ? shortDate.format(parsed) : "—";
};

export const uid = () => Math.random().toString(36).slice(2, 10);
