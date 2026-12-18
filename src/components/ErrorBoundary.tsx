import React from 'react';
import { AlertTriangle } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('PAYMIND AI ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-surface text-on-surface flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-surface-container border border-outline-variant rounded-xl p-6 flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-danger-container text-on-danger-container flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h1 className="font-headline text-headline-md text-on-surface">
                  Application Recovery
                </h1>
                <p className="text-body-sm text-on-surface-variant">
                  A component encountered an unexpected state.
                </p>
              </div>
            </div>
            <p className="p-3 rounded bg-surface-container-low border border-outline-variant text-body-sm text-on-danger-container">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
              }}
              className="px-4 py-2.5 rounded bg-primary text-on-primary hover:bg-brand-indigo font-label text-label-md transition-colors"
            >
              Reset View
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
