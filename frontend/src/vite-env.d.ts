/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the Accessory Store API, e.g. http://localhost:8000 (no /api/v1). Public: never a secret. */
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
