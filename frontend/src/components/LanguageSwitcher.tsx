import { LANGUAGES, setLang, useI18n } from '../i18n';

/** One button per language, each named in its own language. */
export default function LanguageSwitcher({ dark = false }: { dark?: boolean }) {
  const { t, lang } = useI18n();
  return (
    <div role="group" aria-label={t.languageLabel} className={`flex shrink-0 rounded-lg p-0.5 text-xs font-bold ${dark ? 'bg-slate-800' : 'bg-slate-100'}`}>
      {LANGUAGES.map(({ id, short, name }) => (
        <button key={id} type="button" lang={id} title={name} aria-label={name} aria-pressed={lang === id} onClick={() => setLang(id)}
          className={`min-w-7 px-1.5 sm:min-w-8 sm:px-2 py-1.5 rounded-md transition-colors ${lang === id
            ? 'bg-indigo-600 text-white'
            : dark ? 'text-slate-300 hover:text-white' : 'text-slate-600 hover:text-indigo-600'}`}>
          {short}
        </button>
      ))}
    </div>
  );
}
