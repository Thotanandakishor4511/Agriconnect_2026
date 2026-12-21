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
          tabBarHideOnKeyboard: true,
          tabBarStyle: {
            backgroundColor: colors.card,
            borderTopColor: colors.border,
            borderTopWidth: 1,
            height: 68,
            paddingBottom: 10,
            paddingTop: 7,
            shadowColor: '#0E261A',
            shadowOpacity: 0.07,
            shadowRadius: 18,
            shadowOffset: { width: 0, height: -5 },
            elevation: 12,
          },
          tabBarLabelStyle: { fontSize: 11, fontWeight: '700', marginTop: 2 },
          tabBarItemStyle: { paddingVertical: 1 },
        }}
      >
        <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: ({ color, size, focused }) => <Ionicons name={focused ? 'home' : 'home-outline'} size={focused ? size + 1 : size} color={color as string} /> }} />
        <Tabs.Screen name="market" options={{ title: 'Market', tabBarIcon: ({ color, size, focused }) => <Ionicons name={focused ? 'storefront' : 'storefront-outline'} size={focused ? size + 1 : size} color={color as string} /> }} />
        <Tabs.Screen name="orders" options={{ title: 'Orders', tabBarIcon: ({ color, size, focused }) => <Ionicons name={focused ? 'receipt' : 'receipt-outline'} size={focused ? size + 1 : size} color={color as string} /> }} />
        <Tabs.Screen name="crops" options={{ title: 'Crops', tabBarIcon: ({ color, size, focused }) => <Ionicons name={focused ? 'leaf' : 'leaf-outline'} size={focused ? size + 1 : size} color={color as string} /> }} />
        <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: ({ color, size, focused }) => <Ionicons name={focused ? 'person' : 'person-outline'} size={focused ? size + 1 : size} color={color as string} /> }} />
      </Tabs>
    </RoleGate>
  );
}
