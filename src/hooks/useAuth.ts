import { useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { getErrorMessage } from '../lib/errors';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  ensureProfile,
  signInWithGoogle,
  signOut,
} from '../services/attendanceService';

interface UseAuthResult {
  user: User | null;
  session: Session | null;
  loading: boolean;
  authError: string | null;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
}

export function useAuth(): UseAuthResult {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;
    const client = supabase;

    // Surface OAuth callback errors if Supabase redirected back with error params
    const params = new URLSearchParams(window.location.search);
    const errorDescription =
      params.get('error_description') ?? params.get('error');
    if (errorDescription) {
      setAuthError(errorDescription);
    }

    client.auth
      .getSession()
      .then(({ data, error }) => {
        if (!mounted) return;
        if (error) {
          setAuthError(error.message);
        } else {
          setSession(data.session);
          if (data.session?.user) {
            ensureProfile(client, data.session.user).catch(() => {
              // Non-fatal if profile sync fails; RLS still scopes data by auth.uid()
            });
          }
        }
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!mounted) return;
        setAuthError(getErrorMessage(err, 'Failed to load session'));
        setLoading(false);
      });

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      if (nextSession?.user) {
        ensureProfile(client, nextSession.user).catch(() => {});
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const loginWithGoogle = async () => {
    if (!supabase) return;
    setAuthError(null);
    try {
      await signInWithGoogle(supabase);
    } catch (err) {
      setAuthError(getErrorMessage(err, 'Google sign-in failed.'));
    }
  };

  const logout = async () => {
    if (!supabase) return;
    setAuthError(null);
    try {
      await signOut(supabase);
    } catch (err) {
      setAuthError(getErrorMessage(err, 'Sign-out failed.'));
    }
  };

  return {
    user: session?.user ?? null,
    session,
    loading,
    authError,
    loginWithGoogle,
    logout,
  };
}
