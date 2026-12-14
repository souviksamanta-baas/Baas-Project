import { Injectable } from '@nestjs/common';

import { SupabaseService } from '../../supabase/supabase.service';

export type SellQuoteSource =
  | 'pos'
  | 'service_booking'
  | 'service_commission'
  | 'lodging_stay'
  | 'gastro_tab'
  | 'gastro_order'
  | 'manual';

export type ServiceOfferKind = 'turno' | 'experiencia' | 'extra' | 'cotizacion';
export type ServiceBookingStatus =
  | 'confirmed'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'no_show';

export interface ServiceOfferRecord {
  bufferMinutes: number;
  businessCenterId: string;
  capacity: number | null;
  category: string | null;
  chargeMode: string;
  clientNotes: string | null;
  createdAt: string;
  defaultProviderId: string | null;
  defaultResourceId: string | null;
  depositPercent: number | null;
  description: string | null;
  durationMinutes: number | null;
  id: string;
  isActive: boolean;
  isBookable: boolean;
  kind: ServiceOfferKind;
  metadata: Record<string, unknown>;
  modalities: string[];
  name: string;
  organizationId: string;
  priceCents: number;
  travelSurchargeCents: number;
  unitLabel: string | null;
  updatedAt: string;
}

export interface ServiceProviderHourRecord {
  dayOfWeek: number;
  endTime: string;
  startTime: string;
}

export interface ServiceProviderRecord {
  accessScope: string;
  businessCenterId: string;
  commissionPercent: number | null;
  createdAt: string;
  displayName: string;
  email: string | null;
  hours: ServiceProviderHourRecord[];
  id: string;
  isActive: boolean;
  metadata: Record<string, unknown>;
  modalities: string[];
  organizationId: string;
  organizationMemberId: string | null;
  roleLabel: string | null;
  updatedAt: string;
}

export type ServiceCommissionRunStatus =
  | 'draft'
  | 'calculated'
  | 'quoted'
  | 'settled'
  | 'cancelled';

export interface ServiceCommissionRunRecord {
  businessCenterId: string;
  createdAt: string;
  id: string;
  metadata: Record<string, unknown>;
  notes: string | null;
  organizationId: string;
  periodEnd: string;
  periodStart: string;
  providerId: string;
  sellQuoteId: string | null;
  status: ServiceCommissionRunStatus;
  totalCents: number;
  updatedAt: string;
}

export interface ServiceResourceRecord {
  businessCenterId: string;
  capacity: number | null;
  createdAt: string;
  hours: Record<string, unknown>;
  hoursLabel: string | null;
  id: string;
  isActive: boolean;
  metadata: Record<string, unknown>;
  name: string;
  organizationId: string;
  resourceType: string;
  updatedAt: string;
}

export interface ServiceBookingRecord {
  businessCenterId: string;
  clientName: string | null;
  clientPhone: string | null;
  contactId: string | null;
  createdAt: string;
  depositCents: number;
  durationMinutes: number | null;
  endTime: string | null;
  history: unknown[];
  id: string;
  kind: ServiceOfferKind;
  locationText: string | null;
  metadata: Record<string, unknown>;
  modality: string | null;
  notes: string | null;
  offerId: string;
  organizationId: string;
  paidCents: number;
  partyCount: number | null;
  partyLabel: string | null;
  payStatus: string;
  priceCents: number;
  providerId: string | null;
  resourceId: string | null;
  scheduledDate: string;
  startTime: string | null;
  status: ServiceBookingStatus;
  updatedAt: string;
  variantId: string | null;
}

export interface SellQuoteRecord {
  businessCenterId: string;
  createdAt: string;
  createdBy: string | null;
  draft: Record<string, unknown>;
  id: string;
  organizationId: string;
  source: SellQuoteSource;
  sourceId: string | null;
  status: string;
  updatedAt: string;
}

const OFFER_SELECT =
  'id, organization_id, business_center_id, name, category, kind, duration_minutes, capacity, buffer_minutes, price_cents, charge_mode, unit_label, deposit_percent, travel_surcharge_cents, modalities, default_provider_id, default_resource_id, description, client_notes, is_bookable, is_active, metadata, created_at, updated_at';

const PROVIDER_SELECT =
  'id, organization_id, business_center_id, organization_member_id, display_name, role_label, email, access_scope, commission_percent, modalities, is_active, metadata, created_at, updated_at';

const RESOURCE_SELECT =
  'id, organization_id, business_center_id, name, resource_type, capacity, hours_label, hours, is_active, metadata, created_at, updated_at';

const BOOKING_SELECT =
  'id, organization_id, business_center_id, offer_id, variant_id, contact_id, client_name, client_phone, provider_id, resource_id, kind, party_label, party_count, scheduled_date, start_time, end_time, duration_minutes, status, modality, location_text, price_cents, deposit_cents, paid_cents, pay_status, notes, history, metadata, created_at, updated_at';

const QUOTE_SELECT =
  'id, organization_id, business_center_id, created_by, status, draft, source, source_id, created_at, updated_at';

const COMMISSION_RUN_SELECT =
  'id, organization_id, business_center_id, provider_id, period_start, period_end, status, sell_quote_id, total_cents, notes, metadata, created_at, updated_at';

@Injectable()
export class ServicesService {
  constructor(private readonly supabaseService: SupabaseService) {}

  async listOffers(params: {
    businessCenterId: string;
    isActive?: boolean;
    limit?: number;
    organizationId: string;
  }): Promise<ServiceOfferRecord[]> {
    const client = this.supabaseService.getServiceRoleClient();
    let query = client
      .from('service_offers')
      .select(OFFER_SELECT)
      .eq('organization_id', params.organizationId)
      .eq('business_center_id', params.businessCenterId)
      .order('name', { ascending: true })
      .limit(params.limit ?? 100);

    if (params.isActive != null) {
      query = query.eq('is_active', params.isActive);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(`No se pudieron listar las ofertas: ${error.message}`);
    }

    return ((data ?? []) as Record<string, unknown>[]).map(toOfferRecord);
  }

