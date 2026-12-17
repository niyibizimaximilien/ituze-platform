import { describe, expect, it, vi } from "vitest";
import { passwordChecks, passwordStrength } from "@/lib/password-rules";
import { passwordProblem } from "@/server/auth/password";
import { MAX_TOASTS, createToastStore } from "@/lib/toast";
import { FLASH_PARAMS, withoutFlashParams } from "@/lib/flash-params";
import { hasDirtyForm, isLeavingClick } from "@/lib/unsaved";

describe("password live checks", () => {
  it("agree with the server policy for every sample", () => {
    for (const pw of ["", "short1", "abcdefgh", "12345678", "abcdefg1", "Kigali2026!", "x".repeat(129) + "1"]) {
      const clientOk = passwordChecks(pw).every((c) => c.ok);
      expect(clientOk, pw).toBe(passwordProblem(pw) === null);
    }
  });

  it("tick each rule as it is met", () => {
    expect(passwordChecks("abc").map((c) => c.ok)).toEqual([false, true, false]);
    expect(passwordChecks("abcdefg1").map((c) => c.ok)).toEqual([true, true, true]);
  });

  it("grade strength without ever calling a valid password too weak", () => {
    expect(passwordStrength("").score).toBe(0);
    expect(passwordStrength("abc").label).toBe("Too weak");
    expect(passwordStrength("abcdefg1").score).toBe(2);
    expect(passwordStrength("abcdefgh1234").score).toBe(3);
    expect(passwordStrength("Kigali-Heights-2026").label).toBe("Strong");
    expect(passwordStrength("12345678a").score).toBe(2); // predictable start earns no bonus
  });
});

describe("toast store", () => {
  it("keeps at most three and drops the oldest", () => {
    const t = createToastStore();
    for (let i = 0; i < 5; i++) t.success(`Saved ${i}`);
    expect(t.get()).toHaveLength(MAX_TOASTS);
    expect(t.get().map((x) => x.title)).toEqual(["Saved 2", "Saved 3", "Saved 4"]);
  });

  it("refreshes a repeated message instead of stacking it", () => {
    const t = createToastStore();
    t.success("Copied to clipboard");
    t.info("Other");
    t.success("Copied to clipboard");
    expect(t.get().map((x) => x.title)).toEqual(["Other", "Copied to clipboard"]);
  });

  it("gives errors longer on screen and notifies subscribers", () => {
    const t = createToastStore();
    const seen = vi.fn();
    const off = t.subscribe(seen);
    const id = t.error("Couldn't copy");
    expect(t.get()[0].duration).toBeGreaterThanOrEqual(6000);
    t.dismiss(id);
    expect(t.get()).toEqual([]);
    expect(seen).toHaveBeenCalledTimes(2);
    off();
    t.info("x");
    expect(seen).toHaveBeenCalledTimes(2);
  });
});

describe("flash params", () => {
  it("strip one-shot flags and keep real filters", () => {
    expect(withoutFlashParams("https://a.rw/payments/p1?recorded=1")).toBe("/payments/p1");
    expect(withoutFlashParams("/units?property=abc&added=3")).toBe("/units?property=abc");
    expect(withoutFlashParams("/payments?status=PENDING&q=kim")).toBeNull();
    expect(withoutFlashParams("/admin/users/u1?done=suspended#log")).toBe("/admin/users/u1#log");
  });

  it("cover every flag the server actions redirect with", async () => {
    const { readFileSync, readdirSync, statSync } = await import("node:fs");
    const { join } = await import("node:path");
    const files: string[] = [];
    const walk = (d: string) => readdirSync(d).forEach((f) => { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (f === "actions.ts") files.push(p); });
    walk("src/app");
    const flags = new Set<string>();
    for (const f of files) {
      for (const m of readFileSync(f, "utf8").matchAll(/redirect\([`"]([^`"]*)[`"]/g)) {
        for (const k of m[1].matchAll(/[?&]([a-z]+)=/g)) flags.add(k[1]);
      }
    }
    expect(flags.size).toBeGreaterThan(10);
    const filters = ["property"]; // real filters that must survive
    for (const f of filters) flags.delete(f);
    for (const flag of flags) expect(FLASH_PARAMS as readonly string[], flag).toContain(flag);
  });
});

describe("unsaved-changes rule", () => {
  const click = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, defaultPrevented: false };
  const a = (href: string, extra: Partial<{ target: string; download: boolean }> = {}) => ({ href, target: extra.target ?? "", hasAttribute: (n: string) => n === "download" && !!extra.download });
  const here = { href: "https://app.ituze.rw/properties/new", origin: "https://app.ituze.rw" };

  it("asks only when a click really leaves the page", () => {
    expect(isLeavingClick(click, a("/properties"), here)).toBe(true);
    expect(isLeavingClick(click, a("https://wa.me/250788"), here)).toBe(true);
    expect(isLeavingClick(click, a("/properties/new"), here)).toBe(false);
    expect(isLeavingClick(click, a("/properties/new#photos"), here)).toBe(false);
    expect(isLeavingClick({ ...click, ctrlKey: true }, a("/properties"), here)).toBe(false);
    expect(isLeavingClick(click, a("/properties", { target: "_blank" }), here)).toBe(false);
    expect(isLeavingClick(click, a("/files/x.pdf", { download: true }), here)).toBe(false);
    expect(isLeavingClick(click, null, here)).toBe(false);
  });

  it("looks only at guarded forms that were touched", () => {
    const query = vi.fn().mockReturnValueOnce(null).mockReturnValueOnce({});
    expect(hasDirtyForm({ querySelector: query })).toBe(false);
    expect(hasDirtyForm({ querySelector: query })).toBe(true);
    expect(query).toHaveBeenCalledWith("form[data-unsaved-guard][data-dirty]");
  });
});
