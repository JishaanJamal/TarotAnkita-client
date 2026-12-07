import React, { useState, useEffect } from 'react';
import {
  Calendar,
  Clock,
  Video,
  CheckCircle,
  Sparkles,
  Phone,
  Lock,
  ChevronRight,
  AlertCircle,
  CreditCard,
  ShieldAlert,
  Smartphone,
  X,
  Receipt,
} from 'lucide-react';
import { AppointmentService, Appointment, User as UserType } from '../types';
import { getLocalDateKey } from '../utils/tarotStorage';

interface AppointmentBookingProps {
  user: UserType | null;
  onRequireLogin: (reason: string) => void;
  appointments?: Appointment[];
  onBookAppointment?: (appointment: Appointment) => void;
}

const NON_REFUNDABLE_DISCLAIMER =
  'Amount would not refundable in case you are unable to join the call on the slot that you have selected';

const SERVICES: AppointmentService[] = [
  {
    id: 'srv_30min',
    name: '30-Minute Focused Intuitive Reading',
    durationMinutes: 30,
    price: 75,
    description: 'Direct clarity on 1-2 pressing life, career, or relationship questions using the Ankita Swami Tarot Deck.',
  },
  {
    id: 'srv_60min',
    name: '60-Minute Soul Purpose & Life Path Reading',
    durationMinutes: 60,
    price: 135,
    description: 'In-depth 12-card astrological wheel spread mapping your upcoming year, soul lessons, and energetic blocks.',
  },
  {
    id: 'srv_75min',
    name: '75-Minute Relationship & Partnership Alignment',
    durationMinutes: 75,
    price: 180,
    description: 'Dual synastry tarot spread comparing dynamic energetic ties, shared karmic lessons, and future alignment.',
  },
];

const TIME_SLOTS = [
  '10:00 AM EST',
  '11:30 AM EST',
  '02:00 PM EST',
  '04:30 PM EST',
  '06:00 PM EST',
  '08:00 PM EST',
];

