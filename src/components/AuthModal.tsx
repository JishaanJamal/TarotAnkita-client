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
  Mail,
  Copy,
  Check,
  ExternalLink,
  Instagram,
} from 'lucide-react';
import { User as UserType } from '../types';

interface InstagramSessionPayload {
  id: string;
  name: string;
  username?: string;
  email?: string;
  memberSince?: string;
}

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: UserType | null;
  onGoogleLogin: () => Promise<void>;
  onFacebookLogin: () => Promise<void>;
  onGithubLogin: () => Promise<void>;
  onInstagramSessionUser: (sessionUser: InstagramSessionPayload) => void;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onEmailRegister: (displayName: string, email: string, password: string) => Promise<void>;
  onSendPasswordReset: (email: string) => Promise<void>;
  onClaimOwnerAccess: () => Promise<{ claimed: boolean; message: string }>;
  onLogout: () => Promise<void>;
  onOpenProfile?: () => void;
  onOpenVault?: () => void;
  requiredActionReason?: string | null;
}

const FIREBASE_AUTH_SETTINGS_URL =
  'https://console.firebase.google.com/project/gen-lang-client-0416590087/authentication/settings';
const FIREBASE_PROVIDERS_URL =
  'https://console.firebase.google.com/project/gen-lang-client-0416590087/authentication/providers';

