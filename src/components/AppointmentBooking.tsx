import React, { useState, useEffect } from 'react';
import { Calendar, Clock, Video, CheckCircle, Sparkles, Phone, Lock, ChevronRight, AlertCircle } from 'lucide-react';
import { AppointmentService, Appointment, User as UserType } from '../types';
import { getLocalDateKey } from '../utils/tarotStorage';

interface AppointmentBookingProps {
  user: UserType | null;
  onRequireLogin: (reason: string) => void;
  appointments?: Appointment[];
  onBookAppointment?: (appointment: Appointment) => void;
}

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
  const [formError, setFormError] = useState<string | null>(null);

  const [confirmedAppointment, setConfirmedAppointment] = useState<Appointment | null>(null);

  useEffect(() => {
    if (user?.isLoggedIn) {
      setCustomerName((prev) => prev || user.name);
      setCustomerEmail((prev) => prev || user.email);
    }
  }, [user?.isLoggedIn, user?.name, user?.email]);

  const handleBookingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!user || !user.isLoggedIn) {
      onRequireLogin('Please log in or register to finalize your reading appointment booking.');
      return;
    }

    if (!selectedDate || selectedDate < todayKey) {
      setFormError('Please select today or a future date for your reading session.');
      return;
    }

    const trimmedName = customerName.trim() || user.name;
    const trimmedEmail = customerEmail.trim() || user.email;
    if (!trimmedName || !trimmedEmail) {
      setFormError('Please provide your name and email address.');
      return;
    }

    const newAppt: Appointment = {
      id: `apt_${Date.now()}`,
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
      status: 'confirmed',
      createdAt: new Date().toISOString(),
    };

    if (onBookAppointment) {
      onBookAppointment(newAppt);
    }
    setConfirmedAppointment(newAppt);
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
          Reserve an exclusive video consultation over Zoom. Every session includes custom card draws, recorded audio, and personalized spiritual guidance.
        </p>

        <div className="pt-2 inline-flex items-center space-x-2 px-4 py-1.5 rounded-full bg-white dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs font-mono shadow-sm dark:shadow-none">
          <Phone className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
          <span>Direct Contact / WhatsApp: <a href="tel:+918209698398" className="font-bold hover:underline text-amber-900 dark:text-amber-200">+91 8209698398</a></span>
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
                        {srv.durationMinutes} Mins • ${srv.price}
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
            {/* Date Selection */}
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
                Sessions are scheduled in Eastern Time (EST). You will receive an automated calendar invitation in your timezone.
              </p>
            </div>

            {/* Time Slot Selection */}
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

          {/* Submit Button */}
          <div className="flex flex-col items-center justify-center space-y-3 pt-2">
            {formError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/80 border border-rose-500/30 text-rose-900 dark:text-rose-200 text-xs font-mono flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <button
              type="submit"
              className="px-10 py-4 rounded-full bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 text-stone-950 font-medium text-xs tracking-widest uppercase shadow-xl shadow-amber-500/20 hover:brightness-110 active:scale-95 transition-all flex items-center space-x-2"
            >
              <Sparkles className="w-4 h-4" />
              <span>Confirm Appointment Booking (${selectedService.price})</span>
            </button>

            {!user?.isLoggedIn && (
              <p className="text-[11px] font-mono text-amber-800 dark:text-amber-400/80 flex items-center space-x-1">
                <Lock className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                <span>Login required to confirm reservation</span>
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
              Reservation Confirmed
            </span>
            <h3 className="font-serif text-3xl font-medium text-stone-900 dark:text-amber-100">
              Your Sanctuary Time with Ankita Swami is Set
            </h3>
            <p className="text-stone-700 dark:text-stone-300 text-xs font-light max-w-lg mx-auto leading-relaxed">
              We look forward to welcoming you into this private spiritual container, <strong className="text-amber-800 dark:text-amber-300">{confirmedAppointment.customerName}</strong>.
            </p>
          </div>

          <div className="max-w-md mx-auto p-5 rounded-2xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/15 dark:border-amber-500/20 text-left space-y-2.5 font-mono text-xs">
            <div className="flex justify-between border-b border-amber-800/10 dark:border-amber-500/10 pb-2">
              <span className="text-stone-600 dark:text-stone-400">Service:</span>
              <span className="text-amber-800 dark:text-amber-300 font-semibold">{confirmedAppointment.serviceName}</span>
            </div>
            <div className="flex justify-between border-b border-amber-800/10 dark:border-amber-500/10 pb-2">
              <span className="text-stone-600 dark:text-stone-400">Date:</span>
              <span className="text-stone-900 dark:text-amber-100">{confirmedAppointment.date}</span>
            </div>
            <div className="flex justify-between border-b border-amber-800/10 dark:border-amber-500/10 pb-2">
              <span className="text-stone-600 dark:text-stone-400">Time:</span>
              <span className="text-stone-900 dark:text-amber-100">{confirmedAppointment.timeSlot}</span>
            </div>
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

          <button
            onClick={() => setConfirmedAppointment(null)}
            className="px-8 py-3 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-stone-800 font-mono text-xs uppercase"
          >
            Book Another Appointment
          </button>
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
                className="p-4 rounded-2xl bg-[#f4efe4] dark:bg-stone-950/80 border border-amber-800/15 dark:border-amber-500/20 space-y-1.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-amber-700 dark:text-amber-400">
                  <span className="tabular-nums">{apt.date} · {apt.timeSlot}</span>
                  <span className="text-emerald-700 dark:text-emerald-400 capitalize">{apt.status}</span>
                </div>
                <h4 className="font-serif text-base text-stone-900 dark:text-amber-100">{apt.serviceName}</h4>
                <p className="text-stone-600 dark:text-stone-400 font-light">
                  Booked for {apt.customerName} ({apt.customerEmail})
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
