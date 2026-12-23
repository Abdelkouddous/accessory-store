import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, MESSAGES } from '../../api/errors';
import LandingPage, { normalizePhone } from '../LandingPage';
import { product, serverOrder, shop, soldOut, wilayas } from './storeFixtures';

vi.mock('../../api/endpoints', () => ({ placeOrder: vi.fn() }));
import { placeOrder } from '../../api/endpoints';
const placeOrderMock = vi.mocked(placeOrder);

const NBSP = '\u00A0';
const dzd = (n: string) => `${n.replace(' ', NBSP)}${NBSP}دج`;

let openSpy: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  placeOrderMock.mockReset();
  openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
});
afterEach(() => { cleanup(); openSpy.mockRestore(); });

function renderStore(config = shop(), products = [product, soldOut], onReload = vi.fn()) {
  render(<LandingPage products={products} config={config} wilayas={wilayas} onGoToAdmin={() => undefined} onReload={onReload} />);
  return { onReload };
}

async function openCheckout(user: ReturnType<typeof userEvent.setup>) {
  const buy = screen.getAllByRole('button', { name: /اطلب الآن/ }).find((b) => !(b as HTMLButtonElement).disabled)!;
  await user.click(buy);
  return screen.getByRole('button', { name: /تأكيد إرسال الطلب|إرسال الطلب عبر واتساب/ }).closest('form')!;
}

async function fillForm(user: ReturnType<typeof userEvent.setup>, form: HTMLElement, phone = '0550 12 34 56') {
  await user.type(within(form).getByLabelText(/الاسم الكامل/), 'Yacine Benmeradi');
  await user.type(within(form).getByLabelText(/رقم الهاتف/), phone);
  await user.type(within(form).getByLabelText(/البلدية/), 'Sidi Mhamed');
}

describe('normalizePhone (mirrors the API rule)', () => {
  it.each([
    ['0550123456', '0550123456'], ['0550 12 34 56', '0550123456'], ['+213 550 12 34 56', '0550123456'],
    ['00213550123456', '0550123456'], ['0770-11-22-33', '0770112233'],
  ])('%s → %s', (raw, out) => expect(normalizePhone(raw)).toBe(out));
  it.each(['12345', '0450123456', '05501234567', '+33612345678'])('rejects %s', (raw) => expect(normalizePhone(raw)).toBeNull());
});

it('shows no ratings or review counts: the store has no review data', () => {
  renderStore();
  expect(document.body.textContent).not.toMatch(/\b[45]\.\d\b|رأي|تقييم/);
  expect(document.querySelector('.lucide-star')).toBeNull();
});

