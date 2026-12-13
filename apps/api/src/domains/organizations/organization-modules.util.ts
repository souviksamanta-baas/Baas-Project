import { BadRequestException } from '@nestjs/common';

import {
  applyPlanEntitlements,
  COPI_PRO_FLAG_KEYS,
  planIncludesCopiPro,
} from './organization-feature-flags.util';

/**
 * High-level onboarding modules. Keep this map in sync with
 * `HIGH_LEVEL_MODULES` in nexolia-web `lib/feature-catalog.ts`.
 * Each module turns its flags on together; a flag stays on when any
 * selected module includes it.
 */
export const MODULE_IDS = [
  'clientes',
  'gastronomia',
  'hoteleria',
  'servicios_profesionales',
  'venta_productos',
] as const;

export type ModuleId = (typeof MODULE_IDS)[number];

export type CopiTier = 'basic' | 'pro';

const MODULE_FLAGS: Record<ModuleId, readonly string[]> = {
  clientes: ['clients'],
  gastronomia: [
    'gastronomy',
    'clients',
    'commerce_pos',
    'commerce_inventory',
    'commerce_purchases',
    'commerce_suppliers',
  ],
  hoteleria: ['hoteleria', 'clients', 'commerce_pos', 'commerce_inventory'],
  servicios_profesionales: ['services', 'clients', 'appointments'],
  venta_productos: [
    'commerce_pos',
    'commerce_inventory',
    'commerce_lots',
    'commerce_purchases',
    'commerce_suppliers',
  ],
};

const MODULE_TITLES: Record<ModuleId, string> = {
  clientes: 'Clientes',
  gastronomia: 'Gastronomía',
  hoteleria: 'Alojamiento',
  servicios_profesionales: 'Servicios',
  venta_productos: 'Venta de productos',
};

const MODULE_CONTROLLED_FLAGS = Array.from(
  new Set(MODULE_IDS.flatMap((id) => MODULE_FLAGS[id])),
);

/** Stored beside product flags so the checklist round-trips after a save. */
export const MORE_THAN_5_USERS_FLAG = 'module_more_than_5_users';

const BASELINE_FEATURE_FLAGS: Record<string, boolean> = {
  account: true,
  browser_session: true,
  help_privacy: true,
  inbox: true,
  integrations: true,
  tasks: true,
  copi_enabled: true,
  copi_basic_reports: true,
  copi_freeform_questions: true,
  commerce_nav_shortcut: true,
  notifications: true,
  integrations_whatsapp: true,
  integrations_instagram: true,
  integrations_messenger: true,
  integrations_email: true,
  integrations_sms: true,
};

export interface ModuleSelectionInput {
  copiTier: CopiTier;
  modules: ModuleId[];
  moreThan5Users: boolean;
  multiSucursal: boolean;
  website: boolean;
}

export interface ModuleSelectionView extends ModuleSelectionInput {
  copiProLocked: boolean;
}

export function isModuleId(value: string): value is ModuleId {
  return (MODULE_IDS as readonly string[]).includes(value);
}

export function moduleMarkerKey(id: ModuleId): string {
  return `module_${id}`;
}

export function planSlugFromRelation(value: unknown): string | null {
  const row = Array.isArray(value) ? value[0] : value;
  if (!row || typeof row !== 'object') {
    return null;
  }
  const slug = (row as { slug?: unknown }).slug;
  return typeof slug === 'string' && slug.trim() ? slug : null;
}

export function booleanFlags(value: unknown): Record<string, boolean> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }
  const out: Record<string, boolean> = {};
  for (const [key, flag] of Object.entries(value)) {
    if (typeof flag === 'boolean') {
      out[key] = flag;
    }
  }
  return out;
}

export function assertModuleSelection(input: {
  copiTier: unknown;
  modules: unknown;
  moreThan5Users: unknown;
  multiSucursal: unknown;
  website: unknown;
}): ModuleSelectionInput {
  if (!Array.isArray(input.modules) || input.modules.length === 0) {
    throw new BadRequestException('Elegí al menos un módulo.');
  }
  const modules: ModuleId[] = [];
  for (const item of input.modules) {
    if (typeof item !== 'string' || !isModuleId(item)) {
      throw new BadRequestException(`Módulo desconocido: ${String(item)}`);
    }
    if (!modules.includes(item)) {
      modules.push(item);
    }
  }
  if (typeof input.multiSucursal !== 'boolean') {
    throw new BadRequestException('Indicá si hay más de una sucursal.');
  }
  if (typeof input.moreThan5Users !== 'boolean') {
    throw new BadRequestException('Indicá si hay más de 5 usuarios.');
  }
  if (typeof input.website !== 'boolean') {
    throw new BadRequestException('Indicá si querés el sitio comercial.');
  }
  if (input.copiTier !== 'basic' && input.copiTier !== 'pro') {
    throw new BadRequestException('Elegí Copi básico o Copi Pro.');
  }
  return {
    copiTier: input.copiTier,
    modules,
    moreThan5Users: input.moreThan5Users,
    multiSucursal: input.multiSucursal,
    website: input.website,
  };
}

function noteFlag(notes: string | null | undefined, key: string): boolean | null {
  const parts = (notes ?? '')
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean);
  const token = parts.find((part) => part.startsWith(`${key}=`));
  if (!token) {
    return null;
  }
  const value = token.slice(key.length + 1);
  if (value === 'si') return true;
  if (value === 'no') return false;
  return null;
}

