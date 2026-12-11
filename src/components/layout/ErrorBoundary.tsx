/**
 * Catches a crash while drawing part of the app, so one broken tool shows a short message
 * instead of a blank page. The open design is kept by autosave; going Home or reloading
 * starts the tool again.
 */
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { currentScreen, reportError } from '@/utils/errorReport';

interface Props {
  children: ReactNode;
  /** The button's text, e.g. "Back to Home". */
  actionLabel: string;
  /** What the button does before the part is drawn again. */
  onRecover: () => void;
  /** When this changes (another tool opened), the part is drawn again. */
  resetKey?: string;
}

interface State {
  failed: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
    reportError(error, currentScreen());
  }

  componentDidUpdate(prev: Props) {
    if (this.state.failed && prev.resetKey !== this.props.resetKey)
      this.setState({ failed: false });
  }

  private recover = () => {
    this.props.onRecover();
    this.setState({ failed: false });
  };

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div
        role="alert"
        className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center"
      >
        <p className="text-lg font-semibold text-white">Something went wrong here</p>
        <p className="max-w-sm text-sm text-neutral-400">
          Your work is still saved in this browser.
        </p>
        <Button variant="primary" onClick={this.recover}>
          {this.props.actionLabel}
        </Button>
      </div>
    );
  }
}
