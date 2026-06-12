import { Component, type ReactNode } from "react";
import { ErrorPage } from "./ErrorPage";

type Props = { children: ReactNode; defaultRoute?: string };
type State = { crashed: boolean };

export class CrashBoundary extends Component<Props, State> {
  state: State = { crashed: false };

  static getDerivedStateFromError(): State {
    return { crashed: true };
  }

  componentDidCatch(error: Error, info: { componentStack: string }) {
    console.error("[CrashBoundary]", error, info.componentStack);
  }

  render() {
    if (this.state.crashed) {
      return (
        <ErrorPage
          type="500"
          defaultRoute={this.props.defaultRoute ?? "/"}
          onNavigate={(path) => {
            this.setState({ crashed: false });
            window.location.href = path;
          }}
        />
      );
    }
    return this.props.children;
  }
}
