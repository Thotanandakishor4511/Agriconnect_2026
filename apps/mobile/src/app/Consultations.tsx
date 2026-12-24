import React, { useMemo, useState } from 'react';
import {Pressable, Text, View} from 'react-native';
import { useRouter } from 'expo-router';
import {
  CONSULTATION_STATUS_LABELS,
  CONSULTATION_STATUS_TONES,
  CONSULTATION_TYPES,
  CONSULTATION_TYPE_LABELS,
  consultationSchema,
  formatDate,
  toDateKey,
  type ConsultationType,
  type ColorTokens
} from '@agriconnect/shared';
import { getApi } from '@agriconnect/supabase';
import {
  Badge,
  Banner,
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorState,
  Screen,
  SectionTitle,
  SkeletonList,
  StaffConsultationsScreen,
  TextArea,
  TextField,
  TopBar,
  colors,
  spacing,
  typography,
  useApiMutation,
  useConsultationsList,
  useFarmerByProfile,
  useProfile,
  useRefresh,
  useToast,
  useThemeStyles,
  defineStyles
} from '@/ui';

function FarmerConsultationsScreen() {
  const styles = useThemeStyles(makeStyles);
  const router = useRouter();
  const toast = useToast();
  const profile = useProfile();
  const { refreshing, onRefresh } = useRefresh();
  const farmer = useFarmerByProfile(profile.id);
  const consultations = useConsultationsList(profile);
  const [showForm, setShowForm] = useState(false);
  const [type, setType] = useState<ConsultationType>('call');
  const [date, setDate] = useState(toDateKey());
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);

  const createMutation = useApiMutation(
    (input: { farmerId: string; type: ConsultationType; preferredDate: string; notes: string }) =>
      getApi().consultations.createConsultationRequest({ ...input, profile }),
    {
      onSuccess: () => {
        toast('Consultation requested. Your agronomist will confirm the slot.', 'success');
        setNotes('');
        setShowForm(false);
      },
    },
  );

  const dates = useMemo(() => {
    const out: { key: string; label: string }[] = [];
    for (let i = 1; i <= 7; i += 1) {
      const d = new Date();
      d.setDate(d.getDate() + i);
      const key = toDateKey(d);
      out.push({ key, label: formatDate(key, false) });
    }
    return out;
  }, []);

  const submit = async () => {
    const parsed = consultationSchema.safeParse({ type, preferred_date: date, notes });
    if (!parsed.success) {
      const map: Record<string, string> = {};
      for (const issue of parsed.error.issues) map[String(issue.path[0])] = issue.message;
      setErrors(map);
      return;
    }
    if (!farmer.data) {
      setBanner('Your farmer profile is not linked yet.');
      return;
    }
    setErrors({});
    setBanner(null);
    try {
      await createMutation.mutateAsync({ farmerId: farmer.data.id, type, preferredDate: date, notes: notes.trim() });
    } catch (e) {
      setBanner(e instanceof Error ? e.message : 'Could not request a consultation');
    }
  };

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <TopBar title="Consultations" subtitle="Book a call or field visit with your agronomist" profileId={profile.id} onBack={() => router.back()} showCart={false} />

      {!showForm ? (
        <Button title="Request a consultation" icon="calendar-outline" onPress={() => setShowForm(true)} style={{ marginBottom: spacing.md }} />
      ) : (
        <Card style={{ marginBottom: spacing.md }}>
          <View style={styles.rowBetween}>
            <Text style={typography.h3}>New consultation request</Text>
            <Pressable onPress={() => { setShowForm(false); setErrors({}); setBanner(null); }} hitSlop={8}>
              <Text style={{ color: colors.muted, fontWeight: '700' }}>Close</Text>
            </Pressable>
          </View>
          <View style={{ height: 10 }} />
          {banner ? <Banner tone="danger" message={banner} /> : null}
          <Text style={typography.label}>Type</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 6, marginBottom: 12 }}>
            {CONSULTATION_TYPES.map((t) => (
              <Chip key={t} label={CONSULTATION_TYPE_LABELS[t]} icon={t === 'call' ? 'call-outline' : 'home-outline'} selected={type === t} onPress={() => setType(t)} />
            ))}
          </View>
          <Text style={typography.label}>Preferred date</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6, marginBottom: 12 }}>
            {dates.map((d) => (
              <Chip key={d.key} label={d.label} selected={date === d.key} onPress={() => setDate(d.key)} />
            ))}
          </View>
          <TextField label="Preferred date (YYYY-MM-DD)" value={date} onChangeText={setDate} error={errors.preferred_date} icon="calendar-outline" />
          <TextArea label="What would you like to discuss?" value={notes} onChangeText={setNotes} placeholder="e.g. Yellowing in cotton after heavy rain…" error={errors.notes} />
          <Button title="Send request" icon="send-outline" onPress={submit} loading={createMutation.isPending} />
        </Card>
      )}

      <SectionTitle title={`Your requests${consultations.data ? ` (${consultations.data.length})` : ''}`} icon="chatbubbles-outline" />
      {consultations.isLoading ? (
        <SkeletonList count={3} height={120} />
      ) : consultations.isError ? (
        <ErrorState message={consultations.error?.message} onRetry={() => void consultations.refetch()} />
      ) : (consultations.data ?? []).length === 0 ? (
        <EmptyState icon="chatbubbles-outline" title="No consultations yet" message="Request a call or a field visit and your agronomist will confirm the schedule." />
      ) : (
        (consultations.data ?? []).map((c) => (
          <Card key={c.id} style={{ marginBottom: spacing.md }}>
            <View style={styles.rowBetween}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                <Text style={typography.h3}>{CONSULTATION_TYPE_LABELS[c.type]}</Text>
              </View>
              <Badge label={CONSULTATION_STATUS_LABELS[c.status]} tone={CONSULTATION_STATUS_TONES[c.status]} size="sm" />
            </View>
            <Text style={[typography.small, { marginTop: 4 }]}>Requested for {formatDate(c.preferred_date)} · submitted {formatDate(c.created_at, false)}</Text>
            {c.assigned_agronomist_name ? (
              <Text style={[typography.small, { marginTop: 3, color: colors.primaryDark, fontWeight: '700' }]}>Agronomist: {c.assigned_agronomist_name}</Text>
            ) : (
              <Text style={[typography.small, { marginTop: 3 }]}>Awaiting assignment</Text>
            )}
            {c.notes ? <Text style={[typography.body, { marginTop: 6, color: colors.textSoft }]}>{c.notes}</Text> : null}
          </Card>
        ))
      )}
    </Screen>
  );
}

export default function ConsultationsScreen() {
  const profile = useProfile();
  if (profile.role === 'farmer') return <FarmerConsultationsScreen />;
  return <StaffConsultationsScreen canManage={profile.role === 'agronomist'} />;
}

const makeStyles = defineStyles((c) => ({
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
}));
