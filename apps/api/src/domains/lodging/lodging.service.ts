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

export interface LodgingGuestRecord {
  document: string;
  email: string;
  id: string;
  lastStart: string;
  name: string;
  phone: string;
  prefs: string;
  reputation: string;
  stays: number;
}

// complex_id was added in lodging_complexes migration (not in prod yet). Keep it
 // out of the select/write path and store complex linkage in amenities.complexId.
const UNIT_SELECT =
  'id, organization_id, business_center_id, name, unit_type, capacity, base_rate_cents, is_active, amenities, created_at, updated_at';

const COMPLEX_SELECT =
  'id, organization_id, business_center_id, name, contact_name, phone, share_mode, share_value, is_owned, created_at, updated_at';

const STAY_SELECT =
  'id, organization_id, business_center_id, unit_id, contact_id, guest_name, adults, kids, start_date, end_date, rate_cents_per_night, status, source, external_ref, notes, metadata, created_at, updated_at';

@Injectable()
export class LodgingService {
  // Prod does not have lodging_complexes yet. Probing the missing table adds
  // multi-second PostgREST latency on every request, so default to flags-only
  // until Railway sets LODGING_COMPLEXES_TABLE=1 after the migration is applied.
  private complexesTableMissing = process.env.LODGING_COMPLEXES_TABLE !== '1';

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
    if (this.complexesTableMissing) {
      return this.listComplexesFromFlags(params);
    }

    const fromFlags = await this.listComplexesFromFlags(params);
    if (fromFlags.length) {
      return fromFlags;
    }

    const client = this.supabaseService.getServiceRoleClient();
    const { data, error } = await client
      .from('lodging_complexes')
      .select(COMPLEX_SELECT)
      .eq('organization_id', params.organizationId)
      .eq('business_center_id', params.businessCenterId)
      .order('is_owned', { ascending: false })
      .order('name', { ascending: true })
      .limit(params.limit ?? 100);

    if (!error) {
      return ((data ?? []) as Record<string, unknown>[]).map(toComplexRecord);
    }
    if (!isMissingComplexesRelation(error)) {
      throw new Error(`No se pudieron listar los complejos: ${error.message}`);
    }
    this.complexesTableMissing = true;
    return fromFlags;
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
    const shareMode = params.shareMode ?? 'none';
    const shareValue = Math.max(0, Number(params.shareValue ?? 0));
    if (shareMode === 'percent' && shareValue > 100) {
      throw new Error('El porcentaje de reparto no puede superar 100.');
    }

    if (!this.complexesTableMissing) {
      const client = this.supabaseService.getServiceRoleClient();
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

      if (!error) {
        return toComplexRecord(data as Record<string, unknown>);
      }
      if (!isMissingComplexesRelation(error)) {
        throw new Error(`No se pudo crear el complejo: ${error.message}`);
      }
      this.complexesTableMissing = true;
    }

    return this.upsertComplexInFlags({
      businessCenterId: params.businessCenterId,
      contactName: (params.contactName ?? '').trim(),
      isOwned: params.isOwned ?? false,
      name: params.name.trim(),
      organizationId: params.organizationId,
      phone: (params.phone ?? '').trim(),
      shareMode,
      shareValue,
    });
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

    if (!this.complexesTableMissing) {
      const client = this.supabaseService.getServiceRoleClient();
      const { data, error } = await client
        .from('lodging_complexes')
        .update(updates)
        .eq('id', params.complexId)
        .eq('organization_id', params.organizationId)
        .eq('business_center_id', params.businessCenterId)
        .select(COMPLEX_SELECT)
        .single();

      if (!error) {
        return toComplexRecord(data as Record<string, unknown>);
      }
      if (!isMissingComplexesRelation(error)) {
        throw new Error(`No se pudo actualizar el complejo: ${error.message}`);
      }
      this.complexesTableMissing = true;
    }

