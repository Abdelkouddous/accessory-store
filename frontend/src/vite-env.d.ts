/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the Accessory Store API, e.g. http://localhost:8000 (no /api/v1). Public: never a secret. */
  readonly VITE_API_URL?: string;
  /** "true" only for `npm run build:demo`: the public demo with an in-browser API (ADR-0004). */
  readonly VITE_DEMO_MODE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
