import { Component, type ErrorInfo, type ReactNode } from 'react';

type Props = { children: ReactNode };
type State = { error: Error | null };

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Application error:', error, info);
  }

  render(): ReactNode {
    if (!this.state.error) return this.props.children;
    let displayMessage = 'Une erreur inattendue est survenue.';
    try {
      const parsed = JSON.parse(this.state.error.message) as { error?: string; operationType?: string; path?: string };
      if (parsed?.error) {
        displayMessage = `Accès Firestore refusé (${parsed.operationType ?? 'opération'} sur ${parsed.path ?? 'ressource'}) : ${parsed.error}`;
      }
    } catch {
      if (this.state.error.message) displayMessage = this.state.error.message;
    }

    return (
      <div className="boot" role="alert">
        <div style={{ textAlign: 'center', maxWidth: 420, padding: '0 20px' }}>
          <h1 style={{ fontSize: 18, marginBottom: 10 }}>Erreur d’accès</h1>
          <p style={{ fontSize: 13, marginBottom: 16, lineHeight: 1.5 }}>{displayMessage}</p>
          <button
            className="btn btn-primary"
            type="button"
            onClick={() => window.location.reload()}
          >
            Recharger la page
          </button>
        </div>
      </div>
    );
  }
}
