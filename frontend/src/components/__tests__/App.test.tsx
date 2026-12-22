import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, MESSAGES } from '../../api/errors';
import { product, shop, wilayas } from './storeFixtures';

vi.mock('../../api/endpoints', () => ({
  getShop: vi.fn(), listProducts: vi.fn(), listWilayas: vi.fn(), placeOrder: vi.fn(),
}));
import * as api from '../../api/endpoints';
import App from '../../App';

const mocked = vi.mocked(api);
afterEach(() => { cleanup(); vi.useRealTimers(); window.location.hash = ''; });

function serveStore() {
  mocked.getShop.mockResolvedValue(shop());
  mocked.listProducts.mockResolvedValue({ items: [product], total: 1, limit: 100, offset: 0 });
  mocked.listWilayas.mockResolvedValue(wilayas);
}

describe('App', () => {
  it('loads shop, products and wilayas from the API and shows the store', async () => {
    serveStore();
    render(<App />);
    expect(await screen.findByText(product.title)).toBeTruthy();
    expect(mocked.listProducts).toHaveBeenCalledWith({ limit: 100 });
    expect(document.title).toBe('الفخامة');
  });

  it('says the server is waking up after 4 s (cold start)', async () => {
    vi.useFakeTimers();
    mocked.getShop.mockReturnValue(new Promise(() => undefined));
    mocked.listProducts.mockReturnValue(new Promise(() => undefined));
    mocked.listWilayas.mockReturnValue(new Promise(() => undefined));
    render(<App />);
    expect(screen.getByText('جارٍ تحميل المتجر…')).toBeTruthy();
    expect(screen.queryByText(/الخادم يستيقظ/)).toBeNull();
    await act(async () => { await vi.advanceTimersByTimeAsync(4000); });
    expect(screen.getByText(/الخادم يستيقظ/)).toBeTruthy();
  });

  it('shows the Arabic error and recovers on retry (never falls back to local data)', async () => {
    const user = userEvent.setup();
    mocked.getShop.mockRejectedValueOnce(new ApiError(0, MESSAGES.network));
    mocked.listProducts.mockResolvedValue({ items: [product], total: 1, limit: 100, offset: 0 });
    mocked.listWilayas.mockResolvedValue(wilayas);
    render(<App />);
    expect(await screen.findByText(MESSAGES.network)).toBeTruthy();
    expect(localStorage.length).toBe(0);
    mocked.getShop.mockResolvedValue(shop());
    await user.click(screen.getByRole('button', { name: 'إعادة المحاولة' }));
    expect(await screen.findByText(product.title)).toBeTruthy();
  });

  it('#admin shows the interim notice instead of the old localStorage dashboard', async () => {
    serveStore();
    window.location.hash = '#admin';
    render(<App />);
    expect(screen.getByText('لوحة التحكم قيد الترقية')).toBeTruthy();
  });
});
