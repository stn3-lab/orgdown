/**
 * A day inside the windows the interface talks about (`ADR-0254`).
 *
 * Probes write fixtures onto a real workspace, and a fixture dated with a
 * literal — `2026-09-16` was the one that rotted — is a fixture that drifts out
 * of "the last 7 days" and out of "this month" as the machine's clock moves on.
 * The failure then looks like a product defect ("最近 7 天还没有计时记录") and is
 * not one, which is the expensive kind of red.
 *
 * A probe that needs "a day the reader would call recent" asks for it here
 * instead, so the number it writes is derived from the machine's own today.
 *
 * @param offsetDays - Days before today; `0` is today itself.
 * @returns Local day, `YYYY-MM-DD`.
 */
export const recentDay = (offsetDays = 1) => {
  const at = new Date();
  at.setDate(at.getDate() - offsetDays);
  const pad = (value) => String(value).padStart(2, '0');
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
};
