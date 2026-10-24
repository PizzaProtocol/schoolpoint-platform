/**
 * Ambient declarations for the virtual modules provided by the Vite config.
 *
 * `virtual:schoolpoint-logo` — the brand logo (`src/assets/Logo.png`) as a
 * data URI. The exported PDF document must be self-contained (the renderer
 * opens the HTML without a base URL and without network access), so the logo
 * is embedded at build time by the `schoolpoint-logo-data-uri` plugin.
 */
declare module 'virtual:schoolpoint-logo' {
  /** `data:image/png;base64,…` of the project brand logo. */
  const logoDataUri: string;
  export default logoDataUri;
}
