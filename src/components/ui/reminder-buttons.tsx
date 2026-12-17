"use client";

import { MessageCircle, MessageSquareText } from "lucide-react";
import { reminderText, smsLink, whatsappLink } from "@/lib/reminders";
import { logReminderAction } from "@/app/(app)/arrears/actions";

/**
 * WhatsApp + SMS buttons that open the user's own app with a prefilled rent
 * reminder. With a tenantId, each press is also logged on the tenant's
 * arrears follow-up history.
 */
export function ReminderButtons(props: {
  phone: string; tenantName: string; amount: number; unit: string; property: string; dueDate: Date; overdue: boolean; orgName?: string; compact?: boolean;
  tenantId?: string; leaseId?: string | null;
}) {
  const text = reminderText(props);
  const log = (channel: "WhatsApp" | "SMS") => {
    if (props.tenantId) void logReminderAction(props.tenantId, props.leaseId ?? null, channel, props.amount).catch(() => {});
  };
  const cls = props.compact
    ? "inline-flex size-9 items-center justify-center rounded-xl"
    : "inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-2xl text-sm font-medium";
  return (
    <span className={props.compact ? "flex gap-1.5" : "flex gap-3"}>
      <a href={whatsappLink(props.phone, text)} onClick={() => log("WhatsApp")} target="_blank" rel="noopener noreferrer" className={`${cls} bg-success-50 text-success-700 hover:bg-success-600 hover:text-white`} aria-label={`Send WhatsApp reminder to ${props.tenantName}`} title="Remind on WhatsApp">
        <MessageCircle className="size-4" />{!props.compact && "WhatsApp"}
      </a>
      <a href={smsLink(props.phone, text)} onClick={() => log("SMS")} className={`${cls} bg-info-50 text-info-600 hover:bg-info-600 hover:text-white`} aria-label={`Send SMS reminder to ${props.tenantName}`} title="Remind by SMS">
        <MessageSquareText className="size-4" />{!props.compact && "SMS"}
      </a>
    </span>
  );
}
