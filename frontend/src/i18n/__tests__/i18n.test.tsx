import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MESSAGES, toApiError } from '../../api/errors';
import { formatDzd } from '../../api/format';
import LandingPage from '../../components/LandingPage';
import { product, serverOrder, shop, wilayas } from '../../components/__tests__/storeFixtures';
import { DICTIONARIES, getLang, initLang, LANGUAGES, setLang, type Lang } from '..';

vi.mock('../../api/endpoints', () => ({ placeOrder: vi.fn() }));
import { placeOrder } from '../../api/endpoints';

const reset = () => { cleanup(); localStorage.clear(); window.history.replaceState(null, '', '/'); initLang('ar'); };
beforeEach(reset);
afterEach(reset);

/** Every text with its path; functions are called with sample values. */
function flatten(node: unknown, path = ''): [string, string][] {
  if (typeof node === 'function') return [[path, String((node as (...a: unknown[]) => string)('7', '9'))]];
  if (typeof node === 'string') return [[path, node]];
  return Object.entries(node as object).flatMap(([k, v]) => flatten(v, path ? `${path}.${k}` : k));
}
const others = (Object.keys(DICTIONARIES) as Lang[]).filter((l) => l !== 'ar');

describe('dictionaries', () => {
  it.each(others)('%s has exactly the Arabic keys, no empty text and no leftover Arabic', (lang) => {
    const reference = flatten(DICTIONARIES.ar);
    const texts = flatten(DICTIONARIES[lang]);
    expect(texts.map(([k]) => k)).toEqual(reference.map(([k]) => k));
    const empty = (list: [string, string][]) => list.filter(([, v]) => v === '').map(([k]) => k);
    expect(empty(texts)).toEqual(empty(reference));
    expect(texts.filter(([, v]) => /\p{Script=Arabic}/u.test(v))).toEqual([]);
  });

  it.each(others)('%s keeps the numbers of the Arabic text (69 wilayas, 48 hours, 20 pieces…)', (lang) => {
    const numbers = (s: string) => (s.match(/\d+/g) ?? []).sort();
    const texts = new Map(flatten(DICTIONARIES[lang]));
    for (const [key, value] of flatten(DICTIONARIES.ar)) expect([key, numbers(texts.get(key)!)]).toEqual([key, numbers(value)]);
  });

  it('every language has a button', () => {
    expect(LANGUAGES.map((l) => l.id).sort()).toEqual(Object.keys(DICTIONARIES).sort());
  });
});

describe('choosing the language', () => {
  const html = document.documentElement;
  it('uses the default of the build, and sets the page direction', () => {
    initLang('en');
    expect([getLang(), html.lang, html.dir]).toEqual(['en', 'en', 'ltr']);
    initLang('ar');
    expect([getLang(), html.lang, html.dir]).toEqual(['ar', 'ar', 'rtl']);
    expect(localStorage.length).toBe(0); // nothing is saved until the visitor chooses
  });

  it('?lang= wins over the saved choice, and is remembered', () => {
    localStorage.setItem('lang', 'ar');
    window.history.replaceState(null, '', '/?lang=en#admin');
    initLang('ar');
    expect(getLang()).toBe('en');
    expect(localStorage.getItem('lang')).toBe('en');
  });

  it.each(['xx', 'constructor', ''])('ignores an unknown language: "%s"', (bad) => {
    localStorage.setItem('lang', bad);
    window.history.replaceState(null, '', `/?lang=${bad}`);
    initLang('ar');
    expect(getLang()).toBe('ar');
  });

  it('a click is remembered and removes ?lang= from the address, keeping the rest', () => {
    window.history.replaceState(null, '', '/?lang=en&x=1#admin');
    initLang('ar');
    setLang('ar');
    expect(window.location.search + window.location.hash).toBe('?x=1#admin');
    initLang('en');
    expect(getLang()).toBe('ar');
  });
});

describe('outside React', () => {
  it('money and API errors follow the language', () => {
    expect(formatDzd(12400)).toBe('12\u00A0400\u00A0دج');
    setLang('en');
    expect(formatDzd(12400)).toBe('12,400\u00A0DZD');
    expect(toApiError(409, { detail: 'x' }, 'order').message).toBe(DICTIONARIES.en.errors.outOfStock);
    expect(MESSAGES.network).toBe(DICTIONARIES.en.errors.network);
  });
});

describe('store in English', () => {
  it('switches in place, and an order goes through in English with Latin wilaya names', async () => {
    const user = userEvent.setup();
    vi.mocked(placeOrder).mockResolvedValue(serverOrder());
    render(<LandingPage products={[{ ...product, title: 'Leather case' }]} config={shop({ storeName: 'Shop' })} wilayas={wilayas} onGoToAdmin={() => undefined} />);
    const switcher = screen.getByRole('group', { name: 'اللغة' });
    expect(within(switcher).getByRole('button', { name: 'العربية' }).getAttribute('aria-pressed')).toBe('true');
    await user.click(within(switcher).getByRole('button', { name: 'English' }));

    await user.click(screen.getAllByRole('button', { name: /Order now/ })[0]);
    const form = screen.getByRole('button', { name: 'Place order' }).closest('form')!;
    expect(within(form).getByRole('option', { name: '16 - Alger' })).toBeTruthy();
    await user.type(within(form).getByLabelText(/Full name/), 'Yacine');
    await user.type(within(form).getByLabelText(/Phone number/), '12');
    await user.type(within(form).getByLabelText(/Commune/), 'Alger');
    await user.click(within(form).getByRole('button', { name: 'Place order' }));
    expect(within(form).getByRole('alert').textContent).toBe(DICTIONARIES.en.fieldErrors.customer_phone);
    await user.clear(within(form).getByLabelText(/Phone number/));
    await user.type(within(form).getByLabelText(/Phone number/), '0550123456');
    await user.click(within(form).getByRole('button', { name: 'Place order' }));

    expect((await screen.findByTestId('order-total')).textContent).toBe('2,750\u00A0DZD');
    const page = document.body.cloneNode(true) as HTMLElement;
    page.querySelectorAll('[lang="ar"]').forEach((el) => el.remove()); // the Arabic button is named in Arabic
    const arabic = (page.textContent ?? '').match(/\p{Script=Arabic}+/gu);
    expect(arabic).toEqual(product.title.match(/\p{Script=Arabic}+/gu)); // only the title stored in the order
    act(() => setLang('ar'));
    expect(screen.getByText(DICTIONARIES.ar.success.title)).toBeTruthy();
  });
});
