import { AlertCircle, BookOpen } from 'lucide-react';

interface AuthViewProps {
  onGoogleLogin: () => Promise<void>;
  error: string | null;
}

export function AuthView({ onGoogleLogin, error }: AuthViewProps) {
  return (
    <main className="auth-page">
      <section className="auth-sheet">
        <div className="auth-kicker">
          <BookOpen size={16} strokeWidth={1.75} />
          <span>Academic Attendance Ledger</span>
        </div>

        <h1 className="auth-title">College Attendance Register</h1>
        <p className="auth-copy">
          Record the classes you actually attended or missed each day—built for
          irregular professor schedules, extra lectures, and instant margin
          calculations.
        </p>

        {error && (
          <p className="error-banner">
            <AlertCircle size={16} strokeWidth={1.75} />
            <span>{error}</span>
          </p>
        )}

        <div className="auth-actions">
          <button
            type="button"
            className="btn btn-google"
            onClick={() => void onGoogleLogin()}
          >
            <svg
              aria-hidden="true"
              width="17"
              height="17"
              viewBox="0 0 24 24"
            >
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            Sign in with Google
          </button>
        </div>

        <footer className="auth-legal">
          <a href="/privacy.html">Privacy Policy</a>
          <span aria-hidden="true">·</span>
          <a href="/terms.html">Terms of Service</a>
        </footer>
      </section>
    </main>
  );
}
