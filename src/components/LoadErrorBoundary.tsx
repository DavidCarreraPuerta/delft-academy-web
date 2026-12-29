import { Component, type ReactNode } from "react";

interface LoadErrorBoundaryProps {
  /** Shown in place of the children when they fail to load. */
  message: string;
  children: ReactNode;
}

/** Keeps a lazy-loaded part that fails from taking the rest of the app down. */
export class LoadErrorBoundary extends Component<LoadErrorBoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <p role="alert" className="rounded-2xl bg-slate-100 p-6 text-center text-sm font-medium text-slate-700">
        {this.props.message}
      </p>
    );
  }
}
