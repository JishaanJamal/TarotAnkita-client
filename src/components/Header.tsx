import React from 'react';
import {
  Sparkles,
  ShoppingBag,
  BookOpen,
  Layers,
  Sliders,
  Compass,
  Globe,
  Calendar,
  User as UserIcon,
  UserCheck,
  ShieldCheck,
} from 'lucide-react';
import { CartItem, StaffRoleType, User } from '../types';

interface HeaderProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  cartItems: CartItem[];
  setIsCartOpen: (open: boolean) => void;
  user: User | null;
  staffRole: StaffRoleType | null;
  setIsAuthModalOpen: (open: boolean) => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  cartItems,
  setIsCartOpen,
  user,
  staffRole,
  setIsAuthModalOpen,
}) => {
  const totalCartCount = cartItems.reduce((acc, item) => acc + item.quantity, 0);

  const navItems = [
    { id: 'overview', label: 'Deck Quality', icon: Layers },
    { id: 'shuffle-test', label: 'Shuffle Test', icon: Sliders },
    { id: 'library', label: '78-Card Directory', icon: BookOpen },
    { id: 'reading', label: 'Reading Room', icon: Compass },
    { id: 'oracle-chat', label: 'Google Search Oracle', icon: Globe },
    { id: 'appointment', label: 'Book Reading', icon: Calendar },
    ...(staffRole === 'owner' || staffRole === 'admin'
      ? [
          {
            id: 'vault',
            label: staffRole === 'owner' ? 'Owner Vault' : 'Admin Vault',
            icon: ShieldCheck,
          },
        ]
      : []),
  ];

  return (
    <header className="sticky top-0 z-40 backdrop-blur-md bg-stone-950/90 border-b border-amber-500/20 shadow-xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
        {/* Brand Logo */}
        <button
          onClick={() => setActiveTab('overview')}
          className="flex items-center space-x-3 text-left group focus:outline-none"
        >
          <div className="w-11 h-11 rounded-full bg-gradient-to-tr from-amber-600 via-amber-400 to-amber-200 p-0.5 shadow-md shadow-amber-500/10 group-hover:shadow-amber-500/30 transition-all">
            <div className="w-full h-full rounded-full bg-stone-950 flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-amber-300 group-hover:rotate-12 transition-transform duration-300" />
            </div>
          </div>
          <div>
            <span className="block font-serif text-lg sm:text-xl font-medium tracking-wider text-amber-100 group-hover:text-amber-300 transition-colors">
              ANKITA SWAMI
            </span>
            <span className="block text-xs uppercase tracking-widest text-amber-400/80 font-mono">
              78-Card Tarot Deck
            </span>
          </div>
        </button>

        {/* Desktop Nav */}
        <nav className="hidden lg:flex items-center space-x-1 bg-stone-900/80 p-1.5 rounded-full border border-amber-500/20">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center space-x-1.5 px-3.5 py-2 rounded-full text-xs font-medium tracking-wide transition-all ${
                  isActive
                    ? 'bg-gradient-to-r from-amber-600 to-amber-500 text-stone-950 shadow-md shadow-amber-500/20 font-semibold'
                    : 'text-amber-200/80 hover:text-amber-100 hover:bg-stone-800/60'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right Action: Customer Login / Profile & Cart */}
        <div className="flex items-center space-x-3">
          {/* Login / User Profile Page */}
          <button
            onClick={() => {
              if (user?.isLoggedIn) {
                setActiveTab('profile');
              } else {
                setIsAuthModalOpen(true);
              }
            }}
            className={`flex items-center space-x-1.5 px-3.5 py-2 rounded-full text-xs font-mono transition-all border whitespace-nowrap shrink-0 ${
              activeTab === 'profile'
                ? 'bg-amber-500 border-amber-400 text-stone-950 font-semibold shadow-md shadow-amber-500/20'
                : user?.isLoggedIn
                ? 'bg-amber-500/10 border-amber-400 text-amber-300 hover:bg-amber-500/20'
                : 'bg-stone-900 border-amber-500/30 text-stone-300 hover:text-amber-100 hover:bg-stone-800'
            }`}
            aria-label={user?.isLoggedIn ? 'Open User Profile and Reading History' : 'Login'}
          >
            {user?.isLoggedIn ? (
              <>
                <UserCheck className={`w-3.5 h-3.5 ${activeTab === 'profile' ? 'text-stone-950' : 'text-amber-400'}`} />
                <span className="hidden sm:inline font-medium">{user.name.split(' ')[0]}</span>
              </>
            ) : (
              <>
                <UserIcon className="w-3.5 h-3.5 text-amber-400" />
                <span>Login</span>
              </>
            )}
          </button>

          <button
            onClick={() => setIsCartOpen(true)}
            className="relative p-2.5 rounded-full bg-stone-900 border border-amber-500/30 text-amber-200 hover:text-amber-100 hover:bg-stone-800 transition-colors focus:outline-none"
            aria-label="Shopping Cart"
          >
            <ShoppingBag className="w-5 h-5 text-amber-300" />
            {totalCartCount > 0 && (
              <span className="absolute -top-1 -right-1 bg-amber-500 text-stone-950 font-bold text-xs w-5 h-5 rounded-full flex items-center justify-center border-2 border-stone-950 shadow-sm tabular-nums">
                {totalCartCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Mobile Sub-Nav */}
      <div className="lg:hidden flex items-center space-x-1 bg-stone-900/90 border-t border-amber-500/10 px-3 py-2 overflow-x-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`flex items-center space-x-1 py-1.5 px-3 rounded-lg text-xs font-medium whitespace-nowrap ${
                isActive ? 'bg-amber-500 text-stone-950 font-semibold' : 'text-stone-300 hover:text-amber-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </header>
  );
};
