import React, { useState, useEffect } from 'react';
import {
  X,
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  CheckCircle,
  ArrowRight,
  CreditCard,
  Smartphone,
  Lock,
  AlertCircle,
  Receipt,
  MapPin,
  Copy,
  Check,
  Truck,
} from 'lucide-react';
import { CartItem, OrderRecord, PaymentGatewayConfig, ShippingAddress, User } from '../types';

export const PENDING_STRIPE_ORDER_STORAGE_KEY = 'ankita_pending_stripe_order_v1';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  cartItems: CartItem[];
  user: User | null;
  onUpdateQuantity: (editionId: string, delta: number) => void;
  onRemoveItem: (editionId: string) => void;
  onClearCart: () => void;
  onOrderCompleted?: (order: OrderRecord) => void;
  onViewOrders?: () => void;
}

function isValidLuhnFrontend(digits: string): boolean {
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

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  cartItems,
  user,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
  onOrderCompleted,
  onViewOrders,
}) => {
  const [giftNote, setGiftNote] = useState<string>('');
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);
  const [copiedRef, setCopiedRef] = useState<boolean>(false);

  // Customer & Shipping state
  const [customerName, setCustomerName] = useState<string>(user?.name || '');
  const [customerEmail, setCustomerEmail] = useState<string>(
    user?.email && !user.email.endsWith('@instagram.oauth') ? user.email : ''
  );
  const [street, setStreet] = useState<string>('');
  const [city, setCity] = useState<string>('');
  const [stateRegion, setStateRegion] = useState<string>('');
  const [postalCode, setPostalCode] = useState<string>('');
  const [country, setCountry] = useState<string>('United States');

  // Payment Gateway state
  const [paymentConfig, setPaymentConfig] = useState<PaymentGatewayConfig>({
    stripeConfigured: false,
    currency: 'USD',
    freeShippingThreshold: 60,
    standardShippingFee: 8,
    supportedMethods: ['card', 'upi'],
  });
  const [paymentMethod, setPaymentMethod] = useState<'card' | 'upi' | 'stripe'>('card');
  const [cardholderName, setCardholderName] = useState<string>(user?.name || '');
  const [cardNumber, setCardNumber] = useState<string>('');
  const [cardExpiry, setCardExpiry] = useState<string>('');
  const [cardCvc, setCardCvc] = useState<string>('');
  const [upiId, setUpiId] = useState<string>('');

  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);

  useEffect(() => {
    if (user?.isLoggedIn) {
      setCustomerName((prev) => prev || user.name);
      setCardholderName((prev) => prev || user.name);
      if (user.email && !user.email.endsWith('@instagram.oauth')) {
        setCustomerEmail((prev) => prev || user.email);
      }
    }
  }, [user?.isLoggedIn, user?.name, user?.email]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    fetch('/api/payments/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PaymentGatewayConfig | null) => {
        if (!cancelled && data) {
          setPaymentConfig(data);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isProcessing) {
        setConfirmedOrder(null);
        setCheckoutError(null);
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isProcessing, onClose]);

  if (!isOpen) return null;

  const freeShippingThreshold = paymentConfig.freeShippingThreshold || 60;
  const standardShippingFee = paymentConfig.standardShippingFee || 8;
  const subtotal = cartItems.reduce((acc, item) => acc + item.edition.price * item.quantity, 0);
  const shipping = subtotal >= freeShippingThreshold || subtotal === 0 ? 0 : standardShippingFee;
  const total = subtotal + shipping;
  const amountToFreeShipping = Math.max(0, freeShippingThreshold - subtotal);

  const formatCardNumberInput = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 16);
    return digits.replace(/(.{4})/g, '$1 ').trim();
  };

  const formatExpiryInput = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 4);
    if (digits.length <= 2) return digits;
    return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  };

  const handleCloseDrawer = () => {
    if (isProcessing) return;
    setConfirmedOrder(null);
    setCheckoutError(null);
    onClose();
  };

  const handleCopyReceiptReference = () => {
    if (!confirmedOrder) return;
    const summary = `Ankita Swami Tarot — Receipt ${confirmedOrder.orderNumber}\nPayment Ref: ${confirmedOrder.paymentReference}\nMethod: ${confirmedOrder.paymentMethod}\nTotal Paid: $${confirmedOrder.total}.00 USD\nShip To: ${confirmedOrder.shippingAddress.street}, ${confirmedOrder.shippingAddress.city}, ${confirmedOrder.shippingAddress.postalCode}, ${confirmedOrder.shippingAddress.country}`;
    navigator.clipboard?.writeText(summary).catch(() => {});
    setCopiedRef(true);
    setTimeout(() => setCopiedRef(false), 2000);
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError(null);
    if (cartItems.length === 0) return;

    const trimmedName = customerName.trim();
    const trimmedEmail = customerEmail.trim();
    const cleanAddress: ShippingAddress = {
      street: street.trim(),
      city: city.trim(),
      state: stateRegion.trim(),
      postalCode: postalCode.trim(),
      country: country.trim(),
    };

    if (trimmedName.length < 2 || !trimmedEmail.includes('@')) {
      setCheckoutError('Please enter your full name and a valid email address for your receipt.');
      return;
    }

    if (
      cleanAddress.street.length < 4 ||
      cleanAddress.city.length < 2 ||
      cleanAddress.postalCode.length < 3 ||
      cleanAddress.country.length < 2
    ) {
      setCheckoutError('Please complete your delivery street, city, postal code, and country.');
      return;
    }

    const cardDigits = cardNumber.replace(/\D/g, '');
    const cvcDigits = cardCvc.replace(/\D/g, '');

    if (paymentMethod === 'card') {
      if (!cardholderName.trim()) {
        setCheckoutError('Please enter the cardholder name.');
        return;
      }
      if (!isValidLuhnFrontend(cardDigits)) {
        setCheckoutError('Please enter a valid card number.');
        return;
      }
      if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(cardExpiry.trim())) {
        setCheckoutError('Please enter card expiry in MM/YY format.');
        return;
      }
      if (cvcDigits.length < 3 || cvcDigits.length > 4) {
        setCheckoutError('Please enter a valid 3 or 4 digit CVC.');
        return;
      }
    } else if (paymentMethod === 'upi') {
      if (!/^[a-zA-Z0-9.\-_]{2,}@[a-zA-Z0-9]{2,}$/.test(upiId.trim())) {
        setCheckoutError('Please enter a valid UPI ID (e.g. yourname@upi).');
        return;
      }
    }

    setIsProcessing(true);
    try {
      const res = await fetch('/api/payments/checkout-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'deck_order',
          items: cartItems.map((item) => ({
            editionId: item.edition.id,
            quantity: item.quantity,
          })),
          customerName: trimmedName,
          customerEmail: trimmedEmail,
          shippingAddress: cleanAddress,
          giftNote: giftNote.trim() || undefined,
          paymentMethod,
          cardholderName: cardholderName.trim(),
          cardNumber: cardDigits,
          cardExpiry: cardExpiry.trim(),
          cardCvc: cvcDigits,
          upiId: upiId.trim(),
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        status?: string;
        checkoutUrl?: string;
        sessionId?: string;
        orderId?: string;
        orderNumber?: string;
        items?: OrderRecord['items'];
        subtotal?: number;
        shipping?: number;
        total?: number;
        currency?: 'USD';
        customerName?: string;
        customerEmail?: string;
        shippingAddress?: ShippingAddress;
        giftNote?: string;
        paymentMethod?: string;
        paymentReference?: string;
        gatewayMode?: 'stripe' | 'direct_gateway';
        paidAt?: string;
        error?: string;
      };

      if (!res.ok) {
        setCheckoutError(data.error || `Payment could not be completed (HTTP ${res.status}).`);
        return;
      }

      if (data.status === 'redirect' && data.checkoutUrl) {
        try {
          sessionStorage.setItem(
            PENDING_STRIPE_ORDER_STORAGE_KEY,
            JSON.stringify({
              sessionId: data.sessionId,
              orderNumber: data.orderNumber,
              items: data.items || [],
              subtotal: data.subtotal ?? subtotal,
              shipping: data.shipping ?? shipping,
              total: data.total ?? total,
              customerName: trimmedName,
              customerEmail: trimmedEmail,
              shippingAddress: cleanAddress,
              giftNote: giftNote.trim() || undefined,
            })
          );
        } catch {
          // Ignore storage quota errors
        }
        window.location.href = data.checkoutUrl;
        return;
      }

      const paidAt = data.paidAt || new Date().toISOString();
      const createdOrder: OrderRecord = {
        id: data.orderId || `ord_${Date.now()}`,
        orderNumber: data.orderNumber || `ORD-${Date.now().toString().slice(-6)}`,
        items:
          data.items && data.items.length > 0
            ? data.items
            : cartItems.map((ci) => ({
                editionId: ci.edition.id,
                name: ci.edition.name,
                unitPrice: ci.edition.price,
                quantity: ci.quantity,
                lineTotal: ci.edition.price * ci.quantity,
              })),
        subtotal: data.subtotal ?? subtotal,
        shipping: data.shipping ?? shipping,
        total: data.total ?? total,
        currency: 'USD',
        customerName: data.customerName || trimmedName,
        customerEmail: data.customerEmail || trimmedEmail,
        shippingAddress: data.shippingAddress || cleanAddress,
        giftNote: data.giftNote || (giftNote.trim() || undefined),
        status: 'confirmed',
        paymentStatus: 'paid',
        paymentMethod: data.paymentMethod || 'Card Payment',
        paymentReference: data.paymentReference || `pay_${Date.now()}`,
        gatewayMode: data.gatewayMode || 'direct_gateway',
        paidAt,
        createdAt: paidAt,
      };

      onOrderCompleted?.(createdOrder);
      setConfirmedOrder(createdOrder);
      setGiftNote('');
      setCardNumber('');
      setCardExpiry('');
      setCardCvc('');
      setUpiId('');
      onClearCart();
    } catch (err) {
      setCheckoutError(
        err instanceof Error
          ? err.message
          : 'Unable to reach the payment gateway right now. Your card was not charged.'
      );
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div
      onClick={handleCloseDrawer}
      className="fixed inset-0 z-50 bg-stone-900/65 dark:bg-stone-950/80 backdrop-blur-sm flex justify-end"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Shopping bag and checkout"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-[#faf7f0] dark:bg-stone-900 border-l border-amber-800/20 dark:border-amber-500/20 h-full flex flex-col justify-between p-6 overflow-y-auto text-stone-900 dark:text-amber-50 shadow-2xl"
      >
        {/* Header */}
        <div>
          <div className="flex items-center justify-between pb-4 border-b border-amber-800/15 dark:border-amber-500/20">
            <div className="flex items-center space-x-2">
              <ShoppingBag className="w-5 h-5 text-amber-700 dark:text-amber-400" />
              <h3 className="font-serif text-lg font-medium text-stone-900 dark:text-amber-100">
                {confirmedOrder ? 'Payment Receipt & Confirmation' : 'Shopping Bag & Secure Checkout'}
              </h3>
            </div>
            <button
              type="button"
              onClick={handleCloseDrawer}
              disabled={isProcessing}
              aria-label="Close shopping bag"
              className="p-2 rounded-full text-stone-600 dark:text-stone-400 hover:text-amber-900 dark:hover:text-amber-200 bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/20 disabled:opacity-40"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Items List OR Verified Receipt */}
          {!confirmedOrder ? (
            <div className="space-y-5 pt-5">
              {cartItems.length === 0 ? (
                <div className="text-center py-12 space-y-3 font-mono text-xs text-stone-600 dark:text-stone-400">
                  <p>Your bag is currently empty.</p>
                  <p className="text-[11px] font-light">
                    Explore the Ankita Swami Tarot Deck editions to begin checkout.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Free Shipping Progress */}
                  <div className="p-3 rounded-xl bg-white dark:bg-stone-950/70 border border-amber-800/15 dark:border-amber-500/20 flex items-center gap-2.5 text-xs font-mono">
                    <Truck className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
                    {amountToFreeShipping === 0 ? (
                      <span className="text-emerald-700 dark:text-emerald-400">
                        Free tracked worldwide shipping unlocked.
                      </span>
                    ) : (
                      <span className="text-stone-700 dark:text-stone-300 tabular-nums">
                        Add ${amountToFreeShipping}.00 more for free tracked shipping ($60+).
                      </span>
                    )}
                  </div>

                  {/* Line Items */}
                  {cartItems.map((item) => (
                    <div
                      key={item.edition.id}
                      className="p-4 rounded-2xl bg-white dark:bg-stone-950/80 border border-amber-800/15 dark:border-amber-500/20 flex justify-between items-center shadow-sm dark:shadow-none"
                    >
                      <div className="space-y-1 max-w-[210px]">
                        <h4 className="font-serif text-sm font-medium text-stone-900 dark:text-amber-100">
                          {item.edition.name}
                        </h4>
                        <span className="block font-mono text-xs text-amber-800 dark:text-amber-300 tabular-nums">
                          ${item.edition.price}.00 each · Line ${item.edition.price * item.quantity}.00
                        </span>
                      </div>

                      <div className="flex items-center space-x-2.5">
                        <div className="flex items-center space-x-1.5 bg-[#f4efe4] dark:bg-stone-900 p-1 rounded-full border border-amber-800/20 dark:border-amber-500/20">
                          <button
                            type="button"
                            onClick={() => onUpdateQuantity(item.edition.id, -1)}
                            aria-label={`Decrease ${item.edition.name} quantity`}
                            className="p-1.5 rounded-full text-stone-600 dark:text-stone-400 hover:text-amber-900 dark:hover:text-amber-200"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="font-mono text-xs text-stone-900 dark:text-amber-100 w-5 text-center tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQuantity(item.edition.id, 1)}
                            aria-label={`Increase ${item.edition.name} quantity`}
                            className="p-1.5 rounded-full text-stone-600 dark:text-stone-400 hover:text-amber-900 dark:hover:text-amber-200"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.edition.id)}
                          aria-label={`Remove ${item.edition.name}`}
                          className="p-2 text-stone-500 hover:text-rose-600 dark:hover:text-rose-400"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}

                  {/* Gift Note */}
                  <div className="space-y-1.5 pt-1">
                    <label className="block text-[11px] font-mono text-amber-800 dark:text-amber-300 uppercase">
                      Gift Note or Special Blessing Request (Optional)
                    </label>
                    <textarea
                      rows={2}
                      maxLength={500}
                      placeholder="Add a personalized note for gift delivery..."
                      value={giftNote}
                      onChange={(e) => setGiftNote(e.target.value)}
                      className="w-full p-3 rounded-xl bg-white dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/20 text-xs text-stone-900 dark:text-amber-100 placeholder-stone-500 dark:placeholder-stone-600 focus:outline-none focus:border-amber-600 dark:focus:border-amber-400"
                    />
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* Digital Receipt Confirmation */
            <div className="py-8 space-y-5 animate-fadeIn">
              <div className="text-center space-y-2">
                <div className="w-14 h-14 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 flex items-center justify-center mx-auto border border-emerald-600/30 dark:border-emerald-500/30">
                  <CheckCircle className="w-7 h-7" />
                </div>
                <span className="block font-mono text-[11px] uppercase tracking-widest text-emerald-700 dark:text-emerald-400">
                  Paid · Order Confirmed
                </span>
                <h3 className="font-serif text-2xl font-normal text-stone-900 dark:text-amber-100">
                  {confirmedOrder.orderNumber} — Preparing Shipment
                </h3>
                <p className="text-xs text-stone-700 dark:text-stone-300 font-light">
                  Receipt prepared for{' '}
                  <strong className="text-amber-800 dark:text-amber-300">
                    {confirmedOrder.customerEmail}
                  </strong>
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-white dark:bg-stone-950 border border-amber-800/15 dark:border-amber-500/20 space-y-2.5 text-xs font-mono">
                <div className="flex justify-between items-center pb-2 border-b border-amber-800/10 dark:border-amber-500/10">
                  <span className="text-stone-600 dark:text-stone-400">Transaction Ref:</span>
                  <span className="text-stone-900 dark:text-amber-100 flex items-center gap-1">
                    <Receipt className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                    <span>{confirmedOrder.paymentReference}</span>
                  </span>
                </div>
                <div className="flex justify-between items-center pb-2 border-b border-amber-800/10 dark:border-amber-500/10">
                  <span className="text-stone-600 dark:text-stone-400">Method:</span>
                  <span className="text-stone-900 dark:text-amber-100">
                    {confirmedOrder.paymentMethod}
                  </span>
                </div>
                <div className="space-y-1 pb-2 border-b border-amber-800/10 dark:border-amber-500/10">
                  {confirmedOrder.items.map((item) => (
                    <div key={item.editionId} className="flex justify-between text-stone-700 dark:text-stone-300">
                      <span>
                        {item.quantity}x {item.name}
                      </span>
                      <span className="tabular-nums">${item.lineTotal}.00</span>
                    </div>
                  ))}
                  <div className="flex justify-between text-stone-600 dark:text-stone-400 pt-1">
                    <span>Shipping</span>
                    <span className="tabular-nums">
                      {confirmedOrder.shipping === 0 ? 'FREE' : `$${confirmedOrder.shipping}.00`}
                    </span>
                  </div>
                </div>
                <div className="flex justify-between font-bold text-amber-800 dark:text-amber-300 text-sm">
                  <span>Total Paid (USD)</span>
                  <span className="tabular-nums">${confirmedOrder.total}.00</span>
                </div>
                <div className="pt-2 border-t border-amber-800/10 dark:border-amber-500/10 text-[11px] text-stone-600 dark:text-stone-400">
                  <span className="block uppercase text-[10px] text-amber-800 dark:text-amber-300 mb-0.5">
                    Deliver To:
                  </span>
                  <span>
                    {confirmedOrder.customerName} · {confirmedOrder.shippingAddress.street},{' '}
                    {confirmedOrder.shippingAddress.city}
                    {confirmedOrder.shippingAddress.state ? `, ${confirmedOrder.shippingAddress.state}` : ''}{' '}
                    {confirmedOrder.shippingAddress.postalCode},{' '}
                    {confirmedOrder.shippingAddress.country}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5 justify-center">
                <button
                  type="button"
                  onClick={handleCopyReceiptReference}
                  className="px-4 py-2.5 rounded-full bg-white dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-xs font-mono text-amber-900 dark:text-amber-200 flex items-center gap-1.5"
                >
                  {copiedRef ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                  )}
                  <span>{copiedRef ? 'Receipt Copied' : 'Copy Receipt'}</span>
                </button>

                {onViewOrders && (
                  <button
                    type="button"
                    onClick={() => {
                      handleCloseDrawer();
                      onViewOrders();
                    }}
                    className="px-5 py-2.5 rounded-full bg-white dark:bg-stone-950 border border-amber-800/25 dark:border-amber-500/30 text-xs font-mono text-amber-900 dark:text-amber-200"
                  >
                    View Order History
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleCloseDrawer}
                  className="px-6 py-2.5 rounded-full bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 font-medium text-xs font-mono uppercase hover:brightness-110"
                >
                  Return to Shop
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer & Authoritative Checkout Form */}
        {cartItems.length > 0 && !confirmedOrder && (
          <div className="pt-5 mt-5 border-t border-amber-800/15 dark:border-amber-500/20 space-y-4">
            <div className="space-y-1 text-xs font-mono">
              <div className="flex justify-between text-stone-700 dark:text-stone-300">
                <span>Subtotal:</span>
                <span className="tabular-nums">${subtotal}.00</span>
              </div>
              <div className="flex justify-between text-stone-700 dark:text-stone-300">
                <span>Tracked Shipping:</span>
                <span className="tabular-nums">{shipping === 0 ? 'FREE' : `$${shipping}.00`}</span>
              </div>
              <div className="flex justify-between font-bold text-amber-800 dark:text-amber-300 pt-2 border-t border-amber-800/15 dark:border-amber-500/10 text-sm">
                <span>Total Due (USD):</span>
                <span className="tabular-nums">${total}.00</span>
              </div>
            </div>

            <form onSubmit={handleCheckoutSubmit} className="space-y-3.5">
              {/* Customer Contact */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  placeholder="Full Name *"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-xs text-stone-900 dark:text-amber-100 placeholder-stone-500 focus:outline-none focus:border-amber-600 dark:focus:border-amber-400"
                />
                <input
                  type="email"
                  required
                  placeholder="Email for Receipt *"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-xs text-stone-900 dark:text-amber-100 placeholder-stone-500 focus:outline-none focus:border-amber-600 dark:focus:border-amber-400"
                />
              </div>

              {/* Shipping Address */}
              <div className="space-y-2 p-3.5 rounded-2xl bg-white/80 dark:bg-stone-950/60 border border-amber-800/15 dark:border-amber-500/20">
                <span className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-widest text-amber-800 dark:text-amber-300">
                  <MapPin className="w-3 h-3" />
                  <span>Delivery Address</span>
                </span>
                <input
                  type="text"
                  required
                  placeholder="Street Address & Apt/Suite *"
                  value={street}
                  onChange={(e) => setStreet(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[#faf7f0] dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/25 text-xs text-stone-900 dark:text-amber-100 placeholder-stone-500 focus:outline-none focus:border-amber-600"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    placeholder="City *"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-[#faf7f0] dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/25 text-xs text-stone-900 dark:text-amber-100 placeholder-stone-500 focus:outline-none focus:border-amber-600"
                  />
                  <input
                    type="text"
                    placeholder="State / Province"
                    value={stateRegion}
                    onChange={(e) => setStateRegion(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-[#faf7f0] dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/25 text-xs text-stone-900 dark:text-amber-100 placeholder-stone-500 focus:outline-none focus:border-amber-600"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    placeholder="Postal / ZIP Code *"
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-[#faf7f0] dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/25 text-xs font-mono text-stone-900 dark:text-amber-100 placeholder-stone-500 focus:outline-none focus:border-amber-600"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Country *"
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-[#faf7f0] dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/25 text-xs text-stone-900 dark:text-amber-100 placeholder-stone-500 focus:outline-none focus:border-amber-600"
                  />
                </div>
              </div>

              {/* Payment Method Selector */}
              <div className="space-y-2.5 p-3.5 rounded-2xl bg-white/80 dark:bg-stone-950/60 border border-amber-800/15 dark:border-amber-500/20">
                <span className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-widest text-amber-800 dark:text-amber-300">
                  <Lock className="w-3 h-3" />
                  <span>Payment Method</span>
                </span>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('card')}
                    className={`px-3 py-2 rounded-xl border text-xs font-mono flex items-center gap-1.5 transition-colors ${
                      paymentMethod === 'card'
                        ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 border-amber-700 dark:border-amber-400 font-semibold'
                        : 'bg-[#faf7f0] dark:bg-stone-900 border-amber-800/20 dark:border-amber-500/20 text-stone-700 dark:text-stone-300'
                    }`}
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    <span>Card</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('upi')}
                    className={`px-3 py-2 rounded-xl border text-xs font-mono flex items-center gap-1.5 transition-colors ${
                      paymentMethod === 'upi'
                        ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 border-amber-700 dark:border-amber-400 font-semibold'
                        : 'bg-[#faf7f0] dark:bg-stone-900 border-amber-800/20 dark:border-amber-500/20 text-stone-700 dark:text-stone-300'
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>UPI</span>
                  </button>

                  {paymentConfig.stripeConfigured && (
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('stripe')}
                      className={`px-3 py-2 rounded-xl border text-xs font-mono flex items-center gap-1.5 transition-colors ${
                        paymentMethod === 'stripe'
                          ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 border-amber-700 dark:border-amber-400 font-semibold'
                          : 'bg-[#faf7f0] dark:bg-stone-900 border-amber-800/20 dark:border-amber-500/20 text-stone-700 dark:text-stone-300'
                      }`}
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Stripe</span>
                    </button>
                  )}
                </div>

                {paymentMethod === 'card' ? (
                  <div className="space-y-2 pt-1">
                    <input
                      type="text"
                      required
                      placeholder="Cardholder Name *"
                      value={cardholderName}
                      onChange={(e) => setCardholderName(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl bg-[#faf7f0] dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/25 text-xs text-stone-900 dark:text-amber-100 placeholder-stone-500 focus:outline-none focus:border-amber-600"
                    />
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      placeholder="Card Number (e.g. 4242 4242 4242 4242) *"
                      value={cardNumber}
                      onChange={(e) => setCardNumber(formatCardNumberInput(e.target.value))}
                      className="w-full px-3.5 py-2 rounded-xl bg-[#faf7f0] dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/25 text-xs font-mono text-stone-900 dark:text-amber-100 placeholder-stone-500 focus:outline-none focus:border-amber-600"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        required
                        placeholder="MM/YY *"
                        value={cardExpiry}
                        onChange={(e) => setCardExpiry(formatExpiryInput(e.target.value))}
                        className="w-full px-3.5 py-2 rounded-xl bg-[#faf7f0] dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/25 text-xs font-mono text-stone-900 dark:text-amber-100 placeholder-stone-500 focus:outline-none focus:border-amber-600"
                      />
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        required
                        placeholder="CVC *"
                        value={cardCvc}
                        onChange={(e) => setCardCvc(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        className="w-full px-3.5 py-2 rounded-xl bg-[#faf7f0] dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/25 text-xs font-mono text-stone-900 dark:text-amber-100 placeholder-stone-500 focus:outline-none focus:border-amber-600"
                      />
                    </div>
                  </div>
                ) : paymentMethod === 'upi' ? (
                  <input
                    type="text"
                    required
                    placeholder="Enter UPI ID (e.g. name@upi) *"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-[#faf7f0] dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/25 text-xs font-mono text-stone-900 dark:text-amber-100 placeholder-stone-500 focus:outline-none focus:border-amber-600"
                  />
                ) : (
                  <p className="text-[11px] font-light text-stone-600 dark:text-stone-300 leading-relaxed">
                    You will be redirected to Stripe’s hosted checkout page to securely pay ${total}.00 USD.
                  </p>
                )}
              </div>

              {checkoutError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/80 border border-rose-500/30 text-rose-900 dark:text-rose-200 text-xs font-mono flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  <span>{checkoutError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isProcessing}
                className="w-full py-3.5 rounded-full bg-gradient-to-r from-amber-600 via-amber-500 to-amber-600 dark:from-amber-500 dark:via-amber-400 dark:to-amber-500 text-white dark:text-stone-950 font-medium text-xs tracking-widest uppercase shadow-xl hover:brightness-110 active:scale-95 transition-all flex items-center justify-center space-x-2 disabled:opacity-50"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>
                  {isProcessing
                    ? 'Verifying & Processing...'
                    : paymentMethod === 'stripe'
                    ? `Continue to Stripe ($${total}.00)`
                    : `Pay $${total}.00 & Confirm Order`}
                </span>
                {!isProcessing && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
