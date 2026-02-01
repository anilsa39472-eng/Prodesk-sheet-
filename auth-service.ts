
import { createClient, User as SupabaseAuthUser, Session } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../constants';

// Initialize Supabase client
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

class AuthService {
  async getSession(): Promise<{ session: Session | null; user: SupabaseAuthUser | null; error: string | null }> {
    const { data: { session }, error } = await supabase.auth.getSession();
    if (error) {
      console.error("Supabase getSession error:", error);
      return { session: null, user: null, error: error.message };
    }
    return { session, user: session?.user || null, error: null };
  }

  async signUpUser(email: string, password: string): Promise<{ user: SupabaseAuthUser | null; error: string | null }> {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
    });

    if (error) {
      console.error("Supabase signup error:", error);
      return { user: null, error: error.message };
    }
    return { user: data.user, error: null };
  }

  async authenticateUser(email: string, pass: string): Promise<{ user: SupabaseAuthUser | null; error: string | null }> {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password: pass,
    });

    if (error) {
      console.error("Supabase signin error:", error);
      return { user: null, error: error.message };
    }
    return { user: data.user, error: null };
  }

  async sendOtp(email: string): Promise<{ error: string | null }> {
    const { error } = await supabase.auth.signInWithOtp({ email });
    if (error) {
      console.error("Supabase send OTP error:", error);
      return { error: error.message };
    }
    return { error: null };
  }

  async verifyOtp(email: string, token: string): Promise<{ user: SupabaseAuthUser | null; error: string | null }> {
    const { data, error } = await supabase.auth.verifyOtp({
      email,
      token,
      type: 'email',
    });

    if (error) {
      console.error("Supabase verify OTP error:", error);
      return { user: null, error: error.message };
    }
    return { user: data.user, error: null };
  }

  async signOut(): Promise<{ error: string | null }> {
    const { error } = await supabase.auth.signOut();
    if (error) {
      console.error("Supabase signout error:", error);
      return { error: error.message };
    }
    return { error: null };
  }
}

export const authService = new AuthService();
