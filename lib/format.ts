const day = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" });

export function formatRange(start: string, end: string) {
  const days = Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000) + 1;
  const label = start === end ? day.format(Date.parse(start)) : `${day.format(Date.parse(start))} – ${day.format(Date.parse(end))}`;
  return { label, days };
}

export const formatDay = (iso: string) => day.format(Date.parse(iso));