    return this.upsertComplexInFlags({
      businessCenterId: params.businessCenterId,
      complexId: params.complexId,
      contactName: params.contactName,
      isOwned: undefined,
      name: params.name,
      organizationId: params.organizationId,
      phone: params.phone,
      shareMode: params.shareMode,
      shareValue: params.shareValue,
    });
  }

  private async listComplexesFromFlags(params: {
    businessCenterId: string;
    limit?: number;
    organizationId: string;
  }): Promise<LodgingComplexRecord[]> {
    const flags = await this.readFeatureFlags(params.organizationId);
    const raw = complexesFromSettings(flags, params.businessCenterId);
    const list = dedupeOwnedComplexes(raw);
    if (list.length < raw.length) {
      await this.writeFeatureFlagsComplexes(
        params.organizationId,
        params.businessCenterId,
        list,
        flags,
      ).catch(() => {
        /* listing still returns the cleaned view */
      });
    }
    const limit = params.limit ?? 100;
    return list
      .slice()
      .sort((a, b) => Number(b.isOwned) - Number(a.isOwned) || a.name.localeCompare(b.name, 'es'))
      .slice(0, limit);
  }

  private async upsertComplexInFlags(params: {
    businessCenterId: string;
    complexId?: string;
    contactName?: string;
    isOwned?: boolean;
    name?: string;
    organizationId: string;
    phone?: string;
    shareMode?: LodgingShareMode;
    shareValue?: number;
  }): Promise<LodgingComplexRecord> {
    const flags = await this.readFeatureFlags(params.organizationId);
    const current = complexesFromSettings(flags, params.businessCenterId);
    const now = new Date().toISOString();
    const existingById = params.complexId
      ? current.find((item) => item.id === params.complexId)
      : undefined;
    if (params.complexId && !existingById) {
      throw new Error('No encontramos el complejo.');
    }
    // Creating "owned" without an id must update the existing owned row, never append.
    const existing =
      existingById ||
      (params.isOwned
        ? current.find((item) => item.isOwned) ||
          current.find(
            (item) =>
              (params.name || '').trim().toLocaleLowerCase('es') ===
                item.name.trim().toLocaleLowerCase('es') &&
              !item.contactName &&
              !item.phone,
          )
        : undefined);

    const shareMode = params.shareMode ?? existing?.shareMode ?? 'none';
    const shareValue = Math.max(
      0,
      Number(params.shareValue ?? existing?.shareValue ?? 0),
    );
    if (shareMode === 'percent' && shareValue > 100) {
      throw new Error('El porcentaje de reparto no puede superar 100.');
    }

    const record: LodgingComplexRecord = {
      businessCenterId: params.businessCenterId,
      contactName: (params.contactName ?? existing?.contactName ?? '').trim(),
      createdAt: existing?.createdAt ?? now,
      id: existing?.id ?? crypto.randomUUID(),
      isOwned: params.isOwned ?? existing?.isOwned ?? false,
      name: (params.name ?? existing?.name ?? '').trim(),
      organizationId: params.organizationId,
      phone: (params.phone ?? existing?.phone ?? '').trim(),
      shareMode,
      shareValue,
      updatedAt: now,
    };
    if (!record.name) {
      throw new Error('Ingresá el nombre del complejo.');
    }

    let next = existing
      ? current.map((item) => (item.id === existing.id ? record : item))
      : [...current, record];
    if (record.isOwned) {
      const ownedName = record.name.trim().toLocaleLowerCase('es');
      next = [
        record,
        ...next.filter(
          (item) =>
            item.id !== record.id &&
            !item.isOwned &&
            item.name.trim().toLocaleLowerCase('es') !== ownedName,
        ),
      ];
    }

    await this.writeFeatureFlagsComplexes(
      params.organizationId,
      params.businessCenterId,
      dedupeOwnedComplexes(next),
      flags,
    );
    return record;
  }

  private async readFeatureFlags(
    organizationId: string,
  ): Promise<Record<string, unknown>> {
    const client = this.supabaseService.getServiceRoleClient();
    const { data, error } = await client
      .from('organizations')
      .select('feature_flags')
      .eq('id', organizationId)
      .maybeSingle();
    if (error) {
      throw new Error(`No se pudo leer la configuración: ${error.message}`);
    }
    const raw = (data as { feature_flags?: unknown } | null)?.feature_flags;
    return raw && typeof raw === 'object' && !Array.isArray(raw)
      ? { ...(raw as Record<string, unknown>) }
      : {};
  }

  private async writeFeatureFlagsComplexes(
    organizationId: string,
    businessCenterId: string,
    complexes: LodgingComplexRecord[],
    currentFlags: Record<string, unknown>,
  ): Promise<void> {
    const lodgingComplexes =
      currentFlags.lodging_complexes &&
      typeof currentFlags.lodging_complexes === 'object' &&
      !Array.isArray(currentFlags.lodging_complexes)
        ? { ...(currentFlags.lodging_complexes as Record<string, unknown>) }
        : {};
    lodgingComplexes[businessCenterId] = complexes.map(complexToSettingsRow);
    const client = this.supabaseService.getServiceRoleClient();
    const { error } = await client
      .from('organizations')
      .update({
        feature_flags: {
          ...currentFlags,
          lodging_complexes: lodgingComplexes,
        },
      })
      .eq('id', organizationId);
    if (error) {
      throw new Error(`No se pudo guardar el complejo: ${error.message}`);
    }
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
    const amenities = {
      ...(params.amenities ?? {}),
    };
    if (params.complexId != null && params.complexId !== '') {
      amenities.complexId = params.complexId;
    }
    const client = this.supabaseService.getServiceRoleClient();
    const { data, error } = await client
      .from('lodging_units')
      .insert({
        amenities,
        base_rate_cents: params.baseRateCents ?? 0,
        business_center_id: params.businessCenterId,
        capacity: params.capacity ?? 2,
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
    if (params.amenities != null || params.complexId !== undefined) {
      let amenities = { ...(params.amenities ?? {}) };
      if (params.amenities == null) {
        const reader = this.supabaseService.getServiceRoleClient();
        const { data: current, error: readError } = await reader
          .from('lodging_units')
          .select('amenities')
          .eq('id', params.unitId)
          .eq('organization_id', params.organizationId)
          .eq('business_center_id', params.businessCenterId)
          .maybeSingle();
        if (readError) {
          throw new Error(`No se pudo actualizar la unidad: ${readError.message}`);
        }
        amenities = {
          ...asObject((current as { amenities?: unknown } | null)?.amenities),
        };
      }
      if (params.complexId !== undefined) {
        if (params.complexId != null && params.complexId !== '') {
          amenities.complexId = params.complexId;
        } else {
          delete amenities.complexId;
        }
      }
      updates.amenities = amenities;
    }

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

  async listGuests(params: {
    businessCenterId: string;
    limit?: number;
    organizationId: string;
  }): Promise<LodgingGuestRecord[]> {
    const client = this.supabaseService.getServiceRoleClient();
    const [{ data: stays, error: staysError }, { data: contacts, error: contactsError }] =
      await Promise.all([
        client
          .from('lodging_stays')
          .select(
            'id, contact_id, guest_name, start_date, metadata, status',
          )
          .eq('organization_id', params.organizationId)
          .eq('business_center_id', params.businessCenterId)
          .order('start_date', { ascending: false })
          .limit(params.limit ?? 500),
        client
          .from('contacts')
          .select('id, display_name, phone_number, guest_profile, last_seen_at')
          .eq('organization_id', params.organizationId)
          .eq('business_center_id', params.businessCenterId)
          .order('last_seen_at', { ascending: false })
          .limit(params.limit ?? 200),
      ]);

    if (staysError) {
      throw new Error(`No se pudieron listar los huéspedes: ${staysError.message}`);
    }
    if (contactsError) {
      throw new Error(`No se pudieron listar los huéspedes: ${contactsError.message}`);
    }

    const byKey = new Map<string, LodgingGuestRecord>();
    const contactById = new Map<string, Record<string, unknown>>();
    for (const row of (contacts ?? []) as Record<string, unknown>[]) {
      contactById.set(asString(row.id), row);
      const profile = asObject(row.guest_profile);
      const source = asString(profile.source);
      const prefs = guestPrefsFromProfile(profile);
      const isLodging =
        source === 'lodging' ||
        Boolean(prefs) ||
        Boolean(asString(profile.document)) ||
        Boolean(asString(profile.email));
      if (!isLodging && !prefs) continue;
      const name = asString(row.display_name).trim();
      const key = name.toLocaleLowerCase('es');
      if (!key) continue;
      byKey.set(key, {
        document: asString(profile.document),
        email: asString(profile.email),
        id: asString(row.id),
        lastStart: asString(profile.lastStart).slice(0, 10),
        name,
        phone: asString(row.phone_number),
        prefs,
        reputation: asString(profile.crmBand),
        stays: asNumber(profile.stays),
      });
    }

    for (const row of (stays ?? []) as Record<string, unknown>[]) {
      const name = asString(row.guest_name).trim();
      const key = name.toLocaleLowerCase('es');
      if (!key) continue;
      const metadata = asObject(row.metadata);
      const contact = row.contact_id
        ? contactById.get(asString(row.contact_id))
        : undefined;
      const profile = asObject(contact?.guest_profile);
      const current = byKey.get(key) || {
        document: '',
        email: '',
        id: asString(row.contact_id),
        lastStart: '',
        name,
        phone: '',
        prefs: '',
        reputation: asString(profile.crmBand),
        stays: 0,
      };
      current.stays += 1;
      if (!current.id && row.contact_id) current.id = asString(row.contact_id);
      if (!current.phone) {
        current.phone =
          asString(metadata.phone) || asString(contact?.phone_number) || current.phone;
      }
      if (!current.email) {
        current.email =
          asString(metadata.email) || asString(profile.email) || current.email;
      }
      if (!current.document) {
        current.document =
          asString(metadata.document) ||
          asString(profile.document) ||
          current.document;
      }
      if (!current.prefs) current.prefs = guestPrefsFromProfile(profile);
      if (!current.reputation) current.reputation = asString(profile.crmBand);
      const start = asString(row.start_date).slice(0, 10);
      if (start && (!current.lastStart || start > current.lastStart)) {
        current.lastStart = start;
      }
      byKey.set(key, current);
    }

    return [...byKey.values()]
      .filter((guest) => guest.name)
      .sort((a, b) => a.name.localeCompare(b.name, 'es'))
      .slice(0, params.limit ?? 200);
  }

  async updateStayFolio(params: {
    businessCenterId: string;
    charges?: Array<{ amount?: number; at?: string; id?: string; label?: string }>;
    organizationId: string;
    payments?: Array<{ amount?: number; at?: string; id?: string; label?: string }>;
    stayId: string;
  }): Promise<LodgingStayRecord> {
    const client = this.supabaseService.getServiceRoleClient();
    const { data: existing, error: loadError } = await client
      .from('lodging_stays')
      .select(STAY_SELECT)
      .eq('id', params.stayId)
      .eq('organization_id', params.organizationId)
      .eq('business_center_id', params.businessCenterId)
      .maybeSingle();
    if (loadError) {
      throw new Error(`No se pudo leer la cuenta: ${loadError.message}`);
    }
    if (!existing) {
      throw new Error('No encontramos la estadía.');
    }
    const row = existing as Record<string, unknown>;
    const metadata = asObject(row.metadata);
    const folio = {
      charges: Array.isArray(params.charges)
        ? params.charges.map((entry) => ({
            amount: Math.max(0, Math.round(Number(entry.amount) || 0)),
            at: String(entry.at || '').slice(0, 10),
            id: String(entry.id || ''),
            label: String(entry.label || '').trim(),
          }))
        : Array.isArray(asObject(metadata.folio).charges)
          ? asObject(metadata.folio).charges
          : [],
      payments: Array.isArray(params.payments)
        ? params.payments.map((entry) => ({
            amount: Math.max(0, Math.round(Number(entry.amount) || 0)),
            at: String(entry.at || '').slice(0, 10),
            id: String(entry.id || ''),
            label: String(entry.label || 'Cobro').trim() || 'Cobro',
          }))
        : Array.isArray(asObject(metadata.folio).payments)
          ? asObject(metadata.folio).payments
          : [],
    };
    const { data, error } = await client
      .from('lodging_stays')
      .update({
        metadata: {
          ...metadata,
          folio,
        },
      })
      .eq('id', params.stayId)
      .eq('organization_id', params.organizationId)
      .eq('business_center_id', params.businessCenterId)
      .select(STAY_SELECT)
      .single();
    if (error) {
      throw new Error(`No se pudo guardar la cuenta: ${error.message}`);
    }
    return toStayRecord(data as Record<string, unknown>);
  }

  async setContactReputation(params: {
    businessCenterId: string;
    contactId?: string | null;
    name: string;
    organizationId: string;
    phone?: string;
    reputation: string;
  }): Promise<LodgingGuestRecord> {
    const client = this.supabaseService.getServiceRoleClient();
    const name = params.name.trim();
    const band = params.reputation.trim();
    if (!name) throw new Error('Ingresá el nombre del cliente.');
    if (!band) throw new Error('Ingresá la reputación.');

    let existing: { guest_profile: Record<string, unknown> | null; id: string; phone_number: string | null } | null =
      null;
    if (params.contactId) {
      const { data } = await client
        .from('contacts')
        .select('id, guest_profile, phone_number')
        .eq('id', params.contactId)
        .eq('organization_id', params.organizationId)
        .eq('business_center_id', params.businessCenterId)
        .maybeSingle<{
          guest_profile: Record<string, unknown> | null;
          id: string;
          phone_number: string | null;
        }>();
      existing = data;
    }
    if (!existing) {
      const { data } = await client
        .from('contacts')
        .select('id, guest_profile, phone_number, display_name')
        .eq('organization_id', params.organizationId)
        .eq('business_center_id', params.businessCenterId)
        .ilike('display_name', name)
        .limit(5);
      const rows = (data ?? []) as Array<{
        display_name?: string;
        guest_profile: Record<string, unknown> | null;
        id: string;
        phone_number: string | null;
      }>;
      existing =
        rows.find((row) => String(row.display_name || '').trim().toLocaleLowerCase('es') === name.toLocaleLowerCase('es')) ??
        rows[0] ??
        null;
    }

    if (!existing?.id) {
      return this.upsertGuest({
        businessCenterId: params.businessCenterId,
        name,
        organizationId: params.organizationId,
        phone: params.phone,
        reputation: band,
      });
    }

    const profile = asObject(existing.guest_profile);
    const { data, error } = await client
      .from('contacts')
      .update({
        guest_profile: { ...profile, crmBand: band },
        last_seen_at: new Date().toISOString(),
        ...(params.phone ? { phone_number: params.phone } : {}),
      })
      .eq('id', existing.id)
      .select('id, display_name, phone_number, guest_profile')
      .single();
    if (error || !data) {
      throw new Error(`No se pudo guardar la reputación: ${error?.message || 'sin respuesta'}`);
    }
    return toGuestRecord(data as Record<string, unknown>);
  }

  async upsertGuest(params: {
    businessCenterId: string;
    contactId?: string | null;
    document?: string;
    email?: string;
    name: string;
    organizationId: string;
    phone?: string;
    prefs?: string;
    reputation?: string;
  }): Promise<LodgingGuestRecord> {
    const client = this.supabaseService.getServiceRoleClient();
    const name = params.name.trim();
    if (!name) throw new Error('Ingresá el nombre del huésped.');
    const phone = String(params.phone || '').trim();
    const digits = phone.replace(/\D/g, '');
    const external = digits || `lodging:${name.toLocaleLowerCase('es')}`;
    const now = new Date().toISOString();

    let existing: { guest_profile: Record<string, unknown> | null; id: string } | null =
      null;
    if (params.contactId) {
      const { data } = await client
        .from('contacts')
        .select('id, guest_profile')
        .eq('id', params.contactId)
        .eq('organization_id', params.organizationId)
        .eq('business_center_id', params.businessCenterId)
        .maybeSingle<{ guest_profile: Record<string, unknown> | null; id: string }>();
      existing = data;
    }
    if (!existing) {
      const { data } = await client
        .from('contacts')
        .select('id, guest_profile')
        .eq('organization_id', params.organizationId)
        .eq('business_center_id', params.businessCenterId)
        .eq('channel', 'manual')
        .eq('external_contact_id', external)
        .maybeSingle<{ guest_profile: Record<string, unknown> | null; id: string }>();
      existing = data;
    }

    const profile = asObject(existing?.guest_profile);
    const guestProfile = {
      ...profile,
      document: String(params.document ?? profile.document ?? '').trim(),
      email: String(params.email ?? profile.email ?? '').trim(),
      preferencias: String(params.prefs ?? profile.preferencias ?? profile.prefs ?? '').trim(),
      prefs: String(params.prefs ?? profile.prefs ?? profile.preferencias ?? '').trim(),
      ...(params.reputation ? { crmBand: params.reputation } : {}),
      source: profile.source || 'lodging',
    };

    if (existing?.id) {
      const { data, error } = await client
        .from('contacts')
        .update({
          display_name: name,
          guest_profile: guestProfile,
          last_seen_at: now,
          phone_number: phone || null,
        })
        .eq('id', existing.id)
        .select('id, display_name, phone_number, guest_profile')
        .single();
      if (error || !data) {
        throw new Error(
          `No se pudo guardar el huésped: ${error?.message || 'sin respuesta'}`,
        );
      }
      return toGuestRecord(data as Record<string, unknown>);
    }

    const { data, error } = await client
      .from('contacts')
      .insert({
        business_center_id: params.businessCenterId,
        channel: 'manual',
        display_name: name,
        external_contact_id: external,
        first_seen_at: now,
        guest_profile: guestProfile,
        last_seen_at: now,
        lead_status: 'active',
        organization_id: params.organizationId,
        phone_number: phone || null,
      })
      .select('id, display_name, phone_number, guest_profile')
      .single();
    if (error || !data) {
      throw new Error(
        `No se pudo crear el huésped: ${error?.message || 'sin respuesta'}`,
      );
    }
    return toGuestRecord(data as Record<string, unknown>);
  }
}

function guestPrefsFromProfile(profile: Record<string, unknown>): string {
  return (
    asString(profile.preferencias) ||
    asString(profile.prefs) ||
    asString(profile.preferences) ||
    ''
  ).trim();
}

function toGuestRecord(row: Record<string, unknown>): LodgingGuestRecord {
  const profile = asObject(row.guest_profile);
  return {
    document: asString(profile.document),
    email: asString(profile.email),
    id: asString(row.id),
    lastStart: asString(profile.lastStart).slice(0, 10),
    name: asString(row.display_name),
    phone: asString(row.phone_number),
    prefs: guestPrefsFromProfile(profile),
    reputation: asString(profile.crmBand),
    stays: asNumber(profile.stays),
  };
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
  const amenities = asObject(row.amenities);
  return {
    amenities,
    baseRateCents: asNumber(row.base_rate_cents),
    businessCenterId: asString(row.business_center_id),
    capacity: asNumber(row.capacity, 2),
    complexId:
      asNullableString(row.complex_id) ??
      asNullableString(amenities.complexId),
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

function isMissingComplexesRelation(error: {
  code?: string;
  message?: string;
} | null): boolean {
  if (!error) return false;
  const message = String(error.message || '').toLowerCase();
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    (message.includes('lodging_complexes') &&
      (message.includes('does not exist') ||
        message.includes('could not find') ||
        message.includes('schema cache')))
  );
}

function complexesFromSettings(
  settings: Record<string, unknown>,
  businessCenterId: string,
): LodgingComplexRecord[] {
  const root = settings.lodging_complexes;
  if (!root || typeof root !== 'object' || Array.isArray(root)) return [];
  const list = (root as Record<string, unknown>)[businessCenterId];
  if (!Array.isArray(list)) return [];
  return list
    .map((item) => settingsRowToComplex(item, businessCenterId))
    .filter((item): item is LodgingComplexRecord => Boolean(item));
}

function dedupeOwnedComplexes(
  list: LodgingComplexRecord[],
): LodgingComplexRecord[] {
  const owned = list
    .filter((item) => item.isOwned)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const keepOwned = owned[0];
  if (!keepOwned) return list;
  const ownedName = keepOwned.name.trim().toLocaleLowerCase('es');
  return list.filter((item) => {
    if (item.id === keepOwned.id) return true;
    if (item.isOwned) return false;
    // Drop auto-created Posada shells that were demoted on earlier visits.
    if (
      item.name.trim().toLocaleLowerCase('es') === ownedName &&
      !item.contactName &&
      !item.phone
    ) {
      return false;
    }
    return true;
  });
}

function settingsRowToComplex(
  raw: unknown,
  businessCenterId: string,
): LodgingComplexRecord | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const row = raw as Record<string, unknown>;
  const id = asString(row.id);
  const name = asString(row.name);
  if (!id || !name) return null;
  const shareModeRaw = asString(row.shareMode, 'none');
  const shareMode: LodgingShareMode =
    shareModeRaw === 'percent' || shareModeRaw === 'fixed' ? shareModeRaw : 'none';
  return {
    businessCenterId: asString(row.businessCenterId, businessCenterId),
    contactName: asString(row.contactName),
    createdAt: asString(row.createdAt, new Date(0).toISOString()),
    id,
    isOwned: asBoolean(row.isOwned, false),
    name,
    organizationId: asString(row.organizationId),
    phone: asString(row.phone),
    shareMode,
    shareValue: asNumber(row.shareValue),
    updatedAt: asString(row.updatedAt, new Date(0).toISOString()),
  };
}

function complexToSettingsRow(complex: LodgingComplexRecord): Record<string, unknown> {
  return {
    businessCenterId: complex.businessCenterId,
    contactName: complex.contactName,
    createdAt: complex.createdAt,
    id: complex.id,
    isOwned: complex.isOwned,
    name: complex.name,
    organizationId: complex.organizationId,
    phone: complex.phone,
    shareMode: complex.shareMode,
    shareValue: complex.shareValue,
    updatedAt: complex.updatedAt,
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
