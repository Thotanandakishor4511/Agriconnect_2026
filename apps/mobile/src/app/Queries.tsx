import React, { useState } from 'react';
import {Pressable, Text, View} from 'react-native';
import { useRouter } from 'expo-router';
import {
  querySchema,
  type ColorTokens
} from '@agriconnect/shared';
import { getApi } from '@agriconnect/supabase';
import {
  Banner,
  Button,
  Card,
  EmptyState,
  ErrorState,
  QueryCard,
  Screen,
  SectionTitle,
  SkeletonList,
  StaffQueriesScreen,
  TextArea,
  TextField,
  TopBar,
  colors,
  spacing,
  typography,
  useApiMutation,
  useFarmerByProfile,
  useProfile,
  useQueriesList,
  useRefresh,
  useToast,
  useThemeStyles,
  defineStyles
} from '@/ui';

function FarmerQueriesScreen() {
  const styles = useThemeStyles(makeStyles);
  const router = useRouter();
  const toast = useToast();
  const profile = useProfile();
  const { refreshing, onRefresh } = useRefresh();
  const farmer = useFarmerByProfile(profile.id);
  const queries = useQueriesList(profile);
  const [showForm, setShowForm] = useState(false);
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);

  const createMutation = useApiMutation(
    (input: { farmerId: string; subject: string; description: string }) =>
      getApi().queries.createFarmerQuery({ ...input, profile }),
    {
      onSuccess: () => {
        toast('Question submitted. Your agronomist will respond soon.', 'success');
        setSubject('');
        setDescription('');
        setShowForm(false);
      },
    },
  );

  const submit = async () => {
    const parsed = querySchema.safeParse({ subject, description });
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
      await createMutation.mutateAsync({ farmerId: farmer.data.id, subject: parsed.data.subject, description: parsed.data.description });
    } catch (e) {
      setBanner(e instanceof Error ? e.message : 'Could not submit your question');
    }
  };

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <TopBar title="My queries" subtitle="Ask agronomists about pests, diseases or dosage" profileId={profile.id} onBack={() => router.back()} showCart={false} />

      {!showForm ? (
        <Button title="Ask a new question" icon="add-circle-outline" onPress={() => setShowForm(true)} style={{ marginBottom: spacing.md }} />
      ) : (
        <Card style={{ marginBottom: spacing.md }}>
          <View style={styles.rowBetween}>
            <Text style={typography.h3}>New question</Text>
            <Pressable onPress={() => { setShowForm(false); setErrors({}); setBanner(null); }} hitSlop={8}>
              <Text style={{ color: colors.muted, fontWeight: '700' }}>Close</Text>
            </Pressable>
          </View>
          <View style={{ height: 10 }} />
          {banner ? <Banner tone="danger" message={banner} /> : null}
          <TextField label="Subject" required icon="chatbox-ellipses-outline" value={subject} onChangeText={setSubject} placeholder="e.g. White spots on tomato leaves" error={errors.subject} />
          <TextArea label="Describe the problem" required value={description} onChangeText={setDescription} placeholder="Crop, stage, symptoms, how many acres affected, products already used…" error={errors.description} />
          <Button title="Submit question" icon="send-outline" onPress={submit} loading={createMutation.isPending} />
        </Card>
      )}

      <SectionTitle title={`Your questions${queries.data ? ` (${queries.data.length})` : ''}`} icon="help-buoy-outline" />
      {queries.isLoading ? (
        <SkeletonList count={3} height={110} />
      ) : queries.isError ? (
        <ErrorState message={queries.error?.message} onRetry={() => void queries.refetch()} />
      ) : (queries.data ?? []).length === 0 ? (
        <EmptyState icon="help-buoy-outline" title="No questions yet" message="Stuck with a crop problem? Ask your agronomist and get a resolution note here." actionLabel="Ask a question" onAction={() => setShowForm(true)} />
      ) : (
        (queries.data ?? []).map((q) => <QueryCard key={q.id} query={q} />)
      )}
    </Screen>
  );
}

export default function QueriesScreen() {
  const profile = useProfile();
  if (profile.role === 'farmer') return <FarmerQueriesScreen />;
  return <StaffQueriesScreen />;
}

const makeStyles = defineStyles((c) => ({
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
}));
