const vnd = new Intl.NumberFormat("vi-VN");
export const formatMoney = (n: number | null | undefined) => (n === null || n === undefined ? "—" : `${vnd.format(n)} ₫`);

/** yyyy-mm-dd -> dd/mm/yyyy */
export const formatDate = (iso: string | null | undefined) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "—");

export const formatDateTime = (iso: string) =>
  new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));

/** Vietnam is UTC+7 all year. */
export const todayIso = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);

export const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** The day before the same day next month: a month-long period starting on `start`. */
export const monthEnd = (start: string) => {
  const [y, m, d] = start.split("-").map(Number);
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return addDays(new Date(Date.UTC(y, m, Math.min(d, last))).toISOString().slice(0, 10), -1);
};

/** A property's rent range; `negotiable` when no price is published for that reason. */
export const rentRange = (from: number | null, to: number | null, negotiable: boolean, negotiableText: string) =>
  from === null ? (negotiable ? negotiableText : "—") : to && to !== from ? `${formatMoney(from)} – ${formatMoney(to)}` : formatMoney(from);

export const formatDistance = (meters: number) => (meters < 1000 ? `${meters} m` : `${(meters / 1000).toFixed(1)} km`);
