import React, { useMemo, useState } from 'react';
import {Linking, Pressable, Text, View} from 'react-native';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  formatCurrency,
  formatDate,
  marketRouteForRole,
  normalizePhone,
  registrationSchema,
  type ColorTokens
} from '@agriconnect/shared';
import { getApi } from '@agriconnect/supabase';
import { useApiMutation, useFarmer, useOrders, useRefresh, useVillages, useCrops } from './hooks';
import { useCartStore } from './store';
import { useProfile } from './providers';
import {
  colors,
  controlHeight,
  radius,
  spacing,
  typography,
  useThemeStyles,
  defineStyles
} from './theme';
import {
  Avatar,
  Badge,
  Banner,
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorState,
  KeyValue,
  Screen,
  SectionTitle,
  SelectField,
  SkeletonList,
  TextArea,
  TextField,
  useToast,
} from './ui';
import { TopBar } from './nav';
import { OrderCard, OrderStatusBadge, PaymentBadge } from './domain';

export function StaffFarmerDetailScreen() {
  const styles = useThemeStyles(makeStyles);
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === 'string' ? params.id : '';
  const router = useRouter();
  const toast = useToast();
  const profile = useProfile();
  const { refreshing, onRefresh } = useRefresh();
  const farmer = useFarmer(id || undefined);
  const orders = useOrders({ farmerId: id }, !!id);
  const f = farmer.data;
  const active = !!f && f.is_active && f.profile.is_active;

  const toggleActive = useApiMutation((next: boolean) => getApi().farmers.updateFarmerActiveStatusById(id, next), {
    onSuccess: (_d, next) => toast(next ? 'Farmer account activated' : 'Farmer account deactivated', 'success'),
  });

  if (farmer.isLoading) {
    return (
      <Screen>
        <TopBar title="Farmer" profileId={profile.id} onBack={() => router.back()} />
        <SkeletonList count={3} height={130} />
      </Screen>
    );
  }

  if (farmer.isError || !f) {
    return (
      <Screen>
        <TopBar title="Farmer" profileId={profile.id} onBack={() => router.back()} />
        <ErrorState title="Farmer not found" message={farmer.error?.message ?? 'This farmer is outside your assigned villages.'} onRetry={() => void farmer.refetch()} />
      </Screen>
    );
  }

  const startOrder = () => {
    if (!active) {
      toast('This farmer account is inactive. Activate it before placing orders.', 'error');
      return;
    }
    useCartStore.getState().setContext({
      farmerId: f.id,
      farmerName: f.profile.full_name,
      deliveryAddress: f.address ?? '',
      villageId: f.village_id,
    });
    router.push(marketRouteForRole(profile.role) as Href);
  };

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <TopBar title={f.profile.full_name} subtitle={`Farmer · ${f.village?.name ?? '—'}`} profileId={profile.id} onBack={() => router.back()} showCart={false} />

      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Avatar name={f.profile.full_name} uri={f.profile.avatar_url ?? f.photo_url} size={58} />
          <View style={{ flex: 1 }}>
            <Text style={typography.h2}>{f.profile.full_name}</Text>
            <Text style={typography.small}>+91 {f.profile.phone}{f.profile.email ? ` · ${f.profile.email}` : ''}</Text>
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
              <Badge label={active ? 'Active' : 'Inactive'} tone={active ? 'success' : 'danger'} size="sm" />
              <Badge
                label={f.ordered_this_season ? 'Ordered this season' : f.total_orders > 0 ? 'Idle this season' : 'Never purchased'}
                tone={f.ordered_this_season ? 'success' : f.total_orders > 0 ? 'warning' : 'danger'}
                size="sm"
              />
            </View>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
          <Button title="Call farmer" icon="call-outline" variant="secondary" size="sm" onPress={() => void Linking.openURL(`tel:+91${f.profile.phone}`)} style={{ flex: 1 }} />
          <Pressable
            disabled={toggleActive.isPending}
            onPress={() => void toggleActive.mutateAsync(!active).catch((e) => toast(e instanceof Error ? e.message : 'Could not update status', 'error'))}
            style={[styles.toggleBtn, { borderColor: active ? colors.danger : colors.primary, opacity: toggleActive.isPending ? 0.5 : 1 }]}
          >
            <Ionicons name={active ? 'person-remove-outline' : 'person-add-outline'} size={15} color={active ? colors.danger : colors.primary} />
            <Text style={{ fontSize: 13.5, fontWeight: '700', color: active ? colors.danger : colors.primary, marginLeft: 5 }}>{active ? 'Deactivate' : 'Activate'}</Text>
          </Pressable>
        </View>
      </Card>

      <Button title={`New order for ${f.profile.full_name.split(' ')[0]}`} icon="cart-outline" onPress={startOrder} disabled={!active} style={{ marginTop: spacing.md }} />

      <SectionTitle title="Farm details" icon="home-outline" />
      <Card style={{ gap: 9 }}>
        <KeyValue label="Village" value={f.village ? `${f.village.name}, ${f.village.taluka}, ${f.village.district}` : '—'} />
        <KeyValue label="Address" value={f.address || '—'} />
        <KeyValue label="Pincode" value={f.pincode || '—'} />
        <KeyValue label="Channel Partner" value={f.channel_partner ? f.channel_partner.full_name : 'Not assigned'} />
        <KeyValue label="Agronomist" value={f.agronomist ? f.agronomist.full_name : 'Not assigned'} />
        <KeyValue label="Registered on" value={formatDate(f.created_at)} />
      </Card>

      {f.crops_detail.length > 0 ? (
        <>
          <SectionTitle title="Crops grown" icon="leaf-outline" />
          <Card>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {f.crops_detail.map((c) => (
                <View key={`${c.crop_id}-${c.season}-${c.year}`} style={styles.cropPill}>
                  <Ionicons name="leaf" size={13} color={colors.primary} />
                  <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text, marginLeft: 5 }}>{c.name}</Text>
                  <Text style={{ fontSize: 12, color: colors.muted, marginLeft: 5 }}>{c.season} {c.year}</Text>
                </View>
              ))}
            </View>
          </Card>
        </>
      ) : null}

      <SectionTitle title="Purchase history" icon="receipt-outline" />
      <Card style={{ marginBottom: spacing.md, gap: 8 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <MiniStat label="Total orders" value={String(f.total_orders)} />
          <MiniStat label="Total spent" value={formatCurrency(f.total_spent)} />
          <MiniStat label="Last order" value={f.last_order_at ? formatDate(f.last_order_at, false) : '—'} />
        </View>
        {!f.ordered_this_season ? (
          <Text style={[typography.small, { color: colors.warning, fontWeight: '700' }]}>
            <Ionicons name="alert-circle-outline" size={13} color={colors.warning} /> This farmer has not ordered this season — follow up and share relevant products.
          </Text>
        ) : null}
      </Card>

      {orders.isLoading ? (
        <SkeletonList count={2} height={150} />
      ) : (orders.data ?? []).length === 0 ? (
        <EmptyState icon="receipt-outline" title="No orders yet" message="Place the first order for this farmer from the marketplace." compact />
      ) : (
        (orders.data ?? []).map((o) => <OrderCard key={o.id} order={o} onPress={() => router.push(`/OrderDetails?id=${o.id}` as Href)} />)
      )}
    </Screen>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bgAlt, borderRadius: radius.md, paddingVertical: 9, alignItems: 'center', paddingHorizontal: 4 }}>
      <Text style={{ fontSize: 14.5, fontWeight: '800', color: colors.text }} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={{ fontSize: 10.5, color: colors.muted, fontWeight: '600', marginTop: 1, textAlign: 'center' }}>{label}</Text>
    </View>
  );
}

