import { NextResponse, type NextRequest } from "next/server";
import { getActor } from "@/server/auth/current";
import { openNotification } from "@/server/services/notifications";

/** Open an alert: mark it read, then go where it points. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getActor();
  if (!actor) return NextResponse.redirect(new URL("/login", req.url));
  const { id } = await params;
  const to = (await openNotification(actor, id)) ?? "/notifications";
  return NextResponse.redirect(new URL(to, req.url), 303);
}
