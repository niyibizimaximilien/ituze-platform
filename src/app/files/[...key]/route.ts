import { getActor } from "@/server/auth/current";
import { readStoredFile } from "@/server/storage";

/** Serves stored photos and documents to signed-in members of the owning organization only. */
export async function GET(_req: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const { key } = await params;
  const actor = await getActor();
  if (!actor) return new Response("Not found", { status: 404 });
  if (key[0] !== actor.organizationId || key.some((k) => k === ".." || k === "")) return new Response("Not found", { status: 404 });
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
