import { Injectable } from '@nestjs/common';

import { SupabaseService } from '../../supabase/supabase.service';

export type LodgingStayStatus =
  | 'confirmed'
  | 'in_house'
  | 'checked_out'
  | 'cancelled'
  | 'no_show';

export type LodgingStaySource = 'manual' | 'booking' | 'airbnb' | 'other';

export type LodgingShareMode = 'none' | 'percent' | 'fixed';

export interface LodgingUnitRecord {
  amenities: Record<string, unknown>;
  baseRateCents: number;
  businessCenterId: string;
  capacity: number;
  complexId: string | null;
  createdAt: string;
  id: string;
  isActive: boolean;
  name: string;
  organizationId: string;
  unitType: string;
  updatedAt: string;
}

export interface LodgingComplexRecord {
  businessCenterId: string;
  contactName: string;
  createdAt: string;
  id: string;
  isOwned: boolean;
  name: string;
  organizationId: string;
  phone: string;
  shareMode: LodgingShareMode;
  shareValue: number;
  updatedAt: string;
}

export interface LodgingStayRecord {
  adults: number;
  businessCenterId: string;
  contactId: string | null;
  createdAt: string;
  endDate: string;
  externalRef: string | null;
  guestName: string;
  id: string;
  kids: number;
  metadata: Record<string, unknown>;
  notes: string | null;
  organizationId: string;
  rateCentsPerNight: number;
  source: LodgingStaySource;
  startDate: string;
  status: LodgingStayStatus;
  unitId: string;
  updatedAt: string;
}

const UNIT_SELECT =
  'id, organization_id, business_center_id, complex_id, name, unit_type, capacity, base_rate_cents, is_active, amenities, created_at, updated_at';

const COMPLEX_SELECT =
  'id, organization_id, business_center_id, name, contact_name, phone, share_mode, share_value, is_owned, created_at, updated_at';

const STAY_SELECT =
  'id, organization_id, business_center_id, unit_id, contact_id, guest_name, adults, kids, start_date, end_date, rate_cents_per_night, status, source, external_ref, notes, metadata, created_at, updated_at';

@Injectable()
export class LodgingService {
  constructor(private readonly supabaseService: SupabaseService) {}

  async listUnits(params: {
    businessCenterId: string;
    isActive?: boolean;
    limit?: number;
    organizationId: string;
  }): Promise<LodgingUnitRecord[]> {
    const client = this.supabaseService.getServiceRoleClient();
    let query = client
      .from('lodging_units')
      .select(UNIT_SELECT)
      .eq('organization_id', params.organizationId)
      .eq('business_center_id', params.businessCenterId)
      .order('name', { ascending: true })
      .limit(params.limit ?? 100);

    if (params.isActive != null) {
      query = query.eq('is_active', params.isActive);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(`No se pudieron listar las unidades: ${error.message}`);
    }

    return ((data ?? []) as Record<string, unknown>[]).map(toUnitRecord);
  }

  async listComplexes(params: {
    businessCenterId: string;
    limit?: number;
    organizationId: string;
  }): Promise<LodgingComplexRecord[]> {
    const client = this.supabaseService.getServiceRoleClient();
    const { data, error } = await client
      .from('lodging_complexes')
      .select(COMPLEX_SELECT)
      .eq('organization_id', params.organizationId)
      .eq('business_center_id', params.businessCenterId)
      .order('is_owned', { ascending: false })
      .order('name', { ascending: true })
      .limit(params.limit ?? 100);

    if (error) {
      throw new Error(`No se pudieron listar los complejos: ${error.message}`);
    }

    return ((data ?? []) as Record<string, unknown>[]).map(toComplexRecord);
  }

