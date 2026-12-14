import type { PublicCurriculumPackDto } from "../../dtos/curriculum-pack.dto.js";
import type { VerifiedAccount } from "../outbound/account-token.port.js";
import type {
  CapabilityTokenPort,
  VerifiedCapability,
} from "../outbound/capability-token.port.js";
import type { CurriculumPackRepositoryPort } from "../outbound/persistence/curriculum-pack-repository.port.js";

export interface GetCurriculumPackByIdQuery {
  readonly packId: string;
  /** An exact Pack Version (`getCurriculumPackVersion`); left out, the latest version is read. */
  readonly version?: string;
  readonly bearerToken?: string | null;
  readonly verifiedCapability?: VerifiedCapability;
  /** A signed-in teacher's verified Account Token (ADR-0007): entitled to the answer keys, like an instructor. */
  readonly verifiedAccount?: VerifiedAccount;
}

export interface GetCurriculumPackByIdResult {
  readonly pack: PublicCurriculumPackDto;
}

export interface GetCurriculumPackByIdDependencies {
  readonly packRepo: CurriculumPackRepositoryPort;
  readonly tokenVerifier?: CapabilityTokenPort;
}

export interface GetCurriculumPackByIdUseCasePort {
  execute: (
    query: GetCurriculumPackByIdQuery,
  ) => Promise<GetCurriculumPackByIdResult>;
}
