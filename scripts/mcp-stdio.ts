import type { McpServerDependencies } from "../src/adapters/inbound/mcp/mcp-server.types.js";
import { pathToFileURL } from "node:url";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { createDiabeTeachMcpServer } from "../src/adapters/inbound/mcp/create-mcp-server.js";
import { MongoConnectionManager } from "../src/adapters/outbound/mongo/mongo-client-singleton.js";
import { AppRuntime } from "../src/app-runtime.js";

function toMcpDependencies(env: NodeJS.ProcessEnv): McpServerDependencies {
  const prod = AppRuntime.buildProductionDependencies(env, {
    loggerDestination: process.stderr,
  });
  return {
    packRepo: prod.packRepo,
    sessionRepo: prod.sessionRepo!,
    tokenSigner: prod.tokenSigner!,
    tokenVerifier: prod.tokenVerifier!,
    clock: prod.clock!,
    writeConflictBackoff: prod.writeConflictBackoff,
    seededRandom: prod.seededRandom!,
    seedGenerator: prod.seedGenerator!,
    accountRepo: prod.accountRepo,
    pendingSignUpRepo: prod.pendingSignUpRepo!,
    signUpCodeSource: prod.signUpCodeSource!,
    signUpCodeCipher: prod.signUpCodeCipher!,
    emailSender: prod.emailSender!,
    signUpCodeEmailTemplate: prod.signUpCodeEmailTemplate!,
    passwordReset: prod.passwordReset,
    signUpEmailVerification: prod.signUpEmailVerification,
    passwordHasher: prod.passwordHasher!,
    accountTokenSigner: prod.accountTokenSigner!,
    accountTokenVerifier: prod.accountTokenVerifier!,
    idGenerator: prod.idGenerator!,
    logger: prod.logger,
  };
}

export async function startMcpStdioServer(
  env: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  const deps = toMcpDependencies(env);
  const server = createDiabeTeachMcpServer(deps, {
    defaultTokens: {
      accountToken: env.DIABE_TEACH_ACCOUNT_TOKEN,
      capabilityToken: env.DIABE_TEACH_CAPABILITY_TOKEN,
    },
  });
  const transport = new StdioServerTransport();
  server.server.onclose = () => {
    void MongoConnectionManager.closeAll(deps.logger);
  };
  await server.connect(transport);
}

const isDirectExecution = process.argv[1] !== undefined
  && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectExecution) {
  await startMcpStdioServer();
}
