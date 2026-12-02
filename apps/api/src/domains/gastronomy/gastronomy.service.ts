import { Injectable } from '@nestjs/common';

import { SupabaseService } from '../../supabase/supabase.service';

export interface GastroTableRecord {
  businessCenterId: string;
  callPending: boolean;
  capacity: number;
  code: string;
  createdAt: string;
  id: string;
  isActive: boolean;
  layout: Record<string, unknown>;
  metadata: Record<string, unknown>;
  organizationId: string;
  sectorId: string | null;
  serviceSince: string | null;
  serviceStatus: string;
  shape: string;
  updatedAt: string;
  zoneLabel: string | null;
}

export interface GastroReservationRecord {
  businessCenterId: string;
  contactId: string | null;
  createdAt: string;
  depositCents: number;
  depositPaid: boolean;
  durationMinutes: number;
  guestName: string;
  guestPhone: string | null;
  id: string;
  metadata: Record<string, unknown>;
  notes: string | null;
  organizationId: string;
  partySize: number;
  receivedAt: string | null;
  reservedDate: string;
  reservedTime: string;
  source: string;
  status: string;
  tableId: string | null;
  updatedAt: string;
}

export interface GastroWaitlistRecord {
  arrivedAt: string;
  businessCenterId: string;
  contactId: string | null;
  createdAt: string;
  estimateMinutes: number | null;
  guestName: string;
  guestPhone: string | null;
  id: string;
  metadata: Record<string, unknown>;
  notes: string | null;
  organizationId: string;
  partySize: number;
  preferenceZone: string | null;
  status: string;
  tableId: string | null;
  updatedAt: string;
}

export interface GastroDishRecord {
  businessCenterId: string;
  category: string | null;
  createdAt: string;
  description: string | null;
  icon: string | null;
  id: string;
  isActive: boolean;
  metadata: Record<string, unknown>;
  name: string;
  organizationId: string;
  priceCents: number;
  sortOrder: number;
  updatedAt: string;
}

export interface GastroOrderRecord {
  businessCenterId: string;
  cancelReason: string | null;
  channel: string;
  contactId: string | null;
  courierName: string | null;
  createdAt: string;
  deliveryAddress: string | null;
  deliveryFeeCents: number;
  guestName: string | null;
  guestPhone: string | null;
  id: string;
  metadata: Record<string, unknown>;
  mode: string;
  notes: string | null;
  orderedAt: string;
  organizationId: string;
  payMethod: string | null;
  payStatus: string;
  prepMinutes: number | null;
  status: string;
  subtotalCents: number;
  tableId: string | null;
  totalCents: number;
  updatedAt: string;
}

export interface GastroTabRecord {
  businessCenterId: string;
  closedAt: string | null;
  contactId: string | null;
  createdAt: string;
  guestName: string | null;
  guests: number;
  id: string;
  metadata: Record<string, unknown>;
  notes: string | null;
  openedAt: string;
  organizationId: string;
  splitMetadata: Record<string, unknown>;
  status: string;
  tableId: string | null;
  tipPercent: number;
  updatedAt: string;
  waiterName: string | null;
}

const TABLE_SELECT =
  'id, organization_id, business_center_id, sector_id, code, zone_label, capacity, shape, layout, service_status, service_since, call_pending, is_active, metadata, created_at, updated_at';

const RESERVATION_SELECT =
  'id, organization_id, business_center_id, contact_id, guest_name, guest_phone, party_size, reserved_date, reserved_time, duration_minutes, table_id, status, source, deposit_cents, deposit_paid, notes, received_at, metadata, created_at, updated_at';

const WAITLIST_SELECT =
  'id, organization_id, business_center_id, contact_id, guest_name, guest_phone, party_size, preference_zone, estimate_minutes, status, table_id, notes, arrived_at, metadata, created_at, updated_at';

const DISH_SELECT =
  'id, organization_id, business_center_id, category, name, description, price_cents, is_active, sort_order, icon, metadata, created_at, updated_at';

const ORDER_SELECT =
  'id, organization_id, business_center_id, contact_id, channel, mode, table_id, status, pay_method, pay_status, subtotal_cents, delivery_fee_cents, total_cents, guest_name, guest_phone, delivery_address, courier_name, cancel_reason, notes, prep_minutes, ordered_at, metadata, created_at, updated_at';

const TAB_SELECT =
  'id, organization_id, business_center_id, table_id, contact_id, guest_name, waiter_name, guests, opened_at, closed_at, status, tip_percent, split_metadata, notes, metadata, created_at, updated_at';

@Injectable()
export class GastronomyService {
  constructor(private readonly supabaseService: SupabaseService) {}

