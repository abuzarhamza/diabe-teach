import type { TestWorld } from "../support/world.js";
import { Then, When } from "@cucumber/cucumber";
import { expect } from "chai";
import { adjudicateChain, getStandings, listRoundChains, submitChain } from "../support/http-client.js";

When(
  "participant {string} submits a concept chain for round {int}",
  async function (this: TestWorld, displayName: string, roundNumber: number) {
    if (!this.currentSessionId) {
      throw new Error("No session available.");
    }

    const token = this.participantTokens.get(displayName);
    if (!token) {
      throw new Error(`No token found for participant '${displayName}'.`);
    }

    this.lastResponse = await submitChain(
      this.currentSessionId,
      roundNumber,
      token,
      {
        path: [
          { row: 0, col: 0 },
          { row: 0, col: 1 },
          { row: 1, col: 1 },
          { row: 1, col: 2 },
        ],
        keywordIds: ["kw-1", "kw-2", "kw-3", "kw-4"],
        narrativeExplanation: `${displayName}'s chain explanation connecting concepts in diabetes management.`,
      },
    );
    this.parseLastResponse();

    if (this.lastResponse.statusCode === 201) {
      const body = this.lastResponseBody as { chain: { chainId: string } };
      this.lastChainId = body.chain.chainId;
    }
  },
);

When(
  "participant {string} submits the reversed concept chain for round {int}",
  async function (this: TestWorld, displayName: string, roundNumber: number) {
    if (!this.currentSessionId) {
      throw new Error("No session available.");
    }

    const token = this.participantTokens.get(displayName);
    if (!token) {
      throw new Error(`No token found for participant '${displayName}'.`);
    }

    this.lastResponse = await submitChain(
      this.currentSessionId,
      roundNumber,
      token,
      {
        path: [
          { row: 1, col: 2 },
          { row: 1, col: 1 },
          { row: 0, col: 1 },
          { row: 0, col: 0 },
        ],
        keywordIds: ["kw-4", "kw-3", "kw-2", "kw-1"],
        narrativeExplanation: `${displayName}'s reversed chain explanation connecting concepts in diabetes management.`,
      },
    );
    this.parseLastResponse();

    if (this.lastResponse.statusCode === 201) {
      const body = this.lastResponseBody as { chain: { chainId: string } };
      this.lastChainId = body.chain.chainId;
    }
  },
);

When(
  "participant {string} submits a chain with path from {string} to {string}",
  async function (
    this: TestWorld,
    displayName: string,
    startCoord: string,
    endCoord: string,
  ) {
    if (!this.currentSessionId) {
      throw new Error("No session available.");
    }

    const token = this.participantTokens.get(displayName);
    if (!token) {
      throw new Error(`No token found for participant '${displayName}'.`);
    }

    // Parse coordinates like "0,0" to { row: 0, col: 0 }
    const parseCoord = (s: string): { row: number; col: number } => {
      const parts = s.split(",").map(Number);
      return { row: parts[0] ?? 0, col: parts[1] ?? 0 };
    };

    const start = parseCoord(startCoord);
    const end = parseCoord(endCoord);

    // Generate a simple path between start and end
    const path: Array<{ row: number; col: number }> = [start];
    const current = { row: start.row, col: start.col };

    while (current.row !== end.row || current.col !== end.col) {
      if (current.row < end.row)
        current.row++;
      else if (current.row > end.row)
        current.row--;
      else if (current.col < end.col)
        current.col++;
      else if (current.col > end.col)
        current.col--;

      path.push({ row: current.row, col: current.col });
    }

    const keywordIds = path.map((_, i) => `kw-${i + 1}`);

    this.lastResponse = await submitChain(
      this.currentSessionId,
      1,
      token,
      {
        path,
        keywordIds,
        narrativeExplanation: `${displayName}'s custom chain from ${startCoord} to ${endCoord}.`,
      },
    );
    this.parseLastResponse();

    if (this.lastResponse.statusCode === 201) {
      const body = this.lastResponseBody as { chain: { chainId: string } };
      this.lastChainId = body.chain.chainId;
    }
  },
);