function inferModules(flags: Record<string, boolean>): ModuleId[] {
  const modules: ModuleId[] = [];
  if (flags.gastronomy === true) modules.push('gastronomia');
  if (flags.hoteleria === true) modules.push('hoteleria');
  if (flags.services === true) modules.push('servicios_profesionales');
  if (flags.commerce_lots === true) modules.push('venta_productos');
  const impliedClients =
    flags.gastronomy === true || flags.hoteleria === true || flags.services === true;
  if (flags.clients === true && !impliedClients) {
    modules.push('clientes');
  }
  return modules;
}

/**
 * Checklist state for an org or a lead.
 * Saved markers win, then the modules the client picked at /comenzar,
 * then a best-effort read of the product flags.
 */
export function readModuleSelection(params: {
  flags?: Record<string, boolean> | null;
  notes?: string | null;
  planSlug?: string | null;
  selectedServices?: readonly string[] | null;
}): ModuleSelectionView {
  const flags = params.flags ?? {};
  const hasMarkers = MODULE_IDS.some(
    (id) => typeof flags[moduleMarkerKey(id)] === 'boolean',
  );
  const services = (params.selectedServices ?? []).filter(
    (item): item is string => typeof item === 'string',
  );
  const explicitServices =
    services.length > 0 && services.every((item) => isModuleId(item));

  let modules: ModuleId[];
  if (hasMarkers) {
    modules = MODULE_IDS.filter((id) => flags[moduleMarkerKey(id)] === true);
  } else if (explicitServices) {
    modules = services.filter(isModuleId);
  } else {
    modules = inferModules(flags);
  }

  const copiProLocked = planIncludesCopiPro(params.planSlug);
  const copiFromFlags = COPI_PRO_FLAG_KEYS.some((key) => flags[key] === true);
  const moreFromMarker = flags[MORE_THAN_5_USERS_FLAG];
  const moreFromNotes = noteFlag(params.notes, 'more_than_5_users');

  return {
    copiProLocked,
    copiTier: copiProLocked || copiFromFlags ? 'pro' : 'basic',
    modules,
    moreThan5Users:
      typeof moreFromMarker === 'boolean' ? moreFromMarker : moreFromNotes === true,
    multiSucursal: flags.multi_sucursales === true,
    website: flags.public_site === true,
  };
}

export function stampModuleMarkers(
  flags: Record<string, boolean>,
  selection: Pick<ModuleSelectionInput, 'modules' | 'moreThan5Users'>,
): Record<string, boolean> {
  const next = { ...flags };
  for (const id of MODULE_IDS) {
    next[moduleMarkerKey(id)] = selection.modules.includes(id);
  }
  next[MORE_THAN_5_USERS_FLAG] = selection.moreThan5Users;
  return next;
}

/**
 * Rebuild the module-controlled flags the same way /comenzar does.
 * Billing, caja, and any flag outside the module map stay as they are.
 */
export function applyModuleSelection(params: {
  copiTier: CopiTier;
  current?: Record<string, boolean> | null;
  modules: readonly ModuleId[];
  moreThan5Users: boolean;
  multiSucursal: boolean;
  planSlug?: string | null;
  website: boolean;
}): Record<string, boolean> {
  const current = params.current ?? {};
  const next: Record<string, boolean> = {
    ...BASELINE_FEATURE_FLAGS,
    ...current,
  };
  const selected = new Set<string>();
  for (const id of params.modules) {
    for (const flag of MODULE_FLAGS[id]) {
      selected.add(flag);
    }
  }
  for (const key of MODULE_CONTROLLED_FLAGS) {
    next[key] = selected.has(key);
  }
  next.multi_sucursales = params.multiSucursal;
  next.public_site = params.website;

  if (typeof current.billing_invoices !== 'boolean') {
    next.billing_invoices = true;
    next.billing_quotes = true;
    next.billing_arca = true;
    next.billing_cash = false;
  }

  const pro = params.copiTier === 'pro' || planIncludesCopiPro(params.planSlug);
  for (const key of COPI_PRO_FLAG_KEYS) {
    next[key] = pro;
  }

  return stampModuleMarkers(
    applyPlanEntitlements({ flags: next, planSlug: params.planSlug }),
    {
      modules: [...params.modules],
      moreThan5Users: params.moreThan5Users,
    },
  );
}

/** Keep the lead note tokens aligned with the checklist. */
export function syncLeadModuleNotes(
  notes: string | null | undefined,
  selection: ModuleSelectionInput,
): string {
  const parts = (notes ?? '')
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean);
  const set = (key: string, value: string) => {
    const token = `${key}=${value}`;
    const index = parts.findIndex((part) => part.startsWith(`${key}=`));
    if (index >= 0) {
      parts[index] = token;
    } else {
      parts.push(token);
    }
  };
  set('multi_sucursal', selection.multiSucursal ? 'si' : 'no');
  set('more_than_5_users', selection.moreThan5Users ? 'si' : 'no');
  set('website', selection.website ? 'si' : 'no');
  set(
    'modules',
    selection.modules.map((id) => MODULE_TITLES[id]).join(', '),
  );
  set('module_count', String(selection.modules.length));
  return parts.join('; ');
}