function formatAuthError(err: unknown, providerLabel: string): {
  message: string;
  showUnauthorizedDomainHelp?: boolean;
  showProviderEnableHelp?: boolean;
} {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const rawMessage = err instanceof Error ? err.message : String(err || '');

  if (code === 'auth/unauthorized-domain' || rawMessage.includes('auth/unauthorized-domain')) {
    return {
      message:
        'This preview domain is not yet listed under Firebase Authorized Domains. Add the hostname below in Firebase Console → Authentication → Settings → Authorized domains.',
      showUnauthorizedDomainHelp: true,
    };
  }
  if (code === 'auth/operation-not-allowed' || rawMessage.includes('auth/operation-not-allowed')) {
    return {
      message: `${providerLabel} sign-in is not yet enabled in Firebase Console → Authentication → Sign-in method.`,
      showProviderEnableHelp: true,
    };
  }
  if (
    code === 'auth/account-exists-with-different-credential' ||
    rawMessage.includes('account-exists-with-different-credential')
  ) {
    return {
      message:
        'An account already exists with this email using another sign-in method. Please sign in with your original method.',
    };
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return { message: `${providerLabel} sign-in popup was closed before finishing.` };
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return { message: 'Invalid email address or password. Please check your credentials and try again.' };
  }
  if (code === 'auth/email-already-in-use') {
    return { message: 'An account with this email already exists. Switch to Sign In instead.' };
  }
  if (code === 'auth/weak-password') {
    return { message: 'Password must be at least 6 characters long (8+ recommended).' };
  }

  return {
    message: rawMessage || `Unable to complete ${providerLabel} sign-in.`,
  };
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  user,
  onGoogleLogin,
  onFacebookLogin,
  onGithubLogin,
  onInstagramSessionUser,
  onEmailSignIn,
  onEmailRegister,
  onSendPasswordReset,
  onClaimOwnerAccess,
  onLogout,
  onOpenProfile,
  onOpenVault,
  requiredActionReason,
}) => {
  const [authTab, setAuthTab] = useState<'social' | 'email'>('social');
  const [emailMode, setEmailMode] = useState<'signin' | 'register' | 'reset'>('signin');
  const [fullName, setFullName] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeProviderLoading, setActiveProviderLoading] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authInfoMessage, setAuthInfoMessage] = useState<string | null>(null);
  const [showDomainHelp, setShowDomainHelp] = useState(false);
  const [showProviderHelp, setShowProviderHelp] = useState(false);
  const [igSetupUri, setIgSetupUri] = useState<string | null>(null);
  const [copiedHelpValue, setCopiedHelpValue] = useState(false);
  const [claimMessage, setClaimMessage] = useState<string | null>(null);

  const currentHostname =
    typeof window !== 'undefined' ? window.location.hostname : '';

  useEffect(() => {
    if (!isOpen) return;
    setAuthError(null);
    setAuthInfoMessage(null);
    setShowDomainHelp(false);
    setShowProviderHelp(false);
    setIgSetupUri(null);
    setClaimMessage(null);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;

    const handleOAuthMessage = (event: MessageEvent) => {
      const origin = event.origin || '';
      const isTrustedOrigin =
        origin === window.location.origin ||
        origin.endsWith('.run.app') ||
        origin.startsWith('http://localhost') ||
        origin.startsWith('https://localhost');

      if (!isTrustedOrigin) return;
      const data = event.data as {
        type?: string;
        provider?: string;
        user?: InstagramSessionPayload;
        error?: string;
      } | null;

      if (!data || data.provider !== 'instagram') return;

      if (data.type === 'OAUTH_AUTH_SUCCESS' && data.user?.id) {
        setIsSubmitting(false);
        setActiveProviderLoading(null);
        setAuthError(null);
        onInstagramSessionUser(data.user);
        onClose();
      } else if (data.type === 'OAUTH_AUTH_ERROR') {
        setIsSubmitting(false);
        setActiveProviderLoading(null);
        setAuthError(data.error || 'Instagram sign-in could not be completed.');
      }
    };

    window.addEventListener('message', handleOAuthMessage);
    return () => window.removeEventListener('message', handleOAuthMessage);
  }, [isOpen, onClose, onInstagramSessionUser]);

  if (!isOpen) return null;

  const isPrivilegedStaff = user?.role === 'owner' || user?.role === 'admin';
  const roleLabel =
    user?.role === 'owner'
      ? 'Website Owner · Ankita Swami'
      : user?.role === 'admin'
      ? 'Admin · Jamal Ahmed'
      : 'Authenticated Customer / Seeker';

  const providerDisplayLabel =
    user?.authProvider === 'google'
      ? 'Google'
      : user?.authProvider === 'facebook'
      ? 'Facebook'
      : user?.authProvider === 'instagram'
      ? 'Instagram'
      : user?.authProvider === 'github'
      ? 'GitHub'
      : 'Email & Password';

  const copyHelperText = (value: string) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedHelpValue(true);
    setTimeout(() => setCopiedHelpValue(false), 2000);
  };

  const runSocialProvider = async (
    key: 'google' | 'facebook' | 'github',
    label: string,
    fn: () => Promise<void>
  ) => {
    setIsSubmitting(true);
    setActiveProviderLoading(key);
    setAuthError(null);
    setAuthInfoMessage(null);
    setShowDomainHelp(false);
    setShowProviderHelp(false);
    setIgSetupUri(null);

    try {
      await fn();
      onClose();
    } catch (err) {
      const formatted = formatAuthError(err, label);
      setAuthError(formatted.message);
      setShowDomainHelp(Boolean(formatted.showUnauthorizedDomainHelp));
      setShowProviderHelp(Boolean(formatted.showProviderEnableHelp));
    } finally {
      setIsSubmitting(false);
      setActiveProviderLoading(null);
    }
  };

  const handleInstagramSignIn = async () => {
    setIsSubmitting(true);
    setActiveProviderLoading('instagram');
    setAuthError(null);
    setAuthInfoMessage(null);
    setShowDomainHelp(false);
    setShowProviderHelp(false);
    setIgSetupUri(null);

    try {
      const res = await fetch('/api/auth/instagram/url');
      const data = (await res.json().catch(() => ({}))) as {
        url?: string;
        error?: string;
        setupRequired?: boolean;
        redirectUri?: string;
      };

      if (!res.ok || !data.url) {
        if (data.setupRequired && data.redirectUri) {
          setIgSetupUri(data.redirectUri);
        }
        setAuthError(data.error || 'Unable to start Instagram OAuth sign-in.');
        setIsSubmitting(false);
        setActiveProviderLoading(null);
        return;
      }

      const width = 540;
      const height = 660;
      const left = window.screenX + Math.max(0, (window.outerWidth - width) / 2);
      const top = window.screenY + Math.max(0, (window.outerHeight - height) / 2);
      const popup = window.open(
        data.url,
        'instagram_oauth_popup',
        `width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`
      );

      if (!popup) {
        setAuthError('Popup was blocked by your browser. Please allow popups for Instagram sign-in.');
        setIsSubmitting(false);
        setActiveProviderLoading(null);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to reach Instagram sign-in endpoint.');
      setIsSubmitting(false);
      setActiveProviderLoading(null);
    }
  };

  const handleEmailFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthInfoMessage(null);
    setShowDomainHelp(false);
    setShowProviderHelp(false);

    if (!emailInput.trim()) {
      setAuthError('Please enter your email address.');
      return;
    }

    if (emailMode !== 'reset' && passwordInput.length < 6) {
      setAuthError('Please enter a password with at least 6 characters.');
      return;
    }

    setIsSubmitting(true);
    setActiveProviderLoading('email');
    try {
      if (emailMode === 'reset') {
        await onSendPasswordReset(emailInput);
        setAuthInfoMessage('Password reset email sent! Check your inbox for the reset link.');
      } else if (emailMode === 'register') {
        if (!fullName.trim()) {
          setAuthError('Please enter your full name to create an account.');
          setIsSubmitting(false);
          setActiveProviderLoading(null);
          return;
        }
        await onEmailRegister(fullName, emailInput, passwordInput);
        onClose();
      } else {
        await onEmailSignIn(emailInput, passwordInput);
        onClose();
      }
    } catch (err) {
      const formatted = formatAuthError(err, 'Email & Password');
      setAuthError(formatted.message);
      setShowDomainHelp(Boolean(formatted.showUnauthorizedDomainHelp));
      setShowProviderHelp(Boolean(formatted.showProviderEnableHelp));
    } finally {
      setIsSubmitting(false);
      setActiveProviderLoading(null);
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
      className="fixed inset-0 z-50 bg-stone-900/65 dark:bg-stone-950/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md rounded-3xl bg-[#faf7f0] dark:bg-stone-900 border border-amber-800/25 dark:border-amber-500/40 p-6 sm:p-8 space-y-5 shadow-2xl my-8 text-stone-900 dark:text-amber-50"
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
          <div className="space-y-5 text-center">
            <div className="w-16 h-16 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-700/30 dark:border-amber-500/40 flex items-center justify-center mx-auto">
              {isPrivilegedStaff ? (
                <ShieldCheck className="w-8 h-8 text-amber-800 dark:text-amber-300" />
              ) : (
                <UserCheck className="w-8 h-8 text-amber-800 dark:text-amber-300" />
              )}
            </div>

            <div className="space-y-1">
              <span className="text-[10px] font-mono text-amber-700 dark:text-amber-400 uppercase tracking-widest block">
                {roleLabel}
              </span>
              <h3 className="font-serif text-2xl font-medium text-stone-900 dark:text-amber-100">{user.name}</h3>
              <p className="text-xs text-stone-600 dark:text-stone-400 font-mono">
                {user.email || (user.username ? `@${user.username}` : 'Signed in')} · via {providerDisplayLabel}
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/15 dark:border-amber-500/20 text-xs text-stone-700 dark:text-stone-300 space-y-2 text-left font-light">
              <div className="flex justify-between">
                <span className="text-stone-600 dark:text-stone-400">Live Card Search:</span>
                <span className="text-emerald-700 dark:text-emerald-400 font-mono">Unlocked</span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-600 dark:text-stone-400">Appointment Booking & Payment:</span>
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

            <div className="pt-1 space-y-2.5">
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

              {!isPrivilegedStaff && user.authProvider === 'google' && (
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
                  className="w-full py-3 rounded-full bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/25 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-stone-800 font-medium text-xs uppercase tracking-wider flex items-center justify-center gap-2"
                >
                  <KeyRound className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                  <span>Profile, History & Real-Time Password</span>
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
          <div className="space-y-4">
            <div className="text-center space-y-2 pr-6 pl-6">
              <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-700/25 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 text-[10px] font-mono uppercase tracking-widest">
                <Sparkles className="w-3 h-3" />
                <span>Customer & Owner Sanctuary</span>
              </div>
              <h3 className="font-serif text-2xl font-normal text-stone-900 dark:text-amber-100">
                Sign In to Your Sanctuary
              </h3>
              <p className="text-xs text-stone-600 dark:text-stone-300 font-light leading-relaxed">
                Customers can sign in with Google, Facebook, Instagram, GitHub, or Email & Password to book paid appointments and manage passwords in real time.
              </p>
            </div>

            {/* Mode Switcher */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/15 dark:border-amber-500/20">
              <button
                type="button"
                onClick={() => {
                  setAuthTab('social');
                  setAuthError(null);
                  setAuthInfoMessage(null);
                }}
                className={`py-2 rounded-xl text-xs font-mono transition-colors ${
                  authTab === 'social'
                    ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 font-semibold shadow-sm'
                    : 'text-stone-700 dark:text-stone-300 hover:text-amber-900 dark:hover:text-amber-100'
                }`}
              >
                Social Login
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthTab('email');
                  setAuthError(null);
                  setAuthInfoMessage(null);
                }}
                className={`py-2 rounded-xl text-xs font-mono transition-colors ${
                  authTab === 'email'
                    ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-stone-950 font-semibold shadow-sm'
                    : 'text-stone-700 dark:text-stone-300 hover:text-amber-900 dark:hover:text-amber-100'
                }`}
              >
                Email & Password
              </button>
            </div>

            {requiredActionReason && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-700/25 dark:border-amber-500/30 text-amber-900 dark:text-amber-300 text-xs font-mono text-center flex items-center justify-center space-x-2">
                <Lock className="w-4 h-4 shrink-0 text-amber-700 dark:text-amber-400" />
                <span>{requiredActionReason}</span>
              </div>
            )}

            {authInfoMessage && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-600/30 dark:border-emerald-500/30 text-emerald-900 dark:text-emerald-200 text-xs font-mono">
                {authInfoMessage}
              </div>
            )}

            {authError && (
              <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/80 border border-rose-500/30 text-rose-900 dark:text-rose-200 text-xs font-mono space-y-2.5 text-left">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  <span>{authError}</span>
                </div>

                {showDomainHelp && currentHostname && (
                  <div className="p-2.5 rounded-xl bg-white/80 dark:bg-stone-950/80 border border-rose-500/25 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <code className="text-[11px] text-stone-900 dark:text-amber-200 truncate">
                        {currentHostname}
                      </code>
                      <button
                        type="button"
                        onClick={() => copyHelperText(currentHostname)}
                        className="px-2.5 py-1 rounded-lg bg-[#f4efe4] dark:bg-stone-900 border border-amber-800/20 text-[10px] text-amber-900 dark:text-amber-200 flex items-center gap-1 shrink-0"
                      >
                        {copiedHelpValue ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedHelpValue ? 'Copied' : 'Copy Host'}</span>
                      </button>
                    </div>
                    <a
                      href={FIREBASE_AUTH_SETTINGS_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-amber-800 dark:text-amber-300 underline"
                    >
                      <span>Open Firebase Authorized Domains Settings</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                )}

                {showProviderHelp && (
                  <a
                    href={FIREBASE_PROVIDERS_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-amber-800 dark:text-amber-300 underline"
                  >
                    <span>Enable Sign-in Provider in Firebase Console</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}

                {igSetupUri && (
                  <div className="p-2.5 rounded-xl bg-white/80 dark:bg-stone-950/80 border border-rose-500/25 space-y-1.5">
                    <span className="block text-[10px] uppercase text-stone-600 dark:text-stone-400">
                      Instagram Redirect URI:
                    </span>
                    <div className="flex items-center justify-between gap-2">
                      <code className="text-[10px] text-stone-900 dark:text-amber-200 break-all">
                        {igSetupUri}
                      </code>
                      <button
                        type="button"
                        onClick={() => copyHelperText(igSetupUri)}
                        className="px-2 py-1 rounded-lg bg-[#f4efe4] dark:bg-stone-900 border border-amber-800/20 text-[10px] text-amber-900 dark:text-amber-200 flex items-center gap-1 shrink-0"
                      >
                        {copiedHelpValue ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedHelpValue ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {authTab === 'social' ? (
              <div className="space-y-2.5">
                {/* Google Login (Customers & Website Owner Ankita Swami) */}
                <button
                  type="button"
                  onClick={() => void runSocialProvider('google', 'Google', onGoogleLogin)}
                  disabled={isSubmitting}
                  className="w-full py-3.5 px-4 rounded-full bg-gradient-to-r from-amber-600 via-amber-500 to-amber-600 dark:from-amber-500 dark:via-amber-400 dark:to-amber-500 text-white dark:text-stone-950 font-medium text-xs tracking-wider uppercase shadow-lg hover:brightness-110 transition-all flex items-center justify-center space-x-2 disabled:opacity-50"
                >
                  <LogIn className="w-4 h-4" />
                  <span>
                    {activeProviderLoading === 'google'
                      ? 'Connecting to Google...'
                      : 'Continue with Google'}
                  </span>
                </button>

                {/* Facebook, Instagram, GitHub Customer Logins */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => void runSocialProvider('facebook', 'Facebook', onFacebookLogin)}
                    disabled={isSubmitting}
                    className="py-2.5 px-3 rounded-2xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-stone-900 dark:text-amber-100 hover:border-amber-600 dark:hover:border-amber-400 font-mono text-xs flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                  >
                    <span className="font-bold text-blue-600 dark:text-blue-400">f</span>
                    <span>
                      {activeProviderLoading === 'facebook' ? 'Connecting...' : 'Facebook'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleInstagramSignIn()}
                    disabled={isSubmitting}
                    className="py-2.5 px-3 rounded-2xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-stone-900 dark:text-amber-100 hover:border-amber-600 dark:hover:border-amber-400 font-mono text-xs flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                  >
                    <Instagram className="w-3.5 h-3.5 text-pink-600 dark:text-pink-400" />
                    <span>
                      {activeProviderLoading === 'instagram' ? 'Opening...' : 'Instagram'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void runSocialProvider('github', 'GitHub', onGithubLogin)}
                    disabled={isSubmitting}
                    className="py-2.5 px-3 rounded-2xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-stone-900 dark:text-amber-100 hover:border-amber-600 dark:hover:border-amber-400 font-mono text-xs flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                    <span>
                      {activeProviderLoading === 'github' ? 'Connecting...' : 'GitHub'}
                    </span>
                  </button>
                </div>

                <div className="p-3 rounded-2xl bg-[#f4efe4]/90 dark:bg-stone-950/70 border border-amber-800/15 dark:border-amber-500/20 text-[11px] text-stone-700 dark:text-stone-300 font-light leading-relaxed">
                  <strong className="font-mono text-amber-800 dark:text-amber-300">Website Owner (Ankita Swami):</strong>{' '}
                  Sign in with your personal Google email ID via <strong>Continue with Google</strong> to automatically unlock the Owner Vault.
                </div>
              </div>
            ) : (
              <form onSubmit={handleEmailFormSubmit} className="space-y-3">
                <div className="flex items-center justify-center gap-2 text-[11px] font-mono">
                  <button
                    type="button"
                    onClick={() => {
                      setEmailMode('signin');
                      setAuthError(null);
                      setAuthInfoMessage(null);
                    }}
                    className={`px-3 py-1 rounded-full border ${
                      emailMode === 'signin'
                        ? 'bg-amber-500/15 border-amber-700/40 dark:border-amber-400 text-amber-900 dark:text-amber-200 font-semibold'
                        : 'border-transparent text-stone-600 dark:text-stone-400'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEmailMode('register');
                      setAuthError(null);
                      setAuthInfoMessage(null);
                    }}
                    className={`px-3 py-1 rounded-full border ${
                      emailMode === 'register'
                        ? 'bg-amber-500/15 border-amber-700/40 dark:border-amber-400 text-amber-900 dark:text-amber-200 font-semibold'
                        : 'border-transparent text-stone-600 dark:text-stone-400'
                    }`}
                  >
                    Create Account
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEmailMode('reset');
                      setAuthError(null);
                      setAuthInfoMessage(null);
                    }}
                    className={`px-3 py-1 rounded-full border ${
                      emailMode === 'reset'
                        ? 'bg-amber-500/15 border-amber-700/40 dark:border-amber-400 text-amber-900 dark:text-amber-200 font-semibold'
                        : 'border-transparent text-stone-600 dark:text-stone-400'
                    }`}
                  >
                    Reset Password
                  </button>
                </div>

                {emailMode === 'register' && (
                  <div>
                    <label className="block text-[10px] font-mono text-stone-600 dark:text-stone-400 uppercase mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Your Full Name"
                      className="w-full px-4 py-2.5 rounded-xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-xs text-stone-900 dark:text-amber-100 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-[10px] font-mono text-stone-600 dark:text-stone-400 uppercase mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-4 py-2.5 rounded-xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-xs text-stone-900 dark:text-amber-100 focus:outline-none focus:border-amber-500"
                  />
                </div>

                {emailMode !== 'reset' && (
                  <div>
                    <label className="block text-[10px] font-mono text-stone-600 dark:text-stone-400 uppercase mb-1">
                      Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full px-4 py-2.5 rounded-xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/20 dark:border-amber-500/30 text-xs text-stone-900 dark:text-amber-100 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-3 rounded-full bg-gradient-to-r from-amber-600 via-amber-500 to-amber-600 dark:from-amber-500 dark:via-amber-400 dark:to-amber-500 text-white dark:text-stone-950 font-medium text-xs tracking-wider uppercase shadow-lg hover:brightness-110 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Mail className="w-4 h-4" />
                  <span>
                    {isSubmitting
                      ? 'Please wait...'
                      : emailMode === 'register'
                      ? 'Create Customer Account'
                      : emailMode === 'reset'
                      ? 'Send Password Reset Email'
                      : 'Sign In with Email'}
                  </span>
                </button>
              </form>
            )}

            <p className="text-[11px] text-stone-600 dark:text-stone-400 text-center font-light">
              Customers can change or set their password in real time anytime inside Profile settings.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
