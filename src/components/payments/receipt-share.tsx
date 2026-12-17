"use client";

import { useState, useTransition } from "react";
import { ArrowRight, MessageCircle, MessageSquareText, Printer } from "lucide-react";
import { smsLink, whatsappLink } from "@/lib/reminders";
import { shareReceiptAction } from "@/app/(app)/payments/actions";

/**
 * "Send Receipt" (mockup 14): opens WhatsApp or SMS with the receipt text
 * filled in, or the printable receipt. Each send is noted on the receipt.
 */
export function ReceiptShare({ paymentId, phone, text, sentNote }: { paymentId: string; phone: string; text: string; sentNote?: string | null }) {
  const [open, setOpen] = useState(false);
  const [, start] = useTransition();
  const note = (channel: string) => start(() => shareReceiptAction(paymentId, channel));
  const opt = "flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl text-[15px] font-medium";
  return (
    <div>
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="inline-flex h-14 w-full items-center justify-center gap-2.5 rounded-full bg-coral-500 px-6 text-lg font-medium text-white shadow-[0_10px_20px_-10px_rgb(253_87_95/0.8)] hover:bg-coral-600">
          Send Receipt <ArrowRight className="size-5" />
        </button>
      ) : (
        <div className="flex gap-2">
          <a href={whatsappLink(phone, text)} target="_blank" rel="noopener noreferrer" onClick={() => note(`WhatsApp ${phone}`)} className={`${opt} bg-success-50 text-success-700 hover:bg-success-600 hover:text-white`}><MessageCircle className="size-5" />WhatsApp</a>
          <a href={smsLink(phone, text)} onClick={() => note(`SMS ${phone}`)} className={`${opt} bg-info-50 text-info-600 hover:bg-info-600 hover:text-white`}><MessageSquareText className="size-5" />SMS</a>
          <a href={`/receipts/${paymentId}`} target="_blank" onClick={() => note("Printed")} className={`${opt} bg-lavender-200 text-navy-900 hover:bg-navy-900 hover:text-white`}><Printer className="size-5" />Print</a>
        </div>
      )}
      {sentNote && <p className="mt-2 text-center text-sm text-muted">{sentNote}</p>}
    </div>
  );
}

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="inline-flex h-11 items-center gap-2 rounded-2xl bg-navy-900 px-5 text-white hover:bg-navy-800 print:hidden">
      <Printer className="size-4" /> Print / Save as PDF
    </button>
  );
}