export function StaffRegisterFarmerScreen() {
  const router = useRouter();
  const toast = useToast();
  const profile = useProfile();
  const villages = useVillages();
  const crops = useCrops();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [villageId, setVillageId] = useState('');
  const [address, setAddress] = useState('');
  const [pincode, setPincode] = useState('');
  const [cropIds, setCropIds] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const villageOptions = useMemo(
    () =>
      (villages.data ?? [])
        .filter((v) => v.is_active)
        .filter((v) =>
          profile.role === 'channel_partner'
            ? v.assigned_channel_partner_id === profile.id
            : profile.role === 'agronomist'
              ? v.agronomists.some((a) => a.id === profile.id)
              : true,
        )
        .map((v) => ({ label: v.name, value: v.id, hint: `${v.taluka}, ${v.district}${v.channel_partner ? ` · Channel Partner: ${v.channel_partner.full_name}` : ' · no Channel Partner assigned'}` })),
    [villages.data, profile.id, profile.role],
  );
  const noVillagesAssigned = !villages.isLoading && profile.role !== 'admin' && villageOptions.length === 0;

  const toggleCrop = (id: string) => setCropIds((prev) => (prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]));

  const submit = async () => {
    const parsed = registrationSchema.safeParse({ full_name: fullName, phone, email, village_id: villageId, address, pincode, photo_url: null });
    if (!parsed.success) {
      const map: Record<string, string> = {};
      for (const issue of parsed.error.issues) map[String(issue.path[0])] = issue.message;
      // The farmer can already exist with this phone number.
      setErrors(map);
      return;
    }
    setErrors({});
    setBanner(null);
    setBusy(true);
    try {
      const detail = await getApi().farmers.registerFarmerByStaff({
        full_name: parsed.data.full_name.trim(),
        phone: normalizePhone(parsed.data.phone),
        email: parsed.data.email || undefined,
        village_id: parsed.data.village_id,
        address: parsed.data.address.trim(),
        pincode: parsed.data.pincode,
        crop_ids: cropIds,
      });
      toast(`${detail.profile.full_name} registered. Channel partner & agronomist mapped from village.`, 'success');
      router.replace(`/FarmerDetails?id=${detail.id}` as Href);
    } catch (e) {
      setBanner(e instanceof Error ? e.message : 'Could not register the farmer');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <TopBar title="Register farmer" subtitle="Mapping is automatic from the selected village" profileId={profile.id} onBack={() => router.back()} showCart={false} />
      {banner ? <Banner tone="danger" title="Registration failed" message={banner} /> : null}
      {noVillagesAssigned ? (
        <Banner
          tone="warning"
          title="No villages assigned yet"
          message="Your account is active. The branch admin will assign villages to you shortly, after which you can register farmers in your villages."
        />
      ) : null}
      <Card>
        <TextField label="Full name" required icon="person-outline" value={fullName} onChangeText={setFullName} placeholder="e.g. Shankar Pawar" autoCapitalize="words" error={errors.full_name} />
        <TextField label="Mobile number" required icon="call-outline" value={phone} onChangeText={(t) => setPhone(t.replace(/[^0-9]/g, '').slice(0, 10))} keyboardType="number-pad" maxLength={10} placeholder="10-digit mobile number" error={errors.phone} hint="The farmer can later log in with this number + OTP 123456." />
        <SelectField
          label="Village"
          icon="location-outline"
          required
          value={villageId}
          options={villageOptions}
          onChange={(v) => {
            setVillageId(v);
            const found = (villages.data ?? []).find((x) => x.id === v);
            if (found) setPincode(found.pincode);
          }}
          placeholder={villages.isLoading ? 'Loading villages…' : 'Select village'}
          error={errors.village_id}
          hint="The village's Channel Partner and agronomist are auto-mapped."
          searchable
        />
        <TextArea label="Address" required value={address} onChangeText={setAddress} placeholder="House / Gat number, landmark" error={errors.address} />
        <TextField label="Pincode" required icon="navigate-outline" value={pincode} onChangeText={(t) => setPincode(t.replace(/[^0-9]/g, '').slice(0, 6))} keyboardType="number-pad" maxLength={6} error={errors.pincode} />
        <TextField label="Email (optional)" icon="mail-outline" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="farmer@example.com" error={errors.email} />
      </Card>

      <SectionTitle title="Crops grown this season" icon="leaf-outline" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {(crops.data ?? []).map((c) => (
          <Chip key={c.id} label={c.name} icon="leaf-outline" selected={cropIds.includes(c.id)} onPress={() => toggleCrop(c.id)} />
        ))}
      </View>

      <Button title="Register farmer" icon="person-add-outline" onPress={() => void submit()} loading={busy} disabled={noVillagesAssigned} style={{ marginTop: spacing.lg }} />
    </Screen>
  );
}

export { OrderStatusBadge, PaymentBadge };

const makeStyles = defineStyles((c) => ({
  toggleBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 14, height: controlHeight.sm },
  cropPill: { flexDirection: 'row', alignItems: 'center', backgroundColor: c.primaryLight, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.full },
}));
