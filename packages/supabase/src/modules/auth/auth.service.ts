import { MOCK_OTP, normalizePhone, phoneToEmail, type PhoneLookup, type Profile, type RegisterMobileAccountInput } from '@agriconnect/shared';
import type { AgriSupabaseClient } from '../../SupabaseClient';
import type { AuthContract } from './auth.contract';
import { createAuthRepository } from './auth.repository';

/** Public auth contract (`AgriApi['auth']`). */
export type AuthService = AuthContract;

/**
 * Converts Supabase Auth error messages into branch-friendly wording.
 */
function authErrorMessage(message: string): string {
  if (/invalid login credentials/i.test(message)) return 'Incorrect email/mobile number or password.';
  if (/email not confirmed/i.test(message)) return 'Your email address is not confirmed yet. Contact the branch admin.';
  if (/rate limit|too many requests/i.test(message)) return 'Too many attempts. Please wait a moment and try again.';
  return message || 'Sign in failed';
}

/**
 * Business operations for authentication: password/phone/OTP sign-in, mobile
 * role self-registration and session profile lookup. Uses `auth.repository.ts`
 * for all Supabase Auth and Edge Function calls.
 */
export function createAuthService(sb: AgriSupabaseClient): AuthService {
  const repo = createAuthRepository(sb);

  /** Loads the profile row for an auth user id (null when missing). */
  const fetchProfile = async (userId: string): Promise<Profile | null> => repo.findAuthProfileByUserId(userId);

  /** Signs in with email/password and throws the friendly auth error when Supabase rejects it. */
  const signInViaAuth = async (email: string, password: string): Promise<void> => {
    const error = await repo.signInWithSupabasePassword(email, password);
    if (error) throw new Error(authErrorMessage(error));
  };

  /** Reads the freshly signed-in profile and rejects missing or deactivated accounts. */
  const fetchOwnProfileAfterSignIn = async (): Promise<Profile> => {
    const userId = await repo.getAuthenticatedSessionUserId();
    const fresh = userId ? await fetchProfile(userId) : null;
    if (!fresh) {
      await repo.signOutSupabaseSession();
      throw new Error('Your account profile could not be loaded. Contact the branch admin.');
    }
    if (!fresh.is_active) {
      await repo.signOutSupabaseSession();
      throw new Error('Your account has been deactivated. Please contact the branch admin.');
    }
    return fresh;
  };

  return {
    /** Returns the active profile of the current session, or null when signed out/inactive. */
    async getCurrentAuthenticatedProfile() {
      const userId = await repo.getAuthenticatedSessionUserId();
      if (!userId) return null;
      const profile = await fetchProfile(userId);
      if (!profile || !profile.is_active) return null;
      return profile;
    },

    /** Watches auth state changes and emits the active profile (deferred to avoid auth deadlocks). */
    subscribeToAuthStateChange(cb) {
      return repo.subscribeToSupabaseAuthChanges((userId) => {
        // Defer Supabase reads until after the callback returns (documented auth deadlock guard).
        setTimeout(() => {
          if (!userId) {
            cb(null);
            return;
          }
          fetchProfile(userId)
            .then((profile) => cb(profile && profile.is_active ? profile : null))
            .catch(() => cb(null));
        }, 0);
      });
    },

    /** Signs in with an email or 10-digit mobile number and returns the active profile. */
    async signInWithEmailOrPhoneAndPassword(identifier, password) {
      const key = identifier.trim();
      const emailInput = key.toLowerCase();

      if (key.includes('@')) {
        await signInViaAuth(emailInput, password);
        return fetchOwnProfileAfterSignIn();
      }

      // Mobile sign-in: resolve the account's login email through the auth
      // gateway (profiles are not readable by anonymous clients under RLS).
      const phone = normalizePhone(key);
      if (phone.length !== 10) throw new Error('Enter a valid 10-digit mobile number or email');
      const lookup = await repo.lookupUserProfileByPhoneViaEdge(phone);
      if (!lookup?.exists || !lookup.profile) {
        throw new Error('No account found with this mobile number. Check the number or register first.');
      }
      if (!lookup.profile.is_active) {
        throw new Error('Your account has been deactivated. Please contact the branch admin.');
      }
      const profileEmail = lookup.profile.email?.trim().toLowerCase();
      const syntheticEmail = phoneToEmail(phone);
      const candidates = Array.from(new Set([profileEmail, syntheticEmail].filter((v): v is string => !!v)));
      let lastError: unknown = null;
      for (const email of candidates) {
        try {
          await signInViaAuth(email, password);
        } catch (e) {
          // Only try the next candidate email when the sign-in itself failed
          // (e.g. a staff-registered farmer whose optional email differs from auth).
          lastError = e;
          continue;
        }
        // Signed in: surface profile problems (deactivated, missing) instead of retrying.
        return await fetchOwnProfileAfterSignIn();
      }
      throw lastError instanceof Error ? lastError : new Error('Sign in failed');
    },

    /** Looks up whether a mobile account exists for a phone number (used by phone login). */
    async lookupUserProfileByPhone(phone): Promise<PhoneLookup> {
      return repo.lookupUserProfileByPhoneViaEdge(phone);
    },

    /** Verifies the phone OTP, starts the session and returns the active profile (or needsRegistration). */
    async verifyPhoneOtpCode(phone, code) {
      if (code !== MOCK_OTP) throw new Error(`Invalid OTP. Enter ${MOCK_OTP}.`);
      const result = await repo.verifyPhoneOtpViaEdge(phone, code);
      if (result.needsRegistration || !result.profile) {
        return { profile: null, needsRegistration: true };
      }
      if (!result.session?.access_token || !result.session.refresh_token) {
        throw new Error('Could not start a login session. Please try password login.');
      }
      await repo.setSupabaseAuthSession(result.session);
      const fresh = await fetchProfile(result.profile.id);
      if (!fresh) {
        await repo.signOutSupabaseSession();
        throw new Error('Your account profile could not be loaded. Contact the branch admin.');
      }
      if (!fresh.is_active) {
        await repo.signOutSupabaseSession();
        throw new Error('Your account has been deactivated. Please contact the branch admin.');
      }
      return { profile: fresh, needsRegistration: false };
    },

    /** Self-registers a Farmer, Agronomist or Channel Partner through the Edge Function and signs them in. */
    async registerMobileAccount(input: RegisterMobileAccountInput) {
      // Self-registration creates a confirmed email+password Supabase Auth user
      // and the linked profile (plus farmer record for farmers) in the Edge Function.
      const email = input.email.trim().toLowerCase();
      const password = input.password;
      const payload: Record<string, unknown> = {
        role: input.role,
        full_name: input.full_name.trim(),
        phone: normalizePhone(input.phone),
        email,
        password,
        photo_url: input.photo_url ?? null,
      };
      if (input.role === 'farmer') {
        payload.village_id = input.village_id ?? '';
        payload.address = (input.address ?? '').trim();
        payload.pincode = input.pincode ?? '';
        payload.crop_ids = input.crop_ids ?? [];
      }
      await repo.registerMobileAccountViaEdge(payload);
      // Establish the browser/app auth session the same way as password login.
      await signInViaAuth(email, password);
      return fetchOwnProfileAfterSignIn();
    },

    /** Signs the current user out of Supabase Auth. */
    async signOutCurrentSession() {
      await repo.signOutSupabaseSession();
    },
  };
}
