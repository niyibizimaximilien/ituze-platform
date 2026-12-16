/**
 * Rwandan numbers are stored in international form so duplicates are caught
 * however they were typed: "0788 123 456", "788123456" and "+250788123456"
 * all become "+250788123456". Other international numbers keep their digits.
 */
export function normalisePhone(raw: string): string | null {
  const digits = raw.replace(/[\s\-().]/g, "");
  if (/^\+\d{9,15}$/.test(digits)) return digits;
  if (/^2507\d{8}$/.test(digits)) return `+${digits}`;
  if (/^07\d{8}$/.test(digits)) return `+250${digits.slice(1)}`;
  if (/^7\d{8}$/.test(digits)) return `+250${digits}`;
  return null;
}

/** "+250 788 123 456" for display. */
export function formatPhone(p: string | null | undefined): string {
  if (!p) return "—";
  const m = /^\+250(\d{3})(\d{3})(\d{3})$/.exec(p.replace(/\s/g, ""));
  return m ? `+250 ${m[1]} ${m[2]} ${m[3]}` : p;
}

/** Digits only, for wa.me links. */
export function whatsappNumber(p: string): string {
  return p.replace(/\D/g, "");
}
