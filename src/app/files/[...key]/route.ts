import { getActor, isTenantActor, requireTenantOrNull } from "@/server/auth/current";
import { tenantMayReadFile } from "@/server/services/portal";
import { readStoredFile } from "@/server/storage";

/** Serves stored photos and documents to signed-in staff of the owning organization, and to tenants for their own records. */
export async function GET(_req: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const { key } = await params;
  const actor = await getActor();
  if (!actor) return new Response("Not found", { status: 404 });
  if (key[0] !== actor.organizationId || key.some((k) => k === ".." || k === "")) return new Response("Not found", { status: 404 });
  if (isTenantActor(actor)) {
    // Tenants only get files attached to their own records.
    const tenant = await requireTenantOrNull();
    if (!tenant || !(await tenantMayReadFile(tenant, key.join("/")))) return new Response("Not found", { status: 404 });
  }
  const file = await readStoredFile(key.join("/"));
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(file.body), {
    headers: {
      "Content-Type": file.contentType,
      "Cache-Control": "private, max-age=31536000, immutable",
      "Content-Disposition": "inline",
    },
  });
}
