
import { createClient, User as SupabaseAuthUser, Session } from '@supabase/supabase-js';
import { SheetData, User, UserPlan, VerificationStatus, CurrencyCode } from '../types';
import { authService } from './auth-service'; // Import the new auth service
import { OWNER_UID, SUPABASE_URL, SUPABASE_ANON_KEY, PROFILES_TABLE, SHEETS_TABLE, DEFAULT_CURRENCY } from '../constants'; // Import constants

// Initialize Supabase client for database operations
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

class SupabaseService {
  private deviceKey = 'prodesk_device_id';

  getDeviceId(): string {
    let id = localStorage.getItem(this.deviceKey);
    if (!id) {
      id = Math.random().toString(36).substring(7);
      localStorage.setItem(this.deviceKey, id);
    }
    return id;
  }

  // --- Profile Management using Supabase 'profiles' table ---
  private async fetchUserProfileFromDB(id: string): Promise<User | null> {
    const { data, error } = await supabase
      .from(PROFILES_TABLE)
      .select('*')
      .eq('id', id)
      .single();

    if (error && error.code !== 'PGRST116') { // PGRST116 means "no rows found"
      console.error("Supabase fetchUserProfile error:", error);
      return null;
    }

    if (data) {
      // Ensure trustedDevices is an array if it's null/undefined from DB
      if (!data.trustedDevices) {
        data.trustedDevices = [];
      }
      // Re-evaluate owner role based on UID on profile fetch for consistency
      if (data.id === OWNER_UID && data.role !== 'owner') {
        data.role = 'owner';
        await this.saveUserProfile(data); // Persist this update
      } else if (data.id !== OWNER_UID && data.role === 'owner') {
        data.role = 'user'; // Demote if UID doesn't match owner
        await this.saveUserProfile(data);
      }
      return data as User;
    }
    return null;
  }

  public async saveUserProfile(user: User): Promise<void> {
    const { error } = await supabase
      .from(PROFILES_TABLE)
      .upsert({
        id: user.id,
        email: user.email,
        role: user.role,
        plan: user.plan,
        trustedDevices: user.trustedDevices || [],
        studentIdUrl: user.studentIdUrl,
        verificationStatus: user.verificationStatus,
        bannedUntil: user.bannedUntil,
        currency: user.currency || DEFAULT_CURRENCY, // Save currency preference
      } as any, { onConflict: 'id' }); // 'as any' to allow direct object assignment

    if (error) {
      console.error("Supabase saveUserProfile error:", error);
      throw new Error(`Failed to save user profile: ${error.message}`);
    }
  }

  // --- Auth methods using authService and integrating with profiles table ---
  async getSession(): Promise<User | null> {
    const { user: authUser, error } = await authService.getSession();
    if (error) {
      console.error("db.getSession error:", error);
      return null;
    }

    if (authUser) {
      let userProfile = await this.fetchUserProfileFromDB(authUser.id);
      if (!userProfile) {
        // If no profile exists (e.g., first login after signup, or profile deleted)
        userProfile = {
          id: authUser.id,
          email: authUser.email || '',
          role: authUser.id === OWNER_UID ? 'owner' : 'user',
          plan: 'free',
          trustedDevices: [],
          verificationStatus: 'none',
          currency: DEFAULT_CURRENCY, // Set default currency on new profile creation
        };
        await this.saveUserProfile(userProfile);
      }
      return {
        ...userProfile,
        email_confirmed_at: authUser.email_confirmed_at || undefined,
      };
    }
    return null;
  }

  async signUpUser(email: string, password: string, plan: UserPlan, currency: CurrencyCode): Promise<{ user: User | null; error: string | null }> {
    const { user: authUser, error } = await authService.signUpUser(email, password);
    if (error) {
      console.error("db.signUpUser error:", error);
      return { user: null, error };
    }

    if (authUser) {
      const newUserProfile: User = {
        id: authUser.id,
        email: authUser.email || '',
        role: authUser.id === OWNER_UID ? 'owner' : 'user',
        plan: plan,
        trustedDevices: [],
        verificationStatus: plan === 'student' ? 'pending' : 'approved',
        email_confirmed_at: authUser.email_confirmed_at || undefined,
        currency: currency, // Save selected currency
      };
      await this.saveUserProfile(newUserProfile);
      return { user: newUserProfile, error: null };
    }
    return { user: null, error: "Signup failed: No user data received from auth service." };
  }

  async authenticateUser(email: string, pass: string): Promise<{ user: User | null; error: string | null }> {
    const { user: authUser, error } = await authService.authenticateUser(email, pass);
    if (error) {
      console.error("db.authenticateUser error:", error);
      return { user: null, error };
    }

    if (authUser) {
      const userProfile = await this.fetchUserProfileFromDB(authUser.id);
      if (userProfile) {
        return { user: { ...userProfile, email_confirmed_at: authUser.email_confirmed_at || undefined }, error: null };
      }
      // If auth successful but no profile, create one
      const newUserProfile: User = {
        id: authUser.id,
        email: authUser.email || '',
        role: authUser.id === OWNER_UID ? 'owner' : 'user',
        plan: 'free',
        trustedDevices: [],
        verificationStatus: 'none',
        currency: DEFAULT_CURRENCY, // Set default currency on new profile creation
      };
      await this.saveUserProfile(newUserProfile);
      return { user: { ...newUserProfile, email_confirmed_at: authUser.email_confirmed_at || undefined }, error: null };
    }
    return { user: null, error: "Authentication failed: No user data received from auth service." };
  }

