import * as React from 'react';
import { Button } from '../packages/ui/components.tsx';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error instanceof Error ? error.message : 'An unexpected error occurred.',
    };
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-slate-950 px-6 text-slate-100">
          <div className="w-full max-w-md rounded-xl border border-slate-800 bg-slate-900 p-8">
            <h1 className="text-lg font-semibold text-white">Application recovery</h1>
            <p className="mt-2 text-sm text-slate-400">
              CommandAI encountered an unexpected state. Reload to restore your workspace session.
            </p>
            <div className="mt-6 flex items-center gap-3">
              <Button onClick={() => window.location.reload()}>Reload Workspace</Button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
