/**
 * Client-safe twin of the server password policy (src/server/auth/password.ts),
 * used for live "as you type" feedback. The server still decides.
 */
export type PasswordCheck = { key: "length" | "letter" | "number"; label: string; ok: boolean };

export function passwordChecks(pw: string): PasswordCheck[] {
  return [
    { key: "length", label: "8+ characters", ok: pw.length >= 8 && pw.length <= 128 },
    { key: "letter", label: "A letter", ok: /[A-Za-z]/.test(pw) },
    { key: "number", label: "A number", ok: /\d/.test(pw) },
  ];
}

export type Strength = { score: 0 | 1 | 2 | 3 | 4; label: "" | "Too weak" | "Okay" | "Good" | "Strong" };

/**
 * Rough strength: 0 = empty, 1 = fails the policy, 2 = meets it, 3 = longer or
 * mixed, 4 = long and varied. Only a nudge; it never blocks a valid password.
 */
export function passwordStrength(pw: string): Strength {
  if (!pw) return { score: 0, label: "" };
  if (!passwordChecks(pw).every((c) => c.ok)) return { score: 1, label: "Too weak" };
  let extra = 0;
  if (pw.length >= 12) extra++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) extra++;
  if (/[^A-Za-z0-9]/.test(pw)) extra++;
  if (pw.length >= 16) extra++;
  if (/^(.)\1+$/.test(pw) || /^(?:0123|1234|2345|password|qwerty)/i.test(pw)) extra = 0;
  if (extra >= 2) return { score: 4, label: "Strong" };
  if (extra === 1) return { score: 3, label: "Good" };
  return { score: 2, label: "Okay" };
}