When(
  "participant {string} submits a chain with non-adjacent cells",
  async function (this: TestWorld, displayName: string) {
    if (!this.currentSessionId) {
      throw new Error("No session available.");
    }

    const token = this.participantTokens.get(displayName);
    if (!token) {
      throw new Error(`No token found for participant '${displayName}'.`);
    }

    this.lastResponse = await submitChain(
      this.currentSessionId,
      1,
      token,
      {
        path: [
          { row: 0, col: 0 },
          { row: 5, col: 5 },
          { row: 0, col: 1 },
          { row: 0, col: 2 },
        ],
        keywordIds: ["kw-1", "kw-2", "kw-3", "kw-4"],
        narrativeExplanation: "Invalid chain with non-adjacent cells.",
      },
    );
    this.parseLastResponse();
  },
);

When(
  "participant {string} submits a chain that runs off the bottom of the board",
  async function (this: TestWorld, displayName: string) {
    if (!this.currentSessionId) {
      throw new Error("No session available.");
    }

    const token = this.participantTokens.get(displayName);
    if (!token) {
      throw new Error(`No token found for participant '${displayName}'.`);
    }

    // Adjacent, distinct cells; the last one is one row past a 7×7 board.
    this.lastResponse = await submitChain(
      this.currentSessionId,
      1,
      token,
      {
        path: [
          { row: 4, col: 0 },
          { row: 5, col: 0 },
          { row: 6, col: 0 },
          { row: 7, col: 0 },
        ],
        narrativeExplanation: "A chain that leaves the board.",
      },
    );
    this.parseLastResponse();
  },
);

When(
  "participant {string} submits a chain that is too short",
  async function (this: TestWorld, displayName: string) {
    if (!this.currentSessionId) {
      throw new Error("No session available.");
    }

    const token = this.participantTokens.get(displayName);
    if (!token) {
      throw new Error(`No token found for participant '${displayName}'.`);
    }

    this.lastResponse = await submitChain(
      this.currentSessionId,
      1,
      token,
      {
        path: [
          { row: 0, col: 0 },
          { row: 0, col: 1 },
        ],
        keywordIds: ["kw-1", "kw-2"],
        narrativeExplanation: "Too short chain.",
      },
    );
    this.parseLastResponse();
  },
);

When(
  "participant {string} peer-approves the last submitted chain",
  async function (this: TestWorld, displayName: string) {
    if (!this.currentSessionId || !this.lastChainId) {
      throw new Error("No session or chain available.");
    }

    const token = this.participantTokens.get(displayName);
    if (!token) {
      throw new Error(`No token found for participant '${displayName}'.`);
    }

    this.lastResponse = await adjudicateChain(
      this.currentSessionId,
      1,
      this.lastChainId,
      token,
      { action: "peer-approve", comment: `Approved by ${displayName}` },
    );
    this.parseLastResponse();
  },
);

When(
  "participant {string} peer-challenges the last submitted chain with comment {string}",
  async function (this: TestWorld, displayName: string, comment: string) {
    if (!this.currentSessionId || !this.lastChainId) {
      throw new Error("No session or chain available.");
    }

    const token = this.participantTokens.get(displayName);
    if (!token) {
      throw new Error(`No token found for participant '${displayName}'.`);
    }

    this.lastResponse = await adjudicateChain(
      this.currentSessionId,
      1,
      this.lastChainId,
      token,
      { action: "peer-challenge", comment },
    );
    this.parseLastResponse();
  },
);

Then(
  "the chain should hold one peer vote, a {string} with comment {string}",
  function (this: TestWorld, decision: string, comment: string) {
    const body = this.lastResponseBody as {
      chain?: { peerVotes?: Array<{ decision?: string; comment?: string }> };
    };
    expect(body.chain?.peerVotes).to.have.lengthOf(1);
    expect(body.chain?.peerVotes?.[0]?.decision).to.equal(decision);
    expect(body.chain?.peerVotes?.[0]?.comment).to.equal(comment);
  },
);

When(
  "the instructor finalizes adjudication on the last chain with score {int}",
  async function (this: TestWorld, score: number) {
    if (!this.currentSessionId || !this.instructorToken || !this.lastChainId) {
      throw new Error("No session, instructor token, or chain available.");
    }

    this.lastResponse = await adjudicateChain(
      this.currentSessionId,
      1,
      this.lastChainId,
      this.instructorToken,
      {
        action: "instructor-approve",
        qualityScore: score,
        feedback: "Good chain construction demonstrating understanding.",
      },
    );
    this.parseLastResponse();
  },
);

