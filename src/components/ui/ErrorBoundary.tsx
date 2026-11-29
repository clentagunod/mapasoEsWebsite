import { Component, type ReactNode } from 'react';
import { StatusPage } from './StatusPage';

/** Shows a recovery message instead of a blank screen when something crashes. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <StatusPage icon="alert" title="Something went wrong" message="The page could not be displayed. Reloading usually fixes this.">
        <button type="button" className="button" onClick={() => window.location.reload()}>Reload page</button>
      </StatusPage>
    );
  }
}
