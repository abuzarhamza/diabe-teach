import type { WrapLambdaHandlerOptions } from "../../../src/adapters/inbound/http/lambda-to-v2-wrapper.types.js";
import type { ProductionDependencies } from "../../../src/app-runtime.types.js";
import { AppRuntime } from "../../../src/app-runtime.js";
import { DeleteExpiredSignUpsUseCase } from "../../../src/application/use-cases/delete-expired-sign-ups.use-case.js";

export type DeleteExpiredSignUpsHandlerDependencies = Partial<ProductionDependencies>;

/**
 * The daily scheduled cleanup (ADR-0011, ADR-0012): deletes Pending Sign-ups
 * 30 days old or older, and expired Password Resets, from the store `DATABASE_PROVIDER` picks, logging only how
 * many went. A scheduled function, not an HTTP route: Netlify invokes it with
 * a `{ next_run }` body, which it does not need. `afterInvocation` releases
 * the dev store connections, as `wrapLambdaHandler` does for the routes.
 */
export function createDeleteExpiredSignUpsHandler(
  dependencies?: DeleteExpiredSignUpsHandlerDependencies,
  options: Pick<WrapLambdaHandlerOptions, "afterInvocation"> = {},
) {
  const deps = {
    ...AppRuntime.getProductionDependencies(),
    ...dependencies,
  };
  const useCase = new DeleteExpiredSignUpsUseCase({
    pendingSignUpRepo: deps.pendingSignUpRepo!,
    passwordResetRepo: deps.passwordResetRepo,
    clock: deps.clock!,
  });

  return async (_request: Request): Promise<void> => {
    try {
      await useCase.execute(deps.logger);
    }
    finally {
      await options.afterInvocation?.();
    }
  };
}
