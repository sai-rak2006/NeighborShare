import { Component } from "react";

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error, info) {
    console.error("NeighborShare page rendering failed.", error, info.componentStack);
  }

  render() {
    if (this.state.failed) {
      return (
        <main className="app-error-boundary" role="alert">
          <span className="eyebrow">NeighborShare</span>
          <h1>We hit an unexpected problem.</h1>
          <p>Your account data has not been changed by this display error.</p>
          <button className="button" onClick={() => window.location.reload()} type="button">Reload page</button>
        </main>
      );
    }
    return this.props.children;
  }
}

export default ErrorBoundary;
