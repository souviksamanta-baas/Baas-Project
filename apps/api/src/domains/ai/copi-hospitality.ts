import { todayYmd } from './copi-defaults';

export const HOSPITALITY_ACTION_TYPES = [
  'lodging_save_unit',
  'lodging_save_complex',
  'lodging_save_stay',
  'lodging_update_stay',
  'lodging_save_guest',
  'lodging_update_folio',
  'service_save_offer',
  'service_save_provider',
  'service_save_resource',
  'service_save_booking',
  'service_update_booking',
  'service_update_commission',
  'crm_set_reputation',
] as const;

export type HospitalityActionType = (typeof HOSPITALITY_ACTION_TYPES)[number];

const CRM_BANDS = ['favorito', 'habitual', 'nuevo', 'observacion', 'inactivo', 'lista-negra'] as const;

export function actionFromPhotoFacts(
  current: string,
  corpus = current,
): { payload: Record<string, unknown>; type: HospitalityActionType } | null {
  const spoken = normalizeHospitalityQuestion(stripAttachedContext(current));
  const wantsCreate = /\b(agreg\w*|crea\w*|guarda\w*|alta|sum\w*|anot\w*|registr\w*)\b/.test(spoken);
  if (!wantsCreate) return null;
  if (/\b(equipo|prestador|profesional)\b/.test(spoken)) {
    const provider = providerSheetFromText(`${current}\n${corpus}`);
    if (provider?.displayName) return { payload: provider, type: 'service_save_provider' };
    return null;
  }

  const facts = readPhotoFacts(corpus);
  const name = facts.nombre;
  if (!name) return null;
  const cents = extractArsCents(facts.precio || '');
  const capacityMatch = (facts.capacidad || '').match(/\d+/);
  const capacity = capacityMatch ? Number.parseInt(capacityMatch[0], 10) : Number.NaN;
  const unitHint = normalizeHospitalityQuestion(`${facts.tipo} ${name}`);
  if (/\b(alojamiento|habitacion|cabana|complejo|listing)\b/.test(spoken)) {
    const payload: Record<string, unknown> = {
      isActive: true,
      name,
      unitType: /\bcabana\b/.test(unitHint) ? 'Cabaña' : 'Habitación',
    };
    if (cents != null) payload.baseRateCents = cents;
    if (Number.isFinite(capacity)) payload.capacity = capacity;
    return { payload, type: 'lodging_save_unit' };
  }
  if (/\bservicio\b/.test(spoken)) {
    const sheet = serviceSheetFromText(corpus) ?? {};
    return {
      payload: { kind: 'turno', ...sheet, name: typeof sheet.name === 'string' && sheet.name ? sheet.name : name },
      type: 'service_save_offer',
    };
  }
  return null;
}

export function answerFromPhotoFacts(current: string, corpus = current): string | null {
  const normalized = normalizeHospitalityQuestion(current);
  const wantsRead =
    /\b(foto|imagen)\b/.test(normalized) &&
    /\b(analiz\w*|sac\w*|lee\w*|leer|datos|que dice|mostra\w*)\b/.test(normalized);
  if (!wantsRead) return null;
  const facts = readPhotoFacts(corpus);
  if (!facts.nombre && !facts.precio && !facts.capacidad && !facts.tipo) return null;
  const bits = [
    facts.nombre ? `«${facts.nombre}»` : '',
    facts.tipo ? facts.tipo : '',
    facts.precio ? facts.precio : '',
    facts.capacidad ? `${facts.capacidad} personas` : '',
  ].filter(Boolean);
  return `De la foto: ${bits.join(', ')}.`;
}

export function serviceSheetFromText(question: string): Record<string, unknown> | null {
  const source = attachedContext(question) || question;
  const facts = readServiceFacts(source);
  const variants = readServiceVariants(source);
  const name = facts.nombre && !isImageBoilerplate(facts.nombre) ? facts.nombre : '';
  if (!name && variants.length === 0 && !facts.cupo && !facts.duracion) return null;

  const variantMinutes = variants
    .map((row) => durationMinutesFromLabel(`${row[0]} ${row[1]}`))
    .filter((value) => value > 0);
  const labeledDuration = durationMinutesFromLabel(facts.duracion || '');
  const durationMinutes = variantMinutes.length
    ? Math.min(...variantMinutes)
    : labeledDuration || undefined;
  const variantPrices = variants
    .map((row) => extractArsCents(row[2]))
    .filter((value): value is number => value != null);
  const labeledPrice = facts.precio && !/^variable$/i.test(facts.precio.trim()) ? extractArsCents(facts.precio) : null;
  const priceCents = variantPrices.length ? Math.min(...variantPrices) : labeledPrice;

  const payload: Record<string, unknown> = {};
  if (name) payload.name = name;
  if (facts.categoria) payload.category = facts.categoria;
  if (facts.tipo) payload.kind = /\bexperiencia\b/.test(normalizeHospitalityQuestion(facts.tipo)) ? 'experiencia' : 'turno';
  if (durationMinutes) payload.durationMinutes = durationMinutes;
  if (priceCents != null) payload.priceCents = priceCents;
  const capacity = Number.parseInt(facts.cupo || facts.capacidad || '', 10);
  if (Number.isFinite(capacity) && capacity > 0) payload.capacity = capacity;
  if (facts.cobro) payload.chargeMode = chargeModeFromLabel(facts.cobro);
  if (facts.unidad) payload.unitLabel = facts.unidad;
  if (facts.modalidad) payload.modalities = [facts.modalidad];
  if (facts.descripcion) payload.description = facts.descripcion;
  else if (name || variants.length) payload.clearDescription = true;
  if (facts.indicaciones) payload.clientNotes = facts.indicaciones;
  else if (name || variants.length) payload.clearNotes = true;
  if (facts.sena) {
    payload.depositPercent = /sin\s+se[nñ]a/i.test(facts.sena)
      ? null
      : Number.parseInt(facts.sena, 10) || null;
  }
  if (facts.margen) {
    payload.bufferMinutes = /sin\s+margen/i.test(facts.margen) ? 0 : Number.parseInt(facts.margen, 10) || 0;
  }
  if (variants.length) payload.variants = variants;
  if (facts.espacio && !/no requiere|sin recurso|sin espacio/i.test(facts.espacio)) {
    payload.resourceName = facts.espacio;
  }
  return payload;
}

function readServiceFacts(question: string): Record<string, string> {
  const facts: Record<string, string> = {};
  const pattern =
    /(?:^|\n)\s*(nombre|tipo|precio|capacidad|cupo|notas|categor[ií]a|duraci[oó]n|cobro|unidad|se[nñ]a|margen|modalidad|descripci[oó]n|indicaciones|espacio)\s*:\s*(.+)/gi;
  for (const match of question.matchAll(pattern)) {
    const key = match[1]
      .toLocaleLowerCase('es')
      .normalize('NFD')
      .replace(/\p{M}/gu, '');
    const value = match[2].trim();
    if (value && !facts[key]) facts[key] = value;
  }
  return facts;
}

function readServiceVariants(question: string): Array<[string, string, string]> {
  const rows: Array<[string, string, string]> = [];
  for (const line of question.split('\n')) {
    const labeled = line.match(/^\s*variante:\s*(.+?)\s*\|\s*(.+?)\s*\|\s*(.+?)\s*$/i);
    if (labeled) {
      rows.push([labeled[1].trim(), labeled[2].trim(), labeled[3].trim()]);
      continue;
    }
    const loose = line.match(
      /^\s*(.+?\d+\s*min(?:utos)?[^|$\n]{0,60}?)\s*[·|:]\s*(\d+\s*min(?:utos)?)\s*[·|]?\s*(\$\s*[\d.]+)\s*$/i,
    );
    if (loose) rows.push([loose[1].trim(), loose[2].trim(), loose[3].trim()]);
  }
  return rows;
}

