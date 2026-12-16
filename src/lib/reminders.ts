import { formatDate, formatRWF } from "./format";
import { whatsappNumber } from "./phone";

/**
 * One-click rent reminders that open the manager's own WhatsApp or SMS app
 * with the message filled in. Nothing is sent until they press send there,
 * and no SMS provider account is needed.
 */
export function reminderText(r: { tenantName: string; amount: number; unit: string; property: string; dueDate: Date; overdue: boolean; orgName?: string }) {
  const first = r.tenantName.split(/\s+/)[0];
  const when = r.overdue ? `was due on ${formatDate(r.dueDate)}` : `is due on ${formatDate(r.dueDate)}`;
  return `Muraho ${first}, this is a reminder that rent of ${formatRWF(r.amount)} for ${r.property}, unit ${r.unit} ${when}. Thank you.${r.orgName ? ` - ${r.orgName}` : ""}`;
}

export function whatsappLink(phone: string, text: string) {
  return `https://wa.me/${whatsappNumber(phone)}?text=${encodeURIComponent(text)}`;
}

export function smsLink(phone: string, text: string) {
  return `sms:${phone.replace(/\s/g, "")}?body=${encodeURIComponent(text)}`;
}
