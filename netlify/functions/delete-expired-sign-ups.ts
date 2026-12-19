import type { Config } from "@netlify/functions";
import { AppRuntime } from "../../src/app-runtime.js";
import { createDeleteExpiredSignUpsHandler } from "./accounts/delete-expired-sign-ups.js";

export { createDeleteExpiredSignUpsHandler } from "./accounts/delete-expired-sign-ups.js";

// A scheduled function (once a day, midnight UTC): no `path`, so no HTTP route.
export const config: Config = {
  schedule: "@daily",
};

export default createDeleteExpiredSignUpsHandler(undefined, AppRuntime.invocationOptions);