function durationMinutesFromLabel(value: string): number {
  const normalized = normalizeHospitalityQuestion(value);
  const minutes = normalized.match(/(\d+)\s*min/);
  if (minutes) return Number(minutes[1]);
  const hours = normalized.match(/(\d+)\s*h(?:oras?)?\b/);
  if (hours) return Number(hours[1]) * 60;
  return 0;
}

function chargeModeFromLabel(value: string): string {
  const normalized = normalizeHospitalityQuestion(value);
  if (/por persona/.test(normalized)) return 'per_person';
  if (/por hora/.test(normalized)) return 'per_hour';
  if (/por unidad/.test(normalized)) return 'per_unit';
  if (/cotiz/.test(normalized)) return 'quote';
  return 'fixed';
}

function readLabeledFacts(question: string): Record<string, string> {
  const facts: Record<string, string> = {};
  const pattern =
    /(?:^|\n)\s*(persona|nombre|rol|tel[eé]fono|correo|email|acceso|modalidad|agenda|reparto|comisi[oó]n|servicios?|horario|d[ií]as|desde|hasta)\s*:\s*(.+)/gi;
  for (const match of question.matchAll(pattern)) {
    const key = match[1]
      .toLocaleLowerCase('es')
      .normalize('NFD')
      .replace(/\p{M}/gu, '');
    const value = match[2].trim();
    if (value && !facts[key]) facts[key] = value;
  }
  return facts;
}

const WEEKDAYS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'] as const;
const WEEKDAY_INDEX: Record<string, number> = {
  dom: 6,
  jue: 3,
  lun: 0,
  mar: 1,
  mie: 2,
  sab: 5,
  vie: 4,
};

function daysFromAgenda(value: string): string[] {
  const normalized = normalizeHospitalityQuestion(value);
  const range = normalized.match(/\b(lun|mar|mie|jue|vie|sab|dom)\w*\s*(?:a|al|-|–)\s*(lun|mar|mie|jue|vie|sab|dom)/);
  if (range) {
    const start = WEEKDAY_INDEX[range[1]];
    const end = WEEKDAY_INDEX[range[2]];
    if (start != null && end != null && start <= end) return WEEKDAYS.slice(start, end + 1);
  }
  return WEEKDAYS.filter((day) => normalized.includes(normalizeHospitalityQuestion(day).slice(0, 3)));
}

function timeRange(value: string): { from?: string; to?: string } {
  const match = value.match(/(\d{1,2})(?::(\d{2}))?\s*(?:–|-|a)\s*(\d{1,2})(?::(\d{2}))?/);
  if (!match) return {};
  return {
    from: `${match[1].padStart(2, '0')}:${match[2] || '00'}`,
    to: `${match[3].padStart(2, '0')}:${match[4] || '00'}`,
  };
}

function accessScopeFromLabel(value: string): string {
  const normalized = normalizeHospitalityQuestion(value);
  if (/negocio|propietario|dueno/.test(normalized)) return 'organization';
  if (/\bcentro\b/.test(normalized)) return 'center';
  return 'self';
}

function readPhotoFacts(question: string): Record<string, string> {
  const facts: Record<string, string> = {};
  const pattern = /(?:^|\n)\s*(nombre|tipo|precio|capacidad|notas)\s*:\s*(.+)/gi;
  for (const match of question.matchAll(pattern)) {
    const key = match[1].toLocaleLowerCase('es');
    const value = match[2].trim();
    if (value && !facts[key]) facts[key] = value;
  }
  return facts;
}

export function isHospitalityAction(value: string): value is HospitalityActionType {
  return (HOSPITALITY_ACTION_TYPES as readonly string[]).includes(value);
}

export function normalizeHospitalityQuestion(question: string): string {
  return question
    .toLocaleLowerCase('es')
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
}

export function mentionsLodgingIntent(normalized: string): boolean {
  return /\b(habitacion|habitaciones|cabana|cabanas|complejo|complejos|huesped|huespedes|estadia|estadias|alojamiento|check-in|checkin|check-out|checkout|folio|ocupacion|quien llega|quienes llegan|llegadas|salidas)\b/.test(
    normalized,
  );
}

export function mentionsServicesIntent(normalized: string): boolean {
  return (
    /\b(prestador|prestadores|profesional|profesionales|comision|comisiones|catalogo de servicios)\b/.test(
      normalized,
    ) ||
    (/\b(servicio|servicios|espacio|espacios|sala|salas)\b/.test(normalized) &&
      !/\b(servicio tecnico|atencion al cliente)\b/.test(normalized)) ||
    (/\b(reserva|reservas|turno|turnos)\b/.test(normalized) &&
      /\b(servicio|masaje|experiencia|espacio|sala|prestador)\b/.test(normalized))
  );
}

export function mentionsCrmIntent(normalized: string): boolean {
  if (/\b(tarea|tareas|whatsapp|mensaje|mensajes|chat|chats)\b/.test(normalized)) {
    return /\bcrm\b|\breputacion\b|\blista negra\b/.test(normalized);
  }
  return (
    /\b(crm|reputacion|lista negra|indice)\b/.test(normalized) ||
    (/\bclientes?\b/.test(normalized) &&
      /\b(hotel|negocio|todos|ficha|fichas|favorito|favoritos|crm)\b/.test(normalized)) ||
    /\b(lista de clientes|mis clientes|los clientes)\b/.test(normalized)
  );
}

export function mentionsHospitalityWrite(normalized: string): boolean {
  return (
    mentionsLodgingIntent(normalized) ||
    mentionsServicesIntent(normalized) ||
    /\b(lista negra|reputacion|favorito|comision)\b/.test(normalized)
  );
}

export function teamCreateRequest(question: string): Record<string, unknown> | null {
  const spoken = normalizeHospitalityQuestion(stripAttachedContext(question));
  const aboutTeam = /\b(equipo|prestador|prestadores|profesional|profesionales)\b/.test(spoken);
  if (!aboutTeam) return null;
  const creating = /\b(agreg\w*|crea\w*|guarda\w*|alta|sum\w*|anot\w*|registr\w*|desde la foto|foto adjunta)\b/.test(
    spoken,
  );
  const correcting =
    /\bno es (un |el )?servicio\b/.test(spoken) || /\bes (una persona|del equipo|un prestador)\b/.test(spoken);
  if (!creating && !correcting) return null;
  return providerSheetFromText(question);
}

export function providerSheetFromText(question: string): Record<string, unknown> | null {
  const source = attachedContext(question) || question;
  const facts = readLabeledFacts(source);
  const looksLikeTeam =
    Boolean(facts.persona || facts.rol || facts.reparto || facts.telefono || facts.agenda) ||
    /\bprestador de servicios\b/.test(normalizeHospitalityQuestion(source));
  if (!looksLikeTeam) return null;

  const serviceRaw = facts.servicio || facts.servicios || '';
  const serviceName = serviceRaw.replace(/\s*[·|]\s*\$\s*[\d.]+\s*$/, '').trim();
  const person = facts.persona || (facts.nombre && facts.nombre !== serviceName ? facts.nombre : '');
  if (!person || isImageBoilerplate(person)) return null;

  const schedule = `${facts.agenda || ''} ${facts.horario || ''}`;
  const days = daysFromAgenda(facts.dias || facts.agenda || facts.horario || '');
  const range = timeRange(schedule);
  const payload: Record<string, unknown> = {
    accessScope: accessScopeFromLabel(facts.acceso || facts.rol || ''),
    displayName: person.trim(),
    roleLabel: facts.rol || 'Prestador de servicios',
  };
  const phone = (facts.telefono || '').replace(/[^\d+\s()-]/g, '').trim();
  if (phone) payload.phone = phone;
  const email = (facts.correo || facts.email || '').trim();
  if (email && !/^[-—–.]+$/.test(email)) payload.email = email;
  if (facts.modalidad) {
    payload.modalities = facts.modalidad
      .split(/[·,]/)
      .map((item) => item.trim())
      .filter((item) => item && !/^sin\b/i.test(item));
  }
  if (days.length) payload.days = days;
  if (range.from || facts.desde) payload.from = facts.desde || range.from;
  if (range.to || facts.hasta) payload.to = facts.hasta || range.to;
  const reparto = facts.reparto || facts.comision || '';
  if (/sin\s*reparto|sin\s*comisi[oó]n/i.test(reparto)) payload.clearCommission = true;
  else if (reparto) {
    const percent = Number.parseInt(reparto, 10);
    if (Number.isFinite(percent)) payload.commissionPercent = percent;
  }
  if (serviceName) payload.serviceName = serviceName;
  return payload;
}

