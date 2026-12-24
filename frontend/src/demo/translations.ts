// The demo's sample content in other languages. Only the demo needs it: a real shop writes its own products.
// Stored data stays in Arabic (same seed as the backend); answers are translated on the way out.
import { getLang, type Lang } from '../i18n';
import seedProducts from './products.json';

type Translated = Exclude<Lang, 'ar'>;
interface Sample {
  products: Record<string, { title: string; description: string; features: string[] }>;
  /** Arabic sample text → translation: shop name, customers, communes, notes. */
  texts: Record<string, string>;
}

export const SAMPLE: Record<Translated, Sample> = {
  en: {
    products: {
      'prod-1': {
        title: 'Premium leather phone case with camera protection (iPhone/Samsung)',
        description: 'An elegant case in treated genuine leather that resists scratches and heat. It supports MagSafe wireless charging, protects the camera lenses from everyday knocks and scratches, and has responsive metal buttons.',
        features: ['Premium genuine leather, fingerprint-resistant', 'Fully compatible with MagSafe magnetic charging', 'Raised 1.5 mm edge protects the screen and rear lenses', 'Soft touch and a comfortable non-slip grip'],
      },
      'prod-2': {
        title: '35W fast charger with two USB-C ports + free cable',
        description: 'A very fast GaN wall charger that delivers full power and protects against overheating. Two USB-C ports charge two devices at once. Includes a high-quality USB-C to USB-C or USB-C to Lightning cable.',
        features: ['GaN III technology: safe charging in a 40% smaller size', 'Two USB-C ports with smart power sharing, 35W in total', 'Charges an iPhone or Samsung to 60% in only 25 minutes', 'Built-in protection against overcurrent, short circuits and high voltage'],
      },
      'prod-3': {
        title: 'Pro Bluetooth earbuds with active noise cancelling (ANC)',
        description: 'Clear, rich sound from wireless sports earbuds. The smart case supports fast wireless charging, and the battery lasts up to 30 hours. Blocks up to 98% of outside noise, with a very clear microphone for everyday calls.',
        features: ['Active noise cancelling (ANC) up to 35 dB', 'IPX5 splash and sweat resistance, ideal for sport', 'Very stable wireless connection with Bluetooth 5.3', '6 hours in the earbuds, plus 24 hours in the case'],
      },
      'prod-4': {
        title: '10D privacy glass with full screen protection',
        description: 'Keep your data private and your phone safe with shock-resistant silicate glass. A narrow viewing angle stops others from seeing your screen, while you keep full clarity and an excellent touch response.',
        features: ['Advanced anti-spy privacy with a 28-degree angle', '9H tempered glass resists deep scratches and breakage', 'Nano coating repels oil, fingerprints and sweat', 'Smooth, curved black frame covers the whole screen without gaps'],
      },
    },
    texts: {
      'الفخامة لإكسسوارات الهواتف': 'Al Fakhama Phone Accessories',
      'ياسين بن مرادي': 'Yacine Benmeradi',
      'عبد القادر بلحاج': 'Abdelkader Belhadj',
      'سعاد جلالي': 'Souad Djellali',
      'سيدي امحمد': "Sidi M'Hamed",
      'أولاد يعيش': 'Ouled Yaïch',
      'بير الجير': 'Bir El Djir',
      'يرجى إرسال غطاء بلون بني لجهاز آيفون 13 برو': 'Please send a brown case for an iPhone 13 Pro',
      'مع كابل شحن Type-C للآيباد': 'With a USB-C charging cable for an iPad',
    },
  },
  fr: {
    products: {
      'prod-1': {
        title: 'Étui en cuir haut de gamme avec protection caméra (iPhone/Samsung)',
        description: 'Un étui élégant en cuir véritable traité, résistant aux rayures et à la chaleur. Compatible avec la recharge sans fil MagSafe, il protège les objectifs de la caméra des chocs et des rayures du quotidien, avec des boutons métalliques réactifs.',
        features: ['Cuir véritable haut de gamme, anti-traces de doigts', 'Entièrement compatible avec la recharge magnétique MagSafe', 'Bord surélevé de 1,5 mm pour protéger l’écran et les objectifs', 'Toucher doux et prise en main confortable, antidérapante'],
      },
      'prod-2': {
        title: 'Chargeur rapide 35 W à deux ports USB-C + câble offert',
        description: 'Un chargeur mural GaN très rapide, qui offre une pleine puissance et protège contre la surchauffe. Ses deux ports USB-C rechargent deux appareils à la fois. Câble USB-C vers USB-C ou USB-C vers Lightning de qualité inclus.',
        features: ['Technologie GaN III : recharge sûre dans un format 40 % plus petit', 'Deux ports USB-C avec répartition intelligente, 35 W au total', 'Recharge un iPhone ou un Samsung à 60 % en seulement 25 minutes', 'Protection intégrée contre les surintensités, courts-circuits et surtensions'],
      },
      'prod-3': {
        title: 'Écouteurs Bluetooth Pro à réduction de bruit active (ANC)',
        description: 'Un son clair et riche avec ces écouteurs de sport sans fil. Le boîtier intelligent accepte la recharge sans fil rapide, et la batterie tient jusqu’à 30 heures. Bloque jusqu’à 98 % des bruits extérieurs, avec un micro très net pour les appels.',
        features: ['Réduction de bruit active (ANC) jusqu’à 35 dB', 'Résistance aux éclaboussures et à la sueur IPX5, idéale pour le sport', 'Connexion sans fil très stable en Bluetooth 5.3', '6 heures dans les écouteurs, plus 24 heures dans le boîtier'],
      },
      'prod-4': {
        title: 'Verre de confidentialité 10D, protection complète de l’écran',
        description: 'Protégez vos données et votre téléphone avec ce verre en silicate résistant aux chocs. Son angle de vision étroit cache l’écran aux regards indiscrets, tout en gardant une image nette et un excellent toucher.',
        features: ['Confidentialité avancée (anti-espion) avec un angle de 28 degrés', 'Verre trempé 9H résistant aux rayures profondes et à la casse', 'Revêtement nano contre le gras, les traces de doigts et la sueur', 'Cadre noir lisse et incurvé qui couvre tout l’écran'],
      },
    },
    texts: {
      'الفخامة لإكسسوارات الهواتف': 'Al Fakhama Accessoires',
      'ياسين بن مرادي': 'Yacine Benmeradi',
      'عبد القادر بلحاج': 'Abdelkader Belhadj',
      'سعاد جلالي': 'Souad Djellali',
      'سيدي امحمد': "Sidi M'Hamed",
      'أولاد يعيش': 'Ouled Yaïch',
      'بير الجير': 'Bir El Djir',
      'يرجى إرسال غطاء بلون بني لجهاز آيفون 13 برو': 'Merci d’envoyer un étui marron pour un iPhone 13 Pro',
      'مع كابل شحن Type-C للآيباد': 'Avec un câble de charge USB-C pour un iPad',
    },
  },
};

