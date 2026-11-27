import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  declare readonly props: Readonly<{ children: React.ReactNode }>;
  state: ErrorBoundaryState = { hasError: false };

  constructor(props: { children: React.ReactNode }) {
    super(props);
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error('Unhandled application error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#faf7f0] text-stone-900 dark:bg-stone-950 dark:text-amber-50 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-3xl bg-white dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/30 p-8 text-center space-y-5 shadow-2xl">
            <div className="w-12 h-12 rounded-full bg-rose-500/15 border border-rose-500/30 flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6 text-rose-600 dark:text-rose-300" />
            </div>
            <div className="space-y-2">
              <h1 className="font-serif text-2xl text-stone-900 dark:text-amber-100">Something Went Wrong</h1>
              <p className="text-xs text-stone-600 dark:text-stone-300 font-light leading-relaxed">
                An unexpected error interrupted this view. Reloading restores your saved readings and deck state.
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-amber-500 text-stone-950 font-medium text-xs uppercase tracking-wider hover:brightness-110"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reload Page</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
