import React, { useEffect } from 'react';
import { Tabs } from 'expo-router';
import {
  RoleGate,
  roleTabIcon,
  useRoleTabBarOptions,
  useCartStore,
  useFarmerByProfile,
  useProfile,
} from '@/ui';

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

export const unstable_settings = { initialRouteName: 'FarmerDashboard' };

export default function FarmerLayout() {
  const tabOptions = useRoleTabBarOptions();
  return (
    <RoleGate role="farmer">
      <FarmerCartSync />
      <Tabs screenOptions={tabOptions}>
        <Tabs.Screen name="FarmerDashboard" options={{ title: 'Home', tabBarIcon: roleTabIcon('home', 'home-outline') }} />
        <Tabs.Screen name="FarmerMarket" options={{ title: 'Market', tabBarIcon: roleTabIcon('storefront', 'storefront-outline') }} />
        <Tabs.Screen name="FarmerOrders" options={{ title: 'Orders', tabBarIcon: roleTabIcon('receipt', 'receipt-outline') }} />
        <Tabs.Screen name="FarmerCrops" options={{ title: 'Crops', tabBarIcon: roleTabIcon('leaf', 'leaf-outline') }} />
        <Tabs.Screen name="FarmerProfile" options={{ title: 'Profile', tabBarIcon: roleTabIcon('person', 'person-outline') }} />
      </Tabs>
    </RoleGate>
  );
}
