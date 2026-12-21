import { describe, expect, it } from 'vitest';
import { FIELD_MESSAGES, MESSAGES, networkError, toApiError } from '../errors';

const validation = (field: string) => ({ detail: [{ type: 'value_error', loc: ['body', field], msg: 'bad' }] });

describe('toApiError', () => {
  it.each([
    [401, 'login', MESSAGES.loginFailed],
    [401, 'admin', MESSAGES.sessionExpired],
    [403, 'order', MESSAGES.orderingClosed],
    [403, 'admin', MESSAGES.forbidden],
    [404, 'public', MESSAGES.notFound],
    [409, 'status', MESSAGES.badStatus],
    [409, 'product', MESSAGES.slugTaken],
    [409, 'order', MESSAGES.outOfStock],
    [500, 'public', MESSAGES.server],
    [418, 'public', MESSAGES.generic],
  ] as const)('%i in %s context → Arabic message', (status, context, message) => {
    expect(toApiError(status, { detail: 'x' }, context).message).toBe(message);
  });

  it('reads the field from a FastAPI validation list', () => {
    const e = toApiError(422, validation('customer_phone'), 'order');
    expect(e.field).toBe('customer_phone');
    expect(e.message).toBe(FIELD_MESSAGES.customer_phone);
  });

  it('handles a nested loc and a string detail', () => {
    const nested = { detail: [{ loc: ['body', 'items', 0, 'quantity'], msg: 'bad' }] };
    expect(toApiError(422, nested, 'order').field).toBe('quantity');
    const s = toApiError(422, { detail: 'Delivery is not available to this wilaya' }, 'order');
    expect(s.field).toBe('wilaya_code');
    expect(s.message).toBe(FIELD_MESSAGES.wilaya_code);
  });

  it('falls back to a generic validation message for unknown fields and keeps the raw detail', () => {
    const body = validation('mystery');
    const e = toApiError(422, body, 'public');
    expect(e.message).toBe(MESSAGES.invalid);
    expect(e.detail).toEqual(body.detail);
  });

  it('survives a non-JSON body', () => {
    expect(toApiError(502, null, 'public').message).toBe(MESSAGES.server);
  });

  it('network errors have status 0', () => {
    const e = networkError(new TypeError('Failed to fetch'));
    expect(e.status).toBe(0);
    expect(e.message).toBe(MESSAGES.network);
  });
});
