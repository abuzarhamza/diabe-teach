import type { SubmittedChainListItem } from "../../../api/sessions-api.ts";

// The status words and class of a submitted chain (look from claudPoc/concept-chain/shared.js statusBadge).
export const CHAIN_STATUS: Record<SubmittedChainListItem["status"], { className: string; text: string }> = {
  "pending-review": { className: "pending", text: "To check" },
  "approved": { className: "valid", text: "Approved" },
  "rejected": { className: "invalid", text: "Not approved" },
};
