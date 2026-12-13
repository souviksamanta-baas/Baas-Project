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

  it('creates an alojamiento listing from a plain request', () => {
    const question = 'Creá un alojamiento Cabaña El Espinillo a $89.000 para 4 personas';
    expect(inferHospitalityAction(question)).toBe('lodging_save_unit');
    const payload = buildHospitalityPayload(question, 'lodging_save_unit', 'America/Argentina/Cordoba');
    expect(payload.name).toBe('Cabaña El Espinillo');
    expect(payload.unitType).toBe('Cabaña');
    expect(payload.capacity).toBe(4);
    expect(payload.baseRateCents).toBe(8_900_000);
  });

  it('reads a listing name introduced with llamado', () => {
    const question = 'Agregá un listing de alojamiento llamado Suite Bosque a $120.000';
    expect(inferHospitalityAction(question)).toBe('lodging_save_unit');
    const payload = buildHospitalityPayload(question, 'lodging_save_unit', 'America/Argentina/Cordoba');
    expect(payload.name).toBe('Suite Bosque');
    expect(payload.baseRateCents).toBe(12_000_000);
  });

  it('keeps a lodging reservation as a stay', () => {
    expect(inferHospitalityAction('Reservá un alojamiento para Ana Gómez del 12/12 al 15/12')).toBe(
      'lodging_save_stay',
    );
  });

  it('parses a new service', () => {
    const question = 'Creá un servicio de masaje descontracturante a $25.000';
    expect(inferHospitalityAction(question)).toBe('service_save_offer');
    const payload = buildHospitalityPayload(question, 'service_save_offer', 'America/Argentina/Cordoba');
    expect(payload.priceCents).toBe(2_500_000);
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
