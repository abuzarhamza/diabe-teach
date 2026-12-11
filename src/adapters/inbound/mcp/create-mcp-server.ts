import type { CreateMcpServerOptions, McpServerDependencies } from "./mcp-server.types.js";
import { McpServer } from "@modelcontextprotocol/server";
import { McpAuthResolver } from "./mcp-auth.js";
import { McpToolExecutor } from "./mcp-tool-executor.js";
import { registerAccountTools } from "./tools/account.tools.js";
import { registerAssessmentAndAnalyticsTools } from "./tools/assessment-analytics.tools.js";
import { registerChainTools } from "./tools/chain.tools.js";
import { registerHealthTools } from "./tools/health.tools.js";
import { registerPackTools } from "./tools/pack.tools.js";
import { registerSessionTools } from "./tools/session.tools.js";

export function createDiabeTeachMcpServer(
  deps: McpServerDependencies,
  options?: CreateMcpServerOptions,
): McpServer {
  const server = new McpServer(
    {
      name: "diabe-teach",
      version: "0.1.0",
    },
    {
      capabilities: {
        tools: {},
      },
    },
  );

  const auth = new McpAuthResolver(
    deps.accountTokenVerifier,
    deps.tokenVerifier,
    options?.defaultTokens,
  );
  const executor = new McpToolExecutor(deps.logger);

  registerHealthTools(server, executor);
  registerAccountTools(server, deps, auth, executor);
  registerPackTools(server, deps, auth, executor);
  registerSessionTools(server, deps, auth, executor);
  registerChainTools(server, deps, auth, executor);
  registerAssessmentAndAnalyticsTools(server, deps, auth, executor);

  return server;
}
