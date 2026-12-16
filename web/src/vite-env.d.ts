/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/react" />

interface ImportMetaEnv {
  /** Language shown when the browser prefers none of ours: "en" or "ru". */
  readonly VITE_DEFAULT_LOCALE?: string
  /** Email for privacy questions, shown in the privacy policy. Not in the repository. */
  readonly VITE_PRIVACY_CONTACT_EMAIL?: string
  /** First 12 characters of the commit the website is built from (release builds). */
  readonly VITE_BUILD_SHA?: string
  /** Where "What's new" leads: the project's release notes. Hidden when not set. */
  readonly VITE_CHANGELOG_URL?: string
}

/** Hash of the generated API client, set at build time (vite.config.ts): a changed API
 * client discards the data saved on the device in an older shape. */
declare const API_CLIENT_HASH: string

/** The release's SemVer version from version.txt in the repository root, set at build
 * time (vite.config.ts). */
declare const APP_VERSION: string