export function serviceUpdateRequest(question: string): Record<string, unknown> | null {
  const spoken = stripAttachedContext(question);
  const normalized = normalizeHospitalityQuestion(spoken);
  const deniesBooking = /\bno es una reserva\b/.test(normalized) || /\bno es un turno\b/.test(normalized);
  const aboutService = /\bservicio\b/.test(normalized) || /\bes el servicio\b/.test(normalized);
  const updatesService =
    /\b(actualiz\w*|cambia\w*|correg\w*|modific\w*|pone\w*|carg\w*|segun la foto|con la foto)\b/.test(
      normalized,
    );
  const meansRecent =
    /\b(creaste|acabas de crear|recien|el ultimo|que hiciste|la info del servicio)\b/.test(normalized);
  if (!aboutService || (!updatesService && !deniesBooking && !meansRecent)) return null;
  if (/\b(reserva|turno)\b/.test(normalized) && !deniesBooking) return null;

  const sheet = serviceSheetFromText(question);
  if (sheet?.name) return sheet;
  const photo = attachedContext(question);
  const cents = photo ? extractArsCents(photo) : null;
  const duration = photo ? extractDuration(normalizeHospitalityQuestion(photo)) : null;
  return {
    ...(sheet ?? {}),
    durationMinutes: sheet?.durationMinutes ?? duration ?? undefined,
    priceCents: sheet?.priceCents ?? cents ?? undefined,
    useLatestOffer: true,
  };
}

export function inferHospitalityAction(question: string): HospitalityActionType | null {
  if (serviceUpdateRequest(question)) return 'service_save_offer';
  const normalized = normalizeHospitalityQuestion(question);
  if (!mentionsHospitalityWrite(normalized) && !/\b(preferencias?|consumo|cobr|senia|no-show|no show|no asist)\b/.test(normalized)) {
    return null;
  }
  if (/\btareas?\b/.test(normalized)) return null;

  if (/\b(lista negra|reputacion|favorito|habitual|en observacion|inactivo)\b/.test(normalized)) {
    return 'crm_set_reputation';
  }
  if (
    /\b(comision|comisiones)\b/.test(normalized) &&
    /\d/.test(normalized)
  ) {
    return 'service_update_commission';
  }
  if (
    /\b(consumo|cuenta|folio|cobr|senia|pago)\b/.test(normalized) &&
    mentionsLodgingIntent(normalized)
  ) {
    return 'lodging_update_folio';
  }
  if (/\b(preferencias?|prefiere|alergia|alergico)\b/.test(normalized) && /\b(huesped|huespedes|estadia)\b/.test(normalized)) {
    return 'lodging_save_guest';
  }
  if (
    mentionsLodgingIntent(normalized) &&
    /\b(no-show|no show|no se presento|cancel|alojad|check-in|checkin|check-out|checkout|finaliz)\b/.test(
      normalized,
    ) &&
    !/\b(crea\w*|reserv\w*|nuev\w*|agreg\w*)\b/.test(normalized)
  ) {
    return 'lodging_update_stay';
  }
  if (
    mentionsLodgingIntent(normalized) &&
    /\b(reserv\w*|estadia\w*|noche|ingres\w*|check-in|checkin)\b/.test(normalized) &&
    /\b(crea\w*|reserv\w*|nuev\w*|agreg\w*|anot\w*|registr\w*)\b/.test(normalized)
  ) {
    return 'lodging_save_stay';
  }
  if (/\b(complejo|complejos)\b/.test(normalized)) return 'lodging_save_complex';
  if (/\b(habitacion|habitaciones|cabana|cabanas|unidad|unidades)\b/.test(normalized)) {
    return 'lodging_save_unit';
  }
  if (
    /\balojamiento\b/.test(normalized) &&
    /\b(crea\w*|creame|nuev\w*|agreg\w*|alta|public\w*|anot\w*|registr\w*|sum\w*|guarda\w*|listing|listado)\b/.test(
      normalized,
    ) &&
    !/\b(reserv\w*|estadia\w*|huesped\w*|check-?in|check-?out|folio)\b/.test(normalized)
  ) {
    return 'lodging_save_unit';
  }
  if (
    mentionsServicesIntent(normalized) &&
    /\b(no asist|no-show|no show|cancel|realiz|complet|termin|en curso)\b/.test(normalized) &&
    !/\b(crea\w*|nuev\w*|agreg\w*|reserv\w*)\b/.test(normalized)
  ) {
    return 'service_update_booking';
  }
  if (
    mentionsServicesIntent(normalized) &&
    /\b(reserv\w*|turno\w*|agenda\w*)\b/.test(normalized) &&
    /\b(crea\w*|reserv\w*|nuev\w*|agreg\w*|anot\w*)\b/.test(normalized)
  ) {
    return 'service_save_booking';
  }
  if (/\b(espacio|espacios|sala|salas)\b/.test(normalized) && mentionsServicesIntent(normalized)) {
    return 'service_save_resource';
  }
  if (
    /\b(prestador|prestadores|profesional|profesionales|equipo)\b/.test(normalized) &&
    /\b(agreg\w*|sum\w*|crea\w*|nuev\w*|alta)\b/.test(normalized)
  ) {
    return 'service_save_provider';
  }
  if (/\b(servicio|servicios|experiencia|masaje)\b/.test(normalized)) return 'service_save_offer';
  return null;
}

