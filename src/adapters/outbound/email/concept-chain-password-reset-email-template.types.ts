/** Options for the default, branded password reset emails. */
export interface ConceptChainPasswordResetEmailTemplateOptions {
  /** The name shown at the top and in the subject; "Concept Chain" by default. */
  readonly siteName?: string;
  /**
   * This site's own address, for example `https://conceptchain.org`. The
   * buttons link to its `/reset-password`. Without one the emails have no button.
   */
  readonly siteUrl?: string;
}