  async sendOtp(email: string): Promise<{ error: string | null }> {
    return await authService.sendOtp(email);
  }

  async verifyOtp(email: string, token: string): Promise<{ user: User | null; error: string | null }> {
    const { user: authUser, error } = await authService.verifyOtp(email, token);
    if (error) {
      console.error("db.verifyOtp error:", error);
      return { user: null, error };
    }

    if (authUser) {
      const userProfile = await this.fetchUserProfileFromDB(authUser.id);
      if (userProfile) {
        const updatedProfile = { ...userProfile, email_confirmed_at: authUser.email_confirmed_at || undefined };
        await this.saveUserProfile(updatedProfile);
        return { user: updatedProfile, error: null };
      }
    }
    return { user: null, error: "OTP verification failed: No user data received from auth service." };
  }

  async clearSession(): Promise<void> {
    await authService.signOut();
    localStorage.removeItem(this.deviceKey);
  }

  // --- Owner/Admin functions acting on 'profiles' table ---
  async getUserByEmail(email: string): Promise<User | null> {
    const { data, error } = await supabase
      .from(PROFILES_TABLE)
      .select('*')
      .eq('email', email)
      .single();

    if (error && error.code !== 'PGRST116') {
      console.error("Supabase getUserByEmail error:", error);
      return null;
    }
    return data as User;
  }

  async getPendingStudents(): Promise<User[]> {
    const { data, error } = await supabase
      .from(PROFILES_TABLE)
      .select('*')
      .eq('plan', 'student')
      .eq('verificationStatus', 'pending');

    if (error) {
      console.error("Supabase getPendingStudents error:", error);
      return [];
    }
    return data as User[];
  }

  async updateVerification(email: string, status: VerificationStatus): Promise<void> {
    const user = await this.getUserByEmail(email);
    if (user) {
      user.verificationStatus = status;
      await this.saveUserProfile(user);
    }
  }

  async upgradeUserPlan(email: string, plan: UserPlan): Promise<User | null> {
    const user = await this.getUserByEmail(email);
    if (user) {
      user.plan = plan;
      if (plan === 'premium') user.verificationStatus = 'approved';
      await this.saveUserProfile(user);
      return user;
    }
    return null;
  }

  async banUser(email: string, durationMs: number): Promise<void> {
    const user = await this.getUserByEmail(email);
    if (user) {
      user.bannedUntil = Date.now() + durationMs;
      user.verificationStatus = 'rejected';
      await this.saveUserProfile(user);
    }
  }

  async checkDeviceLimit(userId: string, currentDeviceId: string): Promise<{ authorized: boolean; requiresOtp: boolean }> {
    const user = await this.fetchUserProfileFromDB(userId);
    if (!user) return { authorized: false, requiresOtp: true };

    const trustedDevices = user.trustedDevices || [];
    if (trustedDevices.includes(currentDeviceId)) {
      return { authorized: true, requiresOtp: false };
    }
    return { authorized: false, requiresOtp: true };
  }

  async registerDevice(userId: string, deviceId: string) {
    const user = await this.fetchUserProfileFromDB(userId);
    if (user) {
      if (!user.trustedDevices) {
        user.trustedDevices = [];
      }
      if (!user.trustedDevices.includes(deviceId)) {
        user.trustedDevices.push(deviceId);
        await this.saveUserProfile(user);
      }
    }
  }
  
  async updateUserCurrency(userId: string, currency: CurrencyCode): Promise<User | null> {
    const user = await this.fetchUserProfileFromDB(userId);
    if (user) {
      user.currency = currency;
      await this.saveUserProfile(user);
      return user;
    }
    return null;
  }

  // --- Sheet Data Management using Supabase 'sheets' table ---
  async fetchSheetData(userId: string): Promise<SheetData> {
    const { data, error } = await supabase
      .from(SHEETS_TABLE)
      .select('data')
      .eq('user_id', userId)
      .single();

    if (error && error.code !== 'PGRST116') {
      console.error("Supabase fetchSheetData error:", error);
      return {};
    }
    return data?.data || {};
  }

  async saveSheetData(userId: string, data: SheetData): Promise<void> {
    // Simulate network delay
    await new Promise(resolve => setTimeout(resolve, 300));
    
    const { error } = await supabase
      .from(SHEETS_TABLE)
      .upsert({ user_id: userId, data: data }, { onConflict: 'user_id' });

    if (error) {
      console.error("Supabase saveSheetData error:", error);
      throw new Error(`Failed to save sheet data: ${error.message}`);
    }
  }
}

export const db = new SupabaseService();