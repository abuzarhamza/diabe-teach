import { describe, expect, it } from "vitest";
import { HmacAesSignUpCodeCipher } from "../../src/adapters/outbound/hmac-aes-sign-up-code-cipher.js";

const SECRET = "test-sign-up-code-secret-at-least-32-characters";

describe("hmacAesSignUpCodeCipher", () => {
  it("stores nothing that shows the code, and matches only the same code", () => {
    const cipher = new HmacAesSignUpCodeCipher(SECRET);

    const scrambled = cipher.scramble("48210937");

    expect(scrambled.hash).not.toContain("48210937");
    expect(scrambled.ciphertext).not.toContain("48210937");
    expect(cipher.matches("48210937", scrambled.hash)).toBe(true);
    expect(cipher.matches("48210938", scrambled.hash)).toBe(false);
    expect(cipher.matches("48210937", "not-a-hash")).toBe(false);
  });

  it("gives the same code back from its ciphertext, under the same secret only", () => {
    const scrambled = new HmacAesSignUpCodeCipher(SECRET).scramble("00004821");

    expect(new HmacAesSignUpCodeCipher(SECRET).reveal(scrambled.ciphertext)).toBe("00004821");
    expect(() => new HmacAesSignUpCodeCipher(`${SECRET}-other`).reveal(scrambled.ciphertext)).toThrow();
  });

  it("a hash made with another secret does not match", () => {
    const scrambled = new HmacAesSignUpCodeCipher(SECRET).scramble("48210937");

    expect(new HmacAesSignUpCodeCipher(`${SECRET}-other`).matches("48210937", scrambled.hash)).toBe(false);
  });

  it("encrypts the same code differently each time", () => {
    const cipher = new HmacAesSignUpCodeCipher(SECRET);

    expect(cipher.scramble("48210937").ciphertext).not.toBe(cipher.scramble("48210937").ciphertext);
  });
});