  async listTables(params: {
    businessCenterId: string;
    isActive?: boolean;
    limit?: number;
    organizationId: string;
  }): Promise<GastroTableRecord[]> {
    const client = this.supabaseService.getServiceRoleClient();
    let query = client
      .from('gastro_tables')
      .select(TABLE_SELECT)
      .eq('organization_id', params.organizationId)
      .eq('business_center_id', params.businessCenterId)
      .order('code', { ascending: true })
      .limit(params.limit ?? 200);

    if (params.isActive != null) {
      query = query.eq('is_active', params.isActive);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(`No se pudieron listar las mesas: ${error.message}`);
    }

    return ((data ?? []) as Record<string, unknown>[]).map(toTableRecord);
  }

  async listReservations(params: {
    businessCenterId: string;
    fromDate?: string;
    limit?: number;
    organizationId: string;
    statuses?: string[];
    toDate?: string;
  }): Promise<GastroReservationRecord[]> {
    const client = this.supabaseService.getServiceRoleClient();
    let query = client
      .from('gastro_reservations')
      .select(RESERVATION_SELECT)
      .eq('organization_id', params.organizationId)
      .eq('business_center_id', params.businessCenterId)
      .order('reserved_date', { ascending: true })
      .order('reserved_time', { ascending: true })
      .limit(params.limit ?? 100);

    if (params.statuses?.length) {
      query = query.in('status', params.statuses);
    }
    if (params.fromDate) {
      query = query.gte('reserved_date', params.fromDate);
    }
    if (params.toDate) {
      query = query.lte('reserved_date', params.toDate);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(`No se pudieron listar las reservas: ${error.message}`);
    }

    return ((data ?? []) as Record<string, unknown>[]).map(toReservationRecord);
  }

  async listWaitlist(params: {
    businessCenterId: string;
    limit?: number;
    organizationId: string;
    statuses?: string[];
  }): Promise<GastroWaitlistRecord[]> {
    const client = this.supabaseService.getServiceRoleClient();
    let query = client
      .from('gastro_waitlist_entries')
      .select(WAITLIST_SELECT)
      .eq('organization_id', params.organizationId)
      .eq('business_center_id', params.businessCenterId)
      .order('arrived_at', { ascending: true })
      .limit(params.limit ?? 100);

    if (params.statuses?.length) {
      query = query.in('status', params.statuses);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(`No se pudo listar la lista de espera: ${error.message}`);
    }

    return ((data ?? []) as Record<string, unknown>[]).map(toWaitlistRecord);
  }

