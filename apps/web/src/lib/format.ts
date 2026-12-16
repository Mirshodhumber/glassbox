export function formatDuration(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return "—";
  if (ms < 1) return "<1 ms";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(ms < 10_000 ? 2 : 1)} s`;
}

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const compactMoney = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumSignificantDigits: 3,
});

export function formatMoney(value: number): string {
  return money.format(value);
}

export function formatCompactMoney(value: number): string {
  return compactMoney.format(value);
}

/** Three significant digits for small numbers, thousands separators for big ones. */
export function formatNumber(value: number): string {
  if (Math.abs(value) >= 1000) return Math.round(value).toLocaleString("en-US");
  return Number(value.toPrecision(3)).toString();
}

export function formatSigned(value: number, digits = 2): string {
  return `${value < 0 ? "−" : "+"}${Math.abs(value).toFixed(digits)}`;
}

const FEATURE_LABELS: Record<string, string> = {
  median_income: "Median income",
  house_age: "House age",
  rooms_per_household: "Rooms per household",
  bedrooms_per_room: "Bedrooms per room",
  people_per_household: "People per household",
  latitude: "Latitude",
  longitude: "Longitude",
  median_house_value: "Median house value",
};

export function formatFeature(feature: string): string {
  return FEATURE_LABELS[feature] ?? feature;
}
