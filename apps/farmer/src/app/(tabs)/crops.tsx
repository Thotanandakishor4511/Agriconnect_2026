import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  Card,
  EmptyState,
  ErrorState,
  RemoteImage,
  Screen,
  SectionTitle,
  SkeletonList,
  TopBar,
  colors,
  radius,
  spacing,
  typography,
  useCropCalendars,
  useFarmerByProfile,
  useProfile,
  useRefresh,
} from '@agriconnect/mobile-ui';

export default function FarmerCropsTab() {
  const router = useRouter();
  const profile = useProfile();
  const { refreshing, onRefresh } = useRefresh();
  const crops = useCropCalendars();
  const farmer = useFarmerByProfile(profile.id);
  const calendars = crops.data ?? [];
  const myCrops = (farmer.data?.crops ?? []).map((c) => c.toLowerCase());

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh}>
      <TopBar title="Crop calendar" subtitle="Stage-wise problems, solutions & products" profileId={profile.id} showCart={false} />

      {farmer.data && farmer.data.crops.length > 0 ? (
        <Card tone="primary" style={{ marginBottom: spacing.md }}>
          <Text style={[typography.small, { color: colors.primaryDark, fontWeight: '700' }]}>CROPS YOU GROW THIS SEASON</Text>
          <Text style={[typography.body, { color: colors.primaryDark, marginTop: 4 }]}>{farmer.data.crops.join(' · ')}</Text>
        </Card>
      ) : null}

      {crops.isLoading ? (
        <SkeletonList count={3} height={190} />
      ) : crops.isError ? (
        <ErrorState message={crops.error?.message} onRetry={() => void crops.refetch()} />
      ) : calendars.length === 0 ? (
        <EmptyState icon="leaf-outline" title="No crop calendars yet" message="Your agronomy team is preparing crop guides. Check back soon." />
      ) : (
        <>
          <SectionTitle title="Choose a crop" icon="leaf-outline" />
          {calendars.map((crop) => {
            const mine = myCrops.includes(crop.name.toLowerCase());
            const problems = crop.stages.reduce((sum, s) => sum + s.problems.length, 0);
            return (
              <Card key={crop.id} onPress={() => router.push(`/crop/${crop.id}` as Href)} style={{ marginBottom: spacing.md, padding: 10 }}>
                <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                  <RemoteImage uri={crop.image_url} height={84} radius={radius.md} style={{ width: 96 }} />
                  <View style={{ flex: 1 }}>
                    <View style={styles.rowBetween}>
                      <Text style={typography.h3} numberOfLines={1}>
                        {crop.name}
                      </Text>
                      {mine ? (
                        <View style={styles.minePill}>
                          <Text style={{ fontSize: 10.5, fontWeight: '800', color: colors.primaryDark }}>My crop</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={[typography.small, { marginTop: 2 }]}>
                      {crop.stages.length} growth stages · {problems} problems
                    </Text>
                    {crop.stages.length ? (
                      <Text style={[typography.small, { marginTop: 4, color: colors.textSoft }]} numberOfLines={2}>
                        {crop.stages.map((s) => s.name).join(' → ')}
                      </Text>
                    ) : null}
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6 }}>
                      <Text style={{ fontSize: 13, fontWeight: '700', color: colors.primary }}>Open calendar</Text>
                      <Ionicons name="chevron-forward" size={14} color={colors.primary} style={{ marginLeft: 2 }} />
                    </View>
                  </View>
                </View>
              </Card>
            );
          })}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  minePill: { backgroundColor: colors.primaryLight, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
});
