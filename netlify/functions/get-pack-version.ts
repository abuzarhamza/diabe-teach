import type { Config } from "@netlify/functions";
import { wrapLambdaHandler } from "../../src/adapters/inbound/http/lambda-to-v2-wrapper.js";
import { AppRuntime } from "../../src/app-runtime.js";
import { lambdaHandler } from "./packs/get-pack-version.js";

export { createGetPackVersionHandler, lambdaHandler } from "./packs/get-pack-version.js";

export const config: Config = {
  path: "/api/v1/packs/:packId/versions/:version",
  method: "GET",
};

// Route parameters come from matching the request URL against `config.path` (api-hardening 03).
export default wrapLambdaHandler(lambdaHandler, config, AppRuntime.invocationOptions);
