import React, { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { profileBasicsSchema } from '@agriconnect/shared';
import { getApi } from '@agriconnect/supabase';
import {
  Banner,
  Button,
  Card,
  Screen,
  SectionTitle,
  SelectField,
  TextArea,
  TextField,
  TopBar,
  useAuthStore,
  useFarmerByProfile,
  useProfile,
  useToast,
  useVillages,
} from '@/ui';

export default function EditProfileScreen() {
  const router = useRouter();
  const toast = useToast();
  const qc = useQueryClient();
  const profile = useProfile();
  const setProfile = useAuthStore((s) => s.setProfile);
  const farmer = useFarmerByProfile(profile.id);
  const villages = useVillages();
  const f = farmer.data;

  const [fullName, setFullName] = useState(profile.full_name);
  const [address, setAddress] = useState('');
  const [pincode, setPincode] = useState('');
  const [villageId, setVillageId] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (f && !loaded) {
      setAddress(f.address ?? '');
      setPincode(f.pincode ?? '');
      setVillageId(f.village_id ?? '');
      setLoaded(true);
    }
  }, [f, loaded]);

  const save = async () => {
    const parsed = profileBasicsSchema.safeParse({ full_name: fullName, language: profile.language || 'en' });
    const map: Record<string, string> = {};
    if (!parsed.success) {
      for (const issue of parsed.error.issues) map[String(issue.path[0])] = issue.message;
    }
    // Farm fields only exist when the farmer record is loaded; validating them
    // without it would block the save while the edits could never be persisted.
    if (f) {
      if (address.trim().length < 5) map.address = 'Address must be at least 5 characters';
      if (!/^\d{6}$/.test(pincode)) map.pincode = 'Enter a valid 6-digit pincode';
      if (!villageId) map.village_id = 'Select your village';
    }
    if (Object.keys(map).length) {
      setErrors(map);
      return;
    }
    setErrors({});
    setBanner(null);
    setBusy(true);
    try {
      const api = getApi();
      if (fullName.trim() !== profile.full_name) {
        await api.admin.updateUserProfileById(profile.id, { full_name: fullName.trim() });
        setProfile({ ...profile, full_name: fullName.trim() });
      }
      if (f) {
        await api.farmers.updateFarmerDetailsById(f.id, { address: address.trim(), pincode, village_id: villageId });
      }
      // Refresh derived data (e.g. the farmer-by-profile cart context) after saving.
      await qc.invalidateQueries();
      setNotice(null);
      toast('Profile updated', 'success');
      router.back();
    } catch (e) {
      setBanner(e instanceof Error ? e.message : 'Could not save changes');
    } finally {
      setBusy(false);
    }
  };

  const villageOptions = (villages.data ?? [])
    .filter((v) => v.is_active)
    .map((v) => ({ label: v.name, value: v.id, hint: `${v.taluka}, ${v.district}${v.channel_partner ? ` · Channel Partner: ${v.channel_partner.full_name}` : ''}` }));

  return (
    <Screen>
      <TopBar title="Edit profile" subtitle="Keep your contact & farm details up to date" profileId={profile.id} onBack={() => router.back()} showCart={false} />
      {notice ? <Banner tone="info" message={notice} /> : null}
      {banner ? <Banner tone="danger" title="Could not save" message={banner} /> : null}
      <SectionTitle title="Personal details" icon="person-outline" />
      <Card>
        <TextField label="Full name" required icon="person-outline" value={fullName} onChangeText={setFullName} error={errors.full_name} />
        <TextField label="Mobile number" value={profile.phone} editable={false} icon="call-outline" hint="Contact your Channel Partner to change your registered mobile number." />
      </Card>

      <SectionTitle title="Farm details" icon="home-outline" />
      <Card>
        {!f && !farmer.isLoading ? (
          <Banner
            tone="info"
            title="Farm details unavailable"
            message="Your farmer record could not be loaded, so only your name can be updated right now. Pull to refresh and try again."
          />
        ) : null}
        <SelectField
          label="Village"
          icon="location-outline"
          required
          value={villageId}
          options={villageOptions}
          disabled={!f}
          onChange={(v) => {
            const prev = villages.data?.find((x) => x.id === villageId);
            setVillageId(v);
            const next = villages.data?.find((x) => x.id === v);
            if (next && next.channel_partner?.id !== prev?.channel_partner?.id) {
              setNotice('Changing village also changes your mapped Channel Partner for new orders.');
            } else {
              setNotice(null);
            }
          }}
          error={errors.village_id}
          searchable
        />
        <TextArea label="Address" required value={address} onChangeText={setAddress} editable={!!f} error={errors.address} />
        <TextField label="Pincode" required icon="navigate-outline" value={pincode} onChangeText={(t) => setPincode(t.replace(/[^0-9]/g, '').slice(0, 6))} editable={!!f} keyboardType="number-pad" maxLength={6} error={errors.pincode} />
      </Card>
      <Button title="Save changes" icon="checkmark-outline" onPress={save} loading={busy} style={{ marginTop: 16 }} />
      <Button title="Cancel" variant="ghost" onPress={() => router.back()} style={{ marginTop: 8 }} />
    </Screen>
  );
}