  async createComplex(params: {
    businessCenterId: string;
    contactName?: string;
    isOwned?: boolean;
    name: string;
    organizationId: string;
    phone?: string;
    shareMode?: LodgingShareMode;
    shareValue?: number;
  }): Promise<LodgingComplexRecord> {
    const client = this.supabaseService.getServiceRoleClient();
    const shareMode = params.shareMode ?? 'none';
    const shareValue = Math.max(0, Number(params.shareValue ?? 0));
    if (shareMode === 'percent' && shareValue > 100) {
      throw new Error('El porcentaje de reparto no puede superar 100.');
    }

    const { data, error } = await client
      .from('lodging_complexes')
      .insert({
        business_center_id: params.businessCenterId,
        contact_name: (params.contactName ?? '').trim(),
        is_owned: params.isOwned ?? false,
        name: params.name.trim(),
        organization_id: params.organizationId,
        phone: (params.phone ?? '').trim(),
        share_mode: shareMode,
        share_value: shareValue,
      })
      .select(COMPLEX_SELECT)
      .single();

    if (error) {
      throw new Error(`No se pudo crear el complejo: ${error.message}`);
    }

    return toComplexRecord(data as Record<string, unknown>);
  }

  async updateComplex(params: {
    businessCenterId: string;
    complexId: string;
    contactName?: string;
    name?: string;
    organizationId: string;
    phone?: string;
    shareMode?: LodgingShareMode;
    shareValue?: number;
  }): Promise<LodgingComplexRecord> {
    const updates: Record<string, unknown> = {};
    if (params.name != null) updates.name = params.name.trim();
    if (params.contactName != null) updates.contact_name = params.contactName.trim();
    if (params.phone != null) updates.phone = params.phone.trim();
    if (params.shareMode != null) updates.share_mode = params.shareMode;
    if (params.shareValue != null) {
      const shareValue = Math.max(0, Number(params.shareValue));
      if ((params.shareMode ?? 'percent') === 'percent' && shareValue > 100) {
        throw new Error('El porcentaje de reparto no puede superar 100.');
      }
      updates.share_value = shareValue;
    }

    if (Object.keys(updates).length === 0) {
      throw new Error('No se proporcionaron cambios para el complejo.');
    }

    const client = this.supabaseService.getServiceRoleClient();
    const { data, error } = await client
      .from('lodging_complexes')
      .update(updates)
      .eq('id', params.complexId)
      .eq('organization_id', params.organizationId)
      .eq('business_center_id', params.businessCenterId)
      .select(COMPLEX_SELECT)
      .single();

    if (error) {
      throw new Error(`No se pudo actualizar el complejo: ${error.message}`);
    }

    return toComplexRecord(data as Record<string, unknown>);
  }

  async createUnit(params: {
    amenities?: Record<string, unknown>;
    baseRateCents?: number;
    businessCenterId: string;
    capacity?: number;
    complexId?: string | null;
    isActive?: boolean;
    name: string;
    organizationId: string;
    unitType: string;
  }): Promise<LodgingUnitRecord> {
    const client = this.supabaseService.getServiceRoleClient();
    const { data, error } = await client
      .from('lodging_units')
      .insert({
        amenities: params.amenities ?? {},
        base_rate_cents: params.baseRateCents ?? 0,
        business_center_id: params.businessCenterId,
        capacity: params.capacity ?? 2,
        complex_id: params.complexId ?? null,
        is_active: params.isActive ?? true,
        name: params.name.trim(),
        organization_id: params.organizationId,
        unit_type: params.unitType.trim(),
      })
      .select(UNIT_SELECT)
      .single();

    if (error) {
      throw new Error(`No se pudo crear la unidad: ${error.message}`);
    }

    return toUnitRecord(data as Record<string, unknown>);
  }

