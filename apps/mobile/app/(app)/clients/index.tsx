import { useRouter } from 'expo-router';
import type { ReactElement } from 'react';

import { HospitalityModuleScreen } from '../../../src/screens/HospitalityModuleScreen';

export default function ClientsRoute(): ReactElement {
  const router = useRouter();
  return <HospitalityModuleScreen kind="clients" onBack={() => router.back()} />;
}