  async upsertProvider(params: {
    accessScope?: string;
    businessCenterId: string;
    commissionPercent?: number | null;
    days?: string[];
    displayName: string;
    email?: string | null;
    from?: string;
    id?: string;
    metadata?: Record<string, unknown>;
    modalities?: string[];
    organizationId: string;
    roleLabel?: string | null;
    serviceName?: string | null;
    to?: string;
  }): Promise<ServiceProviderRecord> {
    const client = this.supabaseService.getServiceRoleClient();
    const displayName = params.displayName.trim();
    if (!displayName) {
      throw new Error('Ingresá un nombre.');
    }

    const accessScope = normalizeAccessScope(params.accessScope);
    const modalities = normalizeModalities(params.modalities);
    const metadata = {
      ...(params.metadata && typeof params.metadata === 'object'
        ? params.metadata
        : {}),
    };
    const row = {
      access_scope: accessScope,
      business_center_id: params.businessCenterId,
      commission_percent:
        params.commissionPercent == null || Number.isNaN(params.commissionPercent)
          ? null
          : Number(params.commissionPercent),
      display_name: displayName,
      email: params.email?.trim() || null,
      is_active: true,
      metadata,
      modalities,
      organization_id: params.organizationId,
      role_label: params.roleLabel?.trim() || null,
    };

    let providerId = params.id?.trim() || '';
    let savedRow: Record<string, unknown> | null = null;
    if (providerId) {
      const { data, error } = await client
        .from('service_providers')
        .update(row)
        .eq('id', providerId)
        .eq('organization_id', params.organizationId)
        .eq('business_center_id', params.businessCenterId)
        .select(PROVIDER_SELECT)
        .maybeSingle();
      if (error) {
        throw new Error(`No se pudo actualizar la persona: ${error.message}`);
      }
      if (!data) {
        throw new Error('No encontramos a esa persona en el equipo.');
      }
      savedRow = data as Record<string, unknown>;
    } else {
      const { data, error } = await client
        .from('service_providers')
        .insert(row)
        .select(PROVIDER_SELECT)
        .single();
      if (error) {
        throw new Error(`No se pudo agregar la persona: ${error.message}`);
      }
      savedRow = data as Record<string, unknown>;
      providerId = asString(savedRow.id);
    }

    const dayIndexes = toDayIndexes(params.days);
    const startTime = normalizeTime(params.from) || '09:00';
    const endTime = normalizeTime(params.to) || '17:00';
    if (!savedRow) {
      throw new Error('No se pudo agregar la persona.');
    }
    const serviceName = params.serviceName?.trim() || '';
    const [hours] = await Promise.all([
      this.replaceProviderHours({
        businessCenterId: params.businessCenterId,
        dayIndexes,
        endTime,
        organizationId: params.organizationId,
        providerId,
        startTime,
      }),
      serviceName && serviceName !== 'Sin servicio'
        ? this.linkProviderToOffer({
            businessCenterId: params.businessCenterId,
            organizationId: params.organizationId,
            providerId,
            serviceName,
          })
        : Promise.resolve(),
    ]);

    return toProviderRecord(savedRow, hours);
  }

  private async replaceProviderHours(params: {
    businessCenterId: string;
    dayIndexes: number[];
    endTime: string;
    organizationId: string;
    providerId: string;
    startTime: string;
  }): Promise<ServiceProviderHourRecord[]> {
    const client = this.supabaseService.getServiceRoleClient();
    const { error: deleteError } = await client
      .from('service_provider_hours')
      .delete()
      .eq('provider_id', params.providerId)
      .eq('organization_id', params.organizationId);
    if (deleteError) {
      throw new Error(
        `No se pudieron guardar los horarios: ${deleteError.message}`,
      );
    }

    const hours = params.dayIndexes.map((dayOfWeek) => ({
      dayOfWeek,
      endTime: params.endTime,
      startTime: params.startTime,
    }));
    if (hours.length === 0) return hours;

    const { error: hoursError } = await client
      .from('service_provider_hours')
      .insert(
        hours.map((hour) => ({
          business_center_id: params.businessCenterId,
          day_of_week: hour.dayOfWeek,
          end_time: hour.endTime,
          organization_id: params.organizationId,
          provider_id: params.providerId,
          start_time: hour.startTime,
        })),
      );
    if (hoursError) {
      throw new Error(
        `No se pudieron guardar los horarios: ${hoursError.message}`,
      );
    }
    return hours;
  }

  private async linkProviderToOffer(params: {
    businessCenterId: string;
    organizationId: string;
    providerId: string;
    serviceName: string;
  }): Promise<void> {
    const client = this.supabaseService.getServiceRoleClient();
    let offerId = '';
    const { data: existing, error: findError } = await client
      .from('service_offers')
      .select('id')
      .eq('organization_id', params.organizationId)
      .eq('business_center_id', params.businessCenterId)
      .eq('name', params.serviceName)
      .maybeSingle<{ id: string }>();
    if (findError) {
      throw new Error(`No se pudo vincular el servicio: ${findError.message}`);
    }

    if (existing?.id) {
      offerId = existing.id;
      const { error: updateError } = await client
        .from('service_offers')
        .update({ default_provider_id: params.providerId })
        .eq('id', offerId)
        .eq('organization_id', params.organizationId);
      if (updateError) {
        throw new Error(
          `No se pudo asignar el servicio: ${updateError.message}`,
        );
      }
    } else {
      const { data: created, error: createError } = await client
        .from('service_offers')
        .insert({
          business_center_id: params.businessCenterId,
          buffer_minutes: 10,
          capacity: 1,
          category: 'Trabajos',
          charge_mode: 'quote',
          default_provider_id: params.providerId,
          duration_minutes: 60,
          is_active: true,
          is_bookable: true,
          kind: 'turno',
          metadata: { deskIcon: 'layers' },
          modalities: ['on_site'],
          name: params.serviceName,
          organization_id: params.organizationId,
          price_cents: 0,
          travel_surcharge_cents: 0,
        })
        .select('id')
        .single<{ id: string }>();
      if (createError) {
        throw new Error(
          `No se pudo crear el servicio: ${createError.message}`,
        );
      }
      offerId = created.id;
    }

    const { error: linkError } = await client.from('service_provider_offers').upsert(
      {
        business_center_id: params.businessCenterId,
        is_active: true,
        offer_id: offerId,
        organization_id: params.organizationId,
        provider_id: params.providerId,
      },
      { onConflict: 'provider_id,offer_id' },
    );
    if (linkError) {
      throw new Error(
        `No se pudo vincular el servicio al equipo: ${linkError.message}`,
      );
    }
  }

  async listProviders(params: {
    businessCenterId: string;
    isActive?: boolean;
    limit?: number;
    organizationId: string;
  }): Promise<ServiceProviderRecord[]> {
    const client = this.supabaseService.getServiceRoleClient();
    let query = client
      .from('service_providers')
      .select(PROVIDER_SELECT)
      .eq('organization_id', params.organizationId)
      .eq('business_center_id', params.businessCenterId)
      .order('display_name', { ascending: true })
      .limit(params.limit ?? 100);

    if (params.isActive != null) {
      query = query.eq('is_active', params.isActive);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(`No se pudieron listar los proveedores: ${error.message}`);
    }

    return this.hydrateProviders((data ?? []) as Record<string, unknown>[]);
  }

