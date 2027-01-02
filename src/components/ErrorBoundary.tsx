import { Component, type ErrorInfo, type ReactNode } from "react";
import { I18nContext, type I18nValue } from "../i18n";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

/**
 * Catches render errors in the app tree and shows a recoverable fallback.
 * Reads the nearest i18n context (English defaults outside the provider).
 */
export class ErrorBoundary extends Component<Props, State> {
  static contextType = I18nContext;
  declare context: I18nValue;
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Keep diagnostics local; no telemetry or remote reporting.
    console.error("My News Tab render error:", error.message, info.componentStack);
  }

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children;
    const t = this.context.t;
    return (
      <div className="error-boundary" role="alert">
        <div className="error-boundary-card">
          <div className="empty-icon" aria-hidden>
            ⚠
          </div>
          <h1>{t("errorBoundary.title")}</h1>
          <p>{t("errorBoundary.description")}</p>
          <button className="btn-primary" type="button" onClick={() => window.location.reload()}>
            {t("errorBoundary.reload")}
          </button>
        </div>
      </div>
    );
  }
}
