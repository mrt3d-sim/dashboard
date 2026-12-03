import { Component, type ErrorInfo, type ReactNode } from 'react';
import type { RootOptions } from 'react-dom/client';
import { CrashScreen, PanelCrash } from './ErrorFallback';

/** The boundary logs caught errors itself; React's default logger would log each one a second time. */
export const rootOptions: Pick<RootOptions, 'onCaughtError'> = { onCaughtError: () => {} };

// React has no hook for catching render errors, so this one component is a class.
class ErrorBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.error(error, info.componentStack);
  }

  override render(): ReactNode {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function AppErrorBoundary({ children }: { children: ReactNode }) {
  return <ErrorBoundary fallback={<CrashScreen />}>{children}</ErrorBoundary>;
}

export function PanelErrorBoundary({ children }: { children: ReactNode }) {
  return <ErrorBoundary fallback={<PanelCrash />}>{children}</ErrorBoundary>;
}