export const AppointmentBooking: React.FC<AppointmentBookingProps> = ({
  user,
  onRequireLogin,
  appointments = [],
  onBookAppointment,
}) => {
  const todayKey = getLocalDateKey();
  const [selectedService, setSelectedService] = useState<AppointmentService>(SERVICES[1]);
  const [selectedDate, setSelectedDate] = useState<string>(
    getLocalDateKey(new Date(Date.now() + 86400000 * 2))
  );
  const [selectedTime, setSelectedTime] = useState<string>(TIME_SLOTS[2]);

  const [customerName, setCustomerName] = useState<string>(user?.name || '');
  const [customerEmail, setCustomerEmail] = useState<string>(user?.email || '');
  const [customerPhone, setCustomerPhone] = useState<string>('');
  const [notes, setNotes] = useState<string>('');

  // Online Payment state (required before confirming slot)
  const [paymentMethod, setPaymentMethod] = useState<'card' | 'upi' | 'stripe'>('card');
  const [stripeConfigured, setStripeConfigured] = useState<boolean>(false);
  const [cardholderName, setCardholderName] = useState<string>(user?.name || '');
  const [cardNumber, setCardNumber] = useState<string>('');
  const [cardExpiry, setCardExpiry] = useState<string>('');
  const [cardCvc, setCardCvc] = useState<string>('');
  const [upiId, setUpiId] = useState<string>('');

  const [formError, setFormError] = useState<string | null>(null);
  const [isProcessingPayment, setIsProcessingPayment] = useState<boolean>(false);
  const [showDisclaimerModal, setShowDisclaimerModal] = useState<boolean>(false);
  const [disclaimerMode, setDisclaimerMode] = useState<'confirm-payment' | 'unable-to-join'>('confirm-payment');
  const [disclaimerTargetAppt, setDisclaimerTargetAppt] = useState<{ date: string; timeSlot: string } | null>(null);
  const [confirmedAppointment, setConfirmedAppointment] = useState<Appointment | null>(null);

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
    let cancelled = false;
    fetch('/api/payments/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { stripeConfigured?: boolean } | null) => {
        if (!cancelled && data) {
          setStripeConfigured(Boolean(data.stripeConfigured));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!showDisclaimerModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isProcessingPayment) {
        setShowDisclaimerModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showDisclaimerModal, isProcessingPayment]);

  const formatCardNumberInput = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 16);
    return digits.replace(/(.{4})/g, '$1 ').trim();
  };

  const formatExpiryInput = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 4);
    if (digits.length <= 2) return digits;
    return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  };

  const isValidLuhnCard = (digits: string): boolean => {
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
  };

  const validateBeforePaymentPopup = (): boolean => {
    setFormError(null);

    if (!user || !user.isLoggedIn) {
      onRequireLogin(
        'Please log in with Google, Facebook, Instagram, GitHub, or Email & Password to pay and book your appointment.'
      );
      return false;
    }

    if (!selectedDate || selectedDate < todayKey) {
      setFormError('Please select today or a future date for your reading session.');
      return false;
    }

    const trimmedName = customerName.trim() || user.name;
    const trimmedEmail = customerEmail.trim() || user.email;
    if (!trimmedName || !trimmedEmail || !trimmedEmail.includes('@')) {
      setFormError('Please enter your full name and a valid email address for booking confirmation.');
      return false;
    }

    if (paymentMethod === 'card') {
      const digits = cardNumber.replace(/\D/g, '');
      const cvcDigits = cardCvc.replace(/\D/g, '');
      if (!cardholderName.trim()) {
        setFormError('Please enter the cardholder name.');
        return false;
      }
      if (!isValidLuhnCard(digits)) {
        setFormError('Please enter a valid 13-to-19 digit card number.');
        return false;
      }
      if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(cardExpiry.trim())) {
        setFormError('Please enter card expiry in MM/YY format.');
        return false;
      }
      if (cvcDigits.length < 3 || cvcDigits.length > 4) {
        setFormError('Please enter a valid 3 or 4 digit security CVC.');
        return false;
      }
    } else if (paymentMethod === 'upi') {
      if (!/^[a-zA-Z0-9.\-_]{2,}@[a-zA-Z0-9]{2,}$/.test(upiId.trim())) {
        setFormError('Please enter a valid UPI ID (e.g. yourname@upi).');
        return false;
      }
    }

    return true;
  };

  const handleBookingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateBeforePaymentPopup()) return;

    setDisclaimerMode('confirm-payment');
    setDisclaimerTargetAppt({ date: selectedDate, timeSlot: selectedTime });
    setShowDisclaimerModal(true);
  };

  const handleConfirmPaymentAndBook = async () => {
    setFormError(null);
    setIsProcessingPayment(true);

    const trimmedName = customerName.trim() || user?.name || 'Seeker';
    const trimmedEmail = customerEmail.trim() || user?.email || '';
    const cardDigits = cardNumber.replace(/\D/g, '');
    const cvcDigits = cardCvc.replace(/\D/g, '');

    try {
      const res = await fetch('/api/payments/checkout-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'appointment',
          serviceId: selectedService.id,
          date: selectedDate,
          timeSlot: selectedTime,
          customerName: trimmedName,
          customerEmail: trimmedEmail,
          customerPhone: customerPhone.trim(),
          notes: notes.trim() || undefined,
          paymentMethod,
          cardholderName: cardholderName.trim(),
          cardNumber: cardDigits,
          cardLast4: cardDigits.slice(-4),
          cardExpiry: cardExpiry.trim(),
          cardCvc: cvcDigits,
          cardCvcValid: cvcDigits.length >= 3 && cvcDigits.length <= 4,
          upiId: upiId.trim(),
          nonRefundableAcknowledged: true,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        status?: string;
        checkoutUrl?: string;
        sessionId?: string;
        paymentAmount?: number;
        paymentMethod?: string;
        paymentReference?: string;
        nonRefundableAcknowledged?: boolean;
        paidAt?: string;
        error?: string;
      };

      if (!res.ok) {
        setFormError(data.error || `Payment failed (HTTP ${res.status}).`);
        setShowDisclaimerModal(false);
        return;
      }

      if (data.status === 'redirect' && data.checkoutUrl) {
        try {
          sessionStorage.setItem(
            'ankita_pending_stripe_appointment_v1',
            JSON.stringify({
              sessionId: data.sessionId,
              serviceId: selectedService.id,
              serviceName: selectedService.name,
              durationMinutes: selectedService.durationMinutes,
              price: selectedService.price,
              date: selectedDate,
              timeSlot: selectedTime,
              customerName: trimmedName,
              customerEmail: trimmedEmail,
              customerPhone: customerPhone.trim(),
              notes: notes.trim() || undefined,
            })
          );
        } catch {
          // Ignore storage quota errors
        }
        window.location.href = data.checkoutUrl;
        return;
      }

      const newAppt: Appointment = {
        id: `apt_${Date.now()}`,
        serviceId: selectedService.id,
        serviceName: selectedService.name,
        durationMinutes: selectedService.durationMinutes,
        price: data.paymentAmount ?? selectedService.price,
        date: selectedDate,
        timeSlot: selectedTime,
        customerName: trimmedName,
        customerEmail: trimmedEmail,
        customerPhone: customerPhone.trim(),
        notes: notes.trim() || undefined,
        status: 'confirmed',
        paymentStatus: 'paid',
        paymentAmount: data.paymentAmount ?? selectedService.price,
        paymentMethod: data.paymentMethod || 'Online Payment',
        paymentReference: data.paymentReference || `pay_${Date.now()}`,
        nonRefundableAcknowledged: true,
        paidAt: data.paidAt || new Date().toISOString(),
        createdAt: new Date().toISOString(),
      };

      onBookAppointment?.(newAppt);
      setConfirmedAppointment(newAppt);
      setShowDisclaimerModal(false);
      setCardNumber('');
      setCardExpiry('');
      setCardCvc('');
      setUpiId('');
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Unable to complete online payment right now. Your slot was not charged or booked.'
      );
      setShowDisclaimerModal(false);
    } finally {
      setIsProcessingPayment(false);
    }
  };

  const openUnableToJoinDisclaimer = (appt: { date: string; timeSlot: string }) => {
    setDisclaimerMode('unable-to-join');
    setDisclaimerTargetAppt(appt);
    setShowDisclaimerModal(true);
  };

  return (
    <div className="max-w-5xl mx-auto py-12 px-4 sm:px-6 lg:px-8 space-y-10 text-stone-900 dark:text-amber-50">
      {/* Header */}
      <div className="text-center max-w-2xl mx-auto space-y-3">
        <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-700/25 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs font-mono uppercase tracking-widest">
          <Calendar className="w-3.5 h-3.5" />
          <span>Private 1-on-1 Sanctuary</span>
        </div>
        <h2 className="font-serif text-3xl sm:text-4xl font-normal tracking-wide text-stone-900 dark:text-amber-100">
          Book a Live Reading with Ankita Swami
        </h2>
        <p className="text-stone-700 dark:text-stone-300 text-sm font-light">
          Sign in with Google, Facebook, Instagram, GitHub, or Email & Password, complete online payment, and reserve your 1-on-1 Zoom sanctuary slot.
        </p>

        <div className="pt-2 inline-flex items-center space-x-2 px-4 py-1.5 rounded-full bg-white dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs font-mono shadow-sm dark:shadow-none">
          <Phone className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
          <span>
            Direct Contact / WhatsApp:{' '}
            <a href="tel:+918209698398" className="font-bold hover:underline text-amber-900 dark:text-amber-200">
              +91 8209698398
            </a>
          </span>
        </div>
      </div>

      {!confirmedAppointment ? (
        <form onSubmit={handleBookingSubmit} className="space-y-8">
          {/* Step 1: Select Reading Type */}
          <div className="p-6 sm:p-8 rounded-3xl bg-white/95 dark:bg-stone-900/80 border border-amber-800/15 dark:border-amber-500/20 shadow-lg dark:shadow-none space-y-4">
            <label className="block text-xs uppercase font-mono tracking-widest text-amber-800 dark:text-amber-300">
              1. Choose Session Format:
            </label>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {SERVICES.map((srv) => {
                const isSelected = selectedService.id === srv.id;
                return (
                  <div
                    key={srv.id}
                    onClick={() => setSelectedService(srv)}
                    className={`p-5 rounded-2xl border cursor-pointer transition-all flex flex-col justify-between space-y-3 ${
                      isSelected
                        ? 'bg-amber-500/15 dark:bg-amber-500/10 border-amber-600 dark:border-amber-400 text-stone-900 dark:text-amber-100 shadow-xl shadow-amber-500/10'
                        : 'bg-[#f4efe4]/80 dark:bg-stone-950/60 border-amber-800/15 dark:border-amber-500/20 text-stone-700 dark:text-stone-400 hover:text-stone-900 dark:hover:text-amber-200 hover:bg-[#efe8d8] dark:hover:bg-stone-900'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex justify-between items-start">
                        <span className="font-serif text-base font-medium text-stone-900 dark:text-amber-100">{srv.name}</span>
                      </div>
                      <span className="inline-block text-xs font-mono text-amber-800 dark:text-amber-400 bg-white dark:bg-stone-950 px-2 py-0.5 rounded border border-amber-800/15 dark:border-amber-500/20">
                        {srv.durationMinutes} Mins · ${srv.price}
                      </span>
                      <p className="text-xs text-stone-700 dark:text-stone-300 font-light pt-2 leading-relaxed">{srv.description}</p>
                    </div>

                    <div className="flex items-center text-[11px] font-mono text-amber-800 dark:text-amber-300">
                      <span>{isSelected ? 'Selected ✦' : 'Select Service'}</span>
                      <ChevronRight className="w-3.5 h-3.5 ml-1" />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Step 2 & 3: Date & Time Picker */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
            <div className="md:col-span-6 p-6 rounded-3xl bg-white/95 dark:bg-stone-900/80 border border-amber-800/15 dark:border-amber-500/20 shadow-sm dark:shadow-none space-y-4">
              <label className="block text-xs uppercase font-mono tracking-widest text-amber-800 dark:text-amber-300 flex items-center space-x-2">
                <Calendar className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                <span>2. Select Reading Date:</span>
              </label>
              <input
                type="date"
                required
                min={todayKey}
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="w-full px-4 py-3 rounded-2xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-stone-900 dark:text-amber-100 font-mono text-xs focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
              />
              <p className="text-[11px] text-stone-600 dark:text-stone-400 font-light">
                Sessions are scheduled in Eastern Time (EST). You will receive an automated calendar invitation after payment.
              </p>
            </div>

            <div className="md:col-span-6 p-6 rounded-3xl bg-white/95 dark:bg-stone-900/80 border border-amber-800/15 dark:border-amber-500/20 shadow-sm dark:shadow-none space-y-4">
              <label className="block text-xs uppercase font-mono tracking-widest text-amber-800 dark:text-amber-300 flex items-center space-x-2">
                <Clock className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                <span>3. Available Time Slot:</span>
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {TIME_SLOTS.map((slot) => {
                  const isSelected = selectedTime === slot;
                  return (
                    <button
                      type="button"
                      key={slot}
                      onClick={() => setSelectedTime(slot)}
                      className={`py-2.5 px-3 rounded-xl font-mono text-xs border text-center transition-all ${
                        isSelected
                          ? 'bg-amber-500 text-stone-950 font-bold border-amber-400 shadow-md'
                          : 'bg-[#f4efe4] dark:bg-stone-950 border-amber-800/15 dark:border-amber-500/20 text-stone-700 dark:text-stone-300 hover:text-amber-900 dark:hover:text-amber-200'
                      }`}
                    >
                      {slot}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Step 4: Contact Info & Intention */}
          <div className="p-6 sm:p-8 rounded-3xl bg-white/95 dark:bg-stone-900/80 border border-amber-800/15 dark:border-amber-500/20 shadow-sm dark:shadow-none space-y-4">
            <label className="block text-xs uppercase font-mono tracking-widest text-amber-800 dark:text-amber-300">
              4. Contact & Personal Intention:
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-[10px] font-mono text-stone-600 dark:text-stone-400 uppercase mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  placeholder="Your Full Name"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-xs text-stone-900 dark:text-amber-100 placeholder-stone-500 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-[10px] font-mono text-stone-600 dark:text-stone-400 uppercase mb-1">Email Address *</label>
                <input
                  type="email"
                  required
                  placeholder="name@domain.com"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-xs text-stone-900 dark:text-amber-100 placeholder-stone-500 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-[10px] font-mono text-stone-600 dark:text-stone-400 uppercase mb-1">Phone Number (Optional)</label>
                <input
                  type="tel"
                  placeholder="+1 (555) 000-0000"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-xs text-stone-900 dark:text-amber-100 placeholder-stone-500 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-mono text-stone-600 dark:text-stone-400 uppercase mb-1">
                Primary Question / Intention for Ankita Swami:
              </label>
              <textarea
                rows={3}
                placeholder="Share any background details or specific life areas you would like Ankita to focus on during your session..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full p-3.5 rounded-xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-xs text-stone-900 dark:text-amber-100 placeholder-stone-500 dark:placeholder-stone-600 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
              />
            </div>
          </div>

          {/* Step 5: Online Payment Checkout (Required Before Booking Slot) */}
          <div className="p-6 sm:p-8 rounded-3xl bg-white/95 dark:bg-stone-900/80 border border-amber-800/20 dark:border-amber-500/30 shadow-lg dark:shadow-none space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <label className="block text-xs uppercase font-mono tracking-widest text-amber-800 dark:text-amber-300">
                  5. Online Payment (Required Before Slot Confirmation):
                </label>
                <p className="text-xs text-stone-600 dark:text-stone-400 font-light mt-1">
                  Complete your online payment for <strong>{selectedService.name}</strong> ({selectedDate} at {selectedTime}).
                </p>
              </div>
              <div className="px-4 py-2 rounded-2xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-right shrink-0">
                <span className="block text-[10px] font-mono uppercase text-stone-500 dark:text-stone-400">Amount Due</span>
                <span className="font-serif text-2xl font-semibold text-amber-800 dark:text-amber-300 tabular-nums">
                  ${selectedService.price}.00
                </span>
              </div>
            </div>

            {/* Payment Method Selector */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setPaymentMethod('card')}
                className={`px-4 py-2.5 rounded-xl border text-xs font-mono flex items-center gap-2 transition-colors ${
                  paymentMethod === 'card'
                    ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 border-amber-700 dark:border-amber-400 font-semibold'
                    : 'bg-[#f4efe4] dark:bg-stone-950 border-amber-800/20 dark:border-amber-500/20 text-stone-700 dark:text-stone-300'
                }`}
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>Credit / Debit Card</span>
              </button>

              <button
                type="button"
                onClick={() => setPaymentMethod('upi')}
                className={`px-4 py-2.5 rounded-xl border text-xs font-mono flex items-center gap-2 transition-colors ${
                  paymentMethod === 'upi'
                    ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 border-amber-700 dark:border-amber-400 font-semibold'
                    : 'bg-[#f4efe4] dark:bg-stone-950 border-amber-800/20 dark:border-amber-500/20 text-stone-700 dark:text-stone-300'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>UPI / Instant Online Pay</span>
              </button>

              {stripeConfigured && (
                <button
                  type="button"
                  onClick={() => setPaymentMethod('stripe')}
                  className={`px-4 py-2.5 rounded-xl border text-xs font-mono flex items-center gap-2 transition-colors ${
                    paymentMethod === 'stripe'
                      ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 border-amber-700 dark:border-amber-400 font-semibold'
                      : 'bg-[#f4efe4] dark:bg-stone-950 border-amber-800/20 dark:border-amber-500/20 text-stone-700 dark:text-stone-300'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Stripe Checkout</span>
                </button>
              )}
            </div>

            {paymentMethod === 'card' ? (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                <div className="sm:col-span-5">
                  <label className="block text-[10px] font-mono text-stone-600 dark:text-stone-400 uppercase mb-1">
                    Cardholder Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={cardholderName}
                    onChange={(e) => setCardholderName(e.target.value)}
                    placeholder="Name on Card"
                    className="w-full px-4 py-2.5 rounded-xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-xs text-stone-900 dark:text-amber-100 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-[10px] font-mono text-stone-600 dark:text-stone-400 uppercase mb-1">
                    Card Number *
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    value={cardNumber}
                    onChange={(e) => setCardNumber(formatCardNumberInput(e.target.value))}
                    placeholder="4242 4242 4242 4242"
                    className="w-full px-4 py-2.5 rounded-xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-xs font-mono text-stone-900 dark:text-amber-100 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-mono text-stone-600 dark:text-stone-400 uppercase mb-1">
                    Expiry *
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    value={cardExpiry}
                    onChange={(e) => setCardExpiry(formatExpiryInput(e.target.value))}
                    placeholder="MM/YY"
                    className="w-full px-4 py-2.5 rounded-xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-xs font-mono text-stone-900 dark:text-amber-100 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-mono text-stone-600 dark:text-stone-400 uppercase mb-1">
                    CVC *
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    required
                    value={cardCvc}
                    onChange={(e) => setCardCvc(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="123"
                    className="w-full px-4 py-2.5 rounded-xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-xs font-mono text-stone-900 dark:text-amber-100 focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>
            ) : paymentMethod === 'upi' ? (
              <div className="max-w-sm">
                <label className="block text-[10px] font-mono text-stone-600 dark:text-stone-400 uppercase mb-1">
                  UPI ID *
                </label>
                <input
                  type="text"
                  required
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="yourname@upi"
                  className="w-full px-4 py-2.5 rounded-xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-xs font-mono text-stone-900 dark:text-amber-100 focus:outline-none focus:border-amber-500"
                />
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 text-xs text-stone-700 dark:text-stone-300 font-light">
                After acknowledging the slot attendance disclaimer, you will be redirected to Stripe Checkout to pay ${selectedService.price}.00 securely.
              </div>
            )}

            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-700/25 dark:border-amber-500/30 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
              <ShieldAlert className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <span className="font-mono font-semibold block">Attendance & Refund Policy:</span>
                <p className="font-light">{NON_REFUNDABLE_DISCLAIMER}</p>
              </div>
            </div>
          </div>

          {/* Submit Button */}
          <div className="flex flex-col items-center justify-center space-y-3 pt-2">
            {formError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/80 border border-rose-500/30 text-rose-900 dark:text-rose-200 text-xs font-mono flex items-center space-x-2 max-w-lg">
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isProcessingPayment}
              className="px-10 py-4 rounded-full bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 text-stone-950 font-medium text-xs tracking-widest uppercase shadow-xl shadow-amber-500/20 hover:brightness-110 active:scale-95 transition-all flex items-center space-x-2 disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              <span>Proceed to Pay ${selectedService.price} & Book Slot</span>
            </button>

            {!user?.isLoggedIn && (
              <p className="text-[11px] font-mono text-amber-800 dark:text-amber-400/80 flex items-center space-x-1">
                <Lock className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                <span>Login with Google, Facebook, Instagram, GitHub, or Email required to pay & reserve</span>
              </p>
            )}
          </div>
        </form>
      ) : (
        /* Confirmation View */
        <div className="p-8 sm:p-12 rounded-3xl bg-white dark:bg-stone-900 border border-amber-800/25 dark:border-amber-500/40 text-center space-y-6 shadow-2xl animate-fadeIn">
          <div className="w-20 h-20 rounded-full bg-emerald-500/15 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 flex items-center justify-center mx-auto border border-emerald-600/30 dark:border-emerald-500/40">
            <CheckCircle className="w-10 h-10" />
          </div>

          <div className="space-y-2">
            <span className="text-amber-700 dark:text-amber-400 font-mono text-xs uppercase tracking-widest block">
              Payment Complete · Reservation Confirmed
            </span>
            <h3 className="font-serif text-3xl font-medium text-stone-900 dark:text-amber-100">
              Your Sanctuary Time with Ankita Swami is Set
            </h3>
            <p className="text-stone-700 dark:text-stone-300 text-xs font-light max-w-lg mx-auto leading-relaxed">
              We look forward to welcoming you into this private spiritual container,{' '}
              <strong className="text-amber-800 dark:text-amber-300">{confirmedAppointment.customerName}</strong>.
            </p>
          </div>

          <div className="max-w-md mx-auto p-5 rounded-2xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/15 dark:border-amber-500/20 text-left space-y-2.5 font-mono text-xs">
            <div className="flex justify-between border-b border-amber-800/10 dark:border-amber-500/10 pb-2">
              <span className="text-stone-600 dark:text-stone-400">Service:</span>
              <span className="text-amber-800 dark:text-amber-300 font-semibold text-right">{confirmedAppointment.serviceName}</span>
            </div>
            <div className="flex justify-between border-b border-amber-800/10 dark:border-amber-500/10 pb-2">
              <span className="text-stone-600 dark:text-stone-400">Date & Slot:</span>
              <span className="text-stone-900 dark:text-amber-100">{confirmedAppointment.date} · {confirmedAppointment.timeSlot}</span>
            </div>
            <div className="flex justify-between border-b border-amber-800/10 dark:border-amber-500/10 pb-2">
              <span className="text-stone-600 dark:text-stone-400">Paid Online:</span>
              <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                ${confirmedAppointment.paymentAmount ?? confirmedAppointment.price}.00 ({confirmedAppointment.paymentMethod || 'Paid'})
              </span>
            </div>
            {confirmedAppointment.paymentReference && (
              <div className="flex justify-between border-b border-amber-800/10 dark:border-amber-500/10 pb-2">
                <span className="text-stone-600 dark:text-stone-400">Payment Ref:</span>
                <span className="text-stone-900 dark:text-amber-100 flex items-center gap-1">
                  <Receipt className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                  <span>{confirmedAppointment.paymentReference}</span>
                </span>
              </div>
            )}
            <div className="flex justify-between border-b border-amber-800/10 dark:border-amber-500/10 pb-2">
              <span className="text-stone-600 dark:text-stone-400">Location:</span>
              <span className="text-emerald-700 dark:text-emerald-400 flex items-center space-x-1">
                <Video className="w-3.5 h-3.5" />
                <span>Private Zoom Video Sanctuary</span>
              </span>
            </div>
            <div className="flex justify-between pt-1">
              <span className="text-stone-600 dark:text-stone-400">Confirmation Sent To:</span>
              <span className="text-amber-800 dark:text-amber-300">{confirmedAppointment.customerEmail}</span>
            </div>
          </div>

          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() =>
                openUnableToJoinDisclaimer({
                  date: confirmedAppointment.date,
                  timeSlot: confirmedAppointment.timeSlot,
                })
              }
              className="px-5 py-3 rounded-full bg-amber-500/10 border border-amber-700/30 dark:border-amber-500/35 text-amber-900 dark:text-amber-200 hover:bg-amber-500/20 font-mono text-xs flex items-center gap-1.5"
            >
              <ShieldAlert className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
              <span>Unable to join call?</span>
            </button>

            <button
              type="button"
              onClick={() => setConfirmedAppointment(null)}
              className="px-8 py-3 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-stone-800 font-mono text-xs uppercase"
            >
              Book Another Appointment
            </button>
          </div>
        </div>
      )}

      {/* Saved Reservations List */}
      {appointments.length > 0 && (
        <section className="rounded-3xl bg-white/95 dark:bg-stone-900/75 border border-amber-800/15 dark:border-amber-500/20 p-6 sm:p-8 space-y-4 shadow-sm dark:shadow-none">
          <div className="space-y-1">
            <span className="text-xs font-mono text-amber-700 dark:text-amber-400 uppercase tracking-widest block">
              Saved Reservations
            </span>
            <h3 className="font-serif text-2xl font-normal text-stone-900 dark:text-amber-100">
              Your Scheduled Sessions
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {appointments.map((apt) => (
              <div
                key={apt.id}
                className="p-4 rounded-2xl bg-[#f4efe4] dark:bg-stone-950/80 border border-amber-800/15 dark:border-amber-500/20 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-amber-700 dark:text-amber-400">
                  <span className="tabular-nums">{apt.date} · {apt.timeSlot}</span>
                  <span className="text-emerald-700 dark:text-emerald-400 capitalize">
                    {apt.paymentStatus === 'paid' ? `Paid $${apt.paymentAmount ?? apt.price}` : apt.status}
                  </span>
                </div>
                <h4 className="font-serif text-base text-stone-900 dark:text-amber-100">{apt.serviceName}</h4>
                <p className="text-stone-600 dark:text-stone-400 font-light">
                  Booked for {apt.customerName} ({apt.customerEmail})
                </p>
                {apt.paymentReference && (
                  <p className="text-[11px] font-mono text-stone-500 dark:text-stone-400">
                    Ref: {apt.paymentReference} · {apt.paymentMethod || 'Online Payment'}
                  </p>
                )}
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => openUnableToJoinDisclaimer({ date: apt.date, timeSlot: apt.timeSlot })}
                    className="inline-flex items-center gap-1.5 text-[11px] font-mono text-amber-800 dark:text-amber-300 hover:underline"
                  >
                    <ShieldAlert className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                    <span>Unable to join call?</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Mandatory Non-Refundable Slot Disclaimer Popup Modal */}
      {showDisclaimerModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="slot-disclaimer-heading"
          onClick={() => {
            if (!isProcessingPayment) setShowDisclaimerModal(false);
          }}
          className="fixed inset-0 z-50 bg-stone-900/70 dark:bg-stone-950/85 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md rounded-3xl bg-[#faf7f0] dark:bg-stone-900 border border-amber-700/35 dark:border-amber-500/45 p-6 sm:p-8 space-y-5 shadow-2xl text-stone-900 dark:text-amber-50"
          >
            <button
              type="button"
              onClick={() => {
                if (!isProcessingPayment) setShowDisclaimerModal(false);
              }}
              aria-label="Close disclaimer dialog"
              className="absolute top-5 right-5 p-2 rounded-full bg-[#f4efe4] dark:bg-stone-950 text-stone-600 dark:text-stone-400 border border-amber-800/20 dark:border-amber-500/20"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="w-14 h-14 rounded-full bg-amber-500/15 border border-amber-700/30 dark:border-amber-500/40 flex items-center justify-center mx-auto">
              <ShieldAlert className="w-7 h-7 text-amber-700 dark:text-amber-300" />
            </div>

            <div className="text-center space-y-2">
              <span className="text-[10px] font-mono uppercase tracking-widest text-amber-700 dark:text-amber-400 block">
                Important Slot Attendance Disclaimer
              </span>
              <h3 id="slot-disclaimer-heading" className="font-serif text-2xl font-medium text-stone-900 dark:text-amber-100">
                {disclaimerMode === 'confirm-payment'
                  ? 'Confirm Slot Policy & Pay Online'
                  : 'Unable to Join Call Policy'}
              </h3>
              {disclaimerTargetAppt && (
                <p className="text-xs font-mono text-stone-600 dark:text-stone-400">
                  Selected Slot: {disclaimerTargetAppt.date} · {disclaimerTargetAppt.timeSlot}
                </p>
              )}
            </div>

            <div className="p-4 rounded-2xl bg-amber-500/15 dark:bg-amber-500/10 border border-amber-700/35 dark:border-amber-400/40 text-center">
              <p className="font-serif text-base font-medium text-stone-900 dark:text-amber-100 leading-relaxed">
                "{NON_REFUNDABLE_DISCLAIMER}"
              </p>
            </div>

            {disclaimerMode === 'confirm-payment' ? (
              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => void handleConfirmPaymentAndBook()}
                  disabled={isProcessingPayment}
                  className="w-full py-3.5 rounded-full bg-gradient-to-r from-amber-600 via-amber-500 to-amber-600 dark:from-amber-500 dark:via-amber-400 dark:to-amber-500 text-white dark:text-stone-950 font-medium text-xs uppercase tracking-wider hover:brightness-110 disabled:opacity-50"
                >
                  {isProcessingPayment
                    ? 'Processing Online Payment...'
                    : `I Acknowledge & Pay $${selectedService.price}.00`}
                </button>
                <button
                  type="button"
                  onClick={() => setShowDisclaimerModal(false)}
                  disabled={isProcessingPayment}
                  className="w-full py-2.5 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/25 text-xs font-mono text-stone-700 dark:text-stone-300"
                >
                  Cancel & Change Slot
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowDisclaimerModal(false)}
                className="w-full py-3 rounded-full bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 font-medium text-xs uppercase tracking-wider hover:brightness-110"
              >
                I Understand
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
