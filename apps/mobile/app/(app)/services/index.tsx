import { useRouter } from 'expo-router';
import type { ReactElement } from 'react';

import { HospitalityModuleScreen } from '../../../src/screens/HospitalityModuleScreen';

export default function ServicesRoute(): ReactElement {
  const router = useRouter();
  return <HospitalityModuleScreen kind="services" onBack={() => router.back()} />;
}
