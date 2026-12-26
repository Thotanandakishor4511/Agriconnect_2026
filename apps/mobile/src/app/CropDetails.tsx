import React, { useMemo, useState } from 'react';
import {Text, View} from 'react-native';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  formatCurrency,
  type ColorTokens
} from '@agriconnect/shared';
import { getApi } from '@agriconnect/supabase';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  RemoteImage,
  Screen,
  TopBar,
  colors,
  errorMessage,
  radius,
  spacing,
  typography,
  useCartStore,
  useCropCalendars,
  useProfile,
  useToast,
  useThemeStyles,
  defineStyles
} from '@/ui';

export default function CropDetailsScreen() {
  const styles = useThemeStyles(makeStyles);
  const [addingId, setAddingId] = useState<string | null>(null);
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === 'string' ? params.id : '';
  const router = useRouter();
  const toast = useToast();
  const profile = useProfile();
  const crops = useCropCalendars();
  const calendars = crops.data ?? [];
  const crop = calendars.find((c) => c.id === id);
  const [stageId, setStageId] = useState<string>('');
  const [problemId, setProblemId] = useState<string>('');

  const stage = useMemo(() => {
    if (!crop) return undefined;
    return crop.stages.find((s) => s.id === stageId) ?? crop.stages[0];
  }, [crop, stageId]);
  const problem = useMemo(() => {
    if (!stage) return undefined;
    return stage.problems.find((p) => p.id === problemId) ?? stage.problems[0];
  }, [stage, problemId]);

  if (crops.isLoading) {
    return (
      <Screen>
        <TopBar title="Crop calendar" profileId={profile.id} onBack={() => router.back()} />
        <EmptyState icon="leaf-outline" title="Loading crop calendar…" />
      </Screen>
    );
  }

  if (crops.isError || !crop) {
    return (
      <Screen>
        <TopBar title="Crop calendar" profileId={profile.id} onBack={() => router.back()} />
        <ErrorState title="Crop not found" message={crops.error?.message ?? 'This crop guide is not available.'} onRetry={() => void crops.refetch()} />
      </Screen>
    );
  }

  return (
    <Screen>
      <TopBar title={crop.name} subtitle="Crop calendar · stage → problem → solution" profileId={profile.id} onBack={() => router.back()} />

      <View style={styles.heroImage}>
        <RemoteImage uri={crop.image_url} height={164} radius={radius.lg} />
      </View>

      {crop.stages.length === 0 ? (
        <EmptyState icon="leaf-outline" title="Calendar coming soon" message="Stages and solutions for this crop will be published shortly." />
      ) : (
        <>
          <Text style={[typography.h3, { marginTop: spacing.lg, marginBottom: 8 }]}>1. Select growth stage</Text>
          <View style={styles.chipsWrap}>
            {crop.stages.map((s, idx) => {
              const active = stage?.id === s.id;
              return (
                <Text
                  key={s.id}
                  onPress={() => {
                    setStageId(s.id);
                    setProblemId('');
                  }}
                  style={[styles.stageChip, active && styles.stageChipActive]}
                >
                  {idx + 1}. {s.name}
                </Text>
              );
            })}
          </View>

          {stage ? (
            <>
              <Text style={[typography.h3, { marginTop: spacing.lg, marginBottom: 8 }]}>2. What is the problem?</Text>
              {stage.problems.length === 0 ? (
                <Card tone="flat">
                  <Text style={typography.small}>No common problems recorded for this stage. Follow regular field practices.</Text>
                </Card>
              ) : (
                <View style={{ gap: 8 }}>
                  {stage.problems.map((p) => {
                    const active = problem?.id === p.id;
                    return (
                      <Card key={p.id} onPress={() => setProblemId(p.id)} tone={active ? 'primary' : 'default'} style={{ padding: 12 }}>
                        <View style={styles.rowBetween}>
                          <Text style={{ fontSize: 14.5, fontWeight: '700', color: active ? colors.primaryDark : colors.text, flex: 1 }}>{p.name}</Text>
                          <Ionicons name={active ? 'chevron-down-circle' : 'chevron-forward-circle-outline'} size={20} color={active ? colors.primary : colors.borderStrong} />
                        </View>
                        {p.description ? (
                          <Text style={[typography.small, { marginTop: 4, color: colors.textSoft }]}>{p.description}</Text>
                        ) : null}
                      </Card>
                    );
                  })}
                </View>
              )}

              {problem ? (
                <>
                  <Text style={[typography.h3, { marginTop: spacing.lg, marginBottom: 8 }]}>3. Recommended solutions</Text>
                  {problem.solutions.length === 0 ? (
                    <Card tone="flat">
                      <Text style={typography.small}>No products recommended yet. Ask your agronomist for advice.</Text>
                    </Card>
                  ) : (
                    problem.solutions.map((sol) => {
                      const product = sol.product;
                      const canAdd = !!product && !!product.variant_id && product.in_stock;
                      return (
                        <Card key={sol.id} style={{ marginBottom: spacing.md }}>
                          <View style={{ flexDirection: 'row', gap: 11 }}>
                            {product ? (
                              <RemoteImage uri={product.image_url} height={62} radius={12} style={{ width: 62 }} />
                            ) : (
                              <View style={[styles.placeholder, { width: 62, height: 62 }]}>
                                <Ionicons name="leaf-outline" size={22} color={colors.primary} />
                              </View>
                            )}
                            <View style={{ flex: 1 }}>
                              <Text style={{ fontSize: 14.5, fontWeight: '700', color: colors.text }} numberOfLines={2}>
                                {product ? product.name : 'General practice'}
                              </Text>
                              <Text style={typography.small}>
                                Dose: {sol.per_acre_dose}
                                {product ? ` · ${product.pack_size} · ${formatCurrency(product.price)}` : ''}
                              </Text>
                              {sol.note ? <Text style={[typography.small, { marginTop: 3, color: colors.textSoft }]}>{sol.note}</Text> : null}
                            </View>
                          </View>
                          {product ? (
                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 10 }}>
                              {!product.in_stock ? <Badge label="Out of stock" tone="danger" size="sm" /> : null}
                              <Button
                                title={canAdd ? 'Add to cart' : product.in_stock ? 'Unavailable' : 'Out of stock'}
                                icon="cart-outline"
                                size="sm"
                                loading={addingId === product.id}
                                disabled={!canAdd || addingId !== null}
                                onPress={async () => {
                                  if (!product.variant_id || addingId !== null) return;
                                  setAddingId(product.id);
                                  try {
                                    const detail = await getApi().catalog.getProductById(product.id);
                                    const variant =
                                      detail?.variants.find((v) => v.id === product.variant_id) ??
                                      detail?.variants.find((v) => v.in_stock);
                                    if (!variant || !variant.in_stock) {
                                      toast('This pack is out of stock', 'error');
                                      return;
                                    }
                                    useCartStore.getState().addItem({
                                      variantId: variant.id,
                                      productId: product.id,
                                      productName: product.name,
                                      packSize: variant.pack_size,
                                      price: variant.price,
                                      imageUrl: product.image_url,
                                      maxQty: variant.available_qty,
                                    });
                                    toast(`${product.name} (${variant.pack_size}) added to cart`, 'success');
                                  } catch (e) {
                                    toast(errorMessage(e), 'error');
                                  } finally {
                                    setAddingId(null);
                                  }
                                }}
                                style={{ flex: 1 }}
                              />
                              <Button
                                title="View"
                                variant="outline"
                                size="sm"
                                onPress={() => router.push(`/ProductDetails?id=${product.id}` as Href)}
                                style={{ flex: 1 }}
                              />
                            </View>
                          ) : null}
                        </Card>
                      );
                    })
                  )}
                </>
              ) : null}
            </>
          ) : null}
        </>
      )}
      <View style={{ height: 20 }} />
    </Screen>
  );
}

const makeStyles = defineStyles((c) => ({
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroImage: { borderRadius: radius.lg, shadowColor: c.shadow, shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 7 }, elevation: 4 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stageChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.full,
    backgroundColor: c.card,
    borderWidth: 1,
    borderColor: c.border,
    fontSize: 13,
    fontWeight: '700',
    color: c.textSoft,
    overflow: 'hidden',
  },
  stageChipActive: { backgroundColor: c.primaryButton, borderColor: c.primaryButton, color: c.onPrimary },
  placeholder: { borderRadius: 12, backgroundColor: c.primaryLight, alignItems: 'center', justifyContent: 'center' },
}));
