import { describe, expect, it } from 'vitest';

import {
  applyModuleSelection,
  assertModuleSelection,
  readModuleSelection,
  syncLeadModuleNotes,
} from './organization-modules.util';

describe('applyModuleSelection', () => {
  it('turns on every flag of the selected modules and leaves the rest off', () => {
    const flags = applyModuleSelection({
      copiTier: 'basic',
      current: null,
      modules: ['servicios_profesionales', 'gastronomia'],
      moreThan5Users: false,
      multiSucursal: false,
      planSlug: 'basico',
      website: false,
    });

    expect(flags.services).toBe(true);
    expect(flags.appointments).toBe(true);
    expect(flags.gastronomy).toBe(true);
    expect(flags.clients).toBe(true);
    expect(flags.commerce_pos).toBe(true);
    expect(flags.commerce_inventory).toBe(true);
    expect(flags.commerce_purchases).toBe(true);
    expect(flags.commerce_suppliers).toBe(true);
    expect(flags.commerce_lots).toBe(false);
    expect(flags.hoteleria).toBe(false);
    expect(flags.module_servicios_profesionales).toBe(true);
    expect(flags.module_gastronomia).toBe(true);
    expect(flags.module_clientes).toBe(false);
    expect(flags.module_more_than_5_users).toBe(false);
    expect(flags.billing_invoices).toBe(true);
    expect(flags.billing_cash).toBe(false);
  });

  it('keeps caja and a hand-set shortcut when the modules change', () => {
    const flags = applyModuleSelection({
      copiTier: 'basic',
      current: {
        billing_cash: true,
        billing_invoices: true,
        commerce_nav_shortcut: false,
      },
      modules: ['clientes'],
      moreThan5Users: true,
      multiSucursal: true,
      planSlug: 'basico',
      website: true,
    });

    expect(flags.clients).toBe(true);
    expect(flags.services).toBe(false);
    expect(flags.commerce_pos).toBe(false);
    expect(flags.billing_cash).toBe(true);
    expect(flags.commerce_nav_shortcut).toBe(false);
    expect(flags.multi_sucursales).toBe(true);
    expect(flags.public_site).toBe(true);
    expect(flags.module_more_than_5_users).toBe(true);
    expect(flags.copi_pro_agent).toBe(false);
  });

  it('keeps Copi Pro on Pro and Enterprise', () => {
    const flags = applyModuleSelection({
      copiTier: 'basic',
      current: null,
      modules: ['hoteleria'],
      moreThan5Users: false,
      multiSucursal: false,
      planSlug: 'enterprise',
      website: false,
    });

    expect(flags.hoteleria).toBe(true);
    expect(flags.commerce_pos).toBe(true);
    expect(flags.commerce_lots).toBe(false);
    expect(flags.copi_pro_agent).toBe(true);
    expect(flags.copi_voice).toBe(true);
  });

  it('drops inventory when Alojamiento is removed and Venta is not selected', () => {
    const flags = applyModuleSelection({
      copiTier: 'pro',
      current: {
        commerce_inventory: true,
        commerce_pos: true,
        hoteleria: true,
      },
      modules: ['servicios_profesionales'],
      moreThan5Users: false,
      multiSucursal: false,
      planSlug: 'basico',
      website: false,
    });

    expect(flags.services).toBe(true);
    expect(flags.hoteleria).toBe(false);
    expect(flags.commerce_inventory).toBe(false);
    expect(flags.commerce_pos).toBe(false);
    expect(flags.copi_custom_reports).toBe(true);
  });
});

describe('readModuleSelection', () => {
  it('prefers the modules saved on the checklist', () => {
    const selection = readModuleSelection({
      flags: {
        clients: true,
        module_clientes: true,
        module_servicios_profesionales: true,
        services: true,
      },
      planSlug: 'basico',
      selectedServices: ['clientes'],
    });

    expect(selection.modules).toEqual(['clientes', 'servicios_profesionales']);
    expect(selection.copiTier).toBe('basic');
    expect(selection.copiProLocked).toBe(false);
  });

  it('uses the onboarding selection when the org has no saved markers', () => {
    const selection = readModuleSelection({
      flags: { clients: true, services: true },
      notes: 'more_than_5_users=si; website=no',
      planSlug: 'pro',
      selectedServices: ['clientes', 'servicios_profesionales'],
    });

    expect(selection.modules).toEqual(['clientes', 'servicios_profesionales']);
    expect(selection.moreThan5Users).toBe(true);
    expect(selection.copiTier).toBe('pro');
    expect(selection.copiProLocked).toBe(true);
  });

  it('infers modules from product flags for orgs created before the checklist', () => {
    const selection = readModuleSelection({
      flags: {
        clients: true,
        commerce_inventory: false,
        commerce_lots: false,
        hoteleria: true,
        services: true,
      },
      selectedServices: ['kiosco'],
    });

    expect(selection.modules).toEqual(['hoteleria', 'servicios_profesionales']);
  });

  it('shows Clientes on its own when no other module implies it', () => {
    const selection = readModuleSelection({
      flags: { clients: true, commerce_lots: true },
    });

    expect(selection.modules).toEqual(['venta_productos', 'clientes']);
  });
});

describe('syncLeadModuleNotes', () => {
  it('replaces the onboarding tokens and keeps the rest of the note', () => {
    const notes = syncLeadModuleNotes(
      'source=nexolia-web/comenzar; multi_sucursal=no; more_than_5_users=no; website=no; modules=Servicios',
      {
        copiTier: 'basic',
        modules: ['hoteleria', 'servicios_profesionales'],
        moreThan5Users: true,
        multiSucursal: true,
        website: false,
      },
    );

    expect(notes).toContain('source=nexolia-web/comenzar');
    expect(notes).toContain('multi_sucursal=si');
    expect(notes).toContain('more_than_5_users=si');
    expect(notes).toContain('website=no');
    expect(notes).toContain('modules=Alojamiento, Servicios');
    expect(notes).toContain('module_count=2');
    expect(notes.match(/multi_sucursal=/g)).toHaveLength(1);
  });
});

describe('assertModuleSelection', () => {
  it('rejects an empty checklist', () => {
    expect(() =>
      assertModuleSelection({
        copiTier: 'basic',
        modules: [],
        moreThan5Users: false,
        multiSucursal: false,
        website: false,
      }),
    ).toThrow(/al menos un módulo/);
  });

  it('dedupes known modules', () => {
    const selection = assertModuleSelection({
      copiTier: 'pro',
      modules: ['clientes', 'clientes', 'venta_productos'],
      moreThan5Users: false,
      multiSucursal: false,
      website: true,
    });

    expect(selection.modules).toEqual(['clientes', 'venta_productos']);
  });
});
