import { useRouter } from 'expo-router';
import type { ReactElement } from 'react';

import { HospitalityModuleScreen } from '../../../src/screens/HospitalityModuleScreen';

export default function GastronomyRoute(): ReactElement {
  const router = useRouter();
  return <HospitalityModuleScreen kind="gastronomy" onBack={() => router.back()} />;
}
