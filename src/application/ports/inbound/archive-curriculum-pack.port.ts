import type { ClockPort } from "../outbound/clock.port.js";
import type { LoggerPort } from "../outbound/logger.port.js";
import type { CurriculumPackRepositoryPort } from "../outbound/persistence/curriculum-pack-repository.port.js";

export interface ArchiveCurriculumPackInput {
  readonly packId: string;
  /** The Instructor Account archiving the pack. */
  readonly accountId: string;
}

export interface ArchiveCurriculumPackResult {
  readonly packId: string;
  readonly isArchived: boolean;
  readonly archivedAt: Date;
  readonly archivedBy: string;
}

export interface ArchiveCurriculumPackDependencies {
  readonly packRepo: CurriculumPackRepositoryPort;
  /** Defaults to the wall clock. */
  readonly clock?: ClockPort;
}

export interface ArchiveCurriculumPackUseCasePort {
  execute: (input: ArchiveCurriculumPackInput, logger?: LoggerPort) => Promise<ArchiveCurriculumPackResult>;
}
