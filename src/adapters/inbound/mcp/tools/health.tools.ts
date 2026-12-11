import type { McpServer } from "@modelcontextprotocol/server";
import type { McpToolExecutor } from "../mcp-tool-executor.js";
import { z } from "zod";

export function registerHealthTools(
  server: McpServer,
  executor: McpToolExecutor,
): void {
  server.registerTool(
    "check_api_health",
    {
      title: "Check API Health",
      description: "Verify the diabe-teach service is running. Requires no authentication.",
      inputSchema: z.object({}),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async () => executor.execute({
      toolName: "check_api_health",
      run: async () => ({ status: "ok" }),
    }),
  );
}
