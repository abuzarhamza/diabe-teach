import type { CreateMcpServerOptions, McpServerDependencies } from "../../src/adapters/inbound/mcp/mcp-server.types.js";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { createDiabeTeachMcpServer } from "../../src/adapters/inbound/mcp/create-mcp-server.js";
import { Argon2PasswordHasher } from "../../src/adapters/outbound/argon2-password-hasher.js";
import { CryptoBoardSeedGenerator } from "../../src/adapters/outbound/crypto-board-seed-generator.js";
import { CryptoIdGenerator } from "../../src/adapters/outbound/crypto-id-generator.js";
import { FakeClock } from "../../src/adapters/outbound/fake-clock.js";
import { HmacAccountTokenAdapter } from "../../src/adapters/outbound/hmac-account-token-adapter.js";
import { HmacCapabilityTokenAdapter } from "../../src/adapters/outbound/hmac-capability-token-adapter.js";
import { InMemoryCurriculumPackRepository } from "../../src/adapters/outbound/in-memory-curriculum-pack-repository.js";
import { InMemoryGameSessionRepository } from "../../src/adapters/outbound/in-memory-game-session-repository.js";
import { InMemoryInstructorAccountRepository } from "../../src/adapters/outbound/in-memory-instructor-account-repository.js";
import { PinoLogger } from "../../src/adapters/outbound/pino-logger.js";
import { SeedrandomSeededRandom } from "../../src/adapters/outbound/seedrandom-seeded-random.js";
import { InMemoryLogSink } from "../support/in-memory-log-sink.js";

const TEST_ACCOUNT_SECRET = "test-account-secret-at-least-32-chars-long-01";
const TEST_CAPABILITY_SECRET = "test-capability-secret-at-least-32-chars-02";

export interface McpTestHarness {
  readonly client: Client;
  readonly deps: McpServerDependencies;
  readonly clock: FakeClock;
  readonly logSink: InMemoryLogSink;
  readonly close: () => Promise<void>;
}

export function createInMemoryMcpDependencies(): {
  deps: McpServerDependencies;
  clock: FakeClock;
  logSink: InMemoryLogSink;
} {
  const logSink = new InMemoryLogSink();
  const logger = PinoLogger.create({
    level: "debug",
    pretty: false,
    destination: logSink,
  });
  const clock = new FakeClock(new Date("2026-12-11T10:00:00.000Z"));
  const capabilityTokens = new HmacCapabilityTokenAdapter(TEST_CAPABILITY_SECRET);
  // Expiry is checked against the same fixed clock the tokens are signed with,
  // so these tests do not start failing once the wall clock passes it.
  const accountTokens = new HmacAccountTokenAdapter(TEST_ACCOUNT_SECRET, clock);

  const deps: McpServerDependencies = {
    packRepo: new InMemoryCurriculumPackRepository(),
    sessionRepo: new InMemoryGameSessionRepository(),
    tokenSigner: capabilityTokens,
    tokenVerifier: capabilityTokens,
    clock,
    seededRandom: new SeedrandomSeededRandom(),
    seedGenerator: new CryptoBoardSeedGenerator(),
    accountRepo: new InMemoryInstructorAccountRepository(),
    passwordHasher: new Argon2PasswordHasher(),
    accountTokenSigner: accountTokens,
    accountTokenVerifier: accountTokens,
    idGenerator: new CryptoIdGenerator(),
    logger,
  };

  return { deps, clock, logSink };
}

export async function createConnectedMcpHarness(
  options?: CreateMcpServerOptions,
  existing?: { deps: McpServerDependencies; clock: FakeClock; logSink: InMemoryLogSink },
): Promise<McpTestHarness> {
  const { deps, clock, logSink } = existing ?? createInMemoryMcpDependencies();
  const server = createDiabeTeachMcpServer(deps, options);
  const client = new Client({ name: "diabe-teach-test-client", version: "0.1.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

  await server.connect(serverTransport);
  await client.connect(clientTransport);

  return {
    client,
    deps,
    clock,
    logSink,
    close: async () => {
      await client.close();
      await server.close();
    },
  };
}

export function parseToolJson<T = Record<string, unknown>>(result: {
  content?: Array<{ type: string; text?: string }>;
}): T {
  const firstText = result.content?.find(item => item.type === "text")?.text;
  if (!firstText) {
    throw new Error("Expected text content in MCP tool result.");
  }
  return JSON.parse(firstText) as T;
}
