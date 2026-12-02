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
    } else {
      const { data, error } = await client
        .from('service_providers')
        .insert(row)
        .select(PROVIDER_SELECT)
        .single();
      if (error) {
        throw new Error(`No se pudo agregar la persona: ${error.message}`);
      }
      providerId = asString((data as Record<string, unknown>).id);
    }

    const dayIndexes = toDayIndexes(params.days);
    const startTime = normalizeTime(params.from) || '09:00';
    const endTime = normalizeTime(params.to) || '17:00';
    await client
      .from('service_provider_hours')
      .delete()
      .eq('provider_id', providerId)
      .eq('organization_id', params.organizationId);

    if (dayIndexes.length > 0) {
      const hourRows = dayIndexes.map((dayOfWeek) => ({
        business_center_id: params.businessCenterId,
        day_of_week: dayOfWeek,
        end_time: endTime,
        organization_id: params.organizationId,
        provider_id: providerId,
        start_time: startTime,
      }));
      const { error: hoursError } = await client
        .from('service_provider_hours')
        .insert(hourRows);
      if (hoursError) {
        throw new Error(
          `No se pudieron guardar los horarios: ${hoursError.message}`,
        );
      }
    }

    const serviceName = params.serviceName?.trim() || '';
    if (serviceName && serviceName !== 'Sin servicio') {
      await this.linkProviderToOffer({
        businessCenterId: params.businessCenterId,
        organizationId: params.organizationId,
        providerId,
        serviceName,
      });
    }

    const providers = await this.listProviders({
      businessCenterId: params.businessCenterId,
      organizationId: params.organizationId,
      limit: 500,
    });
    const saved = providers.find((provider) => provider.id === providerId);
    if (!saved) {
      throw new Error('La persona se guardó, pero no pudimos recargarla.');
    }
    return saved;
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

    const rows = (data ?? []) as Record<string, unknown>[];
    const providerIds = rows
      .map((row) => asString(row.id))
      .filter((id) => id.length > 0);
    const hoursByProvider = new Map<string, ServiceProviderHourRecord[]>();

    if (providerIds.length > 0) {
      const { data: hourRows, error: hoursError } = await client
        .from('service_provider_hours')
        .select('provider_id, day_of_week, start_time, end_time')
        .in('provider_id', providerIds)
        .order('day_of_week', { ascending: true });
      if (hoursError) {
        throw new Error(
          `No se pudieron listar los horarios del equipo: ${hoursError.message}`,
        );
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

    return rows.map((row) =>
      toProviderRecord(row, hoursByProvider.get(asString(row.id)) ?? []),
    );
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
