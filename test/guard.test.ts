import { describe, expect, test } from "bun:test";
import { RateLimiter, validateLlmPayload } from "../src/lib/server/guard";

describe("validateLlmPayload", () => {
  test("accepts valid messages and clamps temperature", () => {
    const res = validateLlmPayload({
      temperature: 2.5,
      stream: true,
      messages: [{ role: "user", content: "Hola planta" }],
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.temperature).toBe(1);
      expect(res.stream).toBe(true);
      expect(res.messages).toHaveLength(1);
    }
  });

  test("rejects empty messages, bad roles, and oversized payloads", () => {
    expect(validateLlmPayload({ messages: [] }).ok).toBe(false);
    expect(
      validateLlmPayload({ messages: [{ role: "tool", content: "x" }] }).ok,
    ).toBe(false);
    expect(
      validateLlmPayload({
        messages: [{ role: "user", content: "a".repeat(33_000) }],
      }).ok,
    ).toBe(false);
  });

  test("accepts multimodal text + base64 image and rejects invalid image urls", () => {
    const validImg = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/";
    const ok = validateLlmPayload({
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: "¿Qué planta es?" },
            { type: "image_url", image_url: { url: validImg, detail: "auto" } },
          ],
        },
      ],
    });
    expect(ok.ok).toBe(true);

    const bad = validateLlmPayload({
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: "¿Qué planta es?" },
            { type: "image_url", image_url: { url: "https://example.com/x.jpg" } },
          ],
        },
      ],
    });
    expect(bad.ok).toBe(false);
  });
});

describe("RateLimiter", () => {
  test("blocks after limit within window and recovers after window", () => {
    const limiter = new RateLimiter(2, 10_000);
    expect(limiter.check("ip1", 1000).allowed).toBe(true);
    expect(limiter.check("ip1", 2000).allowed).toBe(true);

    const blocked = limiter.check("ip1", 3000);
    expect(blocked.allowed).toBe(false);

    expect(limiter.check("ip1", 12_000).allowed).toBe(true);
  });
});