const lookup = Object.fromEntries((Object.keys(SAMPLE) as Translated[]).map((lang) => {
  const { products, texts } = SAMPLE[lang];
  const map = new Map(Object.entries(texts));
  for (const p of seedProducts) {
    const tr = products[p.id];
    map.set(p.title, tr.title).set(p.description, tr.description);
    p.features.forEach((f, i) => map.set(f, tr.features[i]));
  }
  return [lang, map];
})) as Record<Translated, Map<string, string>>;

/** Replaces sample texts anywhere in an API answer. Anything the visitor typed is left as it is. */
export function localize<T>(value: T): T {
  const lang = getLang();
  if (lang === 'ar') return value;
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') return lookup[lang].get(v) ?? v;
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  return walk(value) as T;
}

export const DEMO_TEXTS: Record<Lang, { title: string; text: string; admin: string; reset: string; whatsapp: string }> = {
  ar: {
    title: 'نسخة تجريبية', text: 'بيانات وهمية تبقى في متصفحك فقط، ولا يُرسل أي طلب.',
    admin: 'فتح لوحة التحكم', reset: 'إعادة ضبط التجربة', whatsapp: 'نسخة تجريبية: لا تُرسل أي رسالة واتساب.',
  },
  en: {
    title: 'Portfolio demo', text: 'sample data, saved only in your browser. No order is sent.',
    admin: 'Open admin', reset: 'Reset demo', whatsapp: 'Demo: WhatsApp is turned off, no message is sent.',
  },
  fr: {
    title: 'Démo portfolio', text: 'données fictives, gardées dans votre navigateur. Aucune commande n’est envoyée.',
    admin: 'Ouvrir l’admin', reset: 'Réinitialiser', whatsapp: 'Démo : WhatsApp est désactivé, aucun message n’est envoyé.',
  },
};