  private async hydrateProviders(rows: Record<string, unknown>[]): Promise<ServiceProviderRecord[]> {
    const client = this.supabaseService.getServiceRoleClient();
    const providerIds = rows.map((row) => asString(row.id)).filter((id) => id.length > 0);
    const hoursByProvider = new Map<string, ServiceProviderHourRecord[]>();

    if (providerIds.length > 0) {
      const { data: hourRows, error: hoursError } = await client
        .from('service_provider_hours')
        .select('provider_id, day_of_week, start_time, end_time')
        .in('provider_id', providerIds)
        .order('day_of_week', { ascending: true });
      if (hoursError) {
        throw new Error(`No se pudieron listar los horarios del equipo: ${hoursError.message}`);
      }
      for (const hour of (hourRows ?? []) as Record<string, unknown>[]) {
        const providerId = asString(hour.provider_id);
        if (!providerId) continue;
        const list = hoursByProvider.get(providerId) ?? [];
        list.push({
          dayOfWeek: asNumber(hour.day_of_week),
          endTime: asString(hour.end_time).slice(0, 5),
          startTime: asString(hour.start_time).slice(0, 5),
        });
        hoursByProvider.set(providerId, list);
      }
    }

    return rows.map((row) => toProviderRecord(row, hoursByProvider.get(asString(row.id)) ?? []));
  }

  async listCommissionRuns(params: {
    businessCenterId: string;
    limit?: number;
    organizationId: string;
  }): Promise<ServiceCommissionRunRecord[]> {
    const client = this.supabaseService.getServiceRoleClient();
    const { data, error } = await client
      .from('service_commission_runs')
      .select(COMMISSION_RUN_SELECT)
      .eq('organization_id', params.organizationId)
      .eq('business_center_id', params.businessCenterId)
      .order('period_start', { ascending: false })
      .limit(params.limit ?? 100);

    if (error) {
      throw new Error(
        `No se pudieron listar las liquidaciones: ${error.message}`,
      );
    }

    return ((data ?? []) as Record<string, unknown>[]).map(toCommissionRunRecord);
  }

  async upsertOffer(params: {
    bufferMinutes?: number;
    businessCenterId: string;
    capacity?: number | null;
    category?: string | null;
    chargeMode?: string;
    clientNotes?: string | null;
    defaultProviderId?: string | null;
    defaultProviderName?: string | null;
    defaultResourceId?: string | null;
    defaultResourceName?: string | null;
    depositPercent?: number | null;
    description?: string | null;
    durationMinutes?: number | null;
    id?: string;
    isActive?: boolean;
    isBookable?: boolean;
    kind?: ServiceOfferKind;
    metadata?: Record<string, unknown>;
    modalities?: string[];
    name: string;
    organizationId: string;
    priceCents?: number;
    travelSurchargeCents?: number;
    unitLabel?: string | null;
  }): Promise<ServiceOfferRecord> {
    const client = this.supabaseService.getServiceRoleClient();
    const name = params.name.trim();
    if (!name) throw new Error('Ingresá un nombre para el servicio.');

    const defaultProviderId =
      params.defaultProviderId ||
      (await this.findProviderIdByName({
        businessCenterId: params.businessCenterId,
        name: params.defaultProviderName,
        organizationId: params.organizationId,
      }));
    const defaultResourceId =
      params.defaultResourceId ||
      (await this.findResourceIdByName({
        businessCenterId: params.businessCenterId,
        name: params.defaultResourceName,
        organizationId: params.organizationId,
      }));

    const row = {
      buffer_minutes: Math.max(0, Number(params.bufferMinutes) || 0),
      business_center_id: params.businessCenterId,
      capacity: params.capacity == null ? null : Number(params.capacity),
      category: params.category?.trim() || null,
      charge_mode: normalizeChargeMode(params.chargeMode),
      client_notes: params.clientNotes?.trim() || null,
      default_provider_id: defaultProviderId,
      default_resource_id: defaultResourceId,
      deposit_percent:
        params.depositPercent == null || Number.isNaN(Number(params.depositPercent))
          ? null
          : Number(params.depositPercent),
      description: params.description?.trim() || null,
      duration_minutes:
        params.durationMinutes == null ? null : Math.max(0, Number(params.durationMinutes) || 0),
      is_active: params.isActive !== false,
      is_bookable: params.isBookable !== false,
      kind: normalizeOfferKind(params.kind),
      metadata:
        params.metadata && typeof params.metadata === 'object' ? params.metadata : {},
      modalities: normalizeModalities(params.modalities),
      name,
      organization_id: params.organizationId,
      price_cents: Math.max(0, Math.round(Number(params.priceCents) || 0)),
      travel_surcharge_cents: Math.max(
        0,
        Math.round(Number(params.travelSurchargeCents) || 0),
      ),
      unit_label: params.unitLabel?.trim() || null,
    };

    let offerId = params.id?.trim() || '';
    if (offerId) {
      const { data, error } = await client
        .from('service_offers')
        .update(row)
        .eq('id', offerId)
        .eq('organization_id', params.organizationId)
        .eq('business_center_id', params.businessCenterId)
        .select(OFFER_SELECT)
        .maybeSingle();
      if (error) throw new Error(`No se pudo actualizar el servicio: ${error.message}`);
      if (!data) throw new Error('No encontramos ese servicio.');
      return toOfferRecord(data as Record<string, unknown>);
    }

    const { data, error } = await client
      .from('service_offers')
      .insert(row)
      .select(OFFER_SELECT)
      .single();
    if (error) throw new Error(`No se pudo crear el servicio: ${error.message}`);
    const created = toOfferRecord(data as Record<string, unknown>);
    if (defaultProviderId) {
      await client.from('service_provider_offers').upsert(
        {
          business_center_id: params.businessCenterId,
          is_active: true,
          offer_id: created.id,
          organization_id: params.organizationId,
          provider_id: defaultProviderId,
        },
        { onConflict: 'provider_id,offer_id' },
      );
    }
    return created;
  }

