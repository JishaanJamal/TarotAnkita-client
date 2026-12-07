import crypto from 'crypto';
import Stripe from 'stripe';

export interface AuthoritativeServiceSpec {
  id: string;
  name: string;
  durationMinutes: number;
  price: number;
}

export interface AuthoritativeDeckEditionSpec {
  id: string;
  name: string;
  price: number;
}

export const AUTHORITATIVE_SERVICES: Record<string, AuthoritativeServiceSpec> = {
  srv_30min: {
    id: 'srv_30min',
    name: '30-Minute Focused Intuitive Reading',
    durationMinutes: 30,
    price: 75,
  },
  srv_60min: {
    id: 'srv_60min',
    name: '60-Minute Soul Purpose & Life Path Reading',
    durationMinutes: 60,
    price: 135,
  },
  srv_75min: {
    id: 'srv_75min',
    name: '75-Minute Relationship & Partnership Alignment',
    durationMinutes: 75,
    price: 180,
  },
};

export const AUTHORITATIVE_DECK_EDITIONS: Record<string, AuthoritativeDeckEditionSpec> = {
  'standard-edition': {
    id: 'standard-edition',
    name: 'Standard Edition Deck',
    price: 48,
  },
  'pouch-bundle': {
    id: 'pouch-bundle',
    name: 'Sacred Velvet Pouch Bundle',
    price: 64,
  },
  'signed-collector-set': {
    id: 'signed-collector-set',
    name: 'Collector Signed & Blessed Set',
    price: 95,
  },
};

export const FREE_SHIPPING_THRESHOLD_USD = 60;
export const STANDARD_SHIPPING_FEE_USD = 8;

export type PaymentCheckoutKind = 'deck_order' | 'appointment';
export type PaymentMethodKind = 'card' | 'upi' | 'stripe';
export type PaymentLedgerStatus = 'pending' | 'paid' | 'failed' | 'expired';

