// Admin-only user provisioning (deployed with JWT verification ON).
//
// Body:
//   { action: 'create', input: { full_name, email, phone, role, password, village_ids? } }
//   { action: 'update', userId, patch: { full_name?, phone?, email? } }
//
// Requires the caller's Supabase access token (Authorization: Bearer <jwt>)
// and verifies the caller is an active admin before using the service role.
import {
  corsHeaders,
  errorMessage,
  friendlyDbError,
  isEmail,
  isPhone,
  MAX_VILLAGES_PER_AGRONOMIST,
  normalizePhone,
  preflight,
  serviceClient,
  todayISO,
  bearerToken,
  userClient,
} from '../_shared/Http.ts';

type Row = Record<string, unknown>;

function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function jsonWith(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return preflight();
  if (req.method !== 'POST') return jsonWith({ error: 'Method not allowed' }, 405);

  let body: Row = {};
  try {
    body = (await req.json()) as Row;
  } catch {
    return jsonWith({ error: 'Invalid JSON body' }, 400);
  }

  const admin = serviceClient();
  const token = bearerToken(req);
  if (!token) return jsonWith({ error: 'Please sign in again.' }, 401);

  try {
    // 1. Authenticate caller and require an active admin profile.
    const { data: callerData, error: callerError } = await admin.auth.getUser(token);
    if (callerError || !callerData?.user) return jsonWith({ error: 'Please sign in again.' }, 401);
    const { data: caller } = await admin.from('profiles').select('*').eq('id', callerData.user.id).maybeSingle();
    if (!caller) return jsonWith({ error: 'Your profile could not be loaded.' }, 403);
    if (!caller.is_active) return jsonWith({ error: 'Your account is inactive.' }, 403);
    if (caller.role !== 'admin') return jsonWith({ error: 'Only branch admins can manage users.' }, 403);

    const action = str(body.action);

    /* ─────────────────────────── create staff user ─────────────────────────── */
    if (action === 'create') {
      const input = (body.input ?? {}) as Row;
      const fullName = str(input.full_name);
      const email = str(input.email).toLowerCase();
      const phone = normalizePhone(input.phone);
      const role = str(input.role);
      const password = typeof input.password === 'string' ? input.password : '';
      const villageIds = Array.from(
        new Set(Array.isArray(input.village_ids) ? input.village_ids.filter((v): v is string => typeof v === 'string') : []),
      );

      if (fullName.length < 3) throw new Error('Full name must be at least 3 characters');
      if (!isEmail(email)) throw new Error('Enter a valid email address');
      if (!isPhone(phone)) throw new Error('Enter a valid 10-digit Indian mobile number');
      if (!['channel_partner', 'agronomist'].includes(role)) throw new Error('Select a valid staff role');
      if (password.length < 6 || password.length > 72) throw new Error('Password must be between 6 and 72 characters');
      if (role === 'agronomist' && villageIds.length > MAX_VILLAGES_PER_AGRONOMIST) {
        throw new Error(`An agronomist can be assigned at most ${MAX_VILLAGES_PER_AGRONOMIST} villages`);
      }

      const { data: existing } = await admin.from('profiles').select('id, email, phone');
      if ((existing ?? []).some((p) => String(p.email ?? '').toLowerCase() === email)) {
        throw new Error('A user with this email already exists');
      }
      if ((existing ?? []).some((p) => p.phone === phone)) {
        throw new Error('A user with this phone number already exists');
      }
      if (role === 'agronomist' && villageIds.length) {
        const { data: villages } = await admin.from('villages').select('id').in('id', villageIds);
        if ((villages ?? []).length !== villageIds.length) throw new Error('One of the selected villages does not exist');
      }

      const { data: created, error: createError } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { skip_profile: true, full_name: fullName, phone, role },
      });
      if (createError || !created?.user) {
        throw new Error(friendlyDbError(createError?.message ?? '', 'Could not create the login account'));
      }
      const userId = created.user.id;

      try {
        const { data: profile, error: profileError } = await admin
          .from('profiles')
          .insert({
            id: userId,
            role,
            full_name: fullName,
            phone,
            email,
            avatar_url: null,
            is_active: true,
            language: 'en',
          })
          .select('*')
          .single();
        if (profileError || !profile) {
          throw new Error(friendlyDbError(profileError?.message ?? '', 'Could not create the user profile'));
        }

        if (role === 'agronomist' && villageIds.length) {
          const { error: linkError } = await admin
            .from('agronomist_villages')
            .insert(villageIds.map((village_id) => ({ agronomist_id: userId, village_id })));
          if (linkError) throw new Error(linkError.message || 'Could not assign villages');
          // Use the caller's JWT so generate_visit_timetable sees an admin auth.uid().
          const { error: ttError } = await userClient(token).rpc('generate_visit_timetable', {
            p_agronomist_id: userId,
            p_start_date: todayISO(),
            p_days: 14,
          });
          if (ttError) console.error('generate_visit_timetable failed:', ttError.message);
        }

        const { error: noteError } = await admin.from('notifications').insert({
          profile_id: userId,
          title: 'Welcome to Agri Connect',
          body: 'Your staff account has been created. You can now log in with your email and password.',
          type: 'registration',
        });
        if (noteError) console.error('welcome notification failed:', noteError.message);

        return jsonWith({ profile });
      } catch (e) {
        await admin.auth.admin.deleteUser(userId).catch(() => undefined);
        await admin.from('profiles').delete().eq('id', userId);
        throw e;
      }
    }

    /* ─────────────────────────── update user basics ─────────────────────────── */
    if (action === 'update') {
      const userId = str(body.userId);
      const patch = (body.patch ?? {}) as Row;
      if (!userId) throw new Error('User id is required');

      const { data: target, error: targetError } = await admin.from('profiles').select('*').eq('id', userId).maybeSingle();
      if (targetError || !target) throw new Error('User profile not found');

      const { data: allProfiles } = await admin.from('profiles').select('id, email, phone');
      const update: Row = {};

      if (patch.full_name !== undefined) {
        const name = str(patch.full_name);
        if (name.length < 3) throw new Error('Full name must be at least 3 characters');
        update.full_name = name;
      }
      if (patch.email !== undefined) {
        const email = str(patch.email).toLowerCase();
        if (email && !isEmail(email)) throw new Error('Enter a valid email address');
        if (email && (allProfiles ?? []).some((p) => p.id !== userId && String(p.email ?? '').toLowerCase() === email)) {
          throw new Error('Email is already in use');
        }
        update.email = email || null;
      }
      if (patch.phone !== undefined) {
        const phone = normalizePhone(patch.phone);
        if (!isPhone(phone)) throw new Error('Enter a valid 10-digit mobile number');
        if ((allProfiles ?? []).some((p) => p.id !== userId && p.phone === phone)) {
          throw new Error('Phone number is already in use');
        }
        update.phone = phone;
      }

      // Keep the Supabase Auth login in sync where it is safe to do so.
      const { data: authData } = await admin.auth.admin.getUserById(userId);
      const authUser = authData?.user;
      const authEmail = String(authUser?.email ?? '').toLowerCase();
      if (authUser) {
        if (authEmail.endsWith('@otp.agriconnect.demo')) {
          // Synthetic phone-based login: keep the auth email tied to the phone.
          if (typeof update.phone === 'string' && update.phone !== target.phone) {
            const { error } = await admin.auth.admin.updateUserById(userId, {
              email: `${update.phone}@otp.agriconnect.demo`,
              email_confirm: true,
            });
            if (error) throw new Error(friendlyDbError(error.message, 'Could not update the login phone'));
          }
        } else if (typeof update.email === 'string' && update.email !== authEmail) {
          const { error } = await admin.auth.admin.updateUserById(userId, {
            email: update.email,
            email_confirm: true,
          });
          if (error) throw new Error(friendlyDbError(error.message, 'Could not update the login email'));
        }
      }

      if (Object.keys(update).length) {
        const { error } = await admin.from('profiles').update(update).eq('id', userId);
        if (error) throw new Error(friendlyDbError(error.message, 'Could not update the user'));
      }
      return jsonWith({ ok: true });
    }

    return jsonWith({ error: 'Unknown action' }, 400);
  } catch (e) {
    return jsonWith({ error: errorMessage(e) }, 400);
  }
});
