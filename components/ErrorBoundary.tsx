import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  error: Error | null;
}

/** Shows a recoverable error screen instead of a blank page when rendering fails. */
export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Unhandled UI error', error, info.componentStack);
  }

  render() {
    if (!this.state.error) {
      return this.props.children;
    }

    return (
      <div className="flex h-full w-full items-center justify-center bg-slate-950 px-6">
        <div className="card w-full max-w-md p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-rose-500/10 text-rose-300">
            <AlertTriangle size={22} />
          </div>
          <h1 className="mt-5 text-xl font-semibold text-white">Something went wrong</h1>
          <p className="mt-2 text-sm leading-6 text-slate-400">
            An unexpected error interrupted this page. Reloading usually fixes it.
          </p>
          <button className="btn-primary mt-6" onClick={() => window.location.reload()}>
            <RotateCcw size={16} />
            Reload
          </button>
        </div>
      </div>
    );
  }
}
