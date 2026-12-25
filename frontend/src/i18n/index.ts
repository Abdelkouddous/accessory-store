// UI language: one typed dictionary per language, no library (ADR-0007).
// Order of choice: ?lang= in the URL, then the visitor's saved choice, then the default of this build.
import { useSyncExternalStore } from 'react';
import { ar, type Messages } from './ar';
import { en } from './en';
import { fr } from './fr';

export type { Messages };
export type Lang = 'ar' | 'en' | 'fr';

export const DICTIONARIES: Record<Lang, Messages> = { ar, en, fr };
/** Order and names shown in the language switcher. */
export const LANGUAGES: { id: Lang; short: string; name: string }[] = [
  { id: 'en', short: 'EN', name: 'English' },
  { id: 'fr', short: 'FR', name: 'Français' },
  { id: 'ar', short: 'ع', name: 'العربية' },
];

const KEY = 'lang';
const isLang = (v: unknown): v is Lang => typeof v === 'string' && Object.hasOwn(DICTIONARIES, v);

function save(lang: Lang) { try { localStorage.setItem(KEY, lang); } catch { /* storage blocked: this visit only */ } }

function detect(fallback: Lang): Lang {
  const fromUrl = new URLSearchParams(window.location.search).get('lang');
  if (isLang(fromUrl)) { save(fromUrl); return fromUrl; }
  try {
    const saved = localStorage.getItem(KEY);
    if (isLang(saved)) return saved;
  } catch { /* storage blocked */ }
  return fallback;
}

let current: Lang = 'ar';
const listeners = new Set<() => void>();

function apply(lang: Lang) {
  current = lang;
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  listeners.forEach((notify) => notify());
}

/** Called once before the first render. The store opens in Arabic, the portfolio demo in English. */
export function initLang(fallback: Lang = 'ar'): void { apply(detect(fallback)); }

export function setLang(lang: Lang): void {
  save(lang);
  // A ?lang= left in the address would undo this choice on the next reload.
  const url = new URL(window.location.href);
  if (url.searchParams.has('lang')) {
    url.searchParams.delete('lang');
    window.history.replaceState(null, '', url);
  }
  apply(lang);
}

export const getLang = (): Lang => current;
/** Current texts, for code outside React (errors, money). Components use `useI18n`. */
export const messages = (): Messages => DICTIONARIES[current];

const subscribe = (notify: () => void) => { listeners.add(notify); return () => { listeners.delete(notify); }; };

/** Texts in the current language; the component re-renders when it changes. */
export function useI18n(): { t: Messages; lang: Lang } {
  const lang = useSyncExternalStore(subscribe, getLang);
  return { t: DICTIONARIES[lang], lang };
}

/** The API has Arabic and Latin (French) names; only Arabic readers get the Arabic one. */
export const wilayaName = (w: { nameAr: string; nameFr: string }): string => (current === 'ar' ? w.nameAr : w.nameFr);

/** Orders store the wilaya name in Arabic. Show the Latin one from the list when we have it. */
export function orderWilaya(order: { wilayaCode: number; wilayaName: string }, wilayas?: { code: number; nameAr: string; nameFr: string }[]): string {
  const w = current === 'ar' ? undefined : wilayas?.find((x) => x.code === order.wilayaCode);
  return w ? `${String(w.code).padStart(2, '0')} - ${w.nameFr}` : order.wilayaName;
}
