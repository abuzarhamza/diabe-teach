import { describe, expect, it } from "vitest";
import { HmacAesSignUpCodeCipher } from "../../src/adapters/outbound/hmac-aes-sign-up-code-cipher.js";

const SECRET = "test-sign-up-code-secret-at-least-32-characters";

describe("hmacAesSignUpCodeCipher", () => {
  it("stores nothing that shows the code, and matches only the same code", () => {
    const cipher = new HmacAesSignUpCodeCipher(SECRET);

    const scrambled = cipher.scramble("K7PM4RX9");

    expect(scrambled.hash).not.toContain("K7PM4RX9");
    expect(scrambled.ciphertext).not.toContain("K7PM4RX9");
    expect(cipher.matches("K7PM4RX9", scrambled.hash)).toBe(true);
    expect(cipher.matches("K7PM4RX8", scrambled.hash)).toBe(false);
    expect(cipher.matches("K7PM4RX9", "not-a-hash")).toBe(false);
  });

  it("gives the same code back from its ciphertext, under the same secret only", () => {
    const scrambled = new HmacAesSignUpCodeCipher(SECRET).scramble("AAAAK7PM");

    expect(new HmacAesSignUpCodeCipher(SECRET).reveal(scrambled.ciphertext)).toBe("AAAAK7PM");
    expect(() => new HmacAesSignUpCodeCipher(`${SECRET}-other`).reveal(scrambled.ciphertext)).toThrow();
  });

  it("a hash made with another secret does not match", () => {
    const scrambled = new HmacAesSignUpCodeCipher(SECRET).scramble("K7PM4RX9");

    expect(new HmacAesSignUpCodeCipher(`${SECRET}-other`).matches("K7PM4RX9", scrambled.hash)).toBe(false);
  });

  it("encrypts the same code differently each time", () => {
    const cipher = new HmacAesSignUpCodeCipher(SECRET);

    expect(cipher.scramble("K7PM4RX9").ciphertext).not.toBe(cipher.scramble("K7PM4RX9").ciphertext);
  });
});
