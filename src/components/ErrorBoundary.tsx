import React from 'react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected application error occurred.',
    };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('STOPWASH ErrorBoundary caught error:', error, info);
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F4F7FA] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-slate-200 rounded-2xl p-8 shadow-sm">
            <h2 className="font-display text-2xl font-bold text-[#0B1F3A]">
              Unable to complete request
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              STOPWASH encountered an issue while syncing data. Offline responses remain safely stored on this device.
            </p>
            <div className="mt-4 p-3 rounded-lg bg-slate-50 border border-slate-200 font-mono text-xs text-slate-700 break-words">
              {this.state.message}
            </div>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="mt-6 px-5 py-2.5 rounded-xl bg-[#0B1F3A] text-white text-sm font-semibold hover:bg-[#122D52] transition-colors"
            >
              Return to STOPWASH
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
