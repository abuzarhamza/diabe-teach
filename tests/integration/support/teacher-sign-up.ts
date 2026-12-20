import type { APIGatewayProxyResult } from "aws-lambda";
import { DevOutbox } from "./dev-outbox.js";
import { signUpInstructor, verifySignUp } from "./http-client.js";

/**
 * Creates an Instructor Account the way a teacher does: sign up, read the
 * code from the dev outbox, verify it. Returns the verify response (201 with
 * the Account Token when it worked).
 */
export async function createTeacherAccount(email: string, password: string): Promise<APIGatewayProxyResult> {
  const started = await signUpInstructor({ email, password });
  if (started.statusCode !== 202) {
    return started;
  }
  return verifySignUp({
    email,
    code: DevOutbox.lastSignUpCodeFor(email),
  });
}
