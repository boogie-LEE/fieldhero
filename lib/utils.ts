export const money = (
  value: number | null | undefined,
  currency = "ZAR"
) => {
  const safeCurrency = /^[A-Z]{3}$/.test(currency) ? currency : "ZAR";
  return new Intl.NumberFormat("en-ZA", {
    style: "currency",
    currency: safeCurrency,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(Number(value)) ? Number(value) : 0);
};

export const formatDate = (date?: string | null) =>
  date
    ? new Date(date + (date.length === 10 ? "T00:00:00" : "")).toLocaleDateString("en-ZA", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "—";

export const uid = () => Math.random().toString(36).slice(2, 10);
