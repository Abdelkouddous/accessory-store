import { Component, type ReactNode } from 'react';
import { messages } from '../i18n';
import { LoadErrorScreen } from './StatusScreens';

/** If a lazily loaded part fails to download (offline, or an old file after a redeploy), offer a reload. */
export default class ChunkErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (this.state.failed) {
      return <LoadErrorScreen message={messages().chunkFailed} onRetry={() => window.location.reload()} />;
    }
    return this.props.children;
  }
}
