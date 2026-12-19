import React from 'react';
import { Redirect, type Href } from 'expo-router';
import { RoleGate } from '@agriconnect/mobile-ui';

export default function Index() {
  return (
    <RoleGate role="channel_partner">
      <Redirect href={'/(tabs)' as Href} />
    </RoleGate>
  );
}