export function buildHospitalityPayload(
  question: string,
  actionType: HospitalityActionType,
  timezone: string,
): Record<string, unknown> {
  const normalized = normalizeHospitalityQuestion(question);
  const dates = extractDates(normalized, timezone);
  const amountCents = extractArsCents(question);
  const amountPesos = amountCents == null ? null : Math.round(amountCents / 100);
  const assumptions: string[] = [];

  if (actionType === 'crm_set_reputation') {
    return {
      assumptions: assumptions.join(' '),
      band: extractReputation(normalized),
      clientName: extractPersonName(question),
      phone: extractPhone(question),
    };
  }

  if (actionType === 'lodging_update_folio') {
    const kind = /\b(cobr|pago|senia)\b/.test(normalized) ? 'payment' : 'charge';
    return {
      amountPesos,
      assumptions: amountPesos == null ? 'Falta el importe.' : '',
      guestName: extractPersonName(question),
      kind,
      label: kind === 'payment' ? 'Cobro' : extractLabel(normalized, 'Consumo'),
    };
  }

  if (actionType === 'lodging_save_guest') {
    return {
      guestName: extractPersonName(question),
      phone: extractPhone(question),
      prefs: extractPrefs(question),
    };
  }

  if (actionType === 'lodging_update_stay') {
    return {
      endDate: dates[1] ?? '',
      guestName: extractPersonName(question),
      startDate: dates[0] ?? '',
      status: extractLodgingStatus(normalized),
      unitName: extractPlaceName(normalized, ['habitacion', 'cabana', 'unidad']),
    };
  }

  if (actionType === 'lodging_save_stay') {
    const startDate = dates[0] ?? shiftYmd(todayYmd(new Date(), timezone), 1);
    const endDate = dates[1] ?? shiftYmd(startDate, 1);
    if (!dates[0]) assumptions.push(`ingreso ${startDate}`);
    if (!dates[1]) assumptions.push(`salida ${endDate}`);
    return {
      assumptions: assumptions.length ? `Si confirmás, uso ${assumptions.join(' y ')}.` : '',
      endDate,
      guestName: extractPersonName(question),
      rateCentsPerNight: amountCents,
      startDate,
      status: extractLodgingStatus(normalized),
      unitName: extractPlaceName(normalized, ['habitacion', 'cabana', 'unidad']),
    };
  }

  if (actionType === 'lodging_save_complex') {
    const percent = /sin\s+reparto/.test(normalized) ? null : extractPercent(normalized);
    return {
      contactName: extractContactName(question),
      name: spokenCalledName(question) || extractPlaceName(normalized, ['complejo']) || extractQuoted(question),
      phone: extractPhone(question),
      shareMode: percent == null ? 'none' : 'percent',
      shareValue: percent ?? 0,
    };
  }

  if (actionType === 'lodging_save_unit') {
    const inactive = /\b(desactiv|baja|ocult)\b/.test(normalized);
    const name = extractListingName(question);
    return {
      baseRateCents: amountCents,
      capacity: extractCapacity(normalized) ?? 2,
      complexName: extractPlaceName(normalized, ['complejo']),
      isActive: inactive ? false : true,
      name,
      unitType: /\bcabana/.test(normalized) ? 'Cabaña' : 'Habitación',
    };
  }

  if (actionType === 'service_update_commission') {
    return {
      percent: extractPercent(normalized),
      providerName: extractPersonName(question),
    };
  }

  if (actionType === 'service_update_booking') {
    return {
      clientName: extractPersonName(question),
      offerName: extractPlaceName(normalized, ['servicio', 'experiencia', 'masaje']),
      scheduledDate: dates[0] ?? '',
      status: extractServiceStatus(normalized),
    };
  }

  if (actionType === 'service_save_booking') {
    const scheduledDate = dates[0] ?? shiftYmd(todayYmd(new Date(), timezone), 1);
    if (!dates[0]) assumptions.push(`fecha ${scheduledDate}`);
    return {
      assumptions: assumptions.length ? `Si confirmás, uso ${assumptions.join(' y ')}.` : '',
      clientName: extractPersonName(question),
      offerName: extractPlaceName(normalized, ['servicio', 'experiencia', 'masaje']),
      priceCents: amountCents,
      providerName: extractProviderHint(normalized),
      scheduledDate,
      startTime: extractTime(normalized),
      status: extractServiceStatus(normalized) ?? 'confirmed',
    };
  }

  if (actionType === 'service_save_resource') {
    return {
      capacity: extractCapacity(normalized),
      hoursLabel: extractHoursLabel(question),
      name: spokenCalledName(question) || extractPlaceName(normalized, ['espacio', 'sala']),
      resourceType: /\b(vehiculo|auto|camioneta)\b/.test(normalized)
        ? 'vehicle'
        : /\b(equipamiento|maquinaria)\b/.test(normalized)
          ? 'equipment'
          : 'space',
    };
  }

  if (actionType === 'service_save_provider') {
    const reparto = /sin\s+reparto|sin\s+comision/.test(normalized);
    const percent = extractPercent(normalized);
    const days = daysFromAgenda(normalized);
    const range = timeRange(stripAttachedContext(question));
    return {
      ...(reparto ? { clearCommission: true, commissionPercent: null } : percent != null ? { commissionPercent: percent } : {}),
      ...(days.length ? { days } : {}),
      displayName: extractPersonName(question),
      phone: extractPhone(question),
      roleLabel: extractRole(normalized),
      ...(range.from ? { from: range.from } : {}),
      ...(range.to ? { to: range.to } : {}),
    };
  }

  return {
    durationMinutes: extractDuration(normalized),
    kind: /\bexperiencia\b/.test(normalized) ? 'experiencia' : 'turno',
    name: extractPlaceName(normalized, ['servicio', 'experiencia', 'masaje']),
    priceCents: amountCents,
  };
}

export function summarizeHospitalityProposal(
  actionType: HospitalityActionType,
  payload: Record<string, unknown>,
): string {
  const name = text(payload.guestName) || text(payload.clientName) || text(payload.displayName) || text(payload.name);
  const assumptions = text(payload.assumptions);
  const tail = assumptions ? ` ${assumptions}` : '';
  switch (actionType) {
    case 'crm_set_reputation':
      return `Reputación de ${name || 'cliente'}: ${bandLabel(text(payload.band))}${text(payload.phone) ? `, teléfono ${text(payload.phone)}` : ''}.${tail}`;
    case 'lodging_update_folio':
      return `${payload.kind === 'payment' ? 'Cobrar' : 'Cargar consumo'} ${pesosFromUnits(payload.amountPesos)} en la estadía de ${name || 'el huésped'}.`;
    case 'lodging_save_guest':
      return `Guardar preferencias de ${name || 'el huésped'}.`;
    case 'lodging_save_stay': {
      const rate = payload.rateCentsPerNight
        ? ` a ${pesosFromCents(payload.rateCentsPerNight)} la noche`
        : ' a la tarifa de la unidad';
      return `Reservar ${text(payload.unitName) || 'unidad'} para ${name || 'el huésped'} del ${text(payload.startDate)} al ${text(payload.endDate)}${rate}.${tail}`;
    }
    case 'lodging_update_stay':
      return `Actualizar la estadía de ${name || 'el huésped'}${text(payload.status) ? ` a ${text(payload.status)}` : ''}.`;
    case 'lodging_save_complex': {
      const contact = text(payload.contactName) ? `, contacto ${text(payload.contactName)}` : '';
      const share =
        payload.shareMode === 'none'
          ? ', sin reparto'
          : payload.shareMode === 'percent' && payload.shareValue
            ? `, ${payload.shareValue}%`
            : '';
      return `Guardar complejo ${name || ''}${contact}${share}.`.replace(/\s+/g, ' ').trim();
    }
    case 'lodging_save_unit':
      if (!name) return 'Para crear el alojamiento necesito el nombre de la habitación o cabaña.';
      return `Crear el alojamiento «${name}»${payload.baseRateCents ? ` a ${pesosFromCents(payload.baseRateCents)}` : ''}${payload.capacity ? `, ${payload.capacity} personas` : ''}.`;
    case 'service_update_commission':
      return `Comisión de ${text(payload.providerName) || 'la persona'}: ${String(payload.percent ?? '?')}%.`;
    case 'service_save_booking':
      return `Reservar ${text(payload.offerName) || 'servicio'} para ${name || 'el cliente'} el ${text(payload.scheduledDate)}.${tail}`;
    case 'service_update_booking':
      return `Actualizar la reserva de ${name || 'el cliente'}${text(payload.status) ? ` a ${text(payload.status)}` : ''}.`;
    case 'service_save_resource':
      return `Guardar espacio ${name || ''}.`.replace(/\s+/g, ' ');
    case 'service_save_provider': {
      const role = text(payload.roleLabel);
      const hours = text(payload.from) && text(payload.to) ? `, ${text(payload.from)}–${text(payload.to)}` : '';
      const offers = text(payload.serviceName) ? `. Ofrece ${text(payload.serviceName)}` : '';
      return `Agregar al equipo a ${name || 'la persona'}${role ? `, ${role}` : ''}${hours}${offers}.`;
    }
    case 'service_save_offer': {
      const variants = Array.isArray(payload.variants) ? payload.variants.length : 0;
      const duration = payload.durationMinutes ? `${payload.durationMinutes} min` : '';
      const capacity = payload.capacity ? `, cupo ${payload.capacity}` : '';
      if (variants > 1) {
        const title = name || 'el servicio que acabo de crear';
        return `Guardar «${title}» con ${variants} precios, desde ${duration || 'la duración de la foto'}${capacity}.`;
      }
      if (payload.useLatestOffer && !name) {
        const price = payload.priceCents ? ` Precio de la foto: ${pesosFromCents(payload.priceCents)}.` : '';
        return `Actualizar el servicio que acabo de crear con los datos de la foto.${price}`;
      }
      return `Guardar servicio ${name || ''}${payload.priceCents ? ` a ${pesosFromCents(payload.priceCents)}` : ''}.`.replace(/\s+/g, ' ');
    }
    default:
      return 'Acción de hospitalidad';
  }
}

