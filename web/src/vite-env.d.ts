/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/react" />

interface ImportMetaEnv {
  /** Language shown when the browser prefers none of ours: "en" or "ru". */
  readonly VITE_DEFAULT_LOCALE?: string
  /** Email for privacy questions, shown in the privacy policy. Not in the repository. */
  readonly VITE_PRIVACY_CONTACT_EMAIL?: string
}

/** Hash of the generated API client, set at build time (vite.config.ts): a changed API
 * client discards the data saved on the device in an older shape. */
declare const API_CLIENT_HASH: string
