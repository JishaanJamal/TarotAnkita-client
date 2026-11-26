import React, { useState } from 'react';
import { X, UserCheck, Key, Mail, User, Sparkles, LogIn, Lock } from 'lucide-react';
import { User as UserType } from '../types';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: UserType | null;
  onLogin: (userData: UserType) => void;
  onLogout: () => void;
  onOpenProfile?: () => void;
  requiredActionReason?: string | null;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  user,
  onLogin,
  onLogout,
  onOpenProfile,
  requiredActionReason,
}) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isRegisterMode, setIsRegisterMode] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;

    const loggedInUser: UserType = {
      id: `usr_${Date.now()}`,
      name: name || email.split('@')[0],
      email: email,
      isLoggedIn: true,
      memberSince: new Date().getFullYear().toString(),
    };

    onLogin(loggedInUser);
    onClose();
  };

  const handleDemoLogin = () => {
    const demoUser: UserType = {
      id: 'demo_seeker_888',
      name: 'Spiritual Seeker',
      email: 'seeker@ankitaswami.com',
      isLoggedIn: true,
      memberSince: '2026',
    };
    onLogin(demoUser);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-stone-950/85 backdrop-blur-md flex items-center justify-center p-4">
      <div className="relative w-full max-w-md rounded-3xl bg-stone-900 border border-amber-500/40 p-6 sm:p-8 space-y-6 shadow-2xl text-amber-50">
        <button
          onClick={onClose}
          className="absolute top-5 right-5 p-2 rounded-full bg-stone-950 text-stone-400 hover:text-amber-200 border border-amber-500/20"
        >
          <X className="w-4 h-4" />
        </button>

        {user?.isLoggedIn ? (
          /* User Profile View */
          <div className="space-y-6 text-center">
            <div className="w-16 h-16 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center justify-center mx-auto">
              <UserCheck className="w-8 h-8" />
            </div>

            <div className="space-y-1">
              <span className="text-[10px] font-mono text-amber-400 uppercase tracking-widest">
                Authenticated Seeker
              </span>
              <h3 className="font-serif text-2xl font-medium text-amber-100">{user.name}</h3>
              <p className="text-xs text-stone-400 font-mono">{user.email}</p>
            </div>

            <div className="p-4 rounded-2xl bg-stone-950 border border-amber-500/20 text-xs text-stone-300 space-y-2 text-left font-light">
              <div className="flex justify-between">
                <span className="text-stone-400">Status:</span>
                <span className="text-amber-300 font-mono">Active Member</span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-400">Live Card Search:</span>
                <span className="text-emerald-400 font-mono">Unlocked ✦</span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-400">Appointment Access:</span>
                <span className="text-emerald-400 font-mono">Unlocked ✦</span>
              </div>
            </div>

            <div className="pt-2 space-y-2.5">
              {onOpenProfile && (
                <button
                  onClick={() => {
                    onClose();
                    onOpenProfile();
                  }}
                  className="w-full py-3 rounded-full bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 text-stone-950 font-medium text-xs uppercase tracking-wider hover:brightness-110"
                >
                  View Profile & Reading History
                </button>
              )}
              <button
                onClick={() => {
                  onLogout();
                  onClose();
                }}
                className="w-full py-3 rounded-full bg-stone-950 border border-rose-500/40 text-rose-300 hover:bg-rose-950/40 font-mono text-xs uppercase"
              >
                Log Out of Account
              </button>
            </div>
          </div>
        ) : (
          /* Login / Register Form */
          <div className="space-y-5">
            <div className="text-center space-y-1.5">
              <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[10px] font-mono uppercase tracking-widest">
                <Sparkles className="w-3 h-3" />
                <span>Customer Login</span>
              </div>
              <h3 className="font-serif text-2xl font-normal text-amber-100">
                {isRegisterMode ? 'Create Seeker Account' : 'Customer Portal Login'}
              </h3>
              <p className="text-xs text-stone-300 font-light">
                Log in to unlock live web search analysis on cards, AI oracle search, and appointment scheduling.
              </p>
            </div>

            {requiredActionReason && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-mono text-center flex items-center justify-center space-x-2">
                <Lock className="w-4 h-4 shrink-0 text-amber-400" />
                <span>{requiredActionReason}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3">
              {isRegisterMode && (
                <div>
                  <label className="block text-[10px] font-mono uppercase text-amber-300 mb-1">Full Name</label>
                  <div className="relative">
                    <User className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-500" />
                    <input
                      type="text"
                      required
                      placeholder="e.g. Elena Vance"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-stone-950 border border-amber-500/30 text-xs text-amber-100 placeholder-stone-600 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[10px] font-mono uppercase text-amber-300 mb-1">Email Address</label>
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-500" />
                  <input
                    type="email"
                    required
                    placeholder="seeker@domain.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-stone-950 border border-amber-500/30 text-xs text-amber-100 placeholder-stone-600 focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase text-amber-300 mb-1">Password</label>
                <div className="relative">
                  <Key className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-500" />
                  <input
                    type="password"
                    required
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-stone-950 border border-amber-500/30 text-xs text-amber-100 placeholder-stone-600 focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3.5 rounded-full bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 text-stone-950 font-medium text-xs tracking-widest uppercase shadow-xl hover:brightness-110 transition-all flex items-center justify-center space-x-2 mt-2"
              >
                <LogIn className="w-4 h-4" />
                <span>{isRegisterMode ? 'Register Account' : 'Sign In To Portal'}</span>
              </button>
            </form>

            <div className="relative flex py-2 items-center">
              <div className="flex-grow border-t border-amber-500/20"></div>
              <span className="flex-shrink mx-3 text-[10px] font-mono text-stone-500 uppercase">OR QUICK ACCESS</span>
              <div className="flex-grow border-t border-amber-500/20"></div>
            </div>

            <button
              type="button"
              onClick={handleDemoLogin}
              className="w-full py-2.5 rounded-full bg-stone-950 border border-amber-500/30 text-amber-300 hover:bg-stone-800 font-mono text-xs uppercase flex items-center justify-center space-x-2"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>One-Click Instant Demo Login</span>
            </button>

            <div className="text-center pt-2">
              <button
                type="button"
                onClick={() => setIsRegisterMode(!isRegisterMode)}
                className="text-xs text-amber-400/80 hover:text-amber-200 underline font-mono"
              >
                {isRegisterMode ? 'Already have an account? Sign In' : "Don't have an account? Register here"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
