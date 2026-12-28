export const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** "09:00:00" as "09:00". */
export const hhmm = (time: string) => time.slice(0, 5);

/** 0 for Monday, as the API counts. */
export const weekday = (date = new Date()) => (date.getDay() + 6) % 7;

export const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

/** The server sends UTC without saying so. */
const time = (iso: string) => new Date(iso.endsWith("Z") ? iso : `${iso}Z`).getTime();

export const secondsSince = (iso: string) => Math.max(0, Math.round((Date.now() - time(iso)) / 1000));

export function timeAgo(iso: string): string {
  const minutes = Math.round((time(iso) - Date.now()) / 60000);
  const say = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  if (minutes > -1) return "Just now";
  if (minutes > -60) return say.format(minutes, "minute");
  if (minutes > -1440) return say.format(Math.round(minutes / 60), "hour");
  return say.format(Math.round(minutes / 1440), "day");
}
