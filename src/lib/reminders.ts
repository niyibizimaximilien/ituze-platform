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

/** Receipt message sent to the tenant after a payment. */
export function receiptText(r: { tenantName: string; amount: number; unit: string; property: string; paidAt: Date; receiptNo: string; balance: number; orgName?: string }) {
  const first = r.tenantName.split(/\s+/)[0];
  const bal = r.balance > 0 ? ` Balance still due: ${formatRWF(r.balance)}.` : " Your rent is fully paid up to date.";
  return `Muraho ${first}, we received ${formatRWF(r.amount)} for ${r.property}, unit ${r.unit} on ${formatDate(r.paidAt)}. Receipt ${r.receiptNo}.${bal} Murakoze!${r.orgName ? ` - ${r.orgName}` : ""}`;
}
