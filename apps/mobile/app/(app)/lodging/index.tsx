import { useRouter } from 'expo-router';
import type { ReactElement } from 'react';

import { HospitalityModuleScreen } from '../../../src/screens/HospitalityModuleScreen';

export default function LodgingRoute(): ReactElement {
  const router = useRouter();
  return <HospitalityModuleScreen kind="lodging" onBack={() => router.back()} />;
}
