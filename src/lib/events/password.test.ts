import { describe, expect, it } from "vitest";
import { hashEventPassword, verifyEventPassword } from "./password";

describe("isolated events password hashing", () => {
  it("verifies the original password but not a different password", async () => {
    const encoded = await hashEventPassword("correct-horse-battery-staple");
    expect(await verifyEventPassword("correct-horse-battery-staple", encoded)).toBe(true);
    expect(await verifyEventPassword("wrong-password-value", encoded)).toBe(false);
  });

  it("uses a different salt for each password hash", async () => {
    const first = await hashEventPassword("correct-horse-battery-staple");
    const second = await hashEventPassword("correct-horse-battery-staple");
    expect(first).not.toBe(second);
  });

  it("rejects weak passwords and oversized inputs", async () => {
    await expect(hashEventPassword("short")).rejects.toThrow();
    await expect(hashEventPassword("x".repeat(1025))).rejects.toThrow();
  });

  it("rejects malformed or unsupported encoded hashes", async () => {
    expect(await verifyEventPassword("anything", "plain-text")).toBe(false);
    expect(await verifyEventPassword("anything", "scrypt$1$1$1$bad$bad")).toBe(false);
  });
});
