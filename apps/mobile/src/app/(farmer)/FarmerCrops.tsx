import type { ColorTokens } from '@agriconnect/shared';
import React from 'react';
import {Text, View} from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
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
  useThemeStyles,
  defineStyles
} from '@/ui';

export default function FarmerCropsScreen() {
  const styles = useThemeStyles(makeStyles);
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
        <LinearGradient colors={[colors.heroStart, colors.heroMid, colors.heroEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.myCropsCard}>
          <View style={styles.myCropsIcon}>
            <Ionicons name="leaf" size={18} color={colors.white} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.myCropsLabel}>CROPS YOU GROW THIS SEASON</Text>
            <Text style={styles.myCropsValue}>{farmer.data.crops.join(' · ')}</Text>
          </View>
        </LinearGradient>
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
              <Card key={crop.id} onPress={() => router.push(`/CropDetails?id=${crop.id}` as Href)} style={styles.cropCard}>
                <View style={{ flexDirection: 'row', gap: 13, alignItems: 'center' }}>
                  <RemoteImage uri={crop.image_url} height={92} radius={radius.md} style={{ width: 102 }} />
                  <View style={{ flex: 1 }}>
                    <View style={styles.rowBetween}>
                      <Text style={[typography.h3, { flex: 1, paddingRight: 6 }]} numberOfLines={1}>
                        {crop.name}
                      </Text>
                      {mine ? (
                        <View style={styles.minePill}>
                          <Text style={styles.minePillText}>My crop</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={[typography.small, { marginTop: 3, fontWeight: '600' }]}>
                      {crop.stages.length} growth stages · {problems} problems
                    </Text>
                    {crop.stages.length ? (
                      <Text style={[typography.small, { marginTop: 4, color: colors.textSoft }]} numberOfLines={2}>
                        {crop.stages.map((s) => s.name).join(' → ')}
                      </Text>
                    ) : null}
                    <View style={styles.openRow}>
                      <Text style={styles.openText}>Open calendar</Text>
                      <View style={styles.openArrow}>
                        <Ionicons name="arrow-forward" size={12} color={colors.white} />
                      </View>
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

const makeStyles = defineStyles((c) => ({
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  myCropsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: radius.lg,
    padding: 16,
    marginBottom: spacing.lg,
    shadowColor: c.shadow,
    shadowOpacity: 0.18,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 7 },
    elevation: 5,
  },
  myCropsIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
  myCropsLabel: { color: 'rgba(255,255,255,0.78)', fontSize: 10.5, fontWeight: '800', letterSpacing: 0.7 },
  myCropsValue: { color: c.white, fontSize: 15.5, fontWeight: '800', marginTop: 3, letterSpacing: -0.2 },
  cropCard: { marginBottom: 13, padding: 11 },
  minePill: { backgroundColor: c.primaryButton, paddingHorizontal: 8, paddingVertical: 3.5, borderRadius: radius.full },
  minePillText: { fontSize: 10, fontWeight: '800', color: c.onPrimary, letterSpacing: 0.2 },
  openRow: { flexDirection: 'row', alignItems: 'center', marginTop: 9 },
  openText: { fontSize: 12.5, fontWeight: '800', color: c.primary },
  openArrow: { width: 21, height: 21, borderRadius: 11, backgroundColor: c.primaryLight, alignItems: 'center', justifyContent: 'center', marginLeft: 6 },
}));
