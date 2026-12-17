import "server-only";

export type MailMessage = { to: string; subject: string; text: string };

/**
 * Outgoing email (invitations, tenant account links, password resets).
 *
 * MAIL_PROVIDER picks the service:
 * - "brevo":  BREVO_API_KEY. Works with a single verified sender address,
 *             so no domain is needed to start.
 * - "resend": RESEND_API_KEY. Needs a verified domain to email other people.
 * MAIL_FROM is the sender, e.g. "Ituze <rent@yourcompany.rw>".
 *
 * With no provider, development prints messages to the server log (where
 * links can be copied) and production reports "not delivered" so the app
 * shows the link to share instead of pretending an email went out.
 * Sending never throws: a failed email must not undo the action behind it.
 */
export async function sendMail(message: MailMessage): Promise<{ delivered: boolean }> {
  const provider = process.env.MAIL_PROVIDER?.trim().toLowerCase();
  if (!provider) {
    if (process.env.NODE_ENV === "production") {
      console.error(`[mail] MAIL_PROVIDER not set; not sent: "${message.subject}"`);
      return { delivered: false };
    }
    console.info(`\n[mail:dev] To: ${message.to}\nSubject: ${message.subject}\n\n${message.text}\n`);
    return { delivered: true };
  }
  const from = parseFrom(process.env.MAIL_FROM);
  if (!from) {
    console.error("[mail] MAIL_FROM is missing or invalid; expected e.g. \"Ituze <rent@yourcompany.rw>\"");
    return { delivered: false };
  }
  try {
    const res = provider === "brevo" ? await sendBrevo(message, from) : provider === "resend" ? await sendResend(message, from) : null;
    if (!res) {
      console.error(`[mail] Unknown MAIL_PROVIDER "${provider}" (use brevo or resend)`);
      return { delivered: false };
    }
    if (!res.ok) {
      console.error(`[mail] ${provider} refused "${message.subject}": ${res.status} ${(await res.text().catch(() => "")).slice(0, 300)}`);
      return { delivered: false };
    }
    return { delivered: true };
  } catch (e) {
    console.error(`[mail] ${provider} unreachable: ${(e as Error).message}`);
    return { delivered: false };
  }
}

/** "Name <a@b.c>" or "a@b.c" → parts; null when unusable. */
export function parseFrom(raw: string | undefined): { name: string | null; email: string } | null {
  const v = raw?.trim();
  if (!v) return null;
  const m = /^(.*)<\s*([^<>\s]+@[^<>\s]+)\s*>$/.exec(v);
  if (m) return { name: m[1].trim().replace(/^"|"$/g, "") || null, email: m[2] };
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(v) ? { name: null, email: v } : null;
}

function sendResend(m: MailMessage, from: { name: string | null; email: string }) {
  return fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY ?? ""}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: from.name ? `${from.name} <${from.email}>` : from.email, to: [m.to], subject: m.subject, text: m.text }),
  });
}

function sendBrevo(m: MailMessage, from: { name: string | null; email: string }) {
  return fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": process.env.BREVO_API_KEY ?? "", "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ sender: { email: from.email, ...(from.name ? { name: from.name } : {}) }, to: [{ email: m.to }], subject: m.subject, textContent: m.text }),
  });
}

export function appUrl(path: string) {
  return `${(process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "")}${path}`;
}
