import { afterEach, describe, expect, it, vi } from "vitest";
import { renderTurnstile } from "../../src/api/turnstile.ts";

// A stand-in for Cloudflare's window.turnstile that, like the real one, refuses a second widget in one element.
function fakeTurnstile() {
  const live = new Map<string, HTMLElement>();
  let next = 0;
  const api = {
    render: vi.fn((element: HTMLElement) => {
      if ([
        ...live.values(),
      ].includes(element)) {
        return undefined;
      }
      const id = `w${++next}`;
      live.set(id, element);
      return id;
    }),
    reset: vi.fn(),
    remove: vi.fn((id: string) => {
      live.delete(id);
    }),
  };
  window.turnstile = api;
  return { api, live };
}

const callbacks = {
  siteKey: "1x00000000000000000000AA",
  onToken: () => {},
  onNoToken: () => {},
};

afterEach(() => {
  delete window.turnstile;
});

describe("renderTurnstile (teacher-bot-check-web)", () => {
  it("renders with the site key, invisible unless Cloudflare needs the teacher", async () => {
    const { api } = fakeTurnstile();
    const element = document.createElement("div");

    await renderTurnstile(element, callbacks);

    expect(api.render).toHaveBeenCalledWith(element, expect.objectContaining({
      sitekey: "1x00000000000000000000AA",
      appearance: "interaction-only",
    }));
  });

  it("a second render into the same element (React Strict Mode) replaces the first, and the old handle leaves it alone", async () => {
    const { api, live } = fakeTurnstile();
    const element = document.createElement("div");

    const [first, second] = await Promise.all([
      renderTurnstile(element, callbacks),
      renderTurnstile(element, callbacks),
    ]);
    first.remove();
    first.reset();

    expect([
      ...live.keys(),
    ]).toEqual(["w2"]);
    expect(api.reset).not.toHaveBeenCalled();
    second.reset();
    expect(api.reset).toHaveBeenCalledWith("w2");
    second.remove();
    expect(live.size).toBe(0);
  });
});