export function formatHospitalityConfirmed(
  actionType: HospitalityActionType,
  result: Record<string, unknown>,
): string {
  const name = text(result.name) || text(result.guestName) || text(result.clientName);
  const updated = result.updated === true;
  switch (actionType) {
    case 'lodging_save_unit':
      return name
        ? `Listo. ${updated ? 'Actualicé' : 'Creé'} el alojamiento «${name}».`
        : 'Listo. Guardé el alojamiento.';
    case 'lodging_save_complex':
      return name
        ? `Listo. ${updated ? 'Actualicé' : 'Creé'} el complejo «${name}».`
        : 'Listo. Guardé el complejo.';
    case 'lodging_save_stay':
      return `Listo. Reservé el alojamiento${name ? ` para ${name}` : ''}.`;
    case 'lodging_update_stay':
      return `Listo. Actualicé la estadía${name ? ` de ${name}` : ''}.`;
    case 'lodging_save_guest':
      return `Listo. Guardé las preferencias${name ? ` de ${name}` : ''}.`;
    case 'lodging_update_folio': {
      const amount = pesosFromUnits(result.amount);
      const verb = result.kind === 'payment' ? 'Registré el cobro' : 'Cargué el consumo';
      return amount ? `Listo. ${verb} de ${amount}.` : 'Listo. Actualicé la cuenta de la estadía.';
    }
    case 'service_save_offer':
      return name
        ? `Listo. ${updated ? 'Actualicé' : 'Guardé'} el servicio «${name}».`
        : 'Listo. Guardé el servicio.';
    case 'service_save_provider':
      return name ? `Listo. Agregué a ${name} al equipo.` : 'Listo. Actualicé el equipo.';
    case 'service_save_resource':
      return name ? `Listo. Guardé el espacio «${name}».` : 'Listo. Guardé el espacio.';
    case 'service_save_booking':
      return `Listo. Reservé el servicio${name ? ` para ${name}` : ''}.`;
    case 'service_update_booking':
      return `Listo. Actualicé la reserva${name ? ` de ${name}` : ''}.`;
    case 'service_update_commission':
      return `Listo. Actualicé la comisión${name ? ` de ${name}` : ''}.`;
    case 'crm_set_reputation':
      return `Listo. Dejé${name ? ` a ${name}` : ' al cliente'} como ${bandLabel(text(result.reputation))}.`;
    default:
      return 'Listo. Acción confirmada.';
  }
}

export function crmScore(person: {
  last: string;
  noshows: number;
  orders: number;
  spend: number;
  stays: number;
  visits: number;
}): number {
  const touches = person.visits + person.stays + person.orders;
  let score = 62 + Math.min(24, touches * 4) + Math.min(14, Math.round(person.spend / 80000));
  score -= person.noshows * 18;
  if (person.last) {
    const idle = Math.round((Date.now() - new Date(`${person.last}T12:00:00`).getTime()) / 86400000);
    if (Number.isFinite(idle) && idle > 180) score -= 12;
  }
  return Math.max(0, Math.min(100, score));
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function bandLabel(band: string): string {
  const labels: Record<string, string> = {
    favorito: 'Favorito',
    habitual: 'Habitual',
    inactivo: 'Inactivo',
    'lista-negra': 'Lista negra',
    nuevo: 'Nuevo',
    observacion: 'En observación',
  };
  return labels[band] || band || 'sin definir';
}

function pesosFromCents(value: unknown): string {
  const cents = Number(value);
  if (!Number.isFinite(cents)) return '';
  return pesosFromUnits(Math.round(cents / 100));
}

function pesosFromUnits(value: unknown): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '';
  return `$${new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 }).format(amount)}`;
}

function titleCase(value: string): string {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toLocaleUpperCase('es') + part.slice(1))
    .join(' ');
}

