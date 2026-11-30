import { describe, expect, it } from "vitest";
import { detectSource, getVisitId, isLikelyBot, uniqueServiceIds } from "./bookingPageTracking";

const HOST = "phenomebeauty.nextslot.co.za";

describe("detectSource", () => {
  it("prefers the src link parameter", () => {
    expect(detectSource("?src=instagram", "https://www.google.com/", HOST)).toBe("instagram");
  });

  it("falls back to utm_source", () => {
    expect(detectSource("?utm_source=Facebook&utm_medium=cpc", "", HOST)).toBe("facebook");
  });

  it("maps common shorthand", () => {
    expect(detectSource("?src=IG", "", HOST)).toBe("instagram");
    expect(detectSource("?src=wa", "", HOST)).toBe("whatsapp");
    expect(detectSource("?src=twitter", "", HOST)).toBe("x");
    expect(detectSource("?src=qrcode", "", HOST)).toBe("qr");
  });

  it("stores unknown link values as other", () => {
    expect(detectSource("?src=flyer-batch-7", "", HOST)).toBe("other");
  });

  it("reads the referrer when there is no parameter", () => {
    expect(detectSource("", "https://l.instagram.com/?u=x", HOST)).toBe("instagram");
    expect(detectSource("", "https://lm.facebook.com/l.php", HOST)).toBe("facebook");
    expect(detectSource("", "https://www.google.co.za/", HOST)).toBe("google");
    expect(detectSource("", "https://www.tiktok.com/@x", HOST)).toBe("tiktok");
    expect(detectSource("", "https://web.whatsapp.com/", HOST)).toBe("whatsapp");
    expect(detectSource("", "https://t.co/abc", HOST)).toBe("x");
  });

  it("treats webmail as email, not google", () => {
    expect(detectSource("", "https://mail.google.com/", HOST)).toBe("email");
    expect(detectSource("", "https://outlook.live.com/mail/", HOST)).toBe("email");
  });

  it("treats other websites as website", () => {
    expect(detectSource("", "https://some-blog.co.za/post", HOST)).toBe("website");
  });

  it("treats no referrer, own pages and NextSlot pages as direct", () => {
    expect(detectSource("", "", HOST)).toBe("direct");
    expect(detectSource("", `https://${HOST}/payment`, HOST)).toBe("direct");
    expect(detectSource("", "https://nextslot.co.za/", HOST)).toBe("direct");
    expect(detectSource("", "not a url", HOST)).toBe("direct");
  });

  it("ignores an empty src and uses the referrer", () => {
    expect(detectSource("?src=", "https://www.instagram.com/", HOST)).toBe("instagram");
  });
});

describe("getVisitId", () => {
  const memoryStorage = () => {
    const data = new Map<string, string>();
    return {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => { data.set(k, v); },
    };
  };

  it("keeps one id per business for the life of the tab", () => {
    const storage = memoryStorage();
    const first = getVisitId("phenomebeauty", storage);
    expect(first).toMatch(/^[0-9a-f-]{36}$/);
    expect(getVisitId("phenomebeauty", storage)).toBe(first);
    expect(getVisitId("sister-studios", storage)).not.toBe(first);
  });

  it("still returns a stable id when storage is unavailable", () => {
    const broken = {
      getItem: () => { throw new Error("blocked"); },
      setItem: () => { throw new Error("blocked"); },
    };
    const id = getVisitId("blocked-tenant", broken);
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(getVisitId("blocked-tenant", broken)).toBe(id);
  });
});

describe("isLikelyBot", () => {
  it("flags crawlers and headless browsers", () => {
    expect(isLikelyBot("Mozilla/5.0 (compatible; Googlebot/2.1)", false)).toBe(true);
    expect(isLikelyBot("Mozilla/5.0 HeadlessChrome/120", false)).toBe(true);
    expect(isLikelyBot("Mozilla/5.0 (iPhone)", true)).toBe(true);
  });

  it("lets normal browsers through", () => {
    expect(isLikelyBot("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Instagram 300.0", false)).toBe(false);
  });
});

describe("uniqueServiceIds", () => {
  it("keeps unique UUIDs only", () => {
    const a = "6f1c2c3e-1b2a-4c5d-8e9f-0a1b2c3d4e5f";
    const b = "7a1c2c3e-1b2a-4c5d-8e9f-0a1b2c3d4e5f";
    expect(uniqueServiceIds([a, a, b, "not-a-uuid"])).toEqual([a, b]);
  });
});
