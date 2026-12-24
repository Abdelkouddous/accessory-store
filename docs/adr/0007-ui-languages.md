# ADR-0007: UI languages

- **Status:** Proposed
- **Date:** 2026-12-24
- **Deciders:** project owner

## Context
The UI was Arabic only. Most portfolio visitors read English, and many Algerian shops also use French. The layout must work right-to-left and left-to-right.

## Options considered
1. **Typed dictionaries, no library**: about 100 lines of code, a missing text fails the type check, all languages ship in one bundle (a few kB each).
2. **i18next or similar**: plural rules, lazy loading and translation tools we don't need for three languages.
3. **Automatic translation widget**: no work, but poor texts and a broken RTL layout.

## Decision
We choose **typed dictionaries** in `frontend/src/i18n/`. `ar.ts` is the reference and defines the type.
- Language: `?lang=` in the URL, then the saved choice, then the default (Arabic for the store, English for the demo). The browser language is ignored, so a shop's customers all see the same first page.
- `<html lang dir>` follows the language, and components use logical CSS classes.
- API error messages and money formatting read the current language when they are created.
- **Shop content (products, store name) is not translated**: the API has one text per field. The demo translates its own sample content in `src/demo/translations.ts`.
- Wilayas use the API's Arabic or Latin name. Orders store the Arabic name, so other languages look it up by code.

## Consequences
- Positive: no dependency, no API change, no migration.
- Trade-offs accepted: an error already on screen keeps its language until the next action; WhatsApp messages are written in the customer's language.
- Bilingual products would need API and database changes, and their own ADR.

## Adding a language
1. Copy `en.ts`, translate it, and register it in `src/i18n/index.ts` (`Lang`, `DICTIONARIES`, `LANGUAGES`).
2. Add the demo texts in `src/demo/translations.ts`. The type check lists what is missing.
3. Tests check the keys, the numbers and leftover Arabic. Then read it in the browser, on mobile too.
