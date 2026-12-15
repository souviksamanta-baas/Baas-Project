import { Injectable } from '@nestjs/common';

import {
  LodgingService,
  type LodgingStayRecord,
  type LodgingStayStatus,
} from '../lodging/lodging.service';
import {
  ServicesService,
  type ServiceBookingStatus,
} from '../services/services.service';
import { todayYmd } from './copi-defaults';
import { crmScore, normalizeHospitalityWrite, type HospitalityActionType } from './copi-hospitality';
import type { CopiQueryContext } from './copi.types';

@Injectable()
export class CopiHospitalityService {
  constructor(
    private readonly lodgingService: LodgingService,
    private readonly servicesService: ServicesService,
  ) {}

  async lodgingOverview(context: CopiQueryContext): Promise<{ payload: Record<string, unknown>; summary: string }> {
    const scope = this.scope(context);
    const [complexes, units, stays, guests] = await Promise.all([
      this.lodgingService.listComplexes(scope),
      this.lodgingService.listUnits(scope),
      this.lodgingService.listStays(scope),
      this.lodgingService.listGuests(scope),
    ]);
    const today = todayYmd(new Date(), context.timezone);
    const arrivals = stays.filter((stay) => stay.startDate === today && stay.status !== 'cancelled');
    const inHouse = stays.filter((stay) => stay.status === 'in_house');
    const upcoming = stays.filter((stay) => stay.startDate >= today && stay.status === 'confirmed');
    const unitName = new Map(units.map((unit) => [unit.id, unit.name]));
    const summary = [
      `Alojamiento: ${units.length} unidad${units.length === 1 ? '' : 'es'} y ${complexes.length} complejo${complexes.length === 1 ? '' : 's'}.`,
      `Hoy ingresan ${arrivals.length}. En casa: ${inHouse.length}. Próximas confirmadas: ${upcoming.length}. Huéspedes: ${guests.length}.`,
    ].join(' ');
    return {
      payload: {
        arrivals: arrivals.slice(0, 12).map((stay) => ({
          guestName: stay.guestName,
          stayId: stay.id,
          unitName: unitName.get(stay.unitId) ?? '',
        })),
        complexes: complexes.slice(0, 20).map((item) => ({ id: item.id, name: item.name, owned: item.isOwned })),
        guests: guests.slice(0, 30).map((guest) => ({
          id: guest.id,
          name: guest.name,
          phone: guest.phone,
          prefs: guest.prefs,
          reputation: guest.reputation,
          stays: guest.stays,
        })),
        inHouse: inHouse.slice(0, 12).map((stay) => ({
          guestName: stay.guestName,
          stayId: stay.id,
          unitName: unitName.get(stay.unitId) ?? '',
        })),
        units: units.slice(0, 40).map((unit) => ({
          active: unit.isActive,
          capacity: unit.capacity,
          id: unit.id,
          name: unit.name,
          rateCents: unit.baseRateCents,
          type: unit.unitType,
        })),
      },
      summary,
    };
  }

  async servicesOverview(context: CopiQueryContext): Promise<{ payload: Record<string, unknown>; summary: string }> {
    const scope = this.scope(context);
    const today = todayYmd(new Date(), context.timezone);
    const [offers, providers, resources, bookings] = await Promise.all([
      this.servicesService.listOffers(scope),
      this.servicesService.listProviders(scope),
      this.servicesService.listResources(scope),
      this.servicesService.listBookings({ ...scope, fromDate: today }),
    ]);
    const todayBookings = bookings.filter((booking) => booking.scheduledDate === today);
    const summary = `Servicios: ${offers.length} en catálogo, ${providers.length} en el equipo, ${resources.length} espacios. Reservas desde hoy: ${bookings.length} (${todayBookings.length} hoy).`;
    return {
      payload: {
        bookings: bookings.slice(0, 30).map((booking) => ({
          clientName: booking.clientName,
          date: booking.scheduledDate,
          id: booking.id,
          startTime: booking.startTime,
          status: booking.status,
        })),
        offers: offers.slice(0, 30).map((offer) => ({
          id: offer.id,
          kind: offer.kind,
          name: offer.name,
          priceCents: offer.priceCents,
        })),
        providers: providers.slice(0, 30).map((provider) => ({
          commissionPercent: provider.commissionPercent,
          id: provider.id,
          name: provider.displayName,
          role: provider.roleLabel,
        })),
        resources: resources.slice(0, 20).map((resource) => ({
          id: resource.id,
          name: resource.name,
          type: resource.resourceType,
        })),
      },
      summary,
    };
  }