describe('LandingPage checkout', () => {
  it('shows an estimated total from the API catalog price and wilaya fee, labelled as an estimate', async () => {
    const user = userEvent.setup();
    renderStore();
    await openCheckout(user);
    expect(screen.getByText('المجموع التقديري:')).toBeTruthy();
    expect(screen.getByTestId('estimated-total').textContent).toBe(dzd('2 750')); // 2400 + 350 home fee in Alger
  });

  it('sends only ids and quantities, and shows the SERVER total in the confirmation', async () => {
    const user = userEvent.setup();
    // The admin changed the price meanwhile: the server says 2900, not the 2750 estimate.
    placeOrderMock.mockResolvedValue(serverOrder({ subtotal: 2550, totalAmount: 2900 }));
    renderStore();
    const form = await openCheckout(user);
    await fillForm(user, form);
    await user.click(within(form).getByRole('button', { name: 'تأكيد إرسال الطلب' }));

    expect(placeOrderMock).toHaveBeenCalledTimes(1);
    const sent = placeOrderMock.mock.calls[0][0];
    expect(sent).toMatchObject({ customerPhone: '0550123456', wilayaCode: 16, shippingType: 'home', items: [{ productId: product.id, quantity: 1 }] });
    expect(JSON.stringify(sent)).not.toMatch(/price|total|fee/i);
    expect(screen.getByTestId('order-number').textContent).toBe('ORD-261221-EYHVS');
    expect(screen.getByTestId('order-total').textContent).toBe(dzd('2 900'));
  });

  it('blocks an invalid phone before calling the API', async () => {
    const user = userEvent.setup();
    renderStore();
    const form = await openCheckout(user);
    await fillForm(user, form, '12345');
    await user.click(within(form).getByRole('button', { name: 'تأكيد إرسال الطلب' }));
    expect(placeOrderMock).not.toHaveBeenCalled();
    expect(within(form).getByText(/رقم الهاتف غير صحيح/)).toBeTruthy();
  });

  it.each([
    ['out of stock (409)', new ApiError(409, MESSAGES.outOfStock), true],
    ['deleted product (422)', new ApiError(422, MESSAGES.productGone, 'items'), true],
    ['ordering closed (403)', new ApiError(403, MESSAGES.orderingClosed), false],
    ['bad phone (422)', new ApiError(422, 'رقم الهاتف غير صحيح (مثال: 0550 12 34 56)', 'customer_phone'), false],
    ['no answer (order may exist)', new ApiError(0, MESSAGES.orderMaybeSent), false],
  ])('%s: announces the Arabic error, keeps the form, reloads the catalog only when it is stale', async (_, error, reloads) => {
    const user = userEvent.setup();
    placeOrderMock.mockRejectedValue(error);
    const { onReload } = renderStore();
    const form = await openCheckout(user);
    await fillForm(user, form);
    await user.click(within(form).getByRole('button', { name: 'تأكيد إرسال الطلب' }));
    expect((await within(form).findByRole('alert')).textContent).toBe(error.message);
    expect(screen.queryByTestId('order-number')).toBeNull();
    expect(onReload).toHaveBeenCalledTimes(reloads ? 1 : 0);
  });

  it('cannot submit twice while an order is in flight', async () => {
    const user = userEvent.setup();
    let resolve!: (o: ReturnType<typeof serverOrder>) => void;
    placeOrderMock.mockReturnValue(new Promise((r) => { resolve = r; }));
    renderStore();
    const form = await openCheckout(user);
    await fillForm(user, form);
    const submit = within(form).getByRole('button', { name: 'تأكيد إرسال الطلب' });
    await user.click(submit);
    expect((within(form).getByRole('button', { name: /جارٍ إرسال الطلب/ }) as HTMLButtonElement).disabled).toBe(true);
    await user.click(within(form).getByRole('button', { name: /جارٍ إرسال الطلب/ }));
    fireEvent.submit(form); // bypasses the disabled button: the in-flight guard must still hold
    fireEvent.submit(form);
    expect(placeOrderMock).toHaveBeenCalledTimes(1);
    resolve(serverOrder());
    expect(await screen.findByTestId('order-number')).toBeTruthy();
  });

  it('caps the quantity at 20', async () => {
    const user = userEvent.setup();
    renderStore();
    await openCheckout(user);
    const plus = screen.getByRole('button', { name: 'زيادة الكمية' });
    for (let i = 0; i < 25; i++) await user.click(plus);
    expect((plus as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId('estimated-total').textContent).toBe(dzd('48 350')); // 20 × 2400 + 350
  });

  it('WhatsApp-only mode: no API order, opens WhatsApp with an estimate the seller confirms', async () => {
    const user = userEvent.setup();
    renderStore(shop({ allowDashboardOrder: false, allowWhatsAppOrder: true }));
    const form = await openCheckout(user);
    await fillForm(user, form);
    await user.click(within(form).getByRole('button', { name: 'إرسال الطلب عبر واتساب' }));
    expect(placeOrderMock).not.toHaveBeenCalled();
    expect(openSpy).toHaveBeenCalledTimes(1);
    const url = String(openSpy.mock.calls[0][0]);
    expect(url).toMatch(/^https:\/\/api\.whatsapp\.com\/send\?phone=213550123456&text=/);
    expect(decodeURIComponent(url)).toContain('سيؤكده البائع');
  });

  it('ordering closed: buy buttons disabled and a notice shown', () => {
    renderStore(shop({ allowDashboardOrder: false, allowWhatsAppOrder: false }), [product]);
    expect(screen.getByRole('status').textContent).toContain('الطلبات مغلقة حالياً');
    for (const b of screen.getAllByRole('button', { name: /اطلب الآن/ })) expect((b as HTMLButtonElement).disabled).toBe(true);
  });

  it('confirmation offers WhatsApp only when the shop allows it, using the server order', async () => {
    const user = userEvent.setup();
    placeOrderMock.mockResolvedValue(serverOrder());
    renderStore(shop({ allowWhatsAppOrder: true }));
    const form = await openCheckout(user);
    await fillForm(user, form);
    await user.click(within(form).getByRole('button', { name: 'تأكيد إرسال الطلب' }));
    await user.click(await screen.findByRole('button', { name: /تأكيد الطلب الفوري عبر واتساب/ }));
    const text = decodeURIComponent(String(openSpy.mock.calls[0][0]));
    expect(text).toContain('ORD-261221-EYHVS');
    expect(text).toContain(dzd('2 750'));
  });

  it('confirmation has no WhatsApp button when the shop disabled WhatsApp', async () => {
    const user = userEvent.setup();
    placeOrderMock.mockResolvedValue(serverOrder());
    renderStore(shop({ allowWhatsAppOrder: false }));
    const form = await openCheckout(user);
    await fillForm(user, form);
    await user.click(within(form).getByRole('button', { name: 'تأكيد إرسال الطلب' }));
    expect(await screen.findByTestId('order-number')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /واتساب/ })).toBeNull();
  });

  it('header WhatsApp link uses digits only', () => {
    renderStore();
    const links = screen.getAllByRole('link').map((a) => a.getAttribute('href') ?? '').filter((h) => h.includes('wa.me'));
    expect(links.length).toBeGreaterThan(0);
    for (const href of links) expect(href).toBe('https://wa.me/213550123456');
  });
});
