import { afterEach, describe, expect, it, vi } from "vitest";
import { parseFrom, sendMail } from "@/server/mail";

const env = { ...process.env };
afterEach(() => {
  process.env = { ...env };
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("parseFrom", () => {
  it("reads name and address", () => {
    expect(parseFrom("Ituze <rent@green.rw>")).toEqual({ name: "Ituze", email: "rent@green.rw" });
    expect(parseFrom('"Green Homes" <a@b.rw>')).toEqual({ name: "Green Homes", email: "a@b.rw" });
    expect(parseFrom("a@b.rw")).toEqual({ name: null, email: "a@b.rw" });
    expect(parseFrom("not an email")).toBeNull();
    expect(parseFrom(undefined)).toBeNull();
  });
});

describe("sendMail", () => {
  const msg = { to: "t@mail.rw", subject: "Hi", text: "Body" };

  it("sends through Brevo with the sender and api key", async () => {
    Object.assign(process.env, { MAIL_PROVIDER: "brevo", BREVO_API_KEY: "k1", MAIL_FROM: "Ituze <rent@green.rw>" });
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await sendMail(msg)).toEqual({ delivered: true });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.brevo.com/v3/smtp/email");
    expect(init.headers["api-key"]).toBe("k1");
    expect(JSON.parse(init.body)).toEqual({ sender: { email: "rent@green.rw", name: "Ituze" }, to: [{ email: "t@mail.rw" }], subject: "Hi", textContent: "Body" });
  });

  it("sends through Resend", async () => {
    Object.assign(process.env, { MAIL_PROVIDER: "resend", RESEND_API_KEY: "k2", MAIL_FROM: "rent@green.rw" });
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await sendMail(msg)).toEqual({ delivered: true });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.headers.Authorization).toBe("Bearer k2");
    expect(JSON.parse(init.body)).toMatchObject({ from: "rent@green.rw", to: ["t@mail.rw"] });
  });

  it("reports failure instead of throwing", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    Object.assign(process.env, { MAIL_PROVIDER: "brevo", BREVO_API_KEY: "bad", MAIL_FROM: "a@b.rw" });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("unauthorized", { status: 401 })));
    expect(await sendMail(msg)).toEqual({ delivered: false });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    expect(await sendMail(msg)).toEqual({ delivered: false });
    process.env.MAIL_FROM = "";
    expect(await sendMail(msg)).toEqual({ delivered: false });
    Object.assign(process.env, { MAIL_PROVIDER: "carrier-pigeon", MAIL_FROM: "a@b.rw" });
    expect(await sendMail(msg)).toEqual({ delivered: false });
  });
});
