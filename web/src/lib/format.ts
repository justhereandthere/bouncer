export const short = (s: string, head = 8, tail = 6) => (s.length > head + tail + 1 ? `${s.slice(0, head)}…${s.slice(-tail)}` : s);

/** Discord role colour (0 = no colour) as CSS. */
export const roleColor = (c: number) => (c ? `#${c.toString(16).padStart(6, "0")}` : "#99aab5");

export const qor = (wei: bigint) => {
  const whole = wei / 10n ** 18n;
  const frac = (wei % 10n ** 18n) / 10n ** 14n;
  return `${whole.toLocaleString("en-US")}${frac ? "." + frac.toString().padStart(4, "0").replace(/0+$/, "") : ""}`;
};

export const ago = (unix: number) => {
  const s = Math.max(0, Math.floor(Date.now() / 1000 - unix));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
};

export const date = (unix: number) =>
  new Date(unix * 1000).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** "Not enough QOR" -> "not enough QOR": lower only the first letter, keep acronyms. */
export const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