  async crmClients(context: CopiQueryContext): Promise<{ payload: Record<string, unknown>; summary: string }> {
    const scope = this.scope(context);
    const [guests, clients, bookings, quotes, stays] = await Promise.all([
      this.lodgingService.listGuests({ ...scope, limit: 200 }),
      this.servicesService.listServiceClients(scope),
      this.servicesService.listBookings({ ...scope, limit: 200 }),
      this.servicesService.listSellQuotes({ ...scope, limit: 80 }),
      this.lodgingService.listStays({ ...scope, limit: 200 }),
    ]);
    const people = new Map<string, {
      band: string;
      last: string;
      name: string;
      noshows: number;
      orders: number;
      phone: string;
      sources: string[];
      spend: number;
      stays: number;
      visits: number;
    }>();
    const upsert = (name: string, patch: Partial<(typeof people extends Map<string, infer V> ? V : never)>) => {
      const clean = name.trim();
      if (!clean) return;
      const key = clean.toLocaleLowerCase('es');
      const current = people.get(key) ?? {
        band: '',
        last: '',
        name: clean,
        noshows: 0,
        orders: 0,
        phone: '',
        sources: [],
        spend: 0,
        stays: 0,
        visits: 0,
      };
      if (patch.phone && !current.phone) current.phone = patch.phone;
      if (patch.band) current.band = patch.band;
      if (patch.last && patch.last > current.last) current.last = patch.last;
      if (patch.sources) {
        for (const source of patch.sources) {
          if (!current.sources.includes(source)) current.sources.push(source);
        }
      }
      current.visits += patch.visits ?? 0;
      current.stays += patch.stays ?? 0;
      current.orders += patch.orders ?? 0;
      current.spend += patch.spend ?? 0;
      current.noshows += patch.noshows ?? 0;
      people.set(key, current);
    };

    for (const guest of guests) {
      upsert(guest.name, {
        band: guest.reputation,
        last: guest.lastStart,
        phone: guest.phone,
        sources: ['Huésped'],
        stays: guest.stays,
      });
    }
    for (const stay of stays) {
      if (stay.status !== 'no_show') continue;
      upsert(stay.guestName, { noshows: 1, sources: ['Huésped'] });
    }
    for (const client of clients) {
      const spend = client.history.reduce((sum, entry) => sum + Number(entry.amountCents || 0) / 100, 0);
      const last = client.history.map((entry) => entry.date).sort().at(-1) ?? '';
      upsert(client.name, {
        band: client.reputation,
        last,
        phone: client.phone,
        sources: ['Servicios'],
        spend,
        visits: client.history.length,
      });
    }
    for (const booking of bookings) {
      upsert(booking.clientName || '', {
        last: booking.scheduledDate,
        noshows: booking.status === 'no_show' ? 1 : 0,
        phone: booking.clientPhone || '',
        sources: ['Servicios'],
        spend: booking.priceCents / 100,
        visits: 1,
      });
    }
    for (const quote of quotes) {
      const label = typeof quote.draft.clientLabel === 'string' ? quote.draft.clientLabel : '';
      const total = Number(quote.draft.totalCents ?? quote.draft.total ?? 0);
      upsert(label, {
        last: quote.createdAt.slice(0, 10),
        orders: 1,
        sources: ['Comprador'],
        spend: total > 1000 ? total / 100 : total,
      });
    }

    const rows = [...people.values()]
      .map((person) => ({ ...person, score: crmScore(person) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 40);
    const favorites = rows.filter((row) => row.band === 'favorito').length;
    const blocked = rows.filter((row) => row.band === 'lista-negra').length;
    return {
      payload: {
        blocked,
        clients: rows,
        count: rows.length,
        favorites,
        scoreNote:
          'El índice arranca en 62, suma hasta 24 por visitas/estadías/compras, hasta 14 por gasto y resta 18 por cada no-show.',
      },
      summary: `CRM: ${rows.length} clientes. Favoritos marcados: ${favorites}. Lista negra: ${blocked}.`,
    };
  }

  async execute(params: {
    actionType: HospitalityActionType;
    businessCenterId: string;
    organizationId: string;
    payload: Record<string, unknown>;
    userId: string;
  }): Promise<Record<string, unknown>> {
    const scope = {
      businessCenterId: params.businessCenterId,
      organizationId: params.organizationId,
    };
    const payload = normalizeHospitalityWrite(params.actionType, params.payload);
    switch (params.actionType) {
      case 'crm_set_reputation': {
        const band = text(payload.band);
        const clientName = text(payload.clientName);
        if (!band) throw new Error('Decime la reputación: favorito, habitual, nuevo, observación, inactivo o lista negra.');
        if (!clientName) throw new Error('Decime a qué cliente le cambio la reputación.');
        const saved = await this.lodgingService.setContactReputation({
          ...scope,
          name: clientName,
          phone: text(payload.phone),
          reputation: band,
        });
        return { contactId: saved.id, name: saved.name, reputation: saved.reputation };
      }
      case 'lodging_save_unit':
        return this.saveUnit(scope, payload);
      case 'lodging_save_complex':
        return this.saveComplex(scope, payload);
      case 'lodging_save_stay':
        return this.saveStay(scope, payload);
      case 'lodging_update_stay':
        return this.updateStay(scope, payload);
      case 'lodging_save_guest': {
        const guestName = text(payload.guestName);
        if (!guestName) throw new Error('Decime el nombre del huésped.');
        const saved = await this.lodgingService.upsertGuest({
          ...scope,
          document: text(payload.document),
          email: text(payload.email),
          name: guestName,
          phone: text(payload.phone),
          prefs: text(payload.prefs),
          reputation: text(payload.reputation) || undefined,
        });
        return { guestId: saved.id, name: saved.name, prefs: saved.prefs };
      }
      case 'lodging_update_folio':
        return this.updateFolio(scope, payload);
      case 'service_save_offer':
        return this.saveOffer(scope, payload);
      case 'service_save_provider':
        return this.saveProvider(scope, payload);
      case 'service_save_resource':
        return this.saveResource(scope, payload);
      case 'service_save_booking':
        return this.saveBooking(scope, payload);
      case 'service_update_booking':
        return this.updateBooking(scope, payload);
      case 'service_update_commission': {
        const providerName = text(payload.providerName);
        const percent = numberOrNull(payload.percent);
        if (!providerName) throw new Error('Decime de quién es la comisión.');
        if (percent == null) throw new Error('Decime el porcentaje de comisión.');
        const saved = await this.servicesService.updateCommissionRule({
          ...scope,
          base: text(payload.base) || undefined,
          percent,
          providerName,
        });
        return saved;
      }
      default:
        throw new Error('Acción de hospitalidad no reconocida.');
    }
  }

  private scope(context: CopiQueryContext) {
    return {
      businessCenterId: context.businessCenterId,
      organizationId: context.organizationId,
    };
  }

  private async saveUnit(
    scope: { businessCenterId: string; organizationId: string },
    payload: Record<string, unknown>,
  ) {
    const name = text(payload.name);
    if (!name) throw new Error('Decime el nombre de la habitación o cabaña.');
    const units = await this.lodgingService.listUnits(scope);
    const complexes = await this.lodgingService.listComplexes(scope);
    const existing = findByName(units, name);
    const complexName = text(payload.complexName);
    const complex = complexName ? findByName(complexes, complexName) : complexes.find((item) => item.isOwned);
    const rate = numberOrNull(payload.baseRateCents);
    if (existing) {
      const saved = await this.lodgingService.updateUnit({
        ...scope,
        baseRateCents: rate ?? undefined,
        capacity: numberOrNull(payload.capacity) ?? undefined,
        complexId: complex?.id,
        isActive: typeof payload.isActive === 'boolean' ? payload.isActive : undefined,
        name,
        unitId: existing.id,
        unitType: text(payload.unitType) || undefined,
      });
      return { unitId: saved.id, name: saved.name, updated: true };
    }
    const saved = await this.lodgingService.createUnit({
      ...scope,
      baseRateCents: rate ?? 0,
      capacity: numberOrNull(payload.capacity) ?? 2,
      complexId: complex?.id ?? null,
      isActive: payload.isActive !== false,
      name,
      unitType: text(payload.unitType) || 'Habitación',
    });
    return { created: true, unitId: saved.id, name: saved.name };
  }

  private async saveComplex(
    scope: { businessCenterId: string; organizationId: string },
    payload: Record<string, unknown>,
  ) {
    const name = text(payload.name);
    if (!name) throw new Error('Decime el nombre del complejo.');
    const complexes = await this.lodgingService.listComplexes(scope);
    const existing = findByName(complexes, name);
    const shareMode =
      payload.shareMode === 'percent' || payload.shareMode === 'fixed' || payload.shareMode === 'none'
        ? payload.shareMode
        : undefined;
    if (existing) {
      const saved = await this.lodgingService.updateComplex({
        ...scope,
        complexId: existing.id,
        contactName: text(payload.contactName) || undefined,
        name,
        phone: text(payload.phone) || undefined,
        shareMode,
        shareValue: numberOrNull(payload.shareValue) ?? undefined,
      });
      return { complexId: saved.id, name: saved.name, updated: true };
    }
    const saved = await this.lodgingService.createComplex({
      ...scope,
      contactName: text(payload.contactName),
      isOwned: payload.isOwned === true,
      name,
      phone: text(payload.phone),
      shareMode,
      shareValue: numberOrNull(payload.shareValue) ?? 0,
    });
    return { complexId: saved.id, created: true, name: saved.name };
  }

  private async saveStay(
    scope: { businessCenterId: string; organizationId: string },
    payload: Record<string, unknown>,
  ) {
    const guestName = text(payload.guestName);
    const unitName = text(payload.unitName);
    const startDate = text(payload.startDate);
    const endDate = text(payload.endDate);
    if (!guestName) throw new Error('Decime el nombre del huésped.');
    if (!unitName) throw new Error('Decime la habitación o cabaña.');
    if (!startDate || !endDate) throw new Error('Decime las fechas de ingreso y salida.');
    const units = await this.lodgingService.listUnits(scope);
    const unit = findByName(units, unitName);
    if (!unit) throw new Error(`No encontré la unidad «${unitName}».`);
    const requestedRate = numberOrNull(payload.rateCentsPerNight);
    const saved = await this.lodgingService.createStay({
      ...scope,
      adults: numberOrNull(payload.adults) ?? 1,
      endDate,
      externalRef: text(payload.externalRef) || null,
      guestName,
      kids: numberOrNull(payload.kids) ?? 0,
      notes: text(payload.notes) || null,
      rateCentsPerNight: requestedRate != null && requestedRate > 0 ? requestedRate : unit.baseRateCents,
      source: payload.source === 'booking' || payload.source === 'airbnb' || payload.source === 'other' ? payload.source : 'manual',
      startDate,
      status: stayStatus(payload.status) ?? 'confirmed',
      unitId: unit.id,
    });
    return { guestName: saved.guestName, stayId: saved.id, unitId: saved.unitId };
  }

  private async updateStay(
    scope: { businessCenterId: string; organizationId: string },
    payload: Record<string, unknown>,
  ) {
    const guestName = text(payload.guestName);
    if (!guestName) throw new Error('Decime de qué huésped es la estadía.');
    const stays = await this.lodgingService.listStays(scope);
    const stay = findStay(stays, guestName);
    if (!stay) throw new Error(`No encontré una estadía de ${guestName}.`);
    const status = stayStatus(payload.status);
    if (
      !status &&
      !text(payload.startDate) &&
      !text(payload.endDate) &&
      !text(payload.notes) &&
      !text(payload.unitName) &&
      numberOrNull(payload.rateCentsPerNight) == null &&
      numberOrNull(payload.adults) == null
    ) {
      throw new Error('Decime qué hay que cambiar de la estadía.');
    }
    const nextUnit = text(payload.unitName) ? findByName(await this.lodgingService.listUnits(scope), text(payload.unitName)) : undefined;
    const saved = await this.lodgingService.updateStay({
      ...scope,
      adults: numberOrNull(payload.adults) ?? undefined,
      endDate: text(payload.endDate) || undefined,
      guestName,
      kids: numberOrNull(payload.kids) ?? undefined,
      notes: text(payload.notes) || undefined,
      rateCentsPerNight: numberOrNull(payload.rateCentsPerNight) ?? undefined,
      startDate: text(payload.startDate) || undefined,
      status: status ?? undefined,
      stayId: stay.id,
      unitId: nextUnit?.id,
    });
    return { guestName: saved.guestName, status: saved.status, stayId: saved.id };
  }

  private async updateFolio(
    scope: { businessCenterId: string; organizationId: string },
    payload: Record<string, unknown>,
  ) {
    const guestName = text(payload.guestName);
    const amount = numberOrNull(payload.amountPesos);
    if (!guestName) throw new Error('Decime de qué huésped es la cuenta.');
    if (amount == null || amount <= 0) throw new Error('Decime el importe.');
    const stays = await this.lodgingService.listStays(scope);
    const stay = findStay(stays, guestName);
    if (!stay) throw new Error(`No encontré una estadía de ${guestName}.`);
    const folio = asRecord(asRecord(stay.metadata).folio);
    const entry = {
      amount,
      at: todayYmd(),
      id: `copi-${Date.now().toString(36)}`,
      label: text(payload.label) || (payload.kind === 'payment' ? 'Cobro' : 'Consumo'),
    };
    const charges = Array.isArray(folio.charges) ? [...folio.charges] : [];
    const payments = Array.isArray(folio.payments) ? [...folio.payments] : [];
    if (payload.kind === 'payment') payments.push(entry);
    else charges.push(entry);
    const saved = await this.lodgingService.updateStayFolio({
      ...scope,
      charges: charges as Array<{ amount?: number; at?: string; id?: string; label?: string }>,
      payments: payments as Array<{ amount?: number; at?: string; id?: string; label?: string }>,
      stayId: stay.id,
    });
    return { amount, kind: payload.kind === 'payment' ? 'payment' : 'charge', stayId: saved.id };
  }

  private async saveOffer(
    scope: { businessCenterId: string; organizationId: string },
    payload: Record<string, unknown>,
  ) {
    const offers = await this.servicesService.listOffers(scope);
    const requestedName = text(payload.name);
    const latest = payload.useLatestOffer === true && !requestedName ? newestOffer(offers) : undefined;
    const name = requestedName || latest?.name || '';
    if (!name) throw new Error('Decime el nombre del servicio.');
    const existing = findByName(offers, name) || latest;
    const variants = Array.isArray(payload.variants) ? payload.variants : null;
    const saved = await this.servicesService.upsertOffer({
      ...scope,
      bufferMinutes: numberOrNull(payload.bufferMinutes) ?? existing?.bufferMinutes ?? 0,
      capacity: numberOrNull(payload.capacity) ?? existing?.capacity,
      category: text(payload.category) || existing?.category,
      chargeMode: text(payload.chargeMode) || existing?.chargeMode,
      clientNotes: payload.clearNotes === true ? null : text(payload.clientNotes) || existing?.clientNotes,
      defaultProviderId:
        payload.clearProvider === true || text(payload.defaultProviderName) ? undefined : existing?.defaultProviderId,
      defaultProviderName: payload.clearProvider === true ? undefined : text(payload.defaultProviderName) || undefined,
      defaultResourceId:
        payload.clearResource === true || text(payload.resourceName) ? undefined : existing?.defaultResourceId,
      defaultResourceName: payload.clearResource === true ? undefined : text(payload.resourceName) || undefined,
      depositPercent:
        payload.depositPercent === null
          ? null
          : (numberOrNull(payload.depositPercent) ?? existing?.depositPercent),
      description: payload.clearDescription === true ? null : text(payload.description) || existing?.description,
      durationMinutes: numberOrNull(payload.durationMinutes) ?? existing?.durationMinutes,
      id: existing?.id,
      isActive: typeof payload.isActive === 'boolean' ? payload.isActive : (existing?.isActive ?? true),
      isBookable: typeof payload.isBookable === 'boolean' ? payload.isBookable : (existing?.isBookable ?? true),
      kind:
        payload.kind === 'experiencia' || payload.kind === 'extra' || payload.kind === 'cotizacion'
          ? payload.kind
          : (existing?.kind ?? 'turno'),
      metadata: {
        ...(existing?.metadata ?? {}),
        ...(variants ? { variants } : {}),
      },
      modalities: Array.isArray(payload.modalities)
        ? payload.modalities.filter((item): item is string => typeof item === 'string')
        : existing?.modalities,
      name,
      priceCents: numberOrNull(payload.priceCents) ?? existing?.priceCents ?? 0,
      travelSurchargeCents: numberOrNull(payload.travelSurchargeCents) ?? existing?.travelSurchargeCents ?? 0,
      unitLabel: text(payload.unitLabel) || existing?.unitLabel,
    });
    return { name: saved.name, offerId: saved.id, updated: Boolean(existing) };
  }

  private async saveProvider(
    scope: { businessCenterId: string; organizationId: string },
    payload: Record<string, unknown>,
  ) {
    const displayName = text(payload.displayName);
    if (!displayName) throw new Error('Decime el nombre de la persona.');
    const providers = await this.servicesService.listProviders(scope);
    const existing = providers.find((provider) => sameName(provider.displayName, displayName));
    const dayNames = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
    const existingDays = existing?.hours?.length
      ? [...new Set(existing.hours.map((hour) => dayNames[hour.dayOfWeek]).filter((day): day is string => Boolean(day)))]
      : undefined;
    const phone = text(payload.phone);
    const metadata = { ...(existing?.metadata ?? {}) };
    if (phone) metadata.phone = phone;
    const serviceName = text(payload.serviceName);
    const linkedService = serviceName
      ? findByName(await this.servicesService.listOffers(scope), serviceName)
      : undefined;
    const saved = await this.servicesService.upsertProvider({
      ...scope,
      accessScope: text(payload.accessScope) || existing?.accessScope,
      commissionPercent:
        payload.clearCommission === true ? null : (numberOrNull(payload.commissionPercent) ?? existing?.commissionPercent),
      days: Array.isArray(payload.days)
        ? payload.days.filter((day): day is string => typeof day === 'string')
        : existingDays,
      displayName,
      email: text(payload.email) || existing?.email,
      from: text(payload.from) || existing?.hours?.[0]?.startTime,
      id: existing?.id,
      metadata,
      modalities: Array.isArray(payload.modalities)
        ? payload.modalities.filter((item): item is string => typeof item === 'string')
        : existing?.modalities,
      roleLabel: text(payload.roleLabel) || existing?.roleLabel || 'Profesional',
      serviceName: linkedService?.name,
      to: text(payload.to) || existing?.hours?.[0]?.endTime,
    });
    return { name: saved.displayName, providerId: saved.id };
  }

  private async saveResource(
    scope: { businessCenterId: string; organizationId: string },
    payload: Record<string, unknown>,
  ) {
    const name = text(payload.name);
    if (!name) throw new Error('Decime el nombre del espacio.');
    const resources = await this.servicesService.listResources(scope);
    const existing = findByName(resources, name);
    const saved = await this.servicesService.upsertResource({
      ...scope,
      capacity: numberOrNull(payload.capacity) ?? existing?.capacity,
      hoursLabel: text(payload.hoursLabel) || existing?.hoursLabel,
      id: existing?.id,
      name,
      resourceType: text(payload.resourceType) || existing?.resourceType || 'space',
    });
    return { name: saved.name, resourceId: saved.id };
  }

  private async saveBooking(
    scope: { businessCenterId: string; organizationId: string },
    payload: Record<string, unknown>,
  ) {
    const clientName = text(payload.clientName);
    const scheduledDate = text(payload.scheduledDate);
    if (!clientName) throw new Error('Decime para qué cliente es la reserva.');
    if (!scheduledDate) throw new Error('Decime la fecha de la reserva.');
    const saved = await this.servicesService.createBooking({
      ...scope,
      clientName,
      clientPhone: text(payload.clientPhone) || null,
      durationMinutes: numberOrNull(payload.durationMinutes),
      kind: payload.kind === 'experiencia' || payload.kind === 'extra' || payload.kind === 'cotizacion' ? payload.kind : 'turno',
      locationText: text(payload.locationText) || null,
      modality: text(payload.modality) || null,
      notes: text(payload.notes) || null,
      offerName: text(payload.offerName) || null,
      partyCount: numberOrNull(payload.partyCount),
      partyLabel: text(payload.partyLabel) || null,
      priceCents: numberOrNull(payload.priceCents) ?? 0,
      providerName: text(payload.providerName) || null,
      resourceName: text(payload.resourceName) || null,
      scheduledDate,
      startTime: text(payload.startTime) || null,
      status: bookingStatus(payload.status) ?? 'confirmed',
    });
    return { bookingId: saved.id, clientName: saved.clientName, date: saved.scheduledDate };
  }

  private async updateBooking(
    scope: { businessCenterId: string; organizationId: string },
    payload: Record<string, unknown>,
  ) {
    const clientName = text(payload.clientName);
    const nextStatus = bookingStatus(payload.status);
    if (!clientName) throw new Error('Decime de qué cliente es la reserva.');
    if (!nextStatus && !text(payload.scheduledDate) && !text(payload.startTime) && !text(payload.notes)) {
      throw new Error('Decime qué hay que cambiar de la reserva.');
    }
    const bookings = await this.servicesService.listBookings({ ...scope, limit: 200 });
    const booking = [...bookings]
      .reverse()
      .find((item) => sameName(item.clientName || '', clientName) && item.status !== 'cancelled');
    if (!booking) throw new Error(`No encontré una reserva de ${clientName}.`);
    const saved = await this.servicesService.updateBooking({
      ...scope,
      historyEntry: nextStatus ? { text: `Copi: ${nextStatus}` } : null,
      id: booking.id,
      notes: text(payload.notes) || undefined,
      scheduledDate: text(payload.scheduledDate) || undefined,
      startTime: text(payload.startTime) || undefined,
      status: nextStatus ?? undefined,
    });
    return { bookingId: saved.id, clientName: saved.clientName, status: saved.status };
  }
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function numberOrNull(value: unknown): number | null {
  const amount = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(amount) ? amount : null;
}

function sameName(left: string, right: string): boolean {
  const a = left.trim().toLocaleLowerCase('es');
  const b = right.trim().toLocaleLowerCase('es');
  return Boolean(a && b && (a === b || a.includes(b) || b.includes(a)));
}

function newestOffer<T extends { createdAt?: string }>(rows: T[]): T | undefined {
  return [...rows].sort((left, right) => (right.createdAt || '').localeCompare(left.createdAt || ''))[0];
}

function findByName<T extends { name: string }>(rows: T[], name: string): T | undefined {
  return rows.find((row) => sameName(row.name, name));
}

function findStay(stays: LodgingStayRecord[], guestName: string) {
  return [...stays]
    .filter((stay) => sameName(stay.guestName, guestName) && stay.status !== 'cancelled')
    .sort((a, b) => b.startDate.localeCompare(a.startDate))[0];
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function stayStatus(value: unknown): LodgingStayStatus | null {
  const status = text(value);
  if (status === 'confirmed' || status === 'in_house' || status === 'checked_out' || status === 'cancelled' || status === 'no_show') {
    return status;
  }
  return null;
}

function bookingStatus(value: unknown): ServiceBookingStatus | null {
  const status = text(value);
  if (status === 'confirmed' || status === 'in_progress' || status === 'completed' || status === 'cancelled' || status === 'no_show') {
    return status;
  }
  return null;
}
