import type { PhoneLookup, Profile } from '@agriconnect/shared';
import type { AgriSupabaseClient } from '../../SupabaseClient';
import { invokeEdge, invalidateReferenceCache, maybe } from '../../SupabaseHelpers';

/**
 * Data access for authentication: profiles, Supabase Auth session methods and
 * the `mobile-auth` Edge Function. Business rules and friendly error messages
 * stay in `auth.service.ts`.
 */
export function createAuthRepository(sb: AgriSupabaseClient) {
  return {
    /** Loads one profile row by auth user id; returns null when missing. */
    async findAuthProfileByUserId(userId: string): Promise<Profile | null> {
      return maybe<Profile>(sb.from('profiles').select('*').eq('id', userId).maybeSingle());
    },

    /** Returns the auth user id of the current session, or null when signed out. */
    async getAuthenticatedSessionUserId(): Promise<string | null> {
      const { data } = await sb.auth.getSession();
      return data.session?.user?.id ?? null;
    },

    /** Subscribes to Supabase auth changes and forwards the signed-in user id (or null). */
    subscribeToSupabaseAuthChanges(cb: (userId: string | null) => void): () => void {
      const { data } = sb.auth.onAuthStateChange((_event, session) => {
        cb(session?.user?.id ?? null);
      });
      return () => data.subscription.unsubscribe();
    },

    /** Signs in with email + password; returns Supabase's error message or null on success. */
    async signInWithSupabasePassword(email: string, password: string): Promise<string | null> {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      return error ? error.message : null;
    },

    /** Ends the current Supabase auth session. */
    async signOutSupabaseSession(): Promise<void> {
      await sb.auth.signOut();
    },

    /** Sets the auth session from an access/refresh token pair returned by the Edge Function. */
    async setSupabaseAuthSession(session: { access_token: string; refresh_token: string }): Promise<void> {
      const { error } = await sb.auth.setSession(session);
      if (error) throw new Error(error.message);
    },

    /** Resolves a phone number to a mobile account via the `mobile-auth` Edge Function. */
    async lookupUserProfileByPhoneViaEdge(phone: string): Promise<PhoneLookup> {
      return invokeEdge<PhoneLookup>(sb, 'mobile-auth', { action: 'lookupPhone', phone });
    },

    /** Verifies a phone OTP via the `mobile-auth` Edge Function (may return a session). */
    async verifyPhoneOtpViaEdge(phone: string, code: string) {
      return invokeEdge<{
        profile: Profile | null;
        needsRegistration: boolean;
        session?: { access_token: string; refresh_token: string };
      }>(sb, 'mobile-auth', { action: 'verifyPhoneOtp', phone, code });
    },

    /** Creates a mobile account login + profile atomically via the `mobile-auth` Edge Function. */
    async registerMobileAccountViaEdge(payload: Record<string, unknown>): Promise<{ ok: boolean; profile_id: string }> {
      const result = await invokeEdge<{ ok: boolean; profile_id: string }>(sb, 'mobile-auth', {
        action: 'registerMobileAccount',
        ...payload,
      });
      invalidateReferenceCache(sb, 'profiles');
      return result;
    },
  };
}

export type AuthRepository = ReturnType<typeof createAuthRepository>;