  async upsertResource(params: {
    businessCenterId: string;
    capacity?: number | null;
    hoursLabel?: string | null;
    id?: string;
    isActive?: boolean;
    metadata?: Record<string, unknown>;
    name: string;
    organizationId: string;
    resourceType?: string;
  }): Promise<ServiceResourceRecord> {
    const client = this.supabaseService.getServiceRoleClient();
    const name = params.name.trim();
    if (!name) throw new Error('Ingresá un nombre para el espacio.');
    const row: Record<string, unknown> = {
      business_center_id: params.businessCenterId,
      capacity: params.capacity == null ? null : Number(params.capacity),
      hours_label: params.hoursLabel?.trim() || null,
      is_active: params.isActive !== false,
      metadata:
        params.metadata && typeof params.metadata === 'object' ? params.metadata : {},
      name,
      organization_id: params.organizationId,
      resource_type: normalizeResourceType(params.resourceType),
    };
    if (!params.id?.trim()) row.hours = {};

    if (params.id?.trim()) {
      const { data, error } = await client
        .from('service_resources')
        .update(row)
        .eq('id', params.id.trim())
        .eq('organization_id', params.organizationId)
        .eq('business_center_id', params.businessCenterId)
        .select(RESOURCE_SELECT)
        .maybeSingle();
      if (error) throw new Error(`No se pudo actualizar el espacio: ${error.message}`);
      if (!data) throw new Error('No encontramos ese espacio.');
      return toResourceRecord(data as Record<string, unknown>);
    }

    const { data, error } = await client
      .from('service_resources')
      .insert(row)
      .select(RESOURCE_SELECT)
      .single();
    if (error) throw new Error(`No se pudo crear el espacio: ${error.message}`);
    return toResourceRecord(data as Record<string, unknown>);
  }

  async createBooking(params: {
    businessCenterId: string;
    clientName?: string | null;
    clientPhone?: string | null;
    durationMinutes?: number | null;
    repeatCount?: number;
    endTime?: string | null;
    history?: unknown[];
    kind?: ServiceOfferKind;
    locationText?: string | null;
    metadata?: Record<string, unknown>;
    modality?: string | null;
    notes?: string | null;
    offerId?: string | null;
    offerName?: string | null;
    organizationId: string;
    partyCount?: number | null;
    partyLabel?: string | null;
    priceCents?: number;
    providerId?: string | null;
    providerName?: string | null;
    resourceId?: string | null;
    resourceName?: string | null;
    scheduledDate: string;
    startTime?: string | null;
    status?: ServiceBookingStatus;
  }): Promise<ServiceBookingRecord> {
    const client = this.supabaseService.getServiceRoleClient();
    const scheduledDate = String(params.scheduledDate || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(scheduledDate)) {
      throw new Error('Ingresá una fecha válida.');
    }

    const modality = normalizeModality(params.modality);
    const needsResource = modality === 'on_site';
    const [offerId, providerId, resourceId, contactId] = await Promise.all([
      params.offerId?.trim()
        ? Promise.resolve(params.offerId.trim())
        : this.findOfferIdByName({
            businessCenterId: params.businessCenterId,
            name: params.offerName,
            organizationId: params.organizationId,
          }),
      params.providerId?.trim()
        ? Promise.resolve(params.providerId.trim())
        : this.findProviderIdByName({
            businessCenterId: params.businessCenterId,
            name: params.providerName,
            organizationId: params.organizationId,
          }),
      !needsResource
        ? Promise.resolve(null)
        : params.resourceId?.trim()
          ? Promise.resolve(params.resourceId.trim())
          : this.findResourceIdByName({
              businessCenterId: params.businessCenterId,
              name: params.resourceName,
              organizationId: params.organizationId,
            }),
      this.upsertServiceClient({
        amountCents: Math.round(Number(params.priceCents) || 0),
        businessCenterId: params.businessCenterId,
        displayName: params.clientName?.trim() || 'Cliente',
        organizationId: params.organizationId,
        phone: params.clientPhone,
        serviceDate: scheduledDate,
        serviceLabel: params.offerName?.trim() || 'Servicio',
      }),
    ]);
    if (!offerId) throw new Error('Elegí un servicio del catálogo.');

    const startTime = normalizeTime(params.startTime || undefined);
    const endTime = normalizeTime(params.endTime || undefined);
    const history = Array.isArray(params.history) ? params.history : [];
    const repeatCount = Math.min(
      12,
      Math.max(1, Math.round(Number(params.repeatCount) || 1)),
    );
    const rows = Array.from({ length: repeatCount }, (_, index) => ({
      business_center_id: params.businessCenterId,
      client_name: params.clientName?.trim() || null,
      client_phone: params.clientPhone?.trim() || null,
      contact_id: contactId,
      deposit_cents: 0,
      duration_minutes:
        params.durationMinutes == null
          ? null
          : Math.max(0, Number(params.durationMinutes) || 0),
      end_time: endTime,
      history,
      kind: normalizeOfferKind(params.kind),
      location_text: modality === 'home' ? params.locationText?.trim() || null : null,
      metadata:
        params.metadata && typeof params.metadata === 'object' ? params.metadata : {},
      modality,
      notes: params.notes?.trim() || null,
      offer_id: offerId,
      organization_id: params.organizationId,
      paid_cents: 0,
      party_count: params.partyCount == null ? null : Number(params.partyCount),
      party_label: params.partyLabel?.trim() || null,
      pay_status: 'unpaid',
      price_cents: Math.max(0, Math.round(Number(params.priceCents) || 0)),
      provider_id: providerId,
      resource_id: needsResource ? resourceId : null,
      scheduled_date: addDays(scheduledDate, index * 7),
      start_time: startTime,
      status: normalizeBookingStatus(params.status),
    }));
    const { data, error } = await client
      .from('service_bookings')
      .insert(rows)
      .select(BOOKING_SELECT);
    if (error) throw new Error(`No se pudo crear la reserva: ${error.message}`);
    const created = ((data ?? []) as Record<string, unknown>[]).map(toBookingRecord);
    const first = created[0];
    if (!first) throw new Error('No se pudo crear la reserva.');
    return first;
  }

  async listServiceClients(params: {
    businessCenterId: string;
    organizationId: string;
  }): Promise<Array<{
    history: Array<{ amountCents?: number; date: string; text: string }>;
    id: string;
    name: string;
    phone: string;
    reputation: string;
  }>> {
    const client = this.supabaseService.getServiceRoleClient();
    const { data, error } = await client
      .from('contacts')
      .select('id, display_name, phone_number, guest_profile')
      .eq('organization_id', params.organizationId)
      .eq('business_center_id', params.businessCenterId)
      .eq('channel', 'manual')
      .order('last_seen_at', { ascending: false })
      .limit(200);
    if (error) throw new Error(`No se pudieron listar los clientes: ${error.message}`);
    return ((data ?? []) as Record<string, unknown>[])
      .map((row) => {
        const profile = asObject(row.guest_profile);
        const history = Array.isArray(profile.serviceHistory)
          ? (profile.serviceHistory as Array<Record<string, unknown>>).map((entry) => ({
              amountCents: asNumber(entry.amountCents),
              date: asString(entry.date),
              text: asString(entry.text),
            }))
          : [];
        return {
          history,
          id: asString(row.id),
          name: asString(row.display_name),
          phone: asString(row.phone_number),
          reputation: asString(profile.crmBand),
        };
      })
      .filter((row) => row.name && row.history.length > 0);
  }

