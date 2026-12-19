import React from 'react';
import { StaffLoginScreen } from '@agriconnect/mobile-ui';

export default function LoginScreen() {
  return (
    <StaffLoginScreen
      role="channel_partner"
      demoEmail="rajesh.cp@agriconnect.demo"
      heroTitle="Manage your villages, farmers & COD deliveries."
      heroSubtitle="Track farmer orders, spot idle farmers, mark deliveries and collect cash — with commissions calculated automatically."
      highlights={[
        { icon: 'people-outline', label: 'Farmer mapping' },
        { icon: 'car-outline', label: 'COD delivery' },
        { icon: 'cash-outline', label: 'Commissions' },
        { icon: 'time-outline', label: 'Attendance' },
      ]}
    />
  );
}
