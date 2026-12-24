import React from 'react';
import { Tabs } from 'expo-router';
import { RoleGate, roleTabIcon, useRoleTabBarOptions } from '@/ui';

export const unstable_settings = { initialRouteName: 'AgronomistDashboard' };

export default function AgronomistLayout() {
  const tabOptions = useRoleTabBarOptions();
  return (
    <RoleGate role="agronomist">
      <Tabs screenOptions={tabOptions}>
        <Tabs.Screen name="AgronomistDashboard" options={{ title: 'Dashboard', tabBarIcon: roleTabIcon('grid', 'grid-outline') }} />
        <Tabs.Screen name="AgronomistFarmers" options={{ title: 'Farmers', tabBarIcon: roleTabIcon('people', 'people-outline') }} />
        <Tabs.Screen name="AgronomistVisits" options={{ title: 'Visits', tabBarIcon: roleTabIcon('navigate', 'navigate-outline') }} />
        <Tabs.Screen name="AgronomistQueries" options={{ title: 'Queries', tabBarIcon: roleTabIcon('help-buoy', 'help-buoy-outline') }} />
        <Tabs.Screen name="AgronomistMore" options={{ title: 'More', tabBarIcon: roleTabIcon('menu', 'menu-outline') }} />
      </Tabs>
    </RoleGate>
  );
}
