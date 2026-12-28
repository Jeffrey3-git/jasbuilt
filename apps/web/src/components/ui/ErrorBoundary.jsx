import React from 'react';
import { StatusState } from './StatusState';

/** Shows a message in place of whatever crashed. Without one, React blanks the entire site. */
export class ErrorBoundary extends React.Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.error(error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <StatusState
        code="ERR"
        tone="danger"
        title="This page didn't load"
        message="Check your internet connection, then try again."
        onRetry={() => window.location.reload()}
      />
    );
  }
}
