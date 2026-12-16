import "server-only";

export type MailMessage = { to: string; subject: string; text: string };

/**
 * Outgoing email. No provider is configured yet, so in development messages
 * are printed to the server log (where reset and invite links can be copied).
 * In production, set MAIL_PROVIDER and its credentials; until then sending
 * fails loudly instead of pretending an email went out.
 */
export async function sendMail(message: MailMessage): Promise<{ delivered: boolean }> {
  const provider = process.env.MAIL_PROVIDER;
  if (!provider) {
    if (process.env.NODE_ENV === "production") {
      console.error(`[mail] MAIL_PROVIDER not set; not sent: "${message.subject}" to ${message.to}`);
      return { delivered: false };
    }
    console.info(`\n[mail:dev] To: ${message.to}\nSubject: ${message.subject}\n\n${message.text}\n`);
    return { delivered: true };
  }
  throw new Error(`Mail provider "${provider}" is not implemented yet`);
}

export function appUrl(path: string) {
  return `${process.env.APP_URL ?? "http://localhost:3000"}${path}`;
}
