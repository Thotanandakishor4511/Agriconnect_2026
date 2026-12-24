import React from 'react';
import { Tabs } from 'expo-router';
import { RoleGate, roleTabIcon, useRoleTabBarOptions } from '@/ui';

export const unstable_settings = { initialRouteName: 'ChannelPartnerDashboard' };

export default function ChannelPartnerLayout() {
  const tabOptions = useRoleTabBarOptions();
  return (
    <RoleGate role="channel_partner">
      <Tabs screenOptions={tabOptions}>
        <Tabs.Screen name="ChannelPartnerDashboard" options={{ title: 'Dashboard', tabBarIcon: roleTabIcon('grid', 'grid-outline') }} />
        <Tabs.Screen name="ChannelPartnerFarmers" options={{ title: 'Farmers', tabBarIcon: roleTabIcon('people', 'people-outline') }} />
        <Tabs.Screen name="ChannelPartnerOrders" options={{ title: 'Orders', tabBarIcon: roleTabIcon('car', 'car-outline') }} />
        <Tabs.Screen name="ChannelPartnerMore" options={{ title: 'More', tabBarIcon: roleTabIcon('menu', 'menu-outline') }} />
      </Tabs>
    </RoleGate>
  );
}
