// Public mobile auth gateway (deployed with verify_jwt = false).
//
// Actions:
//   lookupPhone             { phone }
//                           → { exists, profile }
//   verifyPhoneOtp          { phone, code }
//                           → { profile, needsRegistration, session? }
//   registerMobileAccount   { role, full_name, phone, code, email, password, farmer fields? }
//                           → self-registration for Farmer, Agronomist or Channel Partner
//   registerFarmerByStaff   { ...farmer fields } + Bearer staff JWT
//                           → staff registers a farmer who can sign in on the OTP tab (phone + 123456)
//
// The OTP is the app's fixed verification code (123456) by product decision;
// swapping in a real SMS provider only requires replacing the verify step.
import {
  MOCK_OTP,
  anonClient,
  bearerToken,
  currentSeason,
  errorMessage,
  friendlyDbError,
  isEmail,
  isPhone,
  json,
  normalizePhone,
  preflight,
  serviceClient,
} from '../_shared/Http.ts';

type Row = Record<string, unknown>;

function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function cropList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return Array.from(new Set(value.filter((v): v is string => typeof v === 'string' && v.length > 0)));
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function mintSession(admin: any, anon: any, email: string): Promise<{ access_token: string; refresh_token: string }> {
  const { data: link, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
  const hashed = link?.properties?.hashed_token as string | undefined;
  if (error || !hashed) throw new Error(error?.message || 'Could not start a login session. Try password login.');
  const { data: verified, error: verifyError } = await anon.auth.verifyOtp({ token_hash: hashed, type: 'magiclink' });
  if (verifyError || !verified?.session) {
    throw new Error(verifyError?.message || 'Could not start a login session. Try password login.');
  }
  return {
    access_token: verified.session.access_token as string,
    refresh_token: verified.session.refresh_token as string,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function insertCrops(admin: any, farmerId: string, cropIds: string[]): Promise<void> {
  if (!cropIds.length) return;
  const { season, year } = currentSeason();
  const { error } = await admin
    .from('farmer_crops')
    .upsert(
      cropIds.map((cropId) => ({ farmer_id: farmerId, crop_id: cropId, season, year })),
      { onConflict: 'farmer_id,crop_id,season,year', ignoreDuplicates: true },
    );
  if (error) console.error('farmer_crops insert failed:', error.message);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return preflight();
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let body: Row = {};
  try {
    body = (await req.json()) as Row;
  } catch {
    return json({ error: 'Invalid JSON body' }, 400);
  }

  const action = str(body.action);
  const admin = serviceClient();
  const anon = anonClient();

  try {
    /* ─────────────── lookup ─────────────── */
    if (action === 'lookupPhone') {
      const phone = normalizePhone(body.phone);
      if (!isPhone(phone)) throw new Error('Enter a valid 10-digit mobile number');
      const { data: profile } = await admin.from('profiles').select('*').eq('phone', phone).maybeSingle();
      if (!profile) return json({ exists: false, profile: null });
      if (!profile.is_active) throw new Error('Your account has been deactivated. Please contact the branch admin.');
      return json({ exists: true, profile });
    }

    /* ─────────────── verify OTP (existing mobile user) ─────────────── */
    if (action === 'verifyPhoneOtp') {
      const phone = normalizePhone(body.phone);
      const code = str(body.code);
      if (!isPhone(phone)) throw new Error('Enter a valid 10-digit mobile number');
      if (code !== MOCK_OTP) throw new Error(`Invalid OTP. Enter ${MOCK_OTP}.`);
      const { data: profile } = await admin.from('profiles').select('*').eq('phone', phone).maybeSingle();
      if (!profile) return json({ profile: null, needsRegistration: true });
      if (!profile.is_active) throw new Error('Your account has been deactivated. Please contact the branch admin.');
      if (!['farmer', 'agronomist', 'channel_partner'].includes(profile.role as string)) {
        throw new Error('Admin accounts must sign in through the admin web portal.');
      }
      const { data: userData, error: userError } = await admin.auth.admin.getUserById(profile.id);
      const authEmail = userData?.user?.email;
      if (userError || !authEmail) throw new Error('No login is linked to this account yet. Contact your branch admin.');
      const session = await mintSession(admin, anon, authEmail);
      return json({ profile, needsRegistration: false, session });
    }

    /* ─────────────── self registration (all mobile roles) ─────────────── */
    if (action === 'registerMobileAccount') {
      if (str(body.code) && str(body.code) !== MOCK_OTP) throw new Error(`Invalid OTP. Enter ${MOCK_OTP}.`);
      const role = str(body.role);
      const fullName = str(body.full_name);
      const phone = normalizePhone(body.phone);
      const email = str(body.email).toLowerCase();
      const password = typeof body.password === 'string' ? body.password : '';
      const villageId = str(body.village_id);
      const address = str(body.address);
      const pincode = str(body.pincode);
      const photoUrl = str(body.photo_url) || null;

      if (!['farmer', 'agronomist', 'channel_partner'].includes(role)) {
        throw new Error('Select a valid role: Farmer, Agronomist or Channel Partner.');
      }
      if (fullName.length < 2) throw new Error('Please enter your full name');
      if (!isPhone(phone)) throw new Error('Enter a valid 10-digit Indian mobile number');
      if (!isEmail(email)) throw new Error('Enter a valid email address');
      if (password.length < 6 || password.length > 72) throw new Error('Password must be between 6 and 72 characters');

      if (role === 'farmer') {
        if (!villageId) throw new Error('Please select an active village');
        if (address.length < 5) throw new Error('Please enter your address');
        if (!/^\d{6}$/.test(pincode)) throw new Error('Enter a valid 6-digit pincode');
      }

      const { data: phoneTaken } = await admin.from('profiles').select('id').eq('phone', phone).maybeSingle();
      if (phoneTaken) throw new Error('An account with this mobile number already exists. Please log in instead.');
      const { data: emailTaken } = await admin.from('profiles').select('id').eq('email', email).maybeSingle();
      if (emailTaken) throw new Error('An account with this email already exists. Please log in instead.');

      const { data: created, error: createError } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { skip_profile: true, full_name: fullName, phone, role },
      });
      if (createError || !created?.user) {
        throw new Error(friendlyDbError(createError?.message ?? '', 'Could not create your account'));
      }
      const userId = created.user.id;

      if (role === 'farmer') {
        let registered = false;
        try {
          const { error: rpcError } = await admin.rpc('register_farmer', {
            p_full_name: fullName,
            p_phone: phone,
            p_village_id: villageId,
            p_address: address,
            p_pincode: pincode,
            p_email: email,
            p_photo_url: photoUrl,
            p_registered_by: userId,
          });
          if (rpcError) throw new Error(rpcError.message || 'Registration failed');
          registered = true;

          const { data: farmerRow } = await admin.from('farmers').select('id').eq('profile_id', userId).maybeSingle();
          if (farmerRow?.id) await insertCrops(admin, farmerRow.id as string, cropList(body.crop_ids));
          return json({ ok: true, profile_id: userId, role });
        } catch (e) {
          if (!registered) await admin.auth.admin.deleteUser(userId).catch(() => undefined);
          throw e;
        }
      }

      // Agronomist / Channel Partner self-registration creates the profile only.
      // Village assignments are managed by the branch admin after registration.
      try {
        const { error: profileError } = await admin.from('profiles').insert({
          id: userId,
          role,
          full_name: fullName,
          phone,
          email,
          avatar_url: photoUrl,
          is_active: true,
          language: 'en',
        });
        if (profileError) {
          throw new Error(friendlyDbError(profileError.message ?? '', 'Could not create your profile'));
        }
        const { error: noteError } = await admin.from('notifications').insert({
          profile_id: userId,
          title: 'Welcome to Agri Connect',
          body: 'Your account is active. The branch admin will assign your villages shortly.',
          type: 'registration',
        });
        if (noteError) console.error('welcome notification failed:', noteError.message);
        return json({ ok: true, profile_id: userId, role });
      } catch (e) {
        await admin.auth.admin.deleteUser(userId).catch(() => undefined);
        throw e;
      }
    }

    /* ─────────────── staff registers a farmer ─────────────── */
    if (action === 'registerFarmerByStaff') {
      const token = bearerToken(req);
      if (!token) throw new Error('Please sign in again to register a farmer.');
      const { data: callerData, error: callerError } = await admin.auth.getUser(token);
      if (callerError || !callerData?.user) throw new Error('Please sign in again to register a farmer.');
      const { data: caller } = await admin.from('profiles').select('*').eq('id', callerData.user.id).maybeSingle();
      if (!caller) throw new Error('Your profile could not be loaded.');
      if (!caller.is_active) throw new Error('Your account is inactive.');
      if (!['admin', 'channel_partner', 'agronomist'].includes(caller.role as string)) {
        throw new Error('Only staff can register farmers.');
      }

      const fullName = str(body.full_name);
      const phone = normalizePhone(body.phone);
      const email = str(body.email).toLowerCase();
      const villageId = str(body.village_id);
      const address = str(body.address);
      const pincode = str(body.pincode);
      const photoUrl = str(body.photo_url) || null;

      if (fullName.length < 2) throw new Error('Please enter the farmer name');
      if (!isPhone(phone)) throw new Error('Enter a valid 10-digit Indian mobile number');
      if (email && !isEmail(email)) throw new Error('Enter a valid email address');
      if (!villageId) throw new Error('Please select an active village');
      if (address.length < 5) throw new Error('Please enter the address');
      if (!/^\d{6}$/.test(pincode)) throw new Error('Enter a valid 6-digit pincode');

      const { data: village } = await admin
        .from('villages')
        .select('id, name, is_active, assigned_channel_partner_id')
        .eq('id', villageId)
        .maybeSingle();
      if (!village || !village.is_active) throw new Error('Please select an active village');

      if (caller.role === 'channel_partner' && village.assigned_channel_partner_id !== caller.id) {
        throw new Error('This village is not assigned to you');
      }
      if (caller.role === 'agronomist') {
        const { data: link } = await admin
          .from('agronomist_villages')
          .select('village_id')
          .eq('agronomist_id', caller.id)
          .eq('village_id', villageId)
          .maybeSingle();
        if (!link) throw new Error('This village is not in your assigned villages');
      }

      const { data: phoneTaken } = await admin.from('profiles').select('id').eq('phone', phone).maybeSingle();
      if (phoneTaken) throw new Error('An account with this mobile number already exists. Please log in instead.');
      if (email) {
        const { data: emailTaken } = await admin.from('profiles').select('id').eq('email', email).maybeSingle();
        if (emailTaken) throw new Error('An account with this email already exists.');
      }

      // Synthetic login email so the farmer can always sign in with mobile + OTP.
      const syntheticEmail = `${phone}@otp.agriconnect.demo`;
      const { data: created, error: createError } = await admin.auth.admin.createUser({
        email: syntheticEmail,
        password: `${crypto.randomUUID()}Aa1!`,
        email_confirm: true,
        user_metadata: { skip_profile: true, full_name: fullName, phone, role: 'farmer' },
      });
      if (createError || !created?.user) {
        throw new Error(friendlyDbError(createError?.message ?? '', 'Could not create the farmer login'));
      }
      const userId = created.user.id;
      let registered = false;
      try {
        // p_registered_by = the new farmer's auth user so profiles.id matches auth.users.id.
        const { error: rpcError } = await admin.rpc('register_farmer', {
          p_full_name: fullName,
          p_phone: phone,
          p_village_id: villageId,
          p_address: address,
          p_pincode: pincode,
          p_email: email || null,
          p_photo_url: photoUrl,
          p_registered_by: userId,
        });
        if (rpcError) throw new Error(rpcError.message || 'Farmer could not be registered');
        registered = true;

        const { data: farmerRow } = await admin.from('farmers').select('id').eq('profile_id', userId).maybeSingle();
        if (farmerRow?.id) await insertCrops(admin, farmerRow.id as string, cropList(body.crop_ids));

        // Staff-style notifications (the RPC treated the registration as self-service).
        const { data: agroLink } = await admin
          .from('agronomist_villages')
          .select('agronomist_id')
          .eq('village_id', villageId)
          .order('created_at', { ascending: true })
          .limit(1)
          .maybeSingle();
        const cpId = (village.assigned_channel_partner_id as string | null) ?? null;
        const agroId = (agroLink?.agronomist_id as string | null) ?? null;
        const notes: Row[] = [];
        if (cpId) {
          notes.push({
            profile_id: cpId,
            title: 'New farmer registered',
            body: `${fullName} registered in ${village.name as string}. Please contact them for their first order.`,
            type: 'registration',
          });
        }
        if (agroId && agroId !== cpId) {
          notes.push({
            profile_id: agroId,
            title: 'New farmer registered',
            body: `${fullName} registered in ${village.name as string}.`,
            type: 'registration',
          });
        }
        const { data: admins } = await admin.from('profiles').select('id').eq('role', 'admin').eq('is_active', true);
        for (const adminRow of admins ?? []) {
          notes.push({
            profile_id: adminRow.id as string,
            title: 'New farmer registered',
            body: `${fullName} (${village.name as string}) was registered on the platform.`,
            type: 'registration',
          });
        }
        if (notes.length) {
          const { error: noteError } = await admin.from('notifications').insert(notes);
          if (noteError) console.error('staff registration notifications failed:', noteError.message);
        }

        return json({
          profile_id: userId,
          farmer_id: (farmerRow?.id as string) ?? null,
          channel_partner_id: cpId,
          village_id: villageId,
        });
      } catch (e) {
        if (!registered) await admin.auth.admin.deleteUser(userId).catch(() => undefined);
        throw e;
      }
    }

    return json({ error: 'Unknown action' }, 400);
  } catch (e) {
    return json({ error: errorMessage(e) }, 400);
  }
});
