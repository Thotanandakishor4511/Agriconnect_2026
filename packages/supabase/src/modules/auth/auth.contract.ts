import type { PhoneLookup, Profile, RegisterMobileAccountInput } from '@agriconnect/shared';

/** Auth methods exposed as `AgriApi['auth']`. */
export interface AuthContract {
  getCurrentAuthenticatedProfile(): Promise<Profile | null>;
  subscribeToAuthStateChange(cb: (profile: Profile | null) => void): () => void;
  signInWithEmailOrPhoneAndPassword(email: string, password: string): Promise<Profile>;
  lookupUserProfileByPhone(phone: string): Promise<PhoneLookup>;
  verifyPhoneOtpCode(phone: string, code: string): Promise<{ profile: Profile | null; needsRegistration: boolean }>;
  registerMobileAccount(input: RegisterMobileAccountInput): Promise<Profile>;
  signOutCurrentSession(): Promise<void>;
}
