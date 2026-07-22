import React, { useState } from 'react';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { DeckOverview } from './components/DeckOverview';
import { ShuffleSimulator } from './components/ShuffleSimulator';
import { CardLibrary } from './components/CardLibrary';
import { ReadingRoom } from './components/ReadingRoom';
import { GroundedOracleChat } from './components/GroundedOracleChat';
import { AppointmentBooking } from './components/AppointmentBooking';
import { DisclaimerBanner } from './components/DisclaimerBanner';
import { AuthModal } from './components/AuthModal';
import { CartDrawer } from './components/CartDrawer';
import { Footer } from './components/Footer';
import { DeckEdition, CartItem, User } from './types';

// Asset paths generated
import deckBoxImg from './assets/images/tarot_deck_box_1784722363335.jpg';
import cardBackImg from './assets/images/tarot_card_back_1784722377964.jpg';

export default function App() {
  const [activeTab, setActiveTab] = useState<string>('overview');
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState<boolean>(false);

  // Customer Auth state
  const [user, setUser] = useState<User | null>({
    id: 'demo_seeker_888',
    name: 'Ankita Seeker',
    email: 'seeker@ankitaswami.com',
    isLoggedIn: true,
  });
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [authReason, setAuthReason] = useState<string | null>(null);

  const handleRequireLogin = (reason: string) => {
    setAuthReason(reason);
    setIsAuthModalOpen(true);
  };

  // Cart operations
  const handleAddToCart = (edition: DeckEdition) => {
    setCartItems((prev) => {
      const existingIndex = prev.findIndex((item) => item.edition.id === edition.id);
      if (existingIndex > -1) {
        const updated = [...prev];
        updated[existingIndex].quantity += 1;
        return updated;
      }
      return [...prev, { edition, quantity: 1 }];
    });
  };

  const handleUpdateQuantity = (editionId: string, delta: number) => {
    setCartItems((prev) => {
      return prev
        .map((item) => {
          if (item.edition.id === editionId) {
            const newQty = item.quantity + delta;
            return newQty > 0 ? { ...item, quantity: newQty } : null;
          }
          return item;
        })
        .filter(Boolean) as CartItem[];
    });
  };

  const handleRemoveItem = (editionId: string) => {
    setCartItems((prev) => prev.filter((item) => item.edition.id !== editionId));
  };

  const handleClearCart = () => {
    setCartItems([]);
  };

  return (
    <div className="min-h-screen bg-stone-950 font-sans text-amber-50 selection:bg-amber-500 selection:text-stone-950 flex flex-col justify-between">
      <div>
        <DisclaimerBanner />
        <Header
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          cartItems={cartItems}
          setIsCartOpen={setIsCartOpen}
          user={user}
          setIsAuthModalOpen={(open) => {
            setAuthReason(null);
            setIsAuthModalOpen(open);
          }}
        />

        {/* Tab Views */}
        <main>
          {activeTab === 'overview' && (
            <>
              <Hero setActiveTab={setActiveTab} deckBoxImage={deckBoxImg} />
              <DeckOverview
                onAddToCart={handleAddToCart}
                setIsCartOpen={setIsCartOpen}
                cardBackImage={cardBackImg}
                deckBoxImage={deckBoxImg}
              />
            </>
          )}

          {activeTab === 'shuffle-test' && (
            <ShuffleSimulator cardBackImage={cardBackImg} />
          )}

          {activeTab === 'library' && (
            <CardLibrary
              cardBackImage={cardBackImg}
              user={user}
              onRequireLogin={handleRequireLogin}
            />
          )}

          {activeTab === 'reading' && (
            <ReadingRoom
              cardBackImage={cardBackImg}
              user={user}
              onRequireLogin={handleRequireLogin}
            />
          )}

          {activeTab === 'oracle-chat' && (
            <GroundedOracleChat />
          )}

          {activeTab === 'appointment' && (
            <AppointmentBooking
              user={user}
              onRequireLogin={handleRequireLogin}
            />
          )}
        </main>
      </div>

      <Footer />

      {/* Auth Modal */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        user={user}
        onLogin={(usr) => setUser(usr)}
        onLogout={() => setUser(null)}
        requiredActionReason={authReason}
      />

      {/* Cart Drawer */}
      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        cartItems={cartItems}
        onUpdateQuantity={handleUpdateQuantity}
        onRemoveItem={handleRemoveItem}
        onClearCart={handleClearCart}
      />
    </div>
  );
}
