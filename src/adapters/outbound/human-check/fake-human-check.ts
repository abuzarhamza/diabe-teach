import type { HumanCheckPort, HumanCheckRequest, HumanCheckVerdict } from "../../../application/ports/outbound/human-check.port.js";

/** For tests: answers the same verdict every time and records what it was asked. */
export class FakeHumanCheck implements HumanCheckPort {
  public readonly requests: HumanCheckRequest[] = [];
  #verdict: HumanCheckVerdict;

  public constructor(verdict: HumanCheckVerdict = { outcome: "passed" }) {
    this.#verdict = verdict;
  }

  public answer(verdict: HumanCheckVerdict): void {
    this.#verdict = verdict;
  }

  public async verify(request: HumanCheckRequest): Promise<HumanCheckVerdict> {
    this.requests.push(request);
    return this.#verdict;
  }
}
