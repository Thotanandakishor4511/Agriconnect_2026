import type { PhoneLookup, Profile, RegisterFarmerInput } from '@agriconnect/shared';

/** Auth methods exposed as `AgriApi['auth']`. */
export interface AuthContract {
  getCurrentProfile(): Promise<Profile | null>;
  onAuthStateChange(cb: (profile: Profile | null) => void): () => void;
  signInWithPassword(email: string, password: string): Promise<Profile>;
  lookupPhone(phone: string): Promise<PhoneLookup>;
  verifyPhoneOtp(phone: string, code: string): Promise<{ profile: Profile | null; needsRegistration: boolean }>;
  registerFarmer(input: RegisterFarmerInput): Promise<Profile>;
  signOut(): Promise<void>;
}
