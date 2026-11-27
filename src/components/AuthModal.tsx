import React, { useState, useEffect } from 'react';
import {
  X,
  UserCheck,
  Sparkles,
  LogIn,
  Lock,
  ShieldCheck,
  AlertCircle,
  KeyRound,
} from 'lucide-react';
import { User as UserType } from '../types';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: UserType | null;
  onGoogleLogin: () => Promise<void>;
  onClaimOwnerAccess: () => Promise<{ claimed: boolean; message: string }>;
  onLogout: () => Promise<void>;
  onOpenProfile?: () => void;
  onOpenVault?: () => void;
  requiredActionReason?: string | null;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  user,
  onGoogleLogin,
  onClaimOwnerAccess,
  onLogout,
  onOpenProfile,
  onOpenVault,
  requiredActionReason,
}) => {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [claimMessage, setClaimMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setAuthError(null);
    setClaimMessage(null);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isPrivilegedStaff = user?.role === 'owner' || user?.role === 'admin';
  const roleLabel =
    user?.role === 'owner'
      ? 'Website Owner · Ankita Swami'
      : user?.role === 'admin'
      ? 'Admin · Jamal Ahmed'
      : 'Authenticated Seeker';

  const handleGoogleSignIn = async () => {
    setIsSubmitting(true);
    setAuthError(null);
    try {
      await onGoogleLogin();
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to complete Google sign-in.';
      setAuthError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClaimOwner = async () => {
    setIsSubmitting(true);
    setAuthError(null);
    setClaimMessage(null);
    try {
      const result = await onClaimOwnerAccess();
      setClaimMessage(result.message);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Your Google email is not currently authorized for Website Owner access.';
      setAuthError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    setIsSubmitting(true);
    try {
      await onLogout();
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-stone-900/65 dark:bg-stone-950/85 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md rounded-3xl bg-[#faf7f0] dark:bg-stone-900 border border-amber-800/25 dark:border-amber-500/40 p-6 sm:p-8 space-y-6 shadow-2xl text-stone-900 dark:text-amber-50"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close account modal"
          className="absolute top-5 right-5 p-2 rounded-full bg-[#f4efe4] dark:bg-stone-950 text-stone-600 dark:text-stone-400 hover:text-amber-900 dark:hover:text-amber-200 border border-amber-800/20 dark:border-amber-500/20"
        >
          <X className="w-4 h-4" />
        </button>

        {user?.isLoggedIn ? (
          <div className="space-y-6 text-center">
            <div className="w-16 h-16 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-700/30 dark:border-amber-500/40 flex items-center justify-center mx-auto">
              {isPrivilegedStaff ? (
                <ShieldCheck className="w-8 h-8 text-amber-800 dark:text-amber-300" />
              ) : (
                <UserCheck className="w-8 h-8 text-amber-800 dark:text-amber-300" />
              )}
            </div>

            <div className="space-y-1">
              <span className="text-[10px] font-mono text-amber-700 dark:text-amber-400 uppercase tracking-widest">
                {roleLabel}
              </span>
              <h3 className="font-serif text-2xl font-medium text-stone-900 dark:text-amber-100">{user.name}</h3>
              <p className="text-xs text-stone-600 dark:text-stone-400 font-mono">{user.email}</p>
            </div>

            <div className="p-4 rounded-2xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/15 dark:border-amber-500/20 text-xs text-stone-700 dark:text-stone-300 space-y-2 text-left font-light">
              <div className="flex justify-between">
                <span className="text-stone-600 dark:text-stone-400">Live Card Search:</span>
                <span className="text-emerald-700 dark:text-emerald-400 font-mono">Unlocked</span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-600 dark:text-stone-400">Appointment Access:</span>
                <span className="text-emerald-700 dark:text-emerald-400 font-mono">Unlocked</span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-600 dark:text-stone-400">Complete Lore & Patterns:</span>
                <span className={`font-mono ${isPrivilegedStaff ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-800 dark:text-amber-300/80'}`}>
                  {isPrivilegedStaff ? 'Owner / Admin Unlocked' : 'Owner & Admin Only'}
                </span>
              </div>
            </div>

            {claimMessage && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-600/30 dark:border-emerald-500/30 text-emerald-900 dark:text-emerald-200 text-xs font-mono">
                {claimMessage}
              </div>
            )}

            {authError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/80 border border-rose-500/30 text-rose-900 dark:text-rose-200 text-xs font-mono flex items-center gap-2 text-left">
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            <div className="pt-2 space-y-2.5">
              {isPrivilegedStaff && onOpenVault && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenVault();
                  }}
                  className="w-full py-3 rounded-full bg-gradient-to-r from-amber-600 via-amber-500 to-amber-600 dark:from-amber-500 dark:via-amber-400 dark:to-amber-500 text-white dark:text-stone-950 font-medium text-xs uppercase tracking-wider hover:brightness-110"
                >
                  Open Owner & Admin Lore Vault
                </button>
              )}

              {!isPrivilegedStaff && (
                <button
                  type="button"
                  onClick={handleClaimOwner}
                  disabled={isSubmitting}
                  className="w-full py-2.5 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/25 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-stone-800 font-mono text-xs flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <KeyRound className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                  <span>Verify Website Owner Access (Ankita Swami)</span>
                </button>
              )}

              {onOpenProfile && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenProfile();
                  }}
                  className="w-full py-3 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/25 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-stone-800 font-medium text-xs uppercase tracking-wider"
                >
                  View Profile & Reading History
                </button>
              )}

              <button
                type="button"
                onClick={handleSignOut}
                disabled={isSubmitting}
                className="w-full py-3 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-rose-600/35 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-mono text-xs uppercase disabled:opacity-50"
              >
                Sign Out
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="text-center space-y-2">
              <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-700/25 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 text-[10px] font-mono uppercase tracking-widest">
                <Sparkles className="w-3 h-3" />
                <span>Verified Account Access</span>
              </div>
              <h3 className="font-serif text-2xl font-normal text-stone-900 dark:text-amber-100">
                Sign In with Google
              </h3>
              <p className="text-xs text-stone-600 dark:text-stone-300 font-light leading-relaxed">
                Sign in with Google to save readings to your profile, run live web search on cards, and book appointments. Complete deck lore, reading patterns, and card resemblances remain restricted to Website Owner Ankita Swami and Admin Jamal Ahmed.
              </p>
            </div>

            {requiredActionReason && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-700/25 dark:border-amber-500/30 text-amber-900 dark:text-amber-300 text-xs font-mono text-center flex items-center justify-center space-x-2">
                <Lock className="w-4 h-4 shrink-0 text-amber-700 dark:text-amber-400" />
                <span>{requiredActionReason}</span>
              </div>
            )}

            {authError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/80 border border-rose-500/30 text-rose-900 dark:text-rose-200 text-xs font-mono flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={isSubmitting}
              className="w-full py-3.5 rounded-full bg-gradient-to-r from-amber-600 via-amber-500 to-amber-600 dark:from-amber-500 dark:via-amber-400 dark:to-amber-500 text-white dark:text-stone-950 font-medium text-xs tracking-widest uppercase shadow-xl hover:brightness-110 transition-all flex items-center justify-center space-x-2 disabled:opacity-50"
            >
              <LogIn className="w-4 h-4" />
              <span>{isSubmitting ? 'Connecting to Google...' : 'Continue with Google'}</span>
            </button>

            <p className="text-[11px] text-stone-600 dark:text-stone-400 text-center font-light">
              Protected by Firebase Authentication & verified role-based access rules.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