function extractQuoted(question: string): string {
  const match = question.match(/[«"]([^»"]{2,80})[»"]/);
  return match?.[1]?.trim() || '';
}

const WEAK_PERSON_TOKENS = new Set([
  'comision',
  'domingo',
  'equipo',
  'horario',
  'jueves',
  'lugar',
  'lunes',
  'martes',
  'miercoles',
  'persona',
  'prestador',
  'prestadores',
  'profesional',
  'profesionales',
  'reparto',
  'rol',
  'sabado',
  'servicio',
  'servicios',
  'telefono',
  'viernes',
]);

function isWeakPersonName(name: string): boolean {
  const tokens = normalizeHospitalityQuestion(name).split(/\s+/).filter(Boolean);
  return tokens.length === 0 || tokens.every((token) => WEAK_PERSON_TOKENS.has(token));
}

function spokenCalledName(question: string): string {
  const named = stripAttachedContext(question).match(
    /\bllamad[oa]\s+([\p{L}0-9][\p{L}0-9'’ ]{1,60}?)(?=\s*(?:,|rol\b|tel[eé]fono\b|para\b|categor[ií]a\b|tipo\b|a\s+\$|\.|$))/iu,
  );
  const value = named?.[1]?.trim() || '';
  return value && !isWeakPersonName(value) ? titleCase(value) : '';
}

function extractContactName(question: string): string {
  const match = stripAttachedContext(question).match(
    /\bcontacto\s+([\p{L}][\p{L}'’]*(?:\s+[\p{L}][\p{L}'’]*){0,3})/iu,
  );
  const value = match?.[1]?.trim() || '';
  return value && !isWeakPersonName(value) ? titleCase(value) : extractPersonName(question);
}

function extractHoursLabel(question: string): string {
  const range = timeRange(stripAttachedContext(question));
  if (!range.from || !range.to) return '';
  return `${range.from}–${range.to}`;
}

function cleanPerson(value: string): string {
  const clipped = value.split(
    /[,.]|\b(?:del|desde|hasta|el|al|hoy|manana|en|como|lista|favorito|habitual|observacion|inactivo|para|con)\b/,
  )[0];
  const stop = new Set([
    'la', 'el', 'los', 'las', 'una', 'un', 'de', 'habitacion', 'cabana', 'estadia', 'servicio',
    'complejo', 'equipo', 'noche', 'turno', 'cuenta', 'imagen', 'adjunta', 'adjunto', 'foto',
    'fotos', 'contexto', 'datos', 'leidos', 'info', 'informacion',
  ]);
  const parts = clipped.split(/\s+/).filter((part) => part && !stop.has(part));
  if (!parts.length || stop.has(parts[0])) return '';
  return titleCase(parts.slice(0, 6).join(' '));
}

function stripAttachedContext(question: string): string {
  return question
    .replace(/\n+Contexto de la imagen adjunta:[\s\S]*$/i, '')
    .replace(/\n+Datos leídos de la foto:[\s\S]*$/i, '')
    .replace(/\n+Contexto del documento adjunto:[\s\S]*$/i, '')
    .trim();
}

function attachedContext(question: string): string {
  const match =
    question.match(/Contexto de la imagen adjunta:\s*([\s\S]*)$/i) ||
    question.match(/Datos leídos de la foto:\s*([\s\S]*)$/i);
  return match?.[1]?.trim() || '';
}

function isImageBoilerplate(value: string): boolean {
  const normalized = normalizeHospitalityQuestion(value);
  return /^(imagen(es)?|adjunta|adjunto|foto|fotos|contexto|datos|leidos|info|informacion)(\s+(imagen(es)?|adjunta|adjunto|foto|fotos|contexto|datos|leidos|info|informacion))*$/.test(
    normalized,
  );
}

function extractPersonName(question: string): string {
  const called = spokenCalledName(question);
  if (called) return called;
  const folded = stripAttachedContext(question).toLocaleLowerCase('es');
  const word = "[\\p{L}0-9][\\p{L}0-9'’]*";
  const patterns = [
    new RegExp(`\\b(?:para|huésped|huesped|cliente)\\s+(${word}(?:\\s+${word}){0,4})`, 'gu'),
    new RegExp(`\\b(?:al equipo a|equipo a)\\s+(${word}(?:\\s+${word}){0,4})`, 'gu'),
    new RegExp(`\\ba\\s+(${word}(?:\\s+${word}){0,4})`, 'gu'),
  ];
  for (const pattern of patterns) {
    for (const match of folded.matchAll(pattern)) {
      const name = cleanPerson(match[1] || '');
      if (name && !isImageBoilerplate(name) && !isWeakPersonName(name)) return name;
    }
  }
  return '';
}

function extractPlaceName(normalized: string, kinds: string[]): string {
  const pattern = new RegExp(
    `\\b(?:${kinds.join('|')})\\s+(?:la\\s+|el\\s+|una\\s+|un\\s+)?([a-z0-9][a-z0-9 ]{0,40}?)(?:\\s+(?:a|de|del|para|por|en|con|al)\\b|$)`,
  );
  const match = normalized.match(pattern);
  if (!match?.[1]) return '';
  return titleCase(match[1].replace(/\b(la|el|una|un)\b/g, '').trim());
}

function extractReputation(normalized: string): string {
  if (/\blista negra\b/.test(normalized)) return 'lista-negra';
  if (/\bfavorito\b/.test(normalized)) return 'favorito';
  if (/\bhabitual\b/.test(normalized)) return 'habitual';
  if (/\bobservacion\b/.test(normalized)) return 'observacion';
  if (/\binactivo\b/.test(normalized)) return 'inactivo';
  if (/\bnuevo\b/.test(normalized)) return 'nuevo';
  return CRM_BANDS.includes('habitual') ? '' : '';
}

function extractLodgingStatus(normalized: string): string | null {
  if (/\b(no-show|no show|no se presento)\b/.test(normalized)) return 'no_show';
  if (/\bcancel/.test(normalized)) return 'cancelled';
  if (/\b(check-out|checkout|finaliz|salida)\b/.test(normalized)) return 'checked_out';
  if (/\b(alojad|check-in|checkin|ingres)\b/.test(normalized)) return 'in_house';
  if (/\bconfirm/.test(normalized)) return 'confirmed';
  return null;
}

function extractServiceStatus(normalized: string): string | null {
  if (/\b(no asist|no-show|no show)\b/.test(normalized)) return 'no_show';
  if (/\bcancel/.test(normalized)) return 'cancelled';
  if (/\b(realiz|complet|termin)\b/.test(normalized)) return 'completed';
  if (/\ben curso\b/.test(normalized)) return 'in_progress';
  if (/\bconfirm/.test(normalized)) return 'confirmed';
  return null;
}

function extractDates(normalized: string, timezone: string): string[] {
  const today = todayYmd(new Date(), timezone);
  const found: string[] = [];
  const iso = normalized.match(/\d{4}-\d{2}-\d{2}/g) ?? [];
  found.push(...iso);
  const slash = normalized.matchAll(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/g);
  for (const match of slash) {
    const day = Number(match[1]);
    const month = Number(match[2]);
    let year = match[3] ? Number(match[3]) : Number(today.slice(0, 4));
    if (year < 100) year += 2000;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const ymd = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      if (!found.includes(ymd)) found.push(ymd);
    }
  }
  if (/\bhoy\b/.test(normalized)) found.push(today);
  if (/\bmanana\b/.test(normalized)) found.push(shiftYmd(today, 1));
  if (/\bpasado manana\b/.test(normalized)) found.push(shiftYmd(today, 2));
  return found;
}

function shiftYmd(ymd: string, days: number): string {
  const date = new Date(`${ymd}T12:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function extractListingName(question: string): string {
  const quoted = extractQuoted(question);
  if (quoted) return quoted;
  const named = question.match(
    /\b(?:llamad[oa]|nombre)\s+([\p{L}0-9][\p{L}0-9 ]{1,40}?)(?:\s+(?:a|de|del|para|por|en|con|al)\b|$)/iu,
  );
  if (named?.[1]) return titleCase(named[1].trim());
  const place = question.match(
    /\b(?:habitaci[oó]n|caba[nñ]a|unidad|alojamiento|listing)\s+(?:la\s+|el\s+|una\s+|un\s+)?([\p{L}0-9][\p{L}0-9 ]{0,40}?)(?:\s+(?:a|de|del|para|por|en|con|al)\b|$)/iu,
  );
  if (!place?.[1]) return '';
  return titleCase(place[1].replace(/^(?:la|el|una|un)\s+/iu, '').trim());
}

function extractArsCents(question: string): number | null {
  const money = /(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)/;
  const labeled = question.match(new RegExp(`\\$\\s*${money.source}`));
  const match = labeled || question.match(money);
  if (!match?.[1]) return null;
  let raw = match[1].trim();
  if (/^\d{1,3}(\.\d{3})+$/.test(raw)) raw = raw.replace(/\./g, '');
  else if (raw.includes('.') && raw.includes(',')) raw = raw.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(raw)) raw = raw.replace(/\./g, '').replace(',', '.');
  else if (raw.includes(',')) raw = raw.replace(',', '.');
  const amount = Number.parseFloat(raw);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return Math.round(amount * 100);
}

function extractPercent(normalized: string): number | null {
  const match = normalized.match(/(\d{1,3})\s*%/);
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : null;
}

function extractCapacity(normalized: string): number | null {
  const match = normalized.match(/(\d+)\s*(?:personas|huespedes|pax|plazas|lugares)/);
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function extractDuration(normalized: string): number | null {
  const match = normalized.match(/(\d+)\s*(?:min|minutos)/);
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function extractTime(normalized: string): string | null {
  const match = normalized.match(/\b(\d{1,2})(?::(\d{2}))?\s*(?:hs|h)\b/) || normalized.match(/\ba las\s+(\d{1,2})(?::(\d{2}))?\b/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2] ?? 0);
  if (hours < 0 || hours > 23 || minutes > 59) return null;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function extractPhone(question: string): string {
  const match = question.match(/\+?\d[\d\s-]{6,}\d/);
  return match?.[0]?.trim() || '';
}

function extractPrefs(question: string): string {
  const prefers = stripAttachedContext(question).match(/\bprefiere\s+([^,.]{2,80})/i);
  if (prefers?.[1]) return prefers[1].trim();
  const normalized = normalizeHospitalityQuestion(stripAttachedContext(question));
  const match = normalized.match(/\b(?:preferencias?|anota que|guarda que)\s+(.{3,80})/);
  return match?.[1]?.replace(/\btelefono\b.*$/, '').trim() || '';
}

function extractLabel(normalized: string, fallback: string): string {
  const match = normalized.match(/\b(?:consumo|cargo)\s+(?:de\s+)?([a-z][a-z ]{2,40}?)(?:\s+(?:de|por|a)\b|$)/);
  return match?.[1] ? titleCase(match[1]) : fallback;
}

function extractRole(normalized: string): string {
  if (/\bmasaj/.test(normalized)) return 'Masajista';
  if (/\bguia\b/.test(normalized)) return 'Guía';
  if (/\bcocin/.test(normalized)) return 'Cocina';
  if (/\bprestador/.test(normalized)) return 'Prestador de servicios';
  return 'Profesional';
}

function extractProviderHint(normalized: string): string {
  const match = normalized.match(/\bcon\s+([a-z][a-z'’]+(?:\s+[a-z][a-z'’]+)?)/);
  return match?.[1] ? titleCase(match[1]) : '';
}

const WRITE_ALIASES: Record<string, string[]> = {
  adults: ['adultos'],
  band: ['reputacion', 'reputación'],
  baseRateCents: ['tarifa', 'precioNoche'],
  bufferMinutes: ['margen'],
  capacity: ['cupo', 'capacidad'],
  category: ['categoria', 'categoría'],
  chargeMode: ['cobro'],
  clientName: ['cliente'],
  clientNotes: ['indicaciones'],
  commissionPercent: ['comision', 'comisión'],
  complexName: ['complejo'],
  depositPercent: ['sena', 'seña'],
  description: ['descripcion', 'descripción'],
  displayName: ['nombrePersona'],
  document: ['documento'],
  durationMinutes: ['duracion', 'duración', 'duration'],
  endDate: ['salida'],
  guestName: ['huesped', 'huésped', 'guest'],
  kids: ['ninos', 'niños'],
  name: ['nombre'],
  offerName: ['servicio'],
  phone: ['telefono', 'teléfono'],
  prefs: ['preferencias'],
  priceCents: ['precio'],
  providerName: ['prestador', 'profesional'],
  rateCentsPerNight: ['tarifaNoche'],
  resourceName: ['espacio'],
  roleLabel: ['rol'],
  scheduledDate: ['fecha'],
  startDate: ['ingreso'],
  startTime: ['hora'],
  unitLabel: ['unidadCobro'],
  unitName: ['habitacion', 'habitación', 'cabana', 'cabaña'],
  unitType: ['tipoUnidad'],
};

export function normalizeHospitalityWrite(
  actionType: HospitalityActionType,
  payload: Record<string, unknown>,
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...payload };
  for (const [canonical, aliases] of Object.entries(WRITE_ALIASES)) {
    if (hasValue(next[canonical])) continue;
    for (const alias of aliases) {
      if (hasValue(next[alias])) {
        next[canonical] = next[alias];
        break;
      }
    }
  }

  if (actionType === 'lodging_save_unit') {
    next.baseRateCents = moneyCents(next.baseRateCents);
    if (hasValue(next.unitType)) {
      next.unitType = /\bcabana|cabaña/i.test(String(next.unitType)) ? 'Cabaña' : String(next.unitType);
    }
  }
  if (actionType === 'lodging_save_complex' && hasValue(next.shareMode)) {
    const mode = normalizeHospitalityQuestion(String(next.shareMode));
    next.shareMode = /percent|porcent/.test(mode) ? 'percent' : /fij|fixed/.test(mode) ? 'fixed' : 'none';
  }
  if (actionType === 'lodging_save_stay' || actionType === 'lodging_update_stay') {
    if (!hasValue(next.unitName) && hasValue(next.unidad)) next.unitName = next.unidad;
    next.rateCentsPerNight = moneyCents(next.rateCentsPerNight);
    next.status = canonicalLodgingStatus(next.status);
    if (actionType === 'lodging_save_stay') next.source = canonicalStaySource(next.source);
  }
  if (actionType === 'lodging_update_folio') {
    next.kind = /pago|cobr|payment|seña|sena/i.test(String(next.kind || '')) ? 'payment' : 'charge';
    if (!hasValue(next.amountPesos)) next.amountPesos = pesosAmount(next.amount);
  }
  if (actionType === 'service_save_offer' || actionType === 'service_save_booking') {
    if (!hasValue(next.kind) && hasValue(next.tipo)) next.kind = next.tipo;
    if (!hasValue(next.unitLabel) && hasValue(next.unidad)) next.unitLabel = next.unidad;
    next.priceCents = moneyCents(next.priceCents);
    if (hasValue(next.kind)) next.kind = canonicalOfferKind(next.kind);
    if (hasValue(next.chargeMode)) next.chargeMode = chargeModeFromLabel(String(next.chargeMode));
    if (hasValue(next.depositPercent)) next.depositPercent = optionalPercent(next.depositPercent, /sin/);
    if (hasValue(next.bufferMinutes)) next.bufferMinutes = optionalMinutes(next.bufferMinutes);
    if (actionType === 'service_save_offer') {
      if (hasValue(next.travelSurchargeCents)) next.travelSurchargeCents = moneyCents(next.travelSurchargeCents);
      const resource = normalizeHospitalityQuestion(String(next.resourceName || ''));
      if (/no requiere|sin espacio|sin recurso/.test(resource)) {
        next.resourceName = '';
        next.clearResource = true;
      }
      const provider = normalizeHospitalityQuestion(String(next.defaultProviderName || ''));
      if (/asigna desde contactos|sin asignar|sin prestador/.test(provider)) {
        next.defaultProviderName = '';
        next.clearProvider = true;
      }
      const variants = variantRows(next.variants);
      if (variants) next.variants = variants;
    }
  }
  if (actionType === 'service_save_resource' && hasValue(next.resourceType)) {
    const raw = normalizeHospitalityQuestion(String(next.resourceType));
    next.resourceType = /veh/.test(raw) ? 'vehicle' : /equip/.test(raw) ? 'equipment' : 'space';
  }
  for (const key of ['startDate', 'endDate', 'scheduledDate']) {
    if (!hasValue(next[key])) continue;
    const date = canonicalDate(next[key]);
    if (date) next[key] = date;
  }
  for (const key of ['startTime', 'from', 'to']) {
    if (!hasValue(next[key])) continue;
    const time = canonicalTime(next[key]);
    if (time) next[key] = time;
  }
  if (actionType === 'service_update_booking') next.status = canonicalBookingStatus(next.status);
  if (actionType === 'service_save_provider') {
    if (!hasValue(next.displayName)) next.displayName = next.persona || next.nombre;
    if (!hasValue(next.serviceName) && hasValue(next.servicio)) next.serviceName = next.servicio;
    if (typeof next.serviceName === 'string') {
      next.serviceName = next.serviceName.replace(/\s*[·|]\s*\$\s*[\d.]+\s*$/, '').trim();
    }
    const agenda = String(next.agenda || next.horario || '');
    if (!Array.isArray(next.days) && agenda.trim()) next.days = daysFromAgenda(agenda);
    const range = timeRange(agenda);
    if (!hasValue(next.from) && range.from) next.from = range.from;
    if (!hasValue(next.to) && range.to) next.to = range.to;
    const reparto = String(next.reparto || next.commissionPercent || '');
    if (/sin\s*reparto|sin\s*comision/.test(normalizeHospitalityQuestion(reparto))) {
      next.clearCommission = true;
      next.commissionPercent = null;
    }
    if (hasValue(next.acceso) || hasValue(next.access)) {
      next.accessScope = accessScopeFromLabel(String(next.accessScope || next.acceso || next.access));
    }
    if (typeof next.email === 'string' && /^[-—–.\s]*$/.test(next.email)) delete next.email;
  }
  if (actionType === 'service_update_commission') {
    if (!hasValue(next.percent)) next.percent = next.commissionPercent;
    const base = normalizeHospitalityQuestion(String(next.base || ''));
    next.base = /realiz|complet/.test(base) ? 'completed' : 'collected';
  }
  if (actionType === 'crm_set_reputation' || actionType === 'lodging_save_guest') {
    if (hasValue(next.band) || hasValue(next.reputation)) {
      const band = canonicalCrmBand(String(next.band || next.reputation || ''));
      if (actionType === 'crm_set_reputation') next.band = band;
      else next.reputation = band;
    }
  }
  applySpokenFacts(actionType, next);
  return next;
}

function applySpokenFacts(actionType: HospitalityActionType, next: Record<string, unknown>): void {
  const question = text(next.question);
  if (!question) return;
  const spoken = stripAttachedContext(question);
  const normalized = normalizeHospitalityQuestion(spoken);
  const called = spokenCalledName(question);
  const phone = extractPhone(spoken);
  const cents = /\$/.test(spoken) ? extractArsCents(spoken) : null;

  if (phone && (actionType === 'crm_set_reputation' || actionType === 'lodging_save_guest' || actionType === 'lodging_save_complex' || actionType === 'service_save_provider')) {
    next.phone = phone;
  }

  if (actionType === 'service_save_provider') {
    const person = called || extractPersonName(question);
    if (person && (isWeakPersonName(text(next.displayName)) || !normalized.includes(normalizeHospitalityQuestion(text(next.displayName))))) {
      next.displayName = person;
    }
    if (/prestador/.test(normalized) && (!text(next.roleLabel) || text(next.roleLabel) === 'Profesional')) {
      next.roleLabel = 'Prestador de servicios';
    }
    if (/sin\s+reparto|sin\s+comision/.test(normalized)) {
      next.clearCommission = true;
      next.commissionPercent = null;
    }
    const days = daysFromAgenda(normalized);
    if (days.length) next.days = days;
    const range = timeRange(spoken);
    if (range.from) next.from = range.from;
    if (range.to) next.to = range.to;
  }

  if (actionType === 'service_save_offer' && called) {
    const current = normalizeHospitalityQuestion(text(next.name));
    const wanted = normalizeHospitalityQuestion(called);
    if (!current || (!current.includes(wanted) && !wanted.includes(current))) {
      next.name = called;
      if (cents != null) next.priceCents = cents;
    }
  }

  if (actionType === 'service_save_resource') {
    if (called) next.name = called;
    const hours = extractHoursLabel(question);
    if (hours) next.hoursLabel = hours;
    const capacity = extractCapacity(normalized);
    if (capacity) next.capacity = capacity;
  }

  if (actionType === 'lodging_save_complex') {
    if (called) next.name = called;
    const contact = extractContactName(question);
    if (contact && !isWeakPersonName(contact)) next.contactName = contact;
    if (/sin\s+reparto/.test(normalized)) {
      next.shareMode = 'none';
      next.shareValue = 0;
    }
  }

  if (actionType === 'lodging_save_stay' || actionType === 'lodging_update_stay') {
    if (!/\$/.test(spoken)) next.rateCentsPerNight = null;
    const adults = normalized.match(/(\d+)\s+adultos/);
    if (adults) next.adults = Number(adults[1]);
    if (/carga manual|\bmanual\b/.test(normalized)) next.source = 'manual';
  }

  if (actionType === 'lodging_save_guest') {
    const prefs = extractPrefs(question);
    if (prefs) next.prefs = prefs;
  }

  if (actionType === 'crm_set_reputation') {
    const band = extractReputation(normalized);
    if (band) next.band = band;
    const person = called || extractPersonName(question);
    if (person && isWeakPersonName(text(next.clientName))) next.clientName = person;
  }
}

function hasValue(value: unknown): boolean {
  return value != null && value !== '';
}

function canonicalDate(value: unknown): string | null {
  const raw = String(value || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  const match = raw.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if (!match) return null;
  return `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`;
}

function canonicalTime(value: unknown): string | null {
  const raw = String(value || '').trim().toLocaleLowerCase('es');
  const clock = raw.match(/^(\d{1,2}):(\d{2})/);
  if (clock) return `${clock[1].padStart(2, '0')}:${clock[2]}`;
  const hour = raw.match(/^(\d{1,2})\s*(?:hs|h)?$/);
  if (!hour) return null;
  return `${hour[1].padStart(2, '0')}:00`;
}

function variantRows(value: unknown): string[][] | null {
  if (!Array.isArray(value)) return null;
  const rows = value
    .map((row) => {
      if (Array.isArray(row)) return row.map((cell) => String(cell ?? '').trim());
      if (!row || typeof row !== 'object') return null;
      const record = row as Record<string, unknown>;
      return [
        String(record.name ?? record.label ?? '').trim(),
        String(record.duration ?? record.durationLabel ?? '').trim(),
        String(record.price ?? record.priceLabel ?? '').trim(),
      ];
    })
    .filter((row): row is string[] => Array.isArray(row) && row.some(Boolean));
  return rows.length ? rows : null;
}

function moneyCents(value: unknown): number | null {
  if (typeof value === 'string' && value.trim()) return extractArsCents(value);
  const amount = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(amount) ? Math.round(amount) : null;
}

function pesosAmount(value: unknown): number | null {
  const cents = moneyCents(typeof value === 'string' ? value : value);
  if (cents == null) return null;
  return typeof value === 'string' ? Math.round(cents / 100) : cents;
}

function optionalPercent(value: unknown, empty: RegExp): number | null {
  if (typeof value === 'string' && empty.test(normalizeHospitalityQuestion(value))) return null;
  if (typeof value === 'string') {
    const parsed = Number.parseInt(value, 10);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function optionalMinutes(value: unknown): number | null {
  if (typeof value === 'string' && /sin/.test(normalizeHospitalityQuestion(value))) return 0;
  if (typeof value === 'string') {
    const parsed = Number.parseInt(value, 10);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function canonicalLodgingStatus(value: unknown): string | null {
  const raw = normalizeHospitalityQuestion(String(value || ''));
  if (!raw) return null;
  if (/no show|no-show|no se presento/.test(raw)) return 'no_show';
  if (/cancel/.test(raw)) return 'cancelled';
  if (/check-?out|salida|finaliz/.test(raw)) return 'checked_out';
  if (/in house|alojad|check-?in|ingres/.test(raw)) return 'in_house';
  if (/confirm/.test(raw)) return 'confirmed';
  if (['confirmed', 'in_house', 'checked_out', 'cancelled', 'no_show'].includes(raw)) return raw;
  return null;
}

function canonicalStaySource(value: unknown): string {
  const raw = normalizeHospitalityQuestion(String(value || ''));
  if (raw === 'booking' || raw === 'airbnb' || raw === 'other') return raw;
  return 'manual';
}

function canonicalOfferKind(value: unknown): string {
  const raw = normalizeHospitalityQuestion(String(value || ''));
  if (/experiencia/.test(raw)) return 'experiencia';
  if (/extra/.test(raw)) return 'extra';
  if (/cotiz/.test(raw)) return 'cotizacion';
  return 'turno';
}

function canonicalBookingStatus(value: unknown): string | null {
  const raw = normalizeHospitalityQuestion(String(value || ''));
  if (!raw) return null;
  if (/no show|no-show|no asist/.test(raw)) return 'no_show';
  if (/cancel/.test(raw)) return 'cancelled';
  if (/complet|termin|realiz/.test(raw)) return 'completed';
  if (/curso|in progress/.test(raw)) return 'in_progress';
  if (/confirm/.test(raw)) return 'confirmed';
  if (['confirmed', 'in_progress', 'completed', 'cancelled', 'no_show'].includes(raw)) return raw;
  return null;
}

function canonicalCrmBand(value: string): string {
  const raw = normalizeHospitalityQuestion(value);
  if (/lista negra|lista-negra/.test(raw)) return 'lista-negra';
  if (/observ/.test(raw)) return 'observacion';
  if (/favorit/.test(raw)) return 'favorito';
  if (/habitual/.test(raw)) return 'habitual';
  if (/inactiv/.test(raw)) return 'inactivo';
  if (/nuevo/.test(raw)) return 'nuevo';
  return raw.replace(/\s+/g, '-');
}
