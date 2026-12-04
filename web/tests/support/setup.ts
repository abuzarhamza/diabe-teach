import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";
import { takeUnmatchedRequests } from "./fake-fetch";

// Real jsdom storage, emptied between tests so no Account Token leaks from one test into the next.
// Then a request with no fake reply fails the test (see fake-fetch.ts), so a missing reply cannot make
// a test pass, or fail, for the wrong reason. The check runs last, so a failure still cleans up.
afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  const unmatched = [
    ...new Set(takeUnmatchedRequests()),
  ];
  if (unmatched.length > 0)
    throw new Error(`Fake fetch had no reply for:\n${unmatched.join("\n")}\nAdd a reply, or answer "not-found" if the 404 is the point of the test.`);
});