export interface ValidatedLineItem {
  editionId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface ValidatedShippingAddress {
  street: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

export interface PaymentTransactionRecord {
  id: string;
  kind: PaymentCheckoutKind;
  status: PaymentLedgerStatus;
  gatewayMode: 'stripe' | 'direct_gateway';
  paymentMethod: string;
  paymentReference: string;
  stripeSessionId?: string;
  stripePaymentIntentId?: string;
  currency: 'USD';
  subtotal: number;
  shipping: number;
  total: number;
  customerName: string;
  customerEmail: string;
  orderNumber?: string;
  items?: ValidatedLineItem[];
  shippingAddress?: ValidatedShippingAddress;
  giftNote?: string;
  appointment?: {
    serviceId: string;
    serviceName: string;
    durationMinutes: number;
    date: string;
    timeSlot: string;
    customerPhone: string;
    notes?: string;
    nonRefundableAcknowledged: boolean;
  };
  createdAt: string;
  paidAt?: string;
}

// Server-side authoritative transaction ledger (bounded in memory)
const transactionLedger = new Map<string, PaymentTransactionRecord>();
const MAX_LEDGER_ENTRIES = 1000;

export function saveLedgerTransaction(record: PaymentTransactionRecord): void {
  if (transactionLedger.size >= MAX_LEDGER_ENTRIES && !transactionLedger.has(record.id)) {
    const oldestKey = transactionLedger.keys().next().value;
    if (oldestKey) transactionLedger.delete(oldestKey);
  }
  transactionLedger.set(record.id, record);
}

export function getLedgerTransaction(idOrRef: string): PaymentTransactionRecord | undefined {
  const direct = transactionLedger.get(idOrRef);
  if (direct) return direct;
  for (const record of transactionLedger.values()) {
    if (record.stripeSessionId === idOrRef || record.paymentReference === idOrRef) {
      return record;
    }
  }
  return undefined;
}

export function getStripeClient(): Stripe | null {
  const secretKey = (process.env.STRIPE_SECRET_KEY || '').trim();
  if (!secretKey) return null;
  return new Stripe(secretKey);
}

export function isStripeConfigured(): boolean {
  return Boolean((process.env.STRIPE_SECRET_KEY || '').trim());
}

export function isStripeWebhookConfigured(): boolean {
  return Boolean((process.env.STRIPE_WEBHOOK_SECRET || '').trim());
}

export function isValidLuhnCardNumber(digits: string): boolean {
  if (!/^\d{13,19}$/.test(digits)) return false;
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = Number(digits[i]);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

export function detectCardBrand(digits: string): string {
  if (/^4/.test(digits)) return 'Visa';
  if (/^(5[1-5]|2[2-7])/.test(digits)) return 'Mastercard';
  if (/^3[47]/.test(digits)) return 'Amex';
  if (/^(6011|65|64[4-9])/.test(digits)) return 'Discover';
  return 'Card';
}

export function isValidCardExpiry(expiry: string): boolean {
  const match = expiry.trim().match(/^(0[1-9]|1[0-2])\/(\d{2})$/);
  if (!match) return false;
  const expMonth = Number(match[1]);
  const expYear = 2000 + Number(match[2]);
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  if (expYear > currentYear + 20) return false;
  return expYear > currentYear || (expYear === currentYear && expMonth >= currentMonth);
}

export function isValidUpiId(upi: string): boolean {
  return /^[a-zA-Z0-9.\-_]{2,64}@[a-zA-Z0-9]{2,32}$/.test(upi.trim());
}

export function isValidEmailAddress(email: unknown): email is string {
  if (typeof email !== 'string') return false;
  const trimmed = email.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed) && trimmed.length <= 160;
}

export function validateAndComputeDeckCart(
  rawItems: unknown
): { items: ValidatedLineItem[]; subtotal: number; shipping: number; total: number } | { error: string } {
  if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 20) {
    return { error: 'Shopping bag must contain between 1 and 20 valid items.' };
  }

  const quantityById = new Map<string, number>();
  for (const item of rawItems) {
    const editionId =
      typeof item?.editionId === 'string'
        ? item.editionId.trim()
        : typeof item?.edition?.id === 'string'
        ? item.edition.id.trim()
        : '';
    const spec = AUTHORITATIVE_DECK_EDITIONS[editionId];
    if (!spec) {
      return { error: `Unknown deck edition selected: "${editionId || 'invalid'}".` };
    }
    const rawQty = Number(item?.quantity);
    if (!Number.isInteger(rawQty) || rawQty < 1 || rawQty > 25) {
      return { error: `Quantity for ${spec.name} must be a whole number between 1 and 25.` };
    }
    quantityById.set(editionId, (quantityById.get(editionId) || 0) + rawQty);
  }

  const validatedItems: ValidatedLineItem[] = [];
  let subtotal = 0;

  for (const [editionId, quantity] of quantityById.entries()) {
    const spec = AUTHORITATIVE_DECK_EDITIONS[editionId];
    const lineTotal = spec.price * quantity;
    subtotal += lineTotal;
    validatedItems.push({
      editionId: spec.id,
      name: spec.name,
      unitPrice: spec.price,
      quantity,
      lineTotal,
    });
  }

  const shipping = subtotal >= FREE_SHIPPING_THRESHOLD_USD ? 0 : STANDARD_SHIPPING_FEE_USD;
  const total = subtotal + shipping;

  return {
    items: validatedItems,
    subtotal,
    shipping,
    total,
  };
}

export function validateShippingAddress(
  rawAddress: unknown
): { address: ValidatedShippingAddress } | { error: string } {
  if (!rawAddress || typeof rawAddress !== 'object') {
    return { error: 'Shipping address details are required for physical deck delivery.' };
  }
  const addr = rawAddress as Record<string, unknown>;
  const street = typeof addr.street === 'string' ? addr.street.trim().slice(0, 180) : '';
  const city = typeof addr.city === 'string' ? addr.city.trim().slice(0, 80) : '';
  const state = typeof addr.state === 'string' ? addr.state.trim().slice(0, 80) : '';
  const postalCode = typeof addr.postalCode === 'string' ? addr.postalCode.trim().slice(0, 24) : '';
  const country = typeof addr.country === 'string' ? addr.country.trim().slice(0, 80) : '';

  if (street.length < 4 || city.length < 2 || postalCode.length < 3 || country.length < 2) {
    return {
      error: 'Please enter a complete shipping address (street, city, postal/ZIP code, and country).',
    };
  }

  return {
    address: {
      street,
      city,
      state,
      postalCode,
      country,
    },
  };
}

export function validateDirectPaymentPayload(params: {
  method: PaymentMethodKind;
  cardholderName?: unknown;
  cardNumber?: unknown;
  cardLast4?: unknown;
  cardExpiry?: unknown;
  cardCvc?: unknown;
  cardCvcValid?: unknown;
  upiId?: unknown;
}): { methodLabel: string } | { error: string } {
  const { method, cardholderName, cardNumber, cardLast4, cardExpiry, cardCvc, cardCvcValid, upiId } =
    params;

  if (method === 'upi') {
    const cleanUpi = typeof upiId === 'string' ? upiId.trim() : '';
    if (!isValidUpiId(cleanUpi)) {
      return { error: 'Please enter a valid UPI ID (e.g. name@upi).' };
    }
    return { methodLabel: `UPI (${cleanUpi.slice(0, 30)})` };
  }

  if (method === 'card') {
    const cleanHolder = typeof cardholderName === 'string' ? cardholderName.trim() : '';
    const cleanExp = typeof cardExpiry === 'string' ? cardExpiry.trim() : '';
    const fullDigits = typeof cardNumber === 'string' ? cardNumber.replace(/\D/g, '') : '';
    const cleanLast4 =
      fullDigits.length >= 4
        ? fullDigits.slice(-4)
        : typeof cardLast4 === 'string'
        ? cardLast4.replace(/\D/g, '')
        : '';
    const cvcDigits = typeof cardCvc === 'string' ? cardCvc.replace(/\D/g, '') : '';
    const hasValidCvc =
      cvcDigits.length >= 3 && cvcDigits.length <= 4 ? true : Boolean(cardCvcValid);

    if (!cleanHolder || cleanHolder.length < 2) {
      return { error: 'Please enter the cardholder name.' };
    }
    if (fullDigits.length > 0 && !isValidLuhnCardNumber(fullDigits)) {
      return { error: 'Card number failed validation. Please verify all digits.' };
    }
    if (cleanLast4.length !== 4) {
      return { error: 'Please enter a valid 13-to-19 digit card number.' };
    }
    if (!isValidCardExpiry(cleanExp)) {
      return { error: 'Card expiry must be a valid current or future MM/YY date.' };
    }
    if (!hasValidCvc) {
      return { error: 'Please enter a valid 3 or 4 digit security CVC.' };
    }

    const brand = fullDigits ? detectCardBrand(fullDigits) : 'Card';
    return { methodLabel: `${brand} •••• ${cleanLast4}` };
  }

  return { error: 'Unsupported payment method.' };
}

export function generateOrderNumber(): string {
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `ORD-${new Date().getFullYear()}-${rand}`;
}

export function generateTransactionReference(prefix = 'pay'): string {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}
