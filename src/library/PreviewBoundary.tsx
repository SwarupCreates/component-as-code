import React from 'react';
import { Icon } from '../components/Icon';

type BoundaryProps = {
  componentName: string;
  children: React.ReactNode;
};

type BoundaryState = {
  error: Error | null;
  retryCount: number;
};

export class PreviewErrorBoundary extends React.Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = {
    error: null,
    retryCount: 0,
  };

  static getDerivedStateFromError(error: Error): Partial<BoundaryState> {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="lib-preview-error" role="alert">
          <Icon name="error" size={20} />
          <strong>Preview unavailable</strong>
          <p>{this.props.componentName} hit a rendering error: {this.state.error.message}</p>
          <button
            type="button"
            className="chip"
            onClick={() =>
              this.setState(prev => ({ error: null, retryCount: prev.retryCount + 1 }))
            }
          >
            <Icon name="reset" size={15} />
            Retry preview
          </button>
        </div>
      );
    }

    return <React.Fragment key={this.state.retryCount}>{this.props.children}</React.Fragment>;
  }
}
