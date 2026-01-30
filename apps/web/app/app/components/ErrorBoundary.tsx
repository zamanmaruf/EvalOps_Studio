"use client";

import React from "react";

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode; fallback?: React.ReactNode },
  State
> {
  constructor(
    props: { children: React.ReactNode; fallback?: React.ReactNode },
  ) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError && this.props.fallback) {
      return this.props.fallback;
    }
    if (this.state.hasError) {
      return (
        <div className="rounded-xl border border-red-900/50 bg-red-950/20 p-6 text-center">
          <p className="text-sm font-medium text-red-300">Something went wrong.</p>
          <p className="mt-1 text-xs text-slate-400">
            Refresh the page or try again.
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}
