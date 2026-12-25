import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { formatDzd } from '../format';
import { ar } from '../../i18n/ar';
import { isFinal, NEXT_STATUSES } from '../orderStatus';

describe('formatDzd', () => {
  it.each([
    [2400, '2\u00A0400\u00A0دج'],
    [0, '0\u00A0دج'],
    [999, '999\u00A0دج'],
    [1234567, '1\u00A0234\u00A0567\u00A0دج'],
    [2400.6, '2\u00A0401\u00A0دج'],
    [-350, '-350\u00A0دج'],
  ])('%d → %s', (n, s) => expect(formatDzd(n)).toBe(s));
});

describe('order status rules', () => {
  it('only offers the transitions the server allows', () => {
    expect(NEXT_STATUSES.pending).toEqual(['shipped', 'cancelled']);
    expect(NEXT_STATUSES.shipped).toEqual(['completed', 'cancelled']);
    expect(isFinal('completed') && isFinal('cancelled')).toBe(true);
    expect(Object.keys(ar.status).sort()).toEqual(['cancelled', 'completed', 'pending', 'shipped']);
  });

  it('matches ALLOWED_TRANSITIONS in the backend source', () => {
    const src = readFileSync(resolve(__dirname, '../../../../backend/app/modules/orders/service.py'), 'utf8');
    const block = src.slice(src.indexOf('ALLOWED_TRANSITIONS'), src.indexOf('}\n', src.indexOf('ALLOWED_TRANSITIONS')));
    const backend: Record<string, string[]> = {};
    for (const m of block.matchAll(/OrderStatus\.(\w+): (set\(\)|\{([^}]*)\})/g)) {
      backend[m[1]] = m[3] ? [...m[3].matchAll(/OrderStatus\.(\w+)/g)].map((x) => x[1]).sort() : [];
    }
    const frontend = Object.fromEntries(Object.entries(NEXT_STATUSES).map(([k, v]) => [k, [...v].sort()]));
    expect(frontend).toEqual(backend);
  });
});
