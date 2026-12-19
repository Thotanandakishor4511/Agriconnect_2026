import React from 'react';
import { StaffLoginScreen } from '@agriconnect/mobile-ui';

export default function LoginScreen() {
  return (
    <StaffLoginScreen
      role="agronomist"
      demoEmail="anil.agro@agriconnect.demo"
      heroTitle="Advisory, visits & farmer queries in one place."
      heroSubtitle="Cover up to 6 villages with a 1-village-per-day visit timetable, resolve farmer queries and recommend the right products from the catalog."
      highlights={[
        { icon: 'location-outline', label: 'Up to 6 villages' },
        { icon: 'navigate-outline', label: 'Daily visit plan' },
        { icon: 'help-buoy-outline', label: 'Query inbox' },
        { icon: 'cash-outline', label: 'Commissions' },
      ]}
    />
  );
}