  private async upsertServiceClient(params: {
    amountCents?: number;
    businessCenterId: string;
    displayName: string;
    organizationId: string;
    phone?: string | null;
    serviceDate: string;
    serviceLabel: string;
  }): Promise<string | null> {
    const client = this.supabaseService.getServiceRoleClient();
    const phone = params.phone?.trim() || '';
    const digits = phone.replace(/\D/g, '');
    const external = digits || `name:${params.displayName.toLocaleLowerCase('es')}`;
    const entry = {
      amountCents: Math.max(0, Math.round(Number(params.amountCents) || 0)),
      date: params.serviceDate,
      text: `${params.serviceLabel} · Reserva`,
    };
    const { data: existing } = await client
      .from('contacts')
      .select('id, guest_profile')
      .eq('organization_id', params.organizationId)
      .eq('channel', 'manual')
      .eq('external_contact_id', external)
      .maybeSingle<{ guest_profile: Record<string, unknown> | null; id: string }>();
    const profile = asObject(existing?.guest_profile);
    const history = Array.isArray(profile.serviceHistory) ? [...profile.serviceHistory] : [];
    history.unshift(entry);
    const guestProfile = {
      ...profile,
      serviceHistory: history.slice(0, 40),
      source: 'service',
    };
    const now = new Date().toISOString();
    if (existing?.id) {
      const { error } = await client
        .from('contacts')
        .update({
          display_name: params.displayName,
          guest_profile: guestProfile,
          last_seen_at: now,
          phone_number: phone || null,
        })
        .eq('id', existing.id);
      if (error) return existing.id;
      return existing.id;
    }
    const { data, error } = await client
      .from('contacts')
      .insert({
        business_center_id: params.businessCenterId,
        channel: 'manual',
        display_name: params.displayName,
        external_contact_id: external,
        first_seen_at: now,
        guest_profile: guestProfile,
        last_seen_at: now,
        lead_status: 'new',
        organization_id: params.organizationId,
        phone_number: phone || null,
      })
      .select('id')
      .single<{ id: string }>();
    if (error || !data?.id) return null;
    return data.id;
  }

  async updateBooking(params: {
    businessCenterId: string;
    historyEntry?: { at?: string; text: string } | null;
    id: string;
    notes?: string | null;
    organizationId: string;
    paidCents?: number;
    payStatus?: string;
    scheduledDate?: string;
    startTime?: string | null;
    endTime?: string | null;
    status?: ServiceBookingStatus;
    metadata?: Record<string, unknown>;
  }): Promise<ServiceBookingRecord> {
    const client = this.supabaseService.getServiceRoleClient();
    const bookingId = params.id.trim();
    if (!bookingId) throw new Error('Falta la reserva.');

    const { data: existing, error: loadError } = await client
      .from('service_bookings')
      .select(BOOKING_SELECT)
      .eq('id', bookingId)
      .eq('organization_id', params.organizationId)
      .eq('business_center_id', params.businessCenterId)
      .maybeSingle();
    if (loadError) throw new Error(`No se pudo leer la reserva: ${loadError.message}`);
    if (!existing) throw new Error('No encontramos esa reserva.');

    const current = existing as Record<string, unknown>;
    const history = Array.isArray(current.history) ? [...current.history] : [];
    if (params.historyEntry?.text) {
      history.push({
        at: params.historyEntry.at || new Date().toISOString(),
        text: params.historyEntry.text,
      });
    }

    const patch: Record<string, unknown> = { history };
    if (params.status) patch.status = normalizeBookingStatus(params.status);
    if (params.paidCents != null) {
      const paid = Math.max(0, Math.round(Number(params.paidCents) || 0));
      const price = asNumber(current.price_cents);
      patch.paid_cents = paid;
      patch.pay_status =
        price > 0 && paid >= price ? 'paid' : paid > 0 ? 'partial' : 'unpaid';
    } else if (params.payStatus) {
      patch.pay_status = normalizePayStatus(params.payStatus);
    }
    if (params.notes != null) patch.notes = params.notes.trim() || null;
    if (params.scheduledDate) {
      const date = String(params.scheduledDate).slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(date)) patch.scheduled_date = date;
    }
    if (params.startTime !== undefined) {
      patch.start_time = normalizeTime(params.startTime || undefined);
    }
    if (params.endTime !== undefined) {
      patch.end_time = normalizeTime(params.endTime || undefined);
    }
    if (params.metadata && typeof params.metadata === 'object') {
      patch.metadata = {
        ...asObject(current.metadata),
        ...params.metadata,
      };
    }

