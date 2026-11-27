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
  Sun,
  Moon,
} from 'lucide-react';
import { CartItem, StaffRoleType, UiThemeMode, User } from '../types';

interface HeaderProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  cartItems: CartItem[];
  setIsCartOpen: (open: boolean) => void;
  user: User | null;
  staffRole: StaffRoleType | null;
  uiTheme: UiThemeMode;
  onToggleUiTheme: () => void;
  setIsAuthModalOpen: (open: boolean) => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  cartItems,
  setIsCartOpen,
  user,
  staffRole,
  uiTheme,
  onToggleUiTheme,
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
    <header className="sticky top-0 z-40 backdrop-blur-md bg-[#faf7f0]/90 dark:bg-stone-950/90 border-b border-amber-800/15 dark:border-amber-500/20 shadow-sm dark:shadow-xl transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between gap-3">
        {/* Brand Logo */}
        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className="flex items-center space-x-3 text-left group focus:outline-none shrink-0"
        >
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-gradient-to-tr from-amber-600 via-amber-400 to-amber-200 p-0.5 shadow-md shadow-amber-500/10 group-hover:shadow-amber-500/30 transition-all shrink-0">
            <div className="w-full h-full rounded-full bg-white dark:bg-stone-950 flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-amber-700 dark:text-amber-300 group-hover:rotate-12 transition-transform duration-300" />
            </div>
          </div>
          <div className="whitespace-nowrap">
            <span className="block font-serif text-lg sm:text-xl font-medium tracking-wider text-stone-900 dark:text-amber-100 group-hover:text-amber-700 dark:group-hover:text-amber-300 transition-colors">
              ANKITA SWAMI
            </span>
            <span className="block text-xs uppercase tracking-widest text-amber-700 dark:text-amber-400/80 font-mono">
              78-Card Tarot Deck
            </span>
          </div>
        </button>

        {/* Desktop Nav */}
        <nav className="hidden lg:flex items-center space-x-1 bg-white/80 dark:bg-stone-900/80 p-1.5 rounded-full border border-amber-800/15 dark:border-amber-500/20">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                type="button"
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center space-x-1.5 px-3 py-2 rounded-full text-xs font-medium tracking-wide transition-all whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-gradient-to-r from-amber-600 to-amber-500 text-stone-950 shadow-md shadow-amber-500/20 font-semibold'
                    : 'text-stone-700 hover:text-stone-950 hover:bg-amber-500/10 dark:text-amber-200/80 dark:hover:text-amber-100 dark:hover:bg-stone-800/60'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right Actions: Theme Switch, Login / Profile & Cart */}
        <div className="flex items-center space-x-2 shrink-0">
          {/* Global UI Theme Toggle ('Stone' Dark vs 'Celestial' Light) */}
          <button
            type="button"
            onClick={onToggleUiTheme}
            aria-label={
              uiTheme === 'stone'
                ? 'Switch to Celestial light mode'
                : 'Switch to Stone dark mode'
            }
            title={
              uiTheme === 'stone'
                ? 'Stone Dark Mode (click for Celestial Light Mode)'
                : 'Celestial Light Mode (click for Stone Dark Mode)'
            }
            className="flex items-center space-x-1.5 px-3 py-2 rounded-full text-xs font-mono border bg-white border-amber-800/20 text-stone-800 hover:bg-amber-50 dark:bg-stone-900 dark:border-amber-500/30 dark:text-amber-200 dark:hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            {uiTheme === 'stone' ? (
              <>
                <Moon className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="hidden sm:inline">Stone</span>
              </>
            ) : (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span className="hidden sm:inline">Celestial</span>
              </>
            )}
          </button>

          {/* Login / User Profile Page */}
          <button
            type="button"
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
                ? 'bg-amber-500/15 border-amber-700/30 text-amber-900 hover:bg-amber-500/25 dark:bg-amber-500/10 dark:border-amber-400 dark:text-amber-300 dark:hover:bg-amber-500/20'
                : 'bg-white border-amber-800/20 text-stone-800 hover:bg-amber-50 dark:bg-stone-900 dark:border-amber-500/30 dark:text-stone-300 dark:hover:text-amber-100 dark:hover:bg-stone-800'
            }`}
            aria-label={user?.isLoggedIn ? 'Open User Profile and Reading History' : 'Login'}
          >
            {user?.isLoggedIn ? (
              <>
                <UserCheck
                  className={`w-3.5 h-3.5 ${
                    activeTab === 'profile'
                      ? 'text-stone-950'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}
                />
                <span className="hidden sm:inline font-medium">{user.name.split(' ')[0]}</span>
              </>
            ) : (
              <>
                <UserIcon className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                <span>Login</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setIsCartOpen(true)}
            className="relative p-2.5 rounded-full bg-white border border-amber-800/20 text-amber-800 hover:bg-amber-50 dark:bg-stone-900 dark:border-amber-500/30 dark:text-amber-200 dark:hover:text-amber-100 dark:hover:bg-stone-800 transition-colors focus:outline-none"
            aria-label="Shopping Cart"
          >
            <ShoppingBag className="w-5 h-5 text-amber-700 dark:text-amber-300" />
            {totalCartCount > 0 && (
              <span className="absolute -top-1 -right-1 bg-amber-500 text-stone-950 font-bold text-xs w-5 h-5 rounded-full flex items-center justify-center border-2 border-[#faf7f0] dark:border-stone-950 shadow-sm tabular-nums">
                {totalCartCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Mobile Sub-Nav */}
      <div className="lg:hidden flex items-center space-x-1 bg-[#f4efe4]/95 dark:bg-stone-900/90 border-t border-amber-800/10 dark:border-amber-500/10 px-3 py-2 overflow-x-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              type="button"
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`flex items-center space-x-1 py-1.5 px-3 rounded-lg text-xs font-medium whitespace-nowrap ${
                isActive
                  ? 'bg-amber-500 text-stone-950 font-semibold'
                  : 'text-stone-700 hover:text-amber-900 dark:text-stone-300 dark:hover:text-amber-200'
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
