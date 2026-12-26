import type { PaymentMethod } from '../types';

export const ORDERED_PAYMENT_METHODS: PaymentMethod[] = [
  'Cash',
  'KBZPay',
  'WavePay',
  'AYA Pay',
];

export const ENABLED_PAYMENT_METHODS: ReadonlySet<PaymentMethod> = new Set(['Cash']);

export const DEFAULT_PAYMENT_METHOD: PaymentMethod = 'Cash';

export function isPaymentMethodEnabled(method: PaymentMethod): boolean {
  return ENABLED_PAYMENT_METHODS.has(method);
}
