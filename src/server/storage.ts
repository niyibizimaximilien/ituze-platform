import "server-only";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { DomainError } from "./auth/context";

/**
 * File storage for photos and documents.
 *
 * - `supabase` (when SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set):
 *   a private Supabase Storage bucket.
 * - `local` otherwise: files under STORAGE_DIR (default ./storage).
 *
 * Files are never public. They are served by /files/<key>, which checks the
 * signed-in user belongs to the organization in the key's first segment.
 */

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const BUCKET = process.env.STORAGE_BUCKET || "ituze-files";

type Driver = {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<{ body: Buffer; contentType: string } | null>;
  remove(key: string): Promise<void>;
};

const localDriver = (): Driver => {
  const root = path.resolve(/*turbopackIgnore: true*/ process.cwd(), process.env.STORAGE_DIR || "storage");
  const file = (key: string) => {
    const p = path.resolve(root, key);
    if (!p.startsWith(root + path.sep)) throw new Error("Bad storage key");
    return p;
  };
  return {
    async put(key, body, contentType) {
      await mkdir(/*turbopackIgnore: true*/ path.dirname(file(key)), { recursive: true });
      await writeFile(/*turbopackIgnore: true*/ file(key), body);
      await writeFile(/*turbopackIgnore: true*/ file(key) + ".type", contentType);
    },
    async get(key) {
      try {
        const [body, type] = await Promise.all([readFile(/*turbopackIgnore: true*/ file(key)), readFile(/*turbopackIgnore: true*/ file(key) + ".type", "utf8").catch(() => "application/octet-stream")]);
        return { body, contentType: type };
      } catch {
        return null;
      }
    },
    async remove(key) {
      await Promise.all([unlink(/*turbopackIgnore: true*/ file(key)).catch(() => {}), unlink(/*turbopackIgnore: true*/ file(key) + ".type").catch(() => {})]);
    },
  };
};

const supabaseDriver = (url: string, serviceKey: string): Driver => {
  const base = `${url.replace(/\/$/, "")}/storage/v1/object/${BUCKET}`;
  const auth = { Authorization: `Bearer ${serviceKey}`, apikey: serviceKey };
  return {
    async put(key, body, contentType) {
      const res = await fetch(`${base}/${key}`, { method: "POST", headers: { ...auth, "Content-Type": contentType, "x-upsert": "true" }, body: new Uint8Array(body) });
      if (!res.ok) throw new Error(`Storage upload failed (${res.status})`);
    },
    async get(key) {
      const res = await fetch(`${base}/${key}`, { headers: auth });
      if (!res.ok) return null;
      return { body: Buffer.from(await res.arrayBuffer()), contentType: res.headers.get("content-type") ?? "application/octet-stream" };
    },
    async remove(key) {
      await fetch(`${base}/${key}`, { method: "DELETE", headers: auth });
    },
  };
};

/** Hosts like Vercel have no lasting disk: files saved there would vanish, so refuse instead. */
const unconfiguredDriver = (): Driver => ({
  async put() {
    throw new DomainError("Photo uploads aren't set up on this server yet. Ask your administrator to connect file storage.", "photo");
  },
  async get() {
    return null;
  },
  async remove() {},
});

let driver: Driver | null = null;
function store(): Driver {
  if (!driver) {
    const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, VERCEL } = process.env;
    driver = SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY
      ? supabaseDriver(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
      : VERCEL
        ? unconfiguredDriver()
        : localDriver();
  }
  return driver;
}

/** Which storage is in use, for the settings page. */
export function storageMode(): "supabase" | "local" | "none" {
  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, VERCEL } = process.env;
  return SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY ? "supabase" : VERCEL ? "none" : "local";
}

/** Detect the real image type from its first bytes (never trust the browser's claim). */
export function sniffImage(buf: Buffer): { ext: string; type: string } | null {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: "jpg", type: "image/jpeg" };
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ext: "png", type: "image/png" };
  if (buf.length > 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return { ext: "webp", type: "image/webp" };
  return null;
}

/** A File from a form, or null when the user picked nothing. */
export function pickedFile(value: FormDataEntryValue | null): File | null {
  return value instanceof File && value.size > 0 ? value : null;
}

/** Validate and store an uploaded image; returns its served URL (/files/...). */
export async function saveImage(organizationId: string, folder: string, file: File, field = "photo"): Promise<string> {
  if (file.size > MAX_IMAGE_BYTES) throw new DomainError("Photos must be 5 MB or smaller.", field);
  const buf = Buffer.from(await file.arrayBuffer());
  const kind = sniffImage(buf);
  if (!kind) throw new DomainError("Upload a JPG, PNG or WebP photo.", field);
  const key = `${organizationId}/${folder}/${Date.now().toString(36)}-${randomBytes(8).toString("hex")}.${kind.ext}`;
  await store().put(key, buf, kind.type);
  return `/files/${key}`;
}

export async function readStoredFile(key: string) {
  return store().get(key);
}

/** Remove a file previously returned by saveImage (ignores URLs we don't own). */
export async function deleteStoredFile(url: string | null | undefined) {
  if (!url?.startsWith("/files/")) return;
  await store().remove(url.slice("/files/".length)).catch(() => {});
}

/** Save every picked image in a multi-file field. Returns what was stored, for Document rows. */
export async function saveImages(organizationId: string, folder: string, values: FormDataEntryValue[], max: number, field = "photos") {
  const files = values.map(pickedFile).filter((f): f is File => !!f);
  if (files.length > max) throw new DomainError(`Upload up to ${max} photos.`, field);
  const saved: { url: string; name: string; type: string; size: number }[] = [];
  try {
    for (const f of files) {
      const url = await saveImage(organizationId, folder, f, field);
      saved.push({ url, name: f.name, type: url.endsWith(".png") ? "image/png" : url.endsWith(".webp") ? "image/webp" : "image/jpeg", size: f.size });
    }
  } catch (e) {
    await Promise.all(saved.map((s) => deleteStoredFile(s.url)));
    throw e;
  }
  return saved;
}