When(
  "participant {string} attempts to issue an instructor approval on the last submitted chain",
  async function (this: TestWorld, displayName: string) {
    if (!this.currentSessionId || !this.lastChainId) {
      throw new Error("No session or chain available.");
    }

    const token = this.participantTokens.get(displayName);
    if (!token) {
      throw new Error(`No token found for participant '${displayName}'.`);
    }

    this.lastResponse = await adjudicateChain(
      this.currentSessionId,
      1,
      this.lastChainId,
      token,
      {
        action: "instructor-approve",
        qualityScore: 8,
        feedback: "Learner trying to issue an instructor ruling.",
      },
    );
    this.parseLastResponse();
  },
);

When(
  "the instructor attempts to adjudicate non-existent chain {string} in round {int}",
  async function (this: TestWorld, chainId: string, roundNumber: number) {
    if (!this.currentSessionId || !this.instructorToken) {
      throw new Error("No session or instructor token available.");
    }

    this.lastResponse = await adjudicateChain(
      this.currentSessionId,
      roundNumber,
      chainId,
      this.instructorToken,
      {
        action: "instructor-approve",
        qualityScore: 8,
        feedback: "Adjudicating a missing chain.",
      },
    );
    this.parseLastResponse();
  },
);

Then(
  "the chain verdict should be locked",
  function (this: TestWorld) {
    const body = this.lastResponseBody as {
      chain?: { verdict?: { isApproved?: boolean; isLocked?: boolean } };
    };
    expect(body.chain?.verdict?.isLocked).to.equal(true);
  },
);

When(
  "the instructor retrieves standings for round {int}",
  async function (this: TestWorld, roundNumber: number) {
    if (!this.currentSessionId || !this.instructorToken) {
      throw new Error("No session or instructor token available.");
    }

    this.lastResponse = await getStandings(
      this.currentSessionId,
      roundNumber,
      this.instructorToken,
    );
    this.parseLastResponse();
  },
);

When(
  "participant {string} retrieves standings for round {int}",
  async function (this: TestWorld, displayName: string, roundNumber: number) {
    if (!this.currentSessionId) {
      throw new Error("No session available.");
    }

    const token = this.participantTokens.get(displayName);
    if (!token) {
      throw new Error(`No token found for participant '${displayName}'.`);
    }

    this.lastResponse = await getStandings(
      this.currentSessionId,
      roundNumber,
      token,
    );
    this.parseLastResponse();
  },
);

When(
  "the instructor lists the chains of round {int}",
  async function (this: TestWorld, roundNumber: number) {
    if (!this.currentSessionId || !this.instructorToken) {
      throw new Error("No session or instructor token available.");
    }

    this.lastResponse = await listRoundChains(
      this.currentSessionId,
      roundNumber,
      this.instructorToken,
    );
    this.parseLastResponse();
  },
);

When(
  "the instructor lists the chains of round {int} using their Account Token",
  async function (this: TestWorld, roundNumber: number) {
    if (!this.currentSessionId || !this.accountToken) {
      throw new Error("No session or Account Token available.");
    }

    this.lastResponse = await listRoundChains(
      this.currentSessionId,
      roundNumber,
      this.accountToken,
    );
    this.parseLastResponse();
  },
);

When(
  "participant {string} lists the chains of round {int}",
  async function (this: TestWorld, displayName: string, roundNumber: number) {
    if (!this.currentSessionId) {
      throw new Error("No session available.");
    }

    const token = this.participantTokens.get(displayName);
    if (!token) {
      throw new Error(`No token found for participant '${displayName}'.`);
    }

    this.lastResponse = await listRoundChains(
      this.currentSessionId,
      roundNumber,
      token,
    );
    this.parseLastResponse();
  },
);

interface ListedChainsBody {
  readonly chains: ReadonlyArray<{
    chainId: string;
    participantId: string;
    participantDisplayName: string;
    status: string;
  }>;
}

Then(
  "the listed chains should be exactly the last submitted chain, from participant {string}",
  function (this: TestWorld, displayName: string) {
    const body = this.lastResponseBody as ListedChainsBody;
    expect(body?.chains, JSON.stringify(this.lastResponseBody)).to.be.an("array");
    expect(
      body.chains.map(chain => [
        chain.chainId,
        chain.participantId,
        chain.participantDisplayName,
        chain.status,
      ]),
    ).to.deep.equal([
      [
        this.lastChainId,
        this.participantIds.get(displayName),
        displayName,
        "pending-review",
      ],
    ]);
  },
);

Then(
  "the listed chains should be empty",
  function (this: TestWorld) {
    const body = this.lastResponseBody as ListedChainsBody;
    expect(body?.chains, JSON.stringify(this.lastResponseBody)).to.deep.equal([]);
  },
);