    const { data, error } = await client
      .from('service_bookings')
      .update(patch)
      .eq('id', bookingId)
      .eq('organization_id', params.organizationId)
      .select(BOOKING_SELECT)
      .single();
    if (error) throw new Error(`No se pudo actualizar la reserva: ${error.message}`);
    return toBookingRecord(data as Record<string, unknown>);
  }

  async upsertCommissionRun(params: {
    businessCenterId: string;
    id?: string;
    metadata?: Record<string, unknown>;
    notes?: string | null;
    organizationId: string;
    periodEnd: string;
    periodStart: string;
    providerId?: string | null;
    providerName?: string | null;
    status?: ServiceCommissionRunStatus;
    totalCents?: number;
  }): Promise<ServiceCommissionRunRecord> {
    const client = this.supabaseService.getServiceRoleClient();
    const periodStart = String(params.periodStart || '').slice(0, 10);
    const periodEnd = String(params.periodEnd || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(periodStart) || !/^\d{4}-\d{2}-\d{2}$/.test(periodEnd)) {
      throw new Error('Ingresá un período válido.');
    }
    const providerId =
      params.providerId ||
      (await this.findProviderIdByName({
        businessCenterId: params.businessCenterId,
        name: params.providerName,
        organizationId: params.organizationId,
      }));
    if (!providerId) throw new Error('Elegí una persona del equipo.');

    const row = {
      business_center_id: params.businessCenterId,
      metadata:
        params.metadata && typeof params.metadata === 'object' ? params.metadata : {},
      notes: params.notes?.trim() || null,
      organization_id: params.organizationId,
      period_end: periodEnd,
      period_start: periodStart,
      provider_id: providerId,
      status: normalizeCommissionStatus(params.status),
      total_cents: Math.max(0, Math.round(Number(params.totalCents) || 0)),
    };

    if (params.id?.trim()) {
      const { data, error } = await client
        .from('service_commission_runs')
        .update(row)
        .eq('id', params.id.trim())
        .eq('organization_id', params.organizationId)
        .select(COMMISSION_RUN_SELECT)
        .maybeSingle();
      if (error) {
        throw new Error(`No se pudo actualizar la liquidación: ${error.message}`);
      }
      if (!data) throw new Error('No encontramos esa liquidación.');
      return toCommissionRunRecord(data as Record<string, unknown>);
    }

    const { data, error } = await client
      .from('service_commission_runs')
      .insert(row)
      .select(COMMISSION_RUN_SELECT)
      .single();
    if (error) throw new Error(`No se pudo crear la liquidación: ${error.message}`);
    return toCommissionRunRecord(data as Record<string, unknown>);
  }

  async updateCommissionRule(params: {
    base?: string;
    businessCenterId: string;
    excludeMaterials?: boolean;
    organizationId: string;
    percent: number;
    providerId?: string | null;
    providerName?: string | null;
  }): Promise<{ providerId: string; percent: number }> {
    const client = this.supabaseService.getServiceRoleClient();
    const providerId =
      params.providerId ||
      (await this.findProviderIdByName({
        businessCenterId: params.businessCenterId,
        name: params.providerName,
        organizationId: params.organizationId,
      }));
    if (!providerId) throw new Error('Elegí una persona del equipo.');
    const percent = Math.max(0, Math.min(100, Number(params.percent) || 0));
    const base = params.base === 'completed' || params.base === 'Servicio realizado'
      ? 'completed'
      : 'collected';

    const { error: providerError } = await client
      .from('service_providers')
      .update({ commission_percent: percent })
      .eq('id', providerId)
      .eq('organization_id', params.organizationId);
    if (providerError) {
      throw new Error(`No se pudo actualizar el reparto: ${providerError.message}`);
    }

    const { data: existing } = await client
      .from('service_commission_rules')
      .select('id')
      .eq('organization_id', params.organizationId)
      .eq('provider_id', providerId)
      .eq('is_active', true)
      .maybeSingle<{ id: string }>();

    if (existing?.id) {
      const { error } = await client
        .from('service_commission_rules')
        .update({
          base,
          exclude_materials: params.excludeMaterials !== false,
          percent,
        })
        .eq('id', existing.id);
      if (error) throw new Error(`No se pudo guardar la regla: ${error.message}`);
    } else {
      const { error } = await client.from('service_commission_rules').insert({
        base,
        business_center_id: params.businessCenterId,
        exclude_materials: params.excludeMaterials !== false,
        is_active: true,
        organization_id: params.organizationId,
        percent,
        provider_id: providerId,
      });
      if (error) throw new Error(`No se pudo crear la regla: ${error.message}`);
    }

    return { percent, providerId };
  }

  private async findProviderIdByName(params: {
    businessCenterId: string;
    name?: string | null;
    organizationId: string;
  }): Promise<string | null> {
    const name = params.name?.trim() || '';
    if (!name || name === 'Sin asignar') return null;
    const client = this.supabaseService.getServiceRoleClient();
    const { data } = await client
      .from('service_providers')
      .select('id')
      .eq('organization_id', params.organizationId)
      .eq('business_center_id', params.businessCenterId)
      .eq('display_name', name)
      .maybeSingle<{ id: string }>();
    return data?.id || null;
  }

  private async findResourceIdByName(params: {
    businessCenterId: string;
    name?: string | null;
    organizationId: string;
  }): Promise<string | null> {
    const name = params.name?.trim() || '';
    if (!name || name === 'Sin recurso') return null;
    const client = this.supabaseService.getServiceRoleClient();
    const { data } = await client
      .from('service_resources')
      .select('id')
      .eq('organization_id', params.organizationId)
      .eq('business_center_id', params.businessCenterId)
      .eq('name', name)
      .maybeSingle<{ id: string }>();
    return data?.id || null;
  }

  private async findOfferIdByName(params: {
    businessCenterId: string;
    name?: string | null;
    organizationId: string;
  }): Promise<string | null> {
    const name = params.name?.trim() || '';
    if (!name) return null;
    const client = this.supabaseService.getServiceRoleClient();
    const { data } = await client
      .from('service_offers')
      .select('id')
      .eq('organization_id', params.organizationId)
      .eq('business_center_id', params.businessCenterId)
      .eq('name', name)
      .maybeSingle<{ id: string }>();
    return data?.id || null;
  }

  async listResources(params: {
    businessCenterId: string;
    isActive?: boolean;
    limit?: number;
    organizationId: string;
  }): Promise<ServiceResourceRecord[]> {
    const client = this.supabaseService.getServiceRoleClient();
    let query = client
      .from('service_resources')
      .select(RESOURCE_SELECT)
      .eq('organization_id', params.organizationId)
      .eq('business_center_id', params.businessCenterId)
      .order('name', { ascending: true })
      .limit(params.limit ?? 100);

    if (params.isActive != null) {
      query = query.eq('is_active', params.isActive);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(`No se pudieron listar los espacios: ${error.message}`);
    }

    return ((data ?? []) as Record<string, unknown>[]).map(toResourceRecord);
  }

  async listBookings(params: {
    businessCenterId: string;
    fromDate?: string;
    limit?: number;
    organizationId: string;
    providerId?: string;
    statuses?: ServiceBookingStatus[];
    toDate?: string;
  }): Promise<ServiceBookingRecord[]> {
    const client = this.supabaseService.getServiceRoleClient();
    let query = client
      .from('service_bookings')
      .select(BOOKING_SELECT)
      .eq('organization_id', params.organizationId)
      .eq('business_center_id', params.businessCenterId)
      .order('scheduled_date', { ascending: true })
      .limit(params.limit ?? 100);

    if (params.statuses?.length) {
      query = query.in('status', params.statuses);
    }
    if (params.providerId) {
      query = query.eq('provider_id', params.providerId);
    }
    if (params.fromDate) {
      query = query.gte('scheduled_date', params.fromDate);
    }
    if (params.toDate) {
      query = query.lte('scheduled_date', params.toDate);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(`No se pudieron listar las reservas: ${error.message}`);
    }

    return ((data ?? []) as Record<string, unknown>[]).map(toBookingRecord);
  }

  /**
   * Creates a sell_quotes row tagged with hospitality/services origin
   * (`source` + `source_id`) for cobro/factura flows.
   */
  async createSellQuote(params: {
    businessCenterId: string;
    createdBy: string;
    draft?: Record<string, unknown>;
    organizationId: string;
    source: SellQuoteSource;
    sourceId?: string | null;
    status?: string;
  }): Promise<SellQuoteRecord> {
    const client = this.supabaseService.getServiceRoleClient();
    const now = new Date().toISOString();
    const id = `PRES-${Date.now().toString(36).toUpperCase()}`;
    const draft = params.draft ?? {
      cart: [],
      clientLabel: 'Estandar',
      discountMode: 'amount',
      discountValue: 0,
      paymentMethod: 'efectivo',
      receiptLabel: 'Estandar',
    };

    const { data, error } = await client
      .from('sell_quotes')
      .insert({
        business_center_id: params.businessCenterId,
        created_at: now,
        created_by: params.createdBy,
        draft,
        id,
        organization_id: params.organizationId,
        source: params.source,
        source_id: params.sourceId ?? null,
        status: params.status ?? 'guardado',
        updated_at: now,
      })
      .select(QUOTE_SELECT)
      .single();

    if (error) {
      throw new Error(`No se pudo crear el presupuesto: ${error.message}`);
    }

    return toSellQuoteRecord(data as Record<string, unknown>);
  }

  async listSellQuotes(params: {
    businessCenterId: string;
    limit?: number;
    organizationId: string;
    source?: SellQuoteSource;
    sourceId?: string;
  }): Promise<SellQuoteRecord[]> {
    const client = this.supabaseService.getServiceRoleClient();
    let query = client
      .from('sell_quotes')
      .select(QUOTE_SELECT)
      .eq('organization_id', params.organizationId)
      .eq('business_center_id', params.businessCenterId)
      .order('created_at', { ascending: false })
      .limit(params.limit ?? 80);

    if (params.source) {
      query = query.eq('source', params.source);
    }
    if (params.sourceId) {
      query = query.eq('source_id', params.sourceId);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(`No se pudieron listar los presupuestos: ${error.message}`);
    }

    return ((data ?? []) as Record<string, unknown>[]).map(toSellQuoteRecord);
  }
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asNullableString(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function asNullableNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function asBoolean(value: unknown, fallback = false): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

function normalizeAccessScope(value: string | undefined): string {
  if (value === 'self' || value === 'center' || value === 'organization') {
    return value;
  }
  return 'self';
}

function normalizeModalities(values: string[] | undefined): string[] {
  const map: Record<string, string> = {
    'a domicilio': 'home',
    'en el espacio': 'on_site',
    'en el lugar': 'on_site',
    'en la estadía': 'stay',
    'en la estadia': 'stay',
    home: 'home',
    on_site: 'on_site',
    online: 'online',
    stay: 'stay',
  };
  const next = (values ?? [])
    .flatMap((value) => String(value || '').split('·'))
    .map((value) => map[value.trim().toLocaleLowerCase('es')] || '')
    .filter(Boolean);
  return [...new Set(next.length ? next : ['on_site'])];
}

function normalizeTime(value: string | undefined): string | null {
  const raw = String(value || '').trim();
  if (!/^\d{2}:\d{2}/.test(raw)) return null;
  return raw.slice(0, 5);
}

function toDayIndexes(days: string[] | undefined): number[] {
  const map: Record<string, number> = {
    domingo: 0,
    lunes: 1,
    martes: 2,
    miércoles: 3,
    miercoles: 3,
    jueves: 4,
    viernes: 5,
    sábado: 6,
    sabado: 6,
  };
  const indexes = (days ?? [])
    .map((day) => map[String(day || '').trim().toLocaleLowerCase('es')])
    .filter((day): day is number => Number.isInteger(day));
  return [...new Set(indexes.length ? indexes : [1, 2, 3, 4, 5])];
}

function normalizeOfferKind(value: string | undefined | null): ServiceOfferKind {
  const raw = String(value || '')
    .trim()
    .toLocaleLowerCase('es');
  if (raw === 'experiencia') return 'experiencia';
  if (raw === 'extra') return 'extra';
  if (raw === 'cotizacion' || raw === 'cotización' || raw === 'a cotizar') {
    return 'cotizacion';
  }
  return 'turno';
}

function normalizeChargeMode(value: string | undefined | null): string {
  const raw = String(value || '')
    .trim()
    .toLocaleLowerCase('es');
  if (raw === 'per_person' || raw === 'por persona') return 'per_person';
  if (raw === 'per_hour' || raw === 'por hora') return 'per_hour';
  if (raw === 'per_unit' || raw === 'por unidad') return 'per_unit';
  if (raw === 'quote' || raw === 'por presupuesto' || raw.includes('cotiz')) {
    return 'quote';
  }
  return 'fixed';
}

function normalizeResourceType(value: string | undefined | null): string {
  const raw = String(value || '')
    .trim()
    .toLocaleLowerCase('es');
  if (raw === 'vehicle' || raw === 'vehículo' || raw === 'vehiculo') return 'vehicle';
  if (raw === 'equipment' || raw === 'equipo') return 'equipment';
  return 'space';
}

function normalizeModality(value: string | undefined | null): string | null {
  if (!value?.trim()) return null;
  const map: Record<string, string> = {
    'a domicilio': 'home',
    'en el espacio': 'on_site',
    'en el lugar': 'on_site',
    'en la estadía': 'stay',
    'en la estadia': 'stay',
    home: 'home',
    on_site: 'on_site',
    online: 'online',
    stay: 'stay',
  };
  return map[value.trim().toLocaleLowerCase('es')] || null;
}

function normalizeBookingStatus(
  value: string | undefined | null,
): ServiceBookingStatus {
  const raw = String(value || '')
    .trim()
    .toLocaleLowerCase('es');
  if (raw === 'in_progress' || raw === 'en curso') return 'in_progress';
  if (raw === 'completed' || raw === 'realizado') return 'completed';
  if (raw === 'cancelled' || raw === 'cancelado' || raw === 'cancelada') {
    return 'cancelled';
  }
  if (raw === 'no_show' || raw === 'no asistió' || raw === 'no asistio') {
    return 'no_show';
  }
  return 'confirmed';
}

function normalizePayStatus(value: string | undefined | null): string {
  const raw = String(value || '')
    .trim()
    .toLocaleLowerCase('es');
  if (raw === 'paid' || raw === 'pagado') return 'paid';
  if (raw === 'deposit' || raw === 'seña pagada' || raw === 'sena pagada') {
    return 'deposit';
  }
  if (raw === 'partial' || raw === 'saldo pendiente') return 'partial';
  if (raw === 'refunded' || raw === 'reembolsado') return 'refunded';
  return 'unpaid';
}

function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T12:00:00`);
  date.setDate(date.getDate() + days);
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function normalizeCommissionStatus(
  value: string | undefined | null,
): ServiceCommissionRunStatus {
  const raw = String(value || '')
    .trim()
    .toLocaleLowerCase('es');
  if (raw === 'calculated' || raw === 'calculado') return 'calculated';
  if (raw === 'quoted' || raw === 'presupuestado') return 'quoted';
  if (raw === 'settled' || raw === 'liquidado') return 'settled';
  if (raw === 'cancelled' || raw === 'cancelado') return 'cancelled';
  return 'draft';
}

function toOfferRecord(row: Record<string, unknown>): ServiceOfferRecord {
  return {
    bufferMinutes: asNumber(row.buffer_minutes),
    businessCenterId: asString(row.business_center_id),
    capacity: asNullableNumber(row.capacity),
    category: asNullableString(row.category),
    chargeMode: asString(row.charge_mode, 'fixed'),
    clientNotes: asNullableString(row.client_notes),
    createdAt: asString(row.created_at),
    defaultProviderId: asNullableString(row.default_provider_id),
    defaultResourceId: asNullableString(row.default_resource_id),
    depositPercent: asNullableNumber(row.deposit_percent),
    description: asNullableString(row.description),
    durationMinutes: asNullableNumber(row.duration_minutes),
    id: asString(row.id),
    isActive: asBoolean(row.is_active, true),
    isBookable: asBoolean(row.is_bookable, true),
    kind: asString(row.kind, 'turno') as ServiceOfferKind,
    metadata: asObject(row.metadata),
    modalities: asStringArray(row.modalities),
    name: asString(row.name),
    organizationId: asString(row.organization_id),
    priceCents: asNumber(row.price_cents),
    travelSurchargeCents: asNumber(row.travel_surcharge_cents),
    unitLabel: asNullableString(row.unit_label),
    updatedAt: asString(row.updated_at),
  };
}

function toProviderRecord(
  row: Record<string, unknown>,
  hours: ServiceProviderHourRecord[] = [],
): ServiceProviderRecord {
  return {
    accessScope: asString(row.access_scope, 'center'),
    businessCenterId: asString(row.business_center_id),
    commissionPercent: asNullableNumber(row.commission_percent),
    createdAt: asString(row.created_at),
    displayName: asString(row.display_name),
    email: asNullableString(row.email),
    hours,
    id: asString(row.id),
    isActive: asBoolean(row.is_active, true),
    metadata: asObject(row.metadata),
    modalities: asStringArray(row.modalities),
    organizationId: asString(row.organization_id),
    organizationMemberId: asNullableString(row.organization_member_id),
    roleLabel: asNullableString(row.role_label),
    updatedAt: asString(row.updated_at),
  };
}

function toCommissionRunRecord(
  row: Record<string, unknown>,
): ServiceCommissionRunRecord {
  return {
    businessCenterId: asString(row.business_center_id),
    createdAt: asString(row.created_at),
    id: asString(row.id),
    metadata: asObject(row.metadata),
    notes: asNullableString(row.notes),
    organizationId: asString(row.organization_id),
    periodEnd: asString(row.period_end),
    periodStart: asString(row.period_start),
    providerId: asString(row.provider_id),
    sellQuoteId: asNullableString(row.sell_quote_id),
    status: asString(row.status, 'draft') as ServiceCommissionRunStatus,
    totalCents: asNumber(row.total_cents),
    updatedAt: asString(row.updated_at),
  };
}

function toResourceRecord(row: Record<string, unknown>): ServiceResourceRecord {
  return {
    businessCenterId: asString(row.business_center_id),
    capacity: asNullableNumber(row.capacity),
    createdAt: asString(row.created_at),
    hours: asObject(row.hours),
    hoursLabel: asNullableString(row.hours_label),
    id: asString(row.id),
    isActive: asBoolean(row.is_active, true),
    metadata: asObject(row.metadata),
    name: asString(row.name),
    organizationId: asString(row.organization_id),
    resourceType: asString(row.resource_type, 'space'),
    updatedAt: asString(row.updated_at),
  };
}

function toBookingRecord(row: Record<string, unknown>): ServiceBookingRecord {
  return {
    businessCenterId: asString(row.business_center_id),
    clientName: asNullableString(row.client_name),
    clientPhone: asNullableString(row.client_phone),
    contactId: asNullableString(row.contact_id),
    createdAt: asString(row.created_at),
    depositCents: asNumber(row.deposit_cents),
    durationMinutes: asNullableNumber(row.duration_minutes),
    endTime: asNullableString(row.end_time),
    history: Array.isArray(row.history) ? row.history : [],
    id: asString(row.id),
    kind: asString(row.kind, 'turno') as ServiceOfferKind,
    locationText: asNullableString(row.location_text),
    metadata: asObject(row.metadata),
    modality: asNullableString(row.modality),
    notes: asNullableString(row.notes),
    offerId: asString(row.offer_id),
    organizationId: asString(row.organization_id),
    paidCents: asNumber(row.paid_cents),
    partyCount: asNullableNumber(row.party_count),
    partyLabel: asNullableString(row.party_label),
    payStatus: asString(row.pay_status, 'unpaid'),
    priceCents: asNumber(row.price_cents),
    providerId: asNullableString(row.provider_id),
    resourceId: asNullableString(row.resource_id),
    scheduledDate: asString(row.scheduled_date),
    startTime: asNullableString(row.start_time),
    status: asString(row.status, 'confirmed') as ServiceBookingStatus,
    updatedAt: asString(row.updated_at),
    variantId: asNullableString(row.variant_id),
  };
}

function toSellQuoteRecord(row: Record<string, unknown>): SellQuoteRecord {
  return {
    businessCenterId: asString(row.business_center_id),
    createdAt: asString(row.created_at),
    createdBy: asNullableString(row.created_by),
    draft: asObject(row.draft),
    id: asString(row.id),
    organizationId: asString(row.organization_id),
    source: asString(row.source, 'pos') as SellQuoteSource,
    sourceId: asNullableString(row.source_id),
    status: asString(row.status),
    updatedAt: asString(row.updated_at),
  };
}
