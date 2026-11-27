import React, { useState } from 'react';
import { Check, Sparkles, Star, ChevronDown, ChevronUp, ShoppingBag, Truck, Gift, ShieldCheck, Heart } from 'lucide-react';
import { DECK_EDITIONS, FAQS } from '../data/tarotCards';
import { DeckEdition, CartItem } from '../types';

interface DeckOverviewProps {
  onAddToCart: (edition: DeckEdition) => void;
  setIsCartOpen: (open: boolean) => void;
  cardBackImage: string;
  deckBoxImage: string;
}

export const DeckOverview: React.FC<DeckOverviewProps> = ({
  onAddToCart,
  setIsCartOpen,
  cardBackImage,
  deckBoxImage,
}) => {
  const [selectedEdition, setSelectedEdition] = useState<DeckEdition>(DECK_EDITIONS[0]);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [addedNotice, setAddedNotice] = useState<string | null>(null);

  const handleAddToCart = (edition: DeckEdition) => {
    onAddToCart(edition);
    setAddedNotice(`${edition.name} added to cart!`);
    setTimeout(() => setAddedNotice(null), 3000);
  };

  const handleBuyNow = (edition: DeckEdition) => {
    onAddToCart(edition);
    setIsCartOpen(true);
  };

  return (
    <div className="space-y-24 py-12 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto text-stone-900 dark:text-amber-50">
      {/* Toast Notice */}
      {addedNotice && (
        <div className="fixed bottom-6 right-6 z-50 bg-amber-500 text-stone-950 px-6 py-3 rounded-full font-medium text-sm shadow-2xl flex items-center space-x-2 animate-fadeIn">
          <Check className="w-5 h-5" />
          <span>{addedNotice}</span>
        </div>
      )}

      {/* SECTION 1: Product Showcase & Buy Selector */}
      <section id="deck-showcase" className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start scroll-mt-24">
        {/* Gallery Visuals */}
        <div className="lg:col-span-6 space-y-6">
          <div className="relative aspect-[4/3] rounded-3xl overflow-hidden border border-amber-800/20 dark:border-amber-500/30 bg-[#f4efe4] dark:bg-stone-900 shadow-xl dark:shadow-2xl group">
            <img
              src={deckBoxImage}
              alt="Ankita Swami Tarot Deck Box Set"
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              referrerPolicy="no-referrer"
            />
            <div className="absolute top-4 left-4 px-3 py-1.5 rounded-full bg-stone-950/85 backdrop-blur-md border border-amber-500/40 text-xs font-mono text-amber-300">
              ✦ Certified 350 GSM Linen Stock
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="relative aspect-[3/4] rounded-2xl overflow-hidden border border-amber-800/15 dark:border-amber-500/20 bg-[#f4efe4] dark:bg-stone-900 shadow-md">
              <img
                src={cardBackImage}
                alt="Gold Foil Card Back Design"
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
              <div className="absolute bottom-2 left-2 right-2 text-center py-1 bg-stone-950/90 text-[11px] font-mono text-amber-300 rounded-md">
                Gilded Gold Edging
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-white/95 dark:bg-stone-900/80 border border-amber-800/15 dark:border-amber-500/20 shadow-sm dark:shadow-none flex flex-col justify-between space-y-3">
              <div className="space-y-1">
                <span className="text-amber-700 dark:text-amber-400 font-mono text-xs uppercase tracking-widest block">Quality Metric</span>
                <h4 className="font-serif text-lg font-medium text-stone-900 dark:text-amber-100">Zero-Friction Gliding</h4>
                <p className="text-xs text-stone-600 dark:text-stone-300 font-light leading-relaxed">
                  Specialized air-cushion pocket coating ensures cards release smoothly during riffle or overhand shuffles.
                </p>
              </div>

              <div className="pt-2 border-t border-amber-800/10 dark:border-amber-500/10 flex items-center justify-between text-xs text-amber-800 dark:text-amber-300">
                <span>Thickness: 0.38mm</span>
                <span>Flex Snap Back: 100%</span>
              </div>
            </div>
          </div>
        </div>

        {/* Purchase Options */}
        <div className="lg:col-span-6 space-y-8">
          <div>
            <div className="flex items-center space-x-2 text-amber-600 dark:text-amber-400 text-sm mb-2">
              <div className="flex text-amber-500 dark:text-amber-400">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} className="w-4 h-4 fill-amber-500 dark:fill-amber-400" />
                ))}
              </div>
              <span className="font-mono text-xs text-amber-800 dark:text-amber-200">4.98 / 5.0 (342 Verified Readers)</span>
            </div>

            <h2 className="font-serif text-3xl sm:text-4xl font-normal tracking-wide text-stone-900 dark:text-amber-100">
              Ankita Swami 78-Card Tarot Deck
            </h2>

            <p className="text-stone-700 dark:text-stone-300 text-sm sm:text-base font-light mt-3 leading-relaxed">
              Designed specifically to overcome stiff, sticky card stock. Every card feels balanced in your palm, offering fluid movement whether you practice overhand shuffling, riffling, or spreading cards across your altar.
            </p>
          </div>

          {/* Editions Selector */}
          <div className="space-y-4">
            <label className="block text-xs uppercase font-mono tracking-widest text-amber-800 dark:text-amber-300">
              Select Deck Package:
            </label>

            <div className="space-y-3">
              {DECK_EDITIONS.map((ed) => {
                const isSelected = selectedEdition.id === ed.id;
                return (
                  <div
                    key={ed.id}
                    onClick={() => setSelectedEdition(ed)}
                    className={`p-4 rounded-2xl border transition-all cursor-pointer relative ${
                      isSelected
                        ? 'bg-white dark:bg-stone-900 border-amber-600 dark:border-amber-400 shadow-lg shadow-amber-500/10'
                        : 'bg-[#f4efe4]/80 dark:bg-stone-950/60 border-amber-800/15 dark:border-amber-500/20 hover:bg-white dark:hover:bg-stone-900/60'
                    }`}
                  >
                    {ed.popular && (
                      <span className="absolute -top-2.5 right-4 px-3 py-0.5 rounded-full bg-amber-500 text-stone-950 text-[10px] font-bold tracking-wider uppercase">
                        Most Popular
                      </span>
                    )}

                    <div className="flex justify-between items-start">
                      <div>
                        <h4 className="font-serif text-base font-medium text-stone-900 dark:text-amber-100">{ed.name}</h4>
                        <p className="text-xs text-stone-600 dark:text-stone-400 font-light mt-0.5">{ed.description}</p>
                      </div>

                      <div className="text-right shrink-0 ml-4">
                        <span className="font-serif text-lg font-medium text-amber-800 dark:text-amber-300">${ed.price}</span>
                        {ed.originalPrice && (
                          <span className="block text-xs text-stone-500 line-through">${ed.originalPrice}</span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Includes List */}
          <div className="p-5 rounded-2xl bg-white/90 dark:bg-stone-900/70 border border-amber-800/15 dark:border-amber-500/20 shadow-sm dark:shadow-none space-y-3">
            <h5 className="text-xs font-mono uppercase tracking-widest text-amber-800 dark:text-amber-300">Package Includes:</h5>
            <ul className="space-y-2 text-xs text-stone-700 dark:text-stone-300 font-light">
              {selectedEdition.includes.map((inc, i) => (
                <li key={i} className="flex items-start space-x-2">
                  <Check className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <span>{inc}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Action Buttons */}
          <div className="space-y-3 pt-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                onClick={() => handleAddToCart(selectedEdition)}
                className="w-full py-4 rounded-full bg-white dark:bg-stone-900 border border-amber-800/25 dark:border-amber-500/40 text-amber-900 dark:text-amber-200 font-medium text-xs tracking-widest uppercase hover:bg-amber-50 dark:hover:bg-stone-800 dark:hover:text-amber-100 shadow-sm dark:shadow-none transition-all flex items-center justify-center space-x-2"
              >
                <ShoppingBag className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                <span>Add To Bag</span>
              </button>

              <button
                onClick={() => handleBuyNow(selectedEdition)}
                className="w-full py-4 rounded-full bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 text-stone-950 font-medium text-xs tracking-widest uppercase shadow-xl shadow-amber-500/20 hover:brightness-110 active:scale-95 transition-all flex items-center justify-center space-x-2"
              >
                <span>Express Checkout</span>
              </button>
            </div>

            <div className="flex items-center justify-center space-x-6 text-[11px] text-stone-600 dark:text-stone-400 font-mono pt-2">
              <span className="flex items-center space-x-1">
                <Truck className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                <span>Fast Global Shipping</span>
              </span>
              <span className="flex items-center space-x-1">
                <ShieldCheck className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                <span>Lifetime Shuffle Guarantee</span>
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: Craftsmanship Pillars */}
      <section className="space-y-12 bg-[#f3ede1]/80 dark:bg-stone-900/40 p-8 sm:p-12 rounded-3xl border border-amber-800/15 dark:border-amber-500/20 relative overflow-hidden">
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <span className="text-amber-700 dark:text-amber-400 font-mono text-xs uppercase tracking-widest block">Craftsmanship Standards</span>
          <h2 className="font-serif text-3xl font-normal text-stone-900 dark:text-amber-100">
            Why Card Stock & Texture Define Your Reading Flow
          </h2>
          <p className="text-stone-700 dark:text-stone-300 text-sm font-light">
            Ankita Swami tested dozens of paper mills across Europe and Asia to discover the exact GSM, core density, and air-cushion finish that makes shuffling completely effortless.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="p-6 rounded-2xl bg-white/95 dark:bg-stone-950/80 border border-amber-800/15 dark:border-amber-500/20 shadow-sm dark:shadow-none space-y-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 dark:bg-amber-500/10 flex items-center justify-center text-amber-800 dark:text-amber-300 font-mono text-sm font-bold">
              350
            </div>
            <h3 className="font-serif text-lg font-medium text-stone-900 dark:text-amber-100">350 GSM European Linen</h3>
            <p className="text-xs text-stone-600 dark:text-stone-300 font-light leading-relaxed">
              Standard decks use thin 300 GSM card paper that warps after a month. Our 350 GSM linen core preserves structural memory, springing back flat after every reading.
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-white/95 dark:bg-stone-950/80 border border-amber-800/15 dark:border-amber-500/20 shadow-sm dark:shadow-none space-y-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 dark:bg-amber-500/10 flex items-center justify-center text-amber-800 dark:text-amber-300 font-mono text-sm font-bold">
              AIR
            </div>
            <h3 className="font-serif text-lg font-medium text-stone-900 dark:text-amber-100">Velvet Air-Cushion Finish</h3>
            <p className="text-xs text-stone-600 dark:text-stone-300 font-light leading-relaxed">
              Eliminates the sticky drag of glossy laminated cards. Cards glide against each other cleanly like silk, making overhand shuffling and card draws effortless.
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-white/95 dark:bg-stone-950/80 border border-amber-800/15 dark:border-amber-500/20 shadow-sm dark:shadow-none space-y-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 dark:bg-amber-500/10 flex items-center justify-center text-amber-800 dark:text-amber-300 font-mono text-sm font-bold">
              GOLD
            </div>
            <h3 className="font-serif text-lg font-medium text-stone-900 dark:text-amber-100">Heat-Sealed Foil Edges</h3>
            <p className="text-xs text-stone-600 dark:text-stone-300 font-light leading-relaxed">
              Gilded card edges protected by high-temperature vacuum foil transfer. Resists edge wear, chipping, or foil flaking during repetitive deck shuffles.
            </p>
          </div>
        </div>
      </section>

      {/* SECTION 3: Reader Reviews */}
      <section className="space-y-8">
        <div className="text-center space-y-2">
          <span className="text-amber-700 dark:text-amber-400 font-mono text-xs uppercase tracking-widest block">Community Reflections</span>
          <h2 className="font-serif text-3xl font-normal text-stone-900 dark:text-amber-100">Loved by Professional & Daily Tarot Readers</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="p-6 rounded-2xl bg-white/95 dark:bg-stone-900/60 border border-amber-800/15 dark:border-amber-500/20 shadow-sm dark:shadow-none space-y-4">
            <div className="flex text-amber-500 dark:text-amber-400">
              {[...Array(5)].map((_, i) => (
                <Star key={i} className="w-4 h-4 fill-amber-500 dark:fill-amber-400" />
              ))}
            </div>
            <p className="text-xs text-stone-700 dark:text-stone-300 font-light italic leading-relaxed">
              "Finally a deck that doesn't clump together! I do 10+ readings a day and my hands used to get tired from stiff card stock. Ankita Swami’s deck glides like a dream!"
            </p>
            <div className="pt-2 border-t border-amber-800/10 dark:border-amber-500/10">
              <span className="block text-xs font-serif text-amber-900 dark:text-amber-200">Elena Vance</span>
              <span className="block text-[10px] text-stone-500 dark:text-stone-400 font-mono">Professional Intuitive • NYC</span>
            </div>
          </div>

          <div className="p-6 rounded-2xl bg-white/95 dark:bg-stone-900/60 border border-amber-800/15 dark:border-amber-500/20 shadow-sm dark:shadow-none space-y-4">
            <div className="flex text-amber-500 dark:text-amber-400">
              {[...Array(5)].map((_, i) => (
                <Star key={i} className="w-4 h-4 fill-amber-500 dark:fill-amber-400" />
              ))}
            </div>
            <p className="text-xs text-stone-700 dark:text-stone-300 font-light italic leading-relaxed">
              "The gold foil edges are stunning, and the linen texture makes riffle shuffling so satisfying. You can immediately feel the quality difference when holding these cards."
            </p>
            <div className="pt-2 border-t border-amber-800/10 dark:border-amber-500/10">
              <span className="block text-xs font-serif text-amber-900 dark:text-amber-200">Maya Lin</span>
              <span className="block text-[10px] text-stone-500 dark:text-stone-400 font-mono">Tarot Educator & Reader</span>
            </div>
          </div>

          <div className="p-6 rounded-2xl bg-white/95 dark:bg-stone-900/60 border border-amber-800/15 dark:border-amber-500/20 shadow-sm dark:shadow-none space-y-4">
            <div className="flex text-amber-500 dark:text-amber-400">
              {[...Array(5)].map((_, i) => (
                <Star key={i} className="w-4 h-4 fill-amber-500 dark:fill-amber-400" />
              ))}
            </div>
            <p className="text-xs text-stone-700 dark:text-stone-300 font-light italic leading-relaxed">
              "Ankita’s commentary in the guidebook brings so much grounding clarity. Plus, the magnetic box keeps my deck safe during travel."
            </p>
            <div className="pt-2 border-t border-amber-800/10 dark:border-amber-500/10">
              <span className="block text-xs font-serif text-amber-900 dark:text-amber-200">Julian Thorne</span>
              <span className="block text-[10px] text-stone-500 dark:text-stone-400 font-mono">Collector & Practitioner</span>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 4: FAQ Accordion */}
      <section className="max-w-3xl mx-auto space-y-6">
        <div className="text-center space-y-2">
          <span className="text-amber-700 dark:text-amber-400 font-mono text-xs uppercase tracking-widest block">Questions & Answers</span>
          <h2 className="font-serif text-3xl font-normal text-stone-900 dark:text-amber-100">Deck & Shuffling FAQ</h2>
        </div>

        <div className="space-y-3">
          {FAQS.map((faq, index) => {
            const isOpen = openFaq === index;
            return (
              <div
                key={index}
                className="rounded-2xl border border-amber-800/15 dark:border-amber-500/20 bg-white/95 dark:bg-stone-900/70 shadow-sm dark:shadow-none overflow-hidden transition-all"
              >
                <button
                  onClick={() => setOpenFaq(isOpen ? null : index)}
                  className="w-full p-5 text-left flex justify-between items-center focus:outline-none"
                >
                  <span className="font-serif text-sm font-medium text-stone-900 dark:text-amber-100">{faq.question}</span>
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-stone-500 dark:text-stone-400 shrink-0" />
                  )}
                </button>

                {isOpen && (
                  <div className="px-5 pb-5 pt-0 text-xs text-stone-700 dark:text-stone-300 font-light leading-relaxed border-t border-amber-800/10 dark:border-amber-500/10">
                    <p className="mt-2">{faq.answer}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