  async updateUnit(params: {
    amenities?: Record<string, unknown>;
    baseRateCents?: number;
    businessCenterId: string;
    capacity?: number;
    complexId?: string | null;
    isActive?: boolean;
    name?: string;
    organizationId: string;
    unitId: string;
    unitType?: string;
  }): Promise<LodgingUnitRecord> {
    const updates: Record<string, unknown> = {};
    if (params.name != null) updates.name = params.name.trim();
    if (params.unitType != null) updates.unit_type = params.unitType.trim();
    if (params.capacity != null) updates.capacity = params.capacity;
    if (params.baseRateCents != null) updates.base_rate_cents = params.baseRateCents;
    if (params.isActive != null) updates.is_active = params.isActive;
    if (params.amenities != null) updates.amenities = params.amenities;
    if (params.complexId !== undefined) updates.complex_id = params.complexId;

    if (Object.keys(updates).length === 0) {
      throw new Error('No se proporcionaron cambios para la unidad.');
    }

    const client = this.supabaseService.getServiceRoleClient();
    const { data, error } = await client
      .from('lodging_units')
      .update(updates)
      .eq('id', params.unitId)
      .eq('organization_id', params.organizationId)
      .eq('business_center_id', params.businessCenterId)
      .select(UNIT_SELECT)
      .single();

    if (error) {
      throw new Error(`No se pudo actualizar la unidad: ${error.message}`);
    }

    return toUnitRecord(data as Record<string, unknown>);
  }

  async listStays(params: {
    businessCenterId: string;
    fromDate?: string;
    limit?: number;
    organizationId: string;
    statuses?: LodgingStayStatus[];
    toDate?: string;
    unitId?: string;
  }): Promise<LodgingStayRecord[]> {
    const client = this.supabaseService.getServiceRoleClient();
    let query = client
      .from('lodging_stays')
      .select(STAY_SELECT)
      .eq('organization_id', params.organizationId)
      .eq('business_center_id', params.businessCenterId)
      .order('start_date', { ascending: true })
      .limit(params.limit ?? 100);

    if (params.unitId) {
      query = query.eq('unit_id', params.unitId);
    }
    if (params.statuses?.length) {
      query = query.in('status', params.statuses);
    }
    if (params.fromDate) {
      query = query.gte('end_date', params.fromDate);
    }
    if (params.toDate) {
      query = query.lte('start_date', params.toDate);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(`No se pudieron listar las estadías: ${error.message}`);
    }

    return ((data ?? []) as Record<string, unknown>[]).map(toStayRecord);
  }

  async createStay(params: {
    adults?: number;
    businessCenterId: string;
    contactId?: string | null;
    endDate: string;
    externalRef?: string | null;
    guestName: string;
    kids?: number;
    metadata?: Record<string, unknown>;
    notes?: string | null;
    organizationId: string;
    rateCentsPerNight?: number;
    source?: LodgingStaySource;
    startDate: string;
    status?: LodgingStayStatus;
    unitId: string;
  }): Promise<LodgingStayRecord> {
    if (params.endDate <= params.startDate) {
      throw new Error('La fecha de salida debe ser posterior a la de ingreso.');
    }

    const client = this.supabaseService.getServiceRoleClient();
    const { data, error } = await client
      .from('lodging_stays')
      .insert({
        adults: params.adults ?? 1,
        business_center_id: params.businessCenterId,
        contact_id: params.contactId ?? null,
        end_date: params.endDate,
        external_ref: params.externalRef ?? null,
        guest_name: params.guestName.trim(),
        kids: params.kids ?? 0,
        metadata: params.metadata ?? {},
        notes: params.notes ?? null,
        organization_id: params.organizationId,
        rate_cents_per_night: params.rateCentsPerNight ?? 0,
        source: params.source ?? 'manual',
        start_date: params.startDate,
        status: params.status ?? 'confirmed',
        unit_id: params.unitId,
      })
      .select(STAY_SELECT)
      .single();

    if (error) {
      throw new Error(`No se pudo crear la estadía: ${error.message}`);
    }

    return toStayRecord(data as Record<string, unknown>);
  }