  async listDishes(params: {
    businessCenterId: string;
    isActive?: boolean;
    limit?: number;
    organizationId: string;
  }): Promise<GastroDishRecord[]> {
    const client = this.supabaseService.getServiceRoleClient();
    let query = client
      .from('gastro_dishes')
      .select(DISH_SELECT)
      .eq('organization_id', params.organizationId)
      .eq('business_center_id', params.businessCenterId)
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true })
      .limit(params.limit ?? 200);

    if (params.isActive != null) {
      query = query.eq('is_active', params.isActive);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(`No se pudieron listar los platos: ${error.message}`);
    }

    return ((data ?? []) as Record<string, unknown>[]).map(toDishRecord);
  }

  async listOrders(params: {
    businessCenterId: string;
    limit?: number;
    organizationId: string;
    statuses?: string[];
  }): Promise<GastroOrderRecord[]> {
    const client = this.supabaseService.getServiceRoleClient();
    let query = client
      .from('gastro_orders')
      .select(ORDER_SELECT)
      .eq('organization_id', params.organizationId)
      .eq('business_center_id', params.businessCenterId)
      .order('ordered_at', { ascending: false })
      .limit(params.limit ?? 100);

    if (params.statuses?.length) {
      query = query.in('status', params.statuses);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(`No se pudieron listar los pedidos: ${error.message}`);
    }

    return ((data ?? []) as Record<string, unknown>[]).map(toOrderRecord);
  }

  async listTabs(params: {
    businessCenterId: string;
    limit?: number;
    organizationId: string;
    statuses?: string[];
  }): Promise<GastroTabRecord[]> {
    const client = this.supabaseService.getServiceRoleClient();
    let query = client
      .from('gastro_tabs')
      .select(TAB_SELECT)
      .eq('organization_id', params.organizationId)
      .eq('business_center_id', params.businessCenterId)
      .order('opened_at', { ascending: false })
      .limit(params.limit ?? 100);

    if (params.statuses?.length) {
      query = query.in('status', params.statuses);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(`No se pudieron listar las cuentas: ${error.message}`);
    }

    return ((data ?? []) as Record<string, unknown>[]).map(toTabRecord);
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

function toTableRecord(row: Record<string, unknown>): GastroTableRecord {
  return {
    businessCenterId: asString(row.business_center_id),
    callPending: asBoolean(row.call_pending),
    capacity: asNumber(row.capacity, 2),
    code: asString(row.code),
    createdAt: asString(row.created_at),
    id: asString(row.id),
    isActive: asBoolean(row.is_active, true),
    layout: asObject(row.layout),
    metadata: asObject(row.metadata),
    organizationId: asString(row.organization_id),
    sectorId: asNullableString(row.sector_id),
    serviceSince: asNullableString(row.service_since),
    serviceStatus: asString(row.service_status, 'empty'),
    shape: asString(row.shape, 'rect'),
    updatedAt: asString(row.updated_at),
    zoneLabel: asNullableString(row.zone_label),
  };
}

function toReservationRecord(row: Record<string, unknown>): GastroReservationRecord {
  return {
    businessCenterId: asString(row.business_center_id),
    contactId: asNullableString(row.contact_id),
    createdAt: asString(row.created_at),
    depositCents: asNumber(row.deposit_cents),
    depositPaid: asBoolean(row.deposit_paid),
    durationMinutes: asNumber(row.duration_minutes, 90),
    guestName: asString(row.guest_name),
    guestPhone: asNullableString(row.guest_phone),
    id: asString(row.id),
    metadata: asObject(row.metadata),
    notes: asNullableString(row.notes),
    organizationId: asString(row.organization_id),
    partySize: asNumber(row.party_size, 2),
    receivedAt: asNullableString(row.received_at),
    reservedDate: asString(row.reserved_date),
    reservedTime: asString(row.reserved_time),
    source: asString(row.source, 'phone'),
    status: asString(row.status, 'pending'),
    tableId: asNullableString(row.table_id),
    updatedAt: asString(row.updated_at),
  };
}

function toWaitlistRecord(row: Record<string, unknown>): GastroWaitlistRecord {
  return {
    arrivedAt: asString(row.arrived_at),
    businessCenterId: asString(row.business_center_id),
    contactId: asNullableString(row.contact_id),
    createdAt: asString(row.created_at),
    estimateMinutes: asNullableNumber(row.estimate_minutes),
    guestName: asString(row.guest_name),
    guestPhone: asNullableString(row.guest_phone),
    id: asString(row.id),
    metadata: asObject(row.metadata),
    notes: asNullableString(row.notes),
    organizationId: asString(row.organization_id),
    partySize: asNumber(row.party_size, 2),
    preferenceZone: asNullableString(row.preference_zone),
    status: asString(row.status, 'waiting'),
    tableId: asNullableString(row.table_id),
    updatedAt: asString(row.updated_at),
  };
}

function toDishRecord(row: Record<string, unknown>): GastroDishRecord {
  return {
    businessCenterId: asString(row.business_center_id),
    category: asNullableString(row.category),
    createdAt: asString(row.created_at),
    description: asNullableString(row.description),
    icon: asNullableString(row.icon),
    id: asString(row.id),
    isActive: asBoolean(row.is_active, true),
    metadata: asObject(row.metadata),
    name: asString(row.name),
    organizationId: asString(row.organization_id),
    priceCents: asNumber(row.price_cents),
    sortOrder: asNumber(row.sort_order),
    updatedAt: asString(row.updated_at),
  };
}

function toOrderRecord(row: Record<string, unknown>): GastroOrderRecord {
  return {
    businessCenterId: asString(row.business_center_id),
    cancelReason: asNullableString(row.cancel_reason),
    channel: asString(row.channel, 'salon'),
    contactId: asNullableString(row.contact_id),
    courierName: asNullableString(row.courier_name),
    createdAt: asString(row.created_at),
    deliveryAddress: asNullableString(row.delivery_address),
    deliveryFeeCents: asNumber(row.delivery_fee_cents),
    guestName: asNullableString(row.guest_name),
    guestPhone: asNullableString(row.guest_phone),
    id: asString(row.id),
    metadata: asObject(row.metadata),
    mode: asString(row.mode, 'mesa'),
    notes: asNullableString(row.notes),
    orderedAt: asString(row.ordered_at),
    organizationId: asString(row.organization_id),
    payMethod: asNullableString(row.pay_method),
    payStatus: asString(row.pay_status, 'unpaid'),
    prepMinutes: asNullableNumber(row.prep_minutes),
    status: asString(row.status, 'received'),
    subtotalCents: asNumber(row.subtotal_cents),
    tableId: asNullableString(row.table_id),
    totalCents: asNumber(row.total_cents),
    updatedAt: asString(row.updated_at),
  };
}

function toTabRecord(row: Record<string, unknown>): GastroTabRecord {
  return {
    businessCenterId: asString(row.business_center_id),
    closedAt: asNullableString(row.closed_at),
    contactId: asNullableString(row.contact_id),
    createdAt: asString(row.created_at),
    guestName: asNullableString(row.guest_name),
    guests: asNumber(row.guests, 1),
    id: asString(row.id),
    metadata: asObject(row.metadata),
    notes: asNullableString(row.notes),
    openedAt: asString(row.opened_at),
    organizationId: asString(row.organization_id),
    splitMetadata: asObject(row.split_metadata),
    status: asString(row.status, 'open'),
    tableId: asNullableString(row.table_id),
    tipPercent: asNumber(row.tip_percent),
    updatedAt: asString(row.updated_at),
    waiterName: asNullableString(row.waiter_name),
  };
}
