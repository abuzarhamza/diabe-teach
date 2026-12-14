import type { VerifiedCapability } from "../ports/outbound/capability-token.port.js";
import { ForbiddenRoleError } from "../../domain/errors/domain-errors.js";

/**
 * Enforces that a verified Capability Token belongs to the target Game Session,
 * ensuring cross-session isolation regardless of which inbound adapter invokes
 * an application use case.
 */
export class CapabilitySessionGuard {
  public static assertMatchesSession(
    verifiedCapability: VerifiedCapability,
    requestedSessionId: string,
  ): void {
    if (verifiedCapability.sessionId !== requestedSessionId) {
      throw new ForbiddenRoleError(
        "Token session does not match requested session.",
      );
    }
  }
}
