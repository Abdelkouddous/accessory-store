import type { OrderStatus } from './types';

/** Mirrors ALLOWED_TRANSITIONS in backend/app/modules/orders/service.py. The server stays the authority (409). */
export const NEXT_STATUSES: Record<OrderStatus, readonly OrderStatus[]> = {
  pending: ['shipped', 'cancelled'],
  shipped: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

export const STATUS_LABELS: Record<OrderStatus, string> = {
  pending: 'قيد الانتظار',
  shipped: 'تم الشحن',
  completed: 'مكتمل',
  cancelled: 'ملغى',
};

export const isFinal = (s: OrderStatus): boolean => NEXT_STATUSES[s].length === 0;
