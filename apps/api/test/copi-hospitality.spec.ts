import { describe, expect, it } from 'vitest';

import {
  actionFromPhotoFacts,
  answerFromPhotoFacts,
  buildHospitalityPayload,
  inferHospitalityAction,
  normalizeHospitalityWrite,
  serviceSheetFromText,
  serviceUpdateRequest,
  summarizeHospitalityProposal,
  teamCreateRequest,
} from '../src/domains/ai/copi-hospitality';
import { formatVisionFacts } from '../src/domains/ai/copi-vision.service';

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

  it('proposes the lodging from labeled photo facts', () => {
    const facts = [
      'Nombre: Cabaña El Espinillo',
      'Tipo: Cabaña',
      'Precio: $89.000',
      'Capacidad: 4',
    ].join('\n');
    const current = `agrega el alojamiento\n\nContexto de la imagen adjunta:\n${facts}`;
    const action = actionFromPhotoFacts(current);
    expect(action?.type).toBe('lodging_save_unit');
    expect(action?.payload).toMatchObject({
      baseRateCents: 8_900_000,
      capacity: 4,
      name: 'Cabaña El Espinillo',
      unitType: 'Cabaña',
    });
  });

  it('adds the person on a team card instead of the service printed on it', () => {
    const facts = [
      'Persona: Luli Dre',
      'Rol: Prestador de servicios',
      'Teléfono: 3476667414',
      'Correo: —',
      'Acceso: Solo los servicios que ofrece a la organización',
      'Modalidad: En el lugar',
      'Agenda: Lun a vie · 09–17 hs',
      'Reparto: Sin reparto',
      'Servicio: Lectura de Registros Akáshicos · $45.000',
    ].join('\n');
    const question = `agregar equipo desde la foto adjunta\n\nDatos leídos de la foto:\n${facts}`;
    const action = actionFromPhotoFacts(question);
    expect(action?.type).toBe('service_save_provider');
    expect(teamCreateRequest(question)).toMatchObject({
      accessScope: 'self',
      clearCommission: true,
      days: ['lunes', 'martes', 'miércoles', 'jueves', 'viernes'],
      displayName: 'Luli Dre',
      from: '09:00',
      modalities: ['En el lugar'],
      phone: '3476667414',
      roleLabel: 'Prestador de servicios',
      serviceName: 'Lectura de Registros Akáshicos',
      to: '17:00',
    });
    expect(teamCreateRequest(question)).not.toHaveProperty('email');
    expect(summarizeHospitalityProposal('service_save_provider', teamCreateRequest(question) ?? {})).toBe(
      'Agregar al equipo a Luli Dre, Prestador de servicios, 09:00–17:00. Ofrece Lectura de Registros Akáshicos.',
    );
  });

  it('answers a later photo read from facts saved on an earlier turn', () => {
    const history = '📷 agrega el alojamiento\n\nDatos leídos de la foto:\nNombre: Cabaña El Espinillo\nPrecio: $89.000\nCapacidad: 4';
    expect(actionFromPhotoFacts('analiza la foto y saca los datos', history)).toBeNull();
    expect(answerFromPhotoFacts('analiza la foto y saca los datos', history)).toBe(
      'De la foto: «Cabaña El Espinillo», $89.000, 4 personas.',
    );
  });

  it('labels a team card as the person, not the service they offer', () => {
    expect(
      formatVisionFacts(
        {
          access: 'Solo los servicios que ofrece a la organización',
          commission: 'Sin reparto',
          days: 'Lun a vie',
          email: '—',
          from: '09:00',
          modality: 'En el lugar',
          personName: 'Luli Dre',
          phone: '3476667414',
          recordType: 'provider',
          role: 'Prestador de servicios',
          serviceName: 'Lectura de Registros Akáshicos',
          to: '17:00',
        },
        'Ficha de Luli Dre',
      ),
    ).toContain('Persona: Luli Dre');
    expect(
      formatVisionFacts(
        {
          personName: 'Luli Dre',
          recordType: 'provider',
          serviceName: 'Lectura de Registros Akáshicos',
        },
        '',
      ),
    ).not.toContain('Nombre: Lectura');
  });

  it('labels vision fields so the planner can use them', () => {
    expect(
      formatVisionFacts(
        { capacity: 4, name: 'Cabaña El Espinillo', price: '$89.000', unitType: 'Cabaña' },
        'Cabaña con vista al lago',
      ),
    ).toBe(
      'Nombre: Cabaña El Espinillo\nTipo: Cabaña\nCapacidad: 4\nCupo: 4\nPrecio: $89.000\nCabaña con vista al lago',
    );
  });

  it('reads an update of the recent service instead of a reservation named after the photo', () => {
    const question =
      'actualiza la info del servicio que creaste recien segun la foto\n\nContexto de la imagen adjunta:\nPrecio: $85.000\nNotas: 60 min, 6 a 10 personas';
    expect(inferHospitalityAction(question)).toBe('service_save_offer');
    expect(serviceUpdateRequest(question)).toMatchObject({
      priceCents: 8_500_000,
      useLatestOffer: true,
    });
    expect(
      buildHospitalityPayload(question, 'service_update_booking', 'America/Argentina/Cordoba').clientName,
    ).toBe('');
    expect(
      summarizeHospitalityProposal('service_save_offer', { useLatestOffer: true, priceCents: 8_500_000 }),
    ).toBe('Actualizar el servicio que acabo de crear con los datos de la foto. Precio de la foto: $85.000.');
  });

  it('builds a service from the printed price rows and ignores a default 30 minute duration', () => {
    const sheet = [
      'Nombre: Meditación con Cristales',
      'Categoría: Bienestar',
      'Tipo: Turno',
      'Duración: 30',
      'Cupo: 15',
      'Cobro: Precio fijo',
      'Unidad: por grupo',
      'Seña: Sin seña',
      'Margen: Sin margen',
      'Espacio: No requiere espacio',
      'Variante: 60 min, 3 a 5 personas | 60 minutos | $65.000',
      'Variante: 60 min, 6 a 10 personas | 60 minutos | $85.000',
      'Variante: 120 min, 11 a 15 personas | 120 minutos | $195.000',
    ].join('\n');
    const question = `actualiza el servicio segun la foto\n\nContexto de la imagen adjunta:\n${sheet}`;
    const payload = serviceSheetFromText(question);
    expect(payload).toMatchObject({
      bufferMinutes: 0,
      capacity: 15,
      category: 'Bienestar',
      chargeMode: 'fixed',
      clearDescription: true,
      clearNotes: true,
      depositPercent: null,
      durationMinutes: 60,
      kind: 'turno',
      name: 'Meditación con Cristales',
      priceCents: 6_500_000,
      unitLabel: 'por grupo',
    });
    expect(payload?.variants).toEqual([
      ['60 min, 3 a 5 personas', '60 minutos', '$65.000'],
      ['60 min, 6 a 10 personas', '60 minutos', '$85.000'],
      ['120 min, 11 a 15 personas', '120 minutos', '$195.000'],
    ]);
    expect(payload?.resourceName).toBeUndefined();
    expect(serviceUpdateRequest(question)?.name).toBe('Meditación con Cristales');
    expect(summarizeHospitalityProposal('service_save_offer', payload ?? {})).toBe(
      'Guardar «Meditación con Cristales» con 3 precios, desde 60 min, cupo 15.',
    );
  });

  it('normalizes lodging, service and CRM writes into the stored format', () => {
    expect(
      normalizeHospitalityWrite('lodging_save_unit', {
        capacidad: 4,
        nombre: 'Cabaña El Espinillo',
        precioNoche: '$89.000',
        tipoUnidad: 'cabaña',
      }),
    ).toMatchObject({
      baseRateCents: 8_900_000,
      capacity: 4,
      name: 'Cabaña El Espinillo',
      unitType: 'Cabaña',
    });
    expect(
      normalizeHospitalityWrite('service_save_offer', {
        cobro: 'Precio fijo',
        cupo: 15,
        margen: 'Sin margen',
        nombre: 'Meditación con Cristales',
        precio: '$65.000',
        seña: 'Sin seña',
        tipo: 'Turno',
      }),
    ).toMatchObject({
      bufferMinutes: 0,
      capacity: 15,
      chargeMode: 'fixed',
      depositPercent: null,
      kind: 'turno',
      name: 'Meditación con Cristales',
      priceCents: 6_500_000,
    });
    expect(normalizeHospitalityWrite('crm_set_reputation', { cliente: 'Lucía Gómez', reputacion: 'lista negra' })).toMatchObject({
      band: 'lista-negra',
      clientName: 'Lucía Gómez',
    });
    expect(
      normalizeHospitalityWrite('lodging_save_stay', {
        huesped: 'Ana Gómez',
        ingreso: '12/12/2026',
        salida: '15/12/2026',
        unidad: 'Suite Bosque',
      }),
    ).toMatchObject({
      endDate: '2026-12-15',
      guestName: 'Ana Gómez',
      source: 'manual',
      startDate: '2026-12-12',
      unitName: 'Suite Bosque',
    });
    expect(
      normalizeHospitalityWrite('service_save_offer', {
        espacio: 'No requiere espacio',
        hora: '15hs',
        variants: [{ duration: '60 minutos', name: '60 min, 3 a 5 personas', price: '$65.000' }],
      }),
    ).toMatchObject({
      clearResource: true,
      resourceName: '',
      variants: [['60 min, 3 a 5 personas', '60 minutos', '$65.000']],
    });
    expect(normalizeHospitalityWrite('service_save_booking', { fecha: '12/12/2026', hora: '15hs' })).toMatchObject({
      scheduledDate: '2026-12-12',
      startTime: '15:00',
    });
  });

  it('keeps a correction about the service from becoming a booking', () => {
    const question = 'no. es el servicio que creaste recien. no es una reserva';
    expect(serviceUpdateRequest(question)?.useLatestOffer).toBe(true);
    expect(inferHospitalityAction(question)).toBe('service_save_offer');
  });

  it('parses reputation without turning it into a task', () => {
    const question = 'Poné a Lucía Gómez en lista negra';
    const payload = buildHospitalityPayload(question, 'crm_set_reputation', 'America/Argentina/Cordoba');
    expect(payload.clientName).toBe('Lucía Gómez');
    expect(payload.band).toBe('lista-negra');
  });

  it('does not name a provider after the word servicios or a weekday', () => {
    const first = 'Agregá al equipo a Prueba Copi Prestador 2011, prestador de servicios, teléfono 3514442011, en el lugar, lunes a viernes de 09:00 a 17:00, sin reparto.';
    expect(buildHospitalityPayload(first, 'service_save_provider', 'America/Argentina/Cordoba')).toMatchObject({
      clearCommission: true,
      displayName: 'Prueba Copi Prestador 2011',
      from: '09:00',
      phone: '3514442011',
      roleLabel: 'Prestador de servicios',
      to: '17:00',
    });
    const second = 'Creá la persona del equipo llamada Prueba Copi Prestador 2011, rol prestador, teléfono 3514442011, atiende en el lugar, lunes a viernes de 09:00 a 17:00, sin comisión.';
    expect(extractDisplay(second)).toBe('Prueba Copi Prestador 2011');
    expect(teamCreateRequest(second)).toBeNull();
  });

  it('keeps the service the owner just named when an older photo name is in the payload', () => {
    const question = 'Creá un turno llamado Prueba Copi Masaje 2011, categoría Bienestar, 60 minutos, cupo 4, precio fijo $25.000 por grupo, sin seña, sin margen, en el lugar, no requiere espacio.';
    expect(
      normalizeHospitalityWrite('service_save_offer', {
        name: 'Lectura de Registros Akáshicos',
        priceCents: 4_500_000,
        question,
      }).name,
    ).toBe('Prueba Copi Masaje 2011');
    expect(
      normalizeHospitalityWrite('service_save_offer', {
        name: 'Lectura de Registros Akáshicos',
        priceCents: 4_500_000,
        question,
      }).priceCents,
    ).toBe(2_500_000);
  });

  it('stores sin reparto as no split and drops a zero nightly rate when the owner did not name a price', () => {
    const complex = 'Creá un complejo de terceros llamado Prueba Copi Complejo 2011, contacto Ana Prueba, teléfono 3512222011, sin reparto.';
    expect(
      normalizeHospitalityWrite('lodging_save_complex', {
        name: 'Prueba Copi Complejo 2011',
        question: complex,
        shareMode: 'percent',
        shareValue: 30,
      }),
    ).toMatchObject({
      contactName: 'Ana Prueba',
      phone: '3512222011',
      shareMode: 'none',
      shareValue: 0,
    });
    const stay = 'Reservá Prueba Copi Habitación 2011 del 20/12/2026 al 22/12/2026 para Prueba Copi Huésped 2011, 2 adultos, carga manual.';
    expect(
      normalizeHospitalityWrite('lodging_save_stay', {
        guestName: 'Prueba Copi Huésped 2011',
        question: stay,
        rateCentsPerNight: 0,
        unitName: 'Prueba Copi Habitación 2011',
      }).rateCentsPerNight,
    ).toBeNull();
  });
});

function extractDisplay(question: string): string {
  return String(
    buildHospitalityPayload(question, 'service_save_provider', 'America/Argentina/Cordoba').displayName || '',
  );
}
