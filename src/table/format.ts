// Every data cell goes through here. null = not measured = "–", never 0.
export const NIL = "–";
export const num1 = (v: number | null) => (v === null ? NIL : v.toFixed(1));
export const money = (v: number | null) => (v === null ? NIL : `$${v.toFixed(2)}`);
export const price = (v: number | null) =>
  v === null
    ? NIL
    : v > 0 && v < 0.01
      ? `$${Number(v.toFixed(4))}`
      : Number.isInteger(v)
        ? `$${v}`
        : `$${v.toFixed(2)}`;
export const text = (v: string | null) => v ?? NIL;
const dateFmt = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
export const date = (v: string | null) => (v ? dateFmt.format(new Date(`${v}T00:00:00Z`)) : NIL);
const refreshedFmt = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
export const dateTime = (v: string | null) => {
  if (!v) return NIL;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? NIL : refreshedFmt.format(d);
};
