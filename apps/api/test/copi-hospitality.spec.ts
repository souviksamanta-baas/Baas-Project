import { describe, expect, it } from 'vitest';

import {
  buildHospitalityPayload,
  inferHospitalityAction,
} from '../src/domains/ai/copi-hospitality';

describe('hospitality copi actions', () => {
  it('parses a room rate in Argentine pesos', () => {
    const question = 'Agregá la habitación Suite Bosque a $120.000';
    const action = inferHospitalityAction(question);
    expect(action).toBe('lodging_save_unit');
    const payload = buildHospitalityPayload(question, 'lodging_save_unit', 'America/Argentina/Cordoba');
    expect(payload.name).toBe('Suite Bosque');
    expect(payload.baseRateCents).toBe(12_000_000);
  });

  it('parses a stay for a named guest', () => {
    const question = 'Reservá la habitación Suite Bosque para Ana Gómez del 12/12 al 15/12';
    const payload = buildHospitalityPayload(question, 'lodging_save_stay', 'America/Argentina/Cordoba');
    expect(payload.guestName).toBe('Ana Gómez');
    expect(payload.unitName).toBe('Suite Bosque');
    expect(String(payload.startDate).endsWith('-12-12')).toBe(true);
    expect(String(payload.endDate).endsWith('-12-15')).toBe(true);
  });

  it('parses reputation without turning it into a task', () => {
    const question = 'Poné a Lucía Gómez en lista negra';
    const payload = buildHospitalityPayload(question, 'crm_set_reputation', 'America/Argentina/Cordoba');
    expect(payload.clientName).toBe('Lucía Gómez');
    expect(payload.band).toBe('lista-negra');
  });
});
