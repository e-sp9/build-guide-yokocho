/** YYYY-MM-DD 形式の日付文字列を扱うユーティリティ（タイムゾーン非依存）。 */

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidIsoDate(value: string): boolean {
  const m = ISO_DATE.exec(value);
  if (!m) return false;
  const [, y, mo, d] = m;
  const date = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d)));
  return (
    date.getUTCFullYear() === Number(y) &&
    date.getUTCMonth() === Number(mo) - 1 &&
    date.getUTCDate() === Number(d)
  );
}

/** 日本時間での今日の日付（YYYY-MM-DD）。 */
export function todayInJst(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** 2つの日付文字列の差（日数, a - b）。 */
export function diffInDays(a: string, b: string): number {
  const toUtc = (s: string) => {
    const [y, m, d] = s.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toUtc(a) - toUtc(b)) / 86_400_000);
}

/** 表示用の日付。横丁のトーンに合わせてドット区切り（2026.09.10）。 */
export function formatDate(value: string): string {
  return value.replaceAll("-", ".");
}

export function maxDate(values: Array<string | undefined>): string | undefined {
  let max: string | undefined;
  for (const v of values) {
    if (v && (!max || v > max)) max = v;
  }
  return max;
}