  async updateStay(params: {
    adults?: number;
    businessCenterId: string;
    contactId?: string | null;
    endDate?: string;
    externalRef?: string | null;
    guestName?: string;
    kids?: number;
    metadata?: Record<string, unknown>;
    notes?: string | null;
    organizationId: string;
    rateCentsPerNight?: number;
    source?: LodgingStaySource;
    startDate?: string;
    status?: LodgingStayStatus;
    stayId: string;
    unitId?: string;
  }): Promise<LodgingStayRecord> {
    const updates: Record<string, unknown> = {};
    if (params.unitId != null) updates.unit_id = params.unitId;
    if (params.contactId !== undefined) updates.contact_id = params.contactId;
    if (params.guestName != null) updates.guest_name = params.guestName.trim();
    if (params.adults != null) updates.adults = params.adults;
    if (params.kids != null) updates.kids = params.kids;
    if (params.startDate != null) updates.start_date = params.startDate;
    if (params.endDate != null) updates.end_date = params.endDate;
    if (params.rateCentsPerNight != null) {
      updates.rate_cents_per_night = params.rateCentsPerNight;
    }
    if (params.status != null) updates.status = params.status;
    if (params.source != null) updates.source = params.source;
    if (params.externalRef !== undefined) updates.external_ref = params.externalRef;
    if (params.notes !== undefined) updates.notes = params.notes;
    if (params.metadata != null) updates.metadata = params.metadata;

    if (Object.keys(updates).length === 0) {
      throw new Error('No se proporcionaron cambios para la estadía.');
    }

    const client = this.supabaseService.getServiceRoleClient();
    const { data, error } = await client
      .from('lodging_stays')
      .update(updates)
      .eq('id', params.stayId)
      .eq('organization_id', params.organizationId)
      .eq('business_center_id', params.businessCenterId)
      .select(STAY_SELECT)
      .single();

    if (error) {
      throw new Error(`No se pudo actualizar la estadía: ${error.message}`);
    }

    return toStayRecord(data as Record<string, unknown>);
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

function asBoolean(value: unknown, fallback = false): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function toUnitRecord(row: Record<string, unknown>): LodgingUnitRecord {
  return {
    amenities: asObject(row.amenities),
    baseRateCents: asNumber(row.base_rate_cents),
    businessCenterId: asString(row.business_center_id),
    capacity: asNumber(row.capacity, 2),
    complexId: asNullableString(row.complex_id),
    createdAt: asString(row.created_at),
    id: asString(row.id),
    isActive: asBoolean(row.is_active, true),
    name: asString(row.name),
    organizationId: asString(row.organization_id),
    unitType: asString(row.unit_type),
    updatedAt: asString(row.updated_at),
  };
}

function toComplexRecord(row: Record<string, unknown>): LodgingComplexRecord {
  return {
    businessCenterId: asString(row.business_center_id),
    contactName: asString(row.contact_name),
    createdAt: asString(row.created_at),
    id: asString(row.id),
    isOwned: asBoolean(row.is_owned, false),
    name: asString(row.name),
    organizationId: asString(row.organization_id),
    phone: asString(row.phone),
    shareMode: asString(row.share_mode, 'none') as LodgingShareMode,
    shareValue: asNumber(row.share_value),
    updatedAt: asString(row.updated_at),
  };
}

function toStayRecord(row: Record<string, unknown>): LodgingStayRecord {
  return {
    adults: asNumber(row.adults, 1),
    businessCenterId: asString(row.business_center_id),
    contactId: asNullableString(row.contact_id),
    createdAt: asString(row.created_at),
    endDate: asString(row.end_date),
    externalRef: asNullableString(row.external_ref),
    guestName: asString(row.guest_name),
    id: asString(row.id),
    kids: asNumber(row.kids),
    metadata: asObject(row.metadata),
    notes: asNullableString(row.notes),
    organizationId: asString(row.organization_id),
    rateCentsPerNight: asNumber(row.rate_cents_per_night),
    source: asString(row.source, 'manual') as LodgingStaySource,
    startDate: asString(row.start_date),
    status: asString(row.status, 'confirmed') as LodgingStayStatus,
    unitId: asString(row.unit_id),
    updatedAt: asString(row.updated_at),
  };
}
