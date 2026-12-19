import React, { useEffect } from 'react';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { RoleGate, colors, useFarmerByProfile, useProfile, useCartStore } from '@agriconnect/mobile-ui';

/** Keeps the cart bound to the signed-in farmer (farmer, address & village auto-fill at checkout). */
function FarmerCartSync() {
  const profile = useProfile();
  const farmer = useFarmerByProfile(profile.id);
  const data = farmer.data;
  useEffect(() => {
    if (!data) return;
    useCartStore.getState().setContext({
      farmerId: data.id,
      farmerName: profile.full_name,
      deliveryAddress: data.address ?? '',
      villageId: data.village_id,
    });
  }, [data, profile.full_name]);
  return null;
}

export default function TabsLayout() {
  return (
    <RoleGate role="farmer">
      <FarmerCartSync />
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.muted,
          tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.border, height: 62, paddingBottom: 8, paddingTop: 6 },
          tabBarLabelStyle: { fontSize: 11, fontWeight: '700' },
        }}
      >
        <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: ({ color, size }) => <Ionicons name="home" size={size} color={color as string} /> }} />
        <Tabs.Screen name="market" options={{ title: 'Market', tabBarIcon: ({ color, size }) => <Ionicons name="storefront" size={size} color={color as string} /> }} />
        <Tabs.Screen name="orders" options={{ title: 'Orders', tabBarIcon: ({ color, size }) => <Ionicons name="receipt" size={size} color={color as string} /> }} />
        <Tabs.Screen name="crops" options={{ title: 'Crops', tabBarIcon: ({ color, size }) => <Ionicons name="leaf" size={size} color={color as string} /> }} />
        <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: ({ color, size }) => <Ionicons name="person" size={size} color={color as string} /> }} />
      </Tabs>
    </RoleGate>
  );
}
