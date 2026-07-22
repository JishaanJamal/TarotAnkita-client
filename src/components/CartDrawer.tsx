import React, { useState } from 'react';
import { X, ShoppingBag, Plus, Minus, Trash2, CheckCircle, Truck, ShieldCheck, ArrowRight } from 'lucide-react';
import { CartItem } from '../types';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  cartItems: CartItem[];
  onUpdateQuantity: (editionId: string, delta: number) => void;
  onRemoveItem: (editionId: string) => void;
  onClearCart: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  cartItems,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
}) => {
  const [giftNote, setGiftNote] = useState<string>('');
  const [isCheckoutSubmitted, setIsCheckoutSubmitted] = useState<boolean>(false);
  const [customerName, setCustomerName] = useState<string>('');
  const [customerEmail, setCustomerEmail] = useState<string>('');

  if (!isOpen) return null;

  const subtotal = cartItems.reduce((acc, item) => acc + item.edition.price * item.quantity, 0);
  const shipping = subtotal >= 60 ? 0 : 8;
  const total = subtotal + shipping;

  const handleCheckoutSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName || !customerEmail) return;
    setIsCheckoutSubmitted(true);
  };

  return (
    <div className="fixed inset-0 z-50 bg-stone-950/80 backdrop-blur-sm flex justify-end">
      <div className="w-full max-w-md bg-stone-900 border-l border-amber-500/20 h-full flex flex-col justify-between p-6 overflow-y-auto text-amber-50 shadow-2xl">
        {/* Header */}
        <div>
          <div className="flex items-center justify-between pb-4 border-b border-amber-500/20">
            <div className="flex items-center space-x-2">
              <ShoppingBag className="w-5 h-5 text-amber-400" />
              <h3 className="font-serif text-lg font-medium text-amber-100">Your Shopping Bag</h3>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-full text-stone-400 hover:text-amber-200 bg-stone-950 border border-amber-500/20"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Items List or Checkout Form */}
          {!isCheckoutSubmitted ? (
            <div className="space-y-6 pt-6">
              {cartItems.length === 0 ? (
                <div className="text-center py-12 space-y-3 font-mono text-xs text-stone-400">
                  <p>Your bag is currently empty.</p>
                  <p className="text-[11px] font-light">Explore the Ankita Swami Tarot Deck packages to begin.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {cartItems.map((item) => (
                    <div
                      key={item.edition.id}
                      className="p-4 rounded-2xl bg-stone-950/80 border border-amber-500/20 flex justify-between items-center"
                    >
                      <div className="space-y-1 max-w-[200px]">
                        <h4 className="font-serif text-sm font-medium text-amber-100">{item.edition.name}</h4>
                        <span className="block font-mono text-xs text-amber-300">${item.edition.price} each</span>
                      </div>

                      <div className="flex items-center space-x-3">
                        <div className="flex items-center space-x-2 bg-stone-900 p-1 rounded-full border border-amber-500/20">
                          <button
                            onClick={() => onUpdateQuantity(item.edition.id, -1)}
                            className="p-1 rounded-full text-stone-400 hover:text-amber-200"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="font-mono text-xs text-amber-100 w-4 text-center">{item.quantity}</span>
                          <button
                            onClick={() => onUpdateQuantity(item.edition.id, 1)}
                            className="p-1 rounded-full text-stone-400 hover:text-amber-200"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>

                        <button
                          onClick={() => onRemoveItem(item.edition.id)}
                          className="p-1.5 text-stone-500 hover:text-rose-400"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}

                  {/* Gift Note */}
                  <div className="space-y-1.5 pt-2">
                    <label className="block text-[11px] font-mono text-amber-300 uppercase">
                      Gift Note or Special Blessing Request:
                    </label>
                    <textarea
                      rows={2}
                      placeholder="Add a personalized note for gift delivery..."
                      value={giftNote}
                      onChange={(e) => setGiftNote(e.target.value)}
                      className="w-full p-3 rounded-xl bg-stone-950 border border-amber-500/20 text-xs text-amber-100 placeholder-stone-600 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* Order Success State */
            <div className="py-12 text-center space-y-4">
              <div className="w-16 h-16 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto border border-emerald-500/30">
                <CheckCircle className="w-8 h-8" />
              </div>
              <h3 className="font-serif text-2xl font-normal text-amber-100">Order Confirmed!</h3>
              <p className="text-xs text-stone-300 font-light leading-relaxed">
                Thank you, <span className="text-amber-300 font-medium">{customerName}</span>! Your Ankita Swami Tarot Deck is being hand-wrapped in our magnetic keepsake box. A tracking link has been dispatched to <span className="text-amber-300">{customerEmail}</span>.
              </p>
              <button
                onClick={() => {
                  onClearCart();
                  setIsCheckoutSubmitted(false);
                  onClose();
                }}
                className="mt-4 px-6 py-2.5 rounded-full bg-amber-500 text-stone-950 font-medium text-xs font-mono uppercase"
              >
                Return to Shop
              </button>
            </div>
          )}
        </div>

        {/* Footer & Checkout Form */}
        {cartItems.length > 0 && !isCheckoutSubmitted && (
          <div className="pt-6 border-t border-amber-500/20 space-y-4">
            <div className="space-y-1.5 text-xs font-mono">
              <div className="flex justify-between text-stone-300">
                <span>Subtotal:</span>
                <span>${subtotal}</span>
              </div>
              <div className="flex justify-between text-stone-300">
                <span>Estimated Shipping:</span>
                <span>{shipping === 0 ? 'FREE' : `$${shipping}`}</span>
              </div>
              <div className="flex justify-between font-bold text-amber-300 pt-2 border-t border-amber-500/10 text-sm">
                <span>Total:</span>
                <span>${total}</span>
              </div>
            </div>

            <form onSubmit={handleCheckoutSubmit} className="space-y-3 pt-2">
              <input
                type="text"
                required
                placeholder="Full Name"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-stone-950 border border-amber-500/30 text-xs text-amber-100 placeholder-stone-500 focus:outline-none focus:border-amber-400"
              />
              <input
                type="email"
                required
                placeholder="Email Address"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-stone-950 border border-amber-500/30 text-xs text-amber-100 placeholder-stone-500 focus:outline-none focus:border-amber-400"
              />

              <button
                type="submit"
                className="w-full py-3.5 rounded-full bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 text-stone-950 font-medium text-xs tracking-widest uppercase shadow-xl hover:brightness-110 active:scale-95 transition-all flex items-center justify-center space-x-2"
              >
                <span>Complete Purchase (${total})</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
