/** Options for the default, branded sign-up code email. */
export interface ConceptChainSignUpCodeEmailTemplateOptions {
  /** The name shown at the top and in the subject; "Concept Chain" by default. */
  readonly siteName?: string;
  /**
   * This site's own address, for example `https://conceptchain.org`. The
   * button links to its `/verify-email`. Without one the email has no button.
   */
  readonly siteUrl?: string;
}
