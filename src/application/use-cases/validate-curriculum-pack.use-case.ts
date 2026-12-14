import type {
  ValidateCurriculumPackInput,
  ValidateCurriculumPackResult,
  ValidateCurriculumPackUseCasePort,
} from "../ports/inbound/validate-curriculum-pack.port.js";
import type { LoggerPort } from "../ports/outbound/logger.port.js";
import { PackValidator } from "../services/pack-validator.js";
import { SilentLogger } from "../services/silent-logger.js";

export class ValidateCurriculumPackUseCase
implements ValidateCurriculumPackUseCasePort {
  public async execute(
    input: ValidateCurriculumPackInput,
    logger: LoggerPort = new SilentLogger(),
  ): Promise<ValidateCurriculumPackResult> {
    return PackValidator.validate(input.pack, logger);
  }
}
