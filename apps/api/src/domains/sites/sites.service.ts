import { createHmac, timingSafeEqual } from 'crypto';

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { assertNexoliaStaff } from '../admin/admin-auth.helper';
import {
  assertOrgMembership,
  assertOwnerOrCoOwnerRole,
  resolveAuthUser,
} from '../../auth/request-auth.helper';
import { SupabaseService } from '../../supabase/supabase.service';

const RESERVED_SLUGS = new Set([
  'www',
  'admin',
  'web',
  'api',
  'app',
  'mail',
  'sites',
  'sitio',
  'static',
  'cdn',
  'status',
]);

const BASE_SECTIONS = ['hero', 'hours', 'location', 'contact'] as const;
const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;
const PREVIEW_TTL_SECONDS = 60 * 30;

type VerticalRow = {
  display_name: string;
  id: string;
  public_sections: string[] | null;
  slug: string;
  sort_order: number;
};

type SiteRow = {
  about: string | null;
  arrival_notes: string | null;
  content_version: number;
  hero_summary: string | null;
  hero_title: string | null;
  hidden_sections: string[] | null;
  id: string;
  mode: 'hosted' | 'redirect';
  organization_id: string;
  policies: string | null;
  published_at: string | null;
  redirect_url: string | null;
  slug: string;
  status: 'draft' | 'published' | 'suspended';
  status_before_pause: string | null;
};

@Injectable()
export class SitesService {
  private readonly inquiryHits = new Map<string, number[]>();

  constructor(private readonly supabaseService: SupabaseService) {}

  async replaceVerticals(params: {
    authorizationHeader?: string;
    organizationId: string;
    slugs: string[];
  }) {
    await this.assertOwnerOrStaff(params.authorizationHeader, params.organizationId);
    const client = this.supabaseService.getServiceRoleClient();
    const verticals = await this.loadVerticalsBySlugs(params.slugs);
    const { error } = await client.rpc('replace_organization_verticals', {
      target_organization_id: params.organizationId,
      vertical_ids: verticals.map((row) => row.id),
    });
    if (error) {
      throw new BadRequestException(error.message);
    }
    return { verticals: verticals.map(mapVertical) };
  }

  async readSite(params: { authorizationHeader?: string; organizationId: string }) {
    await this.assertOwnerOrStaff(params.authorizationHeader, params.organizationId);
    const site = await this.findSite(params.organizationId);
    const verticals = await this.verticalsForOrg(params.organizationId);
    return this.editorDocument(site, verticals);
  }

  async saveSite(params: {
    about?: string | null;
    arrivalNotes?: string | null;
    authorizationHeader?: string;
    heroSummary?: string | null;
    heroTitle?: string | null;
    hiddenSections?: string[];
    organizationId: string;
    policies?: string | null;
    slug?: string;
  }) {
    await this.assertOwnerOrStaff(params.authorizationHeader, params.organizationId);
    const client = this.supabaseService.getServiceRoleClient();
    const verticals = await this.verticalsForOrg(params.organizationId);
    const allowed = allowedSections(verticals);
    const existing = await this.findSite(params.organizationId);
    const slug = params.slug?.trim().toLowerCase() || existing?.slug || (await this.suggestSlug(params.organizationId));
    this.assertSlug(slug);
    if (existing && existing.slug !== slug) {
      await this.assertSlugChangeAllowed(existing.id);
    }
    const hidden = (params.hiddenSections ?? existing?.hidden_sections ?? []).filter((section) =>
      allowed.includes(section),
    );
    const patch = {
      about: params.about ?? existing?.about ?? null,
      arrival_notes: params.arrivalNotes ?? existing?.arrival_notes ?? null,
      content_version: (existing?.content_version ?? 0) + 1,
      hero_summary: params.heroSummary ?? existing?.hero_summary ?? null,
      hero_title: params.heroTitle ?? existing?.hero_title ?? null,
      hidden_sections: hidden,
      mode: existing?.mode ?? 'hosted',
      organization_id: params.organizationId,
      policies: params.policies ?? existing?.policies ?? null,
      redirect_url: existing?.redirect_url ?? null,
      slug,
      status: existing?.status ?? 'draft',
      updated_at: new Date().toISOString(),
    };
    const { data, error } = existing
      ? await client.from('organization_sites').update(patch).eq('id', existing.id).select('*').single()
      : await client.from('organization_sites').insert(patch).select('*').single();
    if (error || !data) {
      throw new BadRequestException(error?.message ?? 'No se pudo guardar el sitio');
    }
    return this.editorDocument(data as SiteRow, verticals);
  }

  async setRedirect(params: {
    authorizationHeader?: string;
    organizationId: string;
    redirectUrl: string | null;
  }) {
    await this.assertOwnerOrStaff(params.authorizationHeader, params.organizationId);
    const site = await this.requireSite(params.organizationId);
    const redirectUrl = params.redirectUrl?.trim() || null;
    if (redirectUrl && !/^https:\/\//i.test(redirectUrl)) {
      throw new BadRequestException('La redirección tiene que ser una URL https.');
    }
    const client = this.supabaseService.getServiceRoleClient();
    const { error } = await client
      .from('organization_sites')
      .update({
        content_version: site.content_version + 1,
        mode: redirectUrl ? 'redirect' : 'hosted',
        redirect_url: redirectUrl,
        updated_at: new Date().toISOString(),
      })
      .eq('id', site.id);
    if (error) {
      throw new BadRequestException(error.message);
    }
    return this.readSite(params);
  }

  async publish(params: { authorizationHeader?: string; organizationId: string; published: boolean }) {
    await this.assertOwnerOrStaff(params.authorizationHeader, params.organizationId);
    const flags = await this.featureFlags(params.organizationId);
    if (params.published && flags.public_site !== true) {
      throw new ConflictException('El sitio público está apagado para este negocio.');
    }
    const site = await this.requireSite(params.organizationId);
    const client = this.supabaseService.getServiceRoleClient();
    const { error } = await client
      .from('organization_sites')
      .update({
        content_version: site.content_version + 1,
        published_at: params.published ? new Date().toISOString() : site.published_at,
        status: params.published ? 'published' : 'draft',
        updated_at: new Date().toISOString(),
      })
      .eq('id', site.id);
    if (error) {
      throw new BadRequestException(error.message);
    }
    return this.readSite(params);
  }

  async previewUrl(params: { authorizationHeader?: string; organizationId: string }) {
    await this.assertOwnerOrStaff(params.authorizationHeader, params.organizationId);
    const site = await this.requireSite(params.organizationId);
    const exp = Math.floor(Date.now() / 1000) + PREVIEW_TTL_SECONDS;
    const token = signPreview(site.slug, exp);
    return {
      expiresAt: new Date(exp * 1000).toISOString(),
      path: `/preview?token=${encodeURIComponent(token)}`,
      token,
    };
  }

  async listSiteProducts(params: { authorizationHeader?: string; organizationId: string }) {
    await this.assertOwnerOrStaff(params.authorizationHeader, params.organizationId);
    const client = this.supabaseService.getServiceRoleClient();
    const { data, error } = await client
      .from('products')
      .select('id, name, unit_price_cents, show_on_site, is_active, product_category_links(product_categories(name))')
      .eq('organization_id', params.organizationId)
      .eq('is_active', true)
      .order('name', { ascending: true });
    if (error) {
      throw new BadRequestException(error.message);
    }
    return (data ?? []).map((product) => ({
      category: categoryFromLinks(
        (product as { product_category_links?: Array<{ product_categories?: { name?: string } | { name?: string }[] | null }> })
          .product_category_links,
      ),
      id: (product as { id: string }).id,
      name: (product as { name: string }).name,
      priceCents: (product as { unit_price_cents: number }).unit_price_cents,
      showOnSite: (product as { show_on_site?: boolean }).show_on_site === true,
    }));
  }

  async setProductVisibility(params: {
    authorizationHeader?: string;
    organizationId: string;
    productId: string;
    showOnSite: boolean;
  }) {
    await this.assertOwnerOrStaff(params.authorizationHeader, params.organizationId);
    const client = this.supabaseService.getServiceRoleClient();
    const { data, error } = await client
      .from('products')
      .update({ show_on_site: params.showOnSite, updated_at: new Date().toISOString() })
      .eq('id', params.productId)
      .eq('organization_id', params.organizationId)
      .select('id, name, show_on_site, unit_price_cents')
      .maybeSingle();
    if (error) {
      throw new BadRequestException(error.message);
    }
    if (!data) {
      throw new NotFoundException('Producto no encontrado');
    }
    return data;
  }

  async listStayUnits(params: { authorizationHeader?: string; organizationId: string }) {
    await this.assertOwnerOrStaff(params.authorizationHeader, params.organizationId);
    await this.assertAlojamiento(params.organizationId);
    const client = this.supabaseService.getServiceRoleClient();
    const { data, error } = await client
      .from('site_stay_units')
      .select('id, name, summary, capacity, amenities, photo_urls, sort_order')
      .eq('organization_id', params.organizationId)
      .order('sort_order', { ascending: true });
    if (error) {
      throw new BadRequestException(error.message);
    }
    return data ?? [];
  }

  async saveStayUnit(params: {
    amenities?: string[];
    authorizationHeader?: string;
    capacity?: number;
    id?: string;
    name: string;
    organizationId: string;
    photoUrls?: string[];
    summary?: string | null;
  }) {
    await this.assertOwnerOrStaff(params.authorizationHeader, params.organizationId);
    await this.assertAlojamiento(params.organizationId);
    const name = params.name.trim();
    if (!name) {
      throw new BadRequestException('El nombre de la unidad es obligatorio.');
    }
    const client = this.supabaseService.getServiceRoleClient();
    const row = {
      amenities: params.amenities ?? [],
      capacity: params.capacity && params.capacity > 0 ? params.capacity : 1,
      name,
      organization_id: params.organizationId,
      photo_urls: params.photoUrls ?? [],
      summary: params.summary ?? null,
      updated_at: new Date().toISOString(),
    };
    const query = params.id
      ? client.from('site_stay_units').update(row).eq('id', params.id).eq('organization_id', params.organizationId)
      : client.from('site_stay_units').insert(row);
    const { data, error } = await query.select('id, name, summary, capacity, amenities, photo_urls, sort_order').single();
    if (error || !data) {
      throw new BadRequestException(error?.message ?? 'No se pudo guardar la unidad');
    }
    return data;
  }

  async deleteStayUnit(params: { authorizationHeader?: string; id: string; organizationId: string }) {
    await this.assertOwnerOrStaff(params.authorizationHeader, params.organizationId);
    const client = this.supabaseService.getServiceRoleClient();
    const { error } = await client
      .from('site_stay_units')
      .delete()
      .eq('id', params.id)
      .eq('organization_id', params.organizationId);
    if (error) {
      throw new BadRequestException(error.message);
    }
    return { id: params.id };
  }

  async startDomain(params: {
    authorizationHeader?: string;
    hostname: string;
    organizationId: string;
  }) {
    await this.assertOwnerOrStaff(params.authorizationHeader, params.organizationId);
    const site = await this.requireSite(params.organizationId);
    const hostname = params.hostname.trim().toLowerCase().replace(/\.$/, '');
    if (!hostname.includes('.') || hostname.endsWith('.nexolia.com.ar')) {
      throw new BadRequestException('Usá el dominio propio del negocio, sin el subdominio de Nexolia.');
    }
    const client = this.supabaseService.getServiceRoleClient();
    const { data: existingDomain } = await client
      .from('organization_site_domains')
      .select('id, organization_id')
      .eq('hostname', hostname)
      .maybeSingle<{ id: string; organization_id: string }>();
    if (existingDomain && existingDomain.organization_id !== params.organizationId) {
      throw new ConflictException('Ese dominio ya está registrado en otro negocio.');
    }
    const domainQuery = existingDomain
      ? client
          .from('organization_site_domains')
          .update({
            hostname,
            is_primary: true,
            site_id: site.id,
            verification_status: 'pending',
            updated_at: new Date().toISOString(),
          })
          .eq('id', existingDomain.id)
      : client.from('organization_site_domains').insert({
          hostname,
          is_primary: true,
          organization_id: params.organizationId,
          site_id: site.id,
          verification_status: 'pending',
        });
    const { data, error } = await domainQuery
      .select('hostname, verification_status, is_primary')
      .single();
    if (error || !data) {
      throw new BadRequestException(error?.message ?? 'No se pudo registrar el dominio');
    }
    return {
      ...data,
      note: 'El hostname quedó pendiente. La activación de TLS se confirma cuando el dominio responde en el origen.',
    };
  }

  async domainStatus(params: { authorizationHeader?: string; organizationId: string }) {
    await this.assertOwnerOrStaff(params.authorizationHeader, params.organizationId);
    const client = this.supabaseService.getServiceRoleClient();
    const { data, error } = await client
      .from('organization_site_domains')
      .select('hostname, verification_status, is_primary')
      .eq('organization_id', params.organizationId)
      .order('created_at', { ascending: true });
    if (error) {
      throw new BadRequestException(error.message);
    }
    return data ?? [];
  }

  async resolvePublic(params: { host: string; previewToken?: string }) {
    const host = normalizeHost(params.host);
    const preview = params.previewToken ? verifyPreview(params.previewToken) : null;
    const located = await this.locateByHost(host, preview?.slug);
    if (!located) {
      throw new NotFoundException('Sitio no encontrado');
    }
    const { organization, site, verticals } = located;
    const flags = (organization.feature_flags ?? {}) as Record<string, boolean>;
    const serving = site.status === 'published' && flags.public_site === true && isLicensePublic(organization.license_status);
    const previewMatches = preview?.slug === site.slug;
    if (!serving && !previewMatches) {
      throw new NotFoundException('Sitio no encontrado');
    }
    if (site.mode === 'redirect' && site.redirect_url && !previewMatches) {
      return {
        mode: 'redirect' as const,
        redirectUrl: site.redirect_url,
        slug: site.slug,
        status: site.status,
      };
    }
    return this.publicDocument({ organization, preview: previewMatches, site, verticals });
  }

  async createInquiry(params: {
    date?: string;
    ip: string;
    kind: string;
    message: string;
    name: string;
    partySize?: number;
    phone: string;
    slug: string;
  }) {
    this.assertInquiryRate(params.ip);
    const kind = params.kind;
    if (kind !== 'mesa' && kind !== 'estadia' && kind !== 'consulta') {
      throw new BadRequestException('El tipo de consulta no es válido.');
    }
    const name = params.name.trim();
    const phone = params.phone.trim();
    const message = params.message.trim();
    if (!name || !phone || !message) {
      throw new BadRequestException('Nombre, teléfono y mensaje son obligatorios.');
    }
    const client = this.supabaseService.getServiceRoleClient();
    const { data: site } = await client
      .from('organization_sites')
      .select('organization_id, slug, status')
      .eq('slug', params.slug)
      .eq('status', 'published')
      .maybeSingle<{ organization_id: string; slug: string; status: string }>();
    if (!site) {
      throw new NotFoundException('Sitio no encontrado');
    }
    const { data: center } = await client
      .from('business_centers')
      .select('id')
      .eq('organization_id', site.organization_id)
      .eq('is_default', true)
      .maybeSingle<{ id: string }>();
    if (!center) {
      throw new BadRequestException('El negocio no tiene un centro principal.');
    }
    const externalId = `site:${phone.replace(/\s+/g, '')}`;
    const { data: contact, error: contactError } = await client
      .from('contacts')
      .upsert(
        {
          business_center_id: center.id,
          channel: 'site',
          display_name: name,
          external_contact_id: externalId,
          organization_id: site.organization_id,
          phone_number: phone,
        },
        { onConflict: 'organization_id,channel,external_contact_id' },
      )
      .select('id')
      .single<{ id: string }>();
    if (contactError || !contact) {
      throw new BadRequestException(contactError?.message ?? 'No se pudo guardar el contacto');
    }
    const body = [
      `Consulta de sitio (${kind})`,
      params.date ? `Fecha: ${params.date}` : null,
      params.partySize ? `Personas: ${params.partySize}` : null,
      message,
    ]
      .filter(Boolean)
      .join('\n');
    const { data: conversation, error: conversationError } = await client
      .from('conversations')
      .upsert(
        {
          business_center_id: center.id,
          channel: 'site',
          contact_id: contact.id,
          customer_display_name: name,
          external_contact_id: externalId,
          last_message_at: new Date().toISOString(),
          organization_id: site.organization_id,
          status: 'open',
        },
        { onConflict: 'organization_id,channel,external_contact_id' },
      )
      .select('id')
      .single<{ id: string }>();
    if (conversationError || !conversation) {
      throw new BadRequestException(conversationError?.message ?? 'No se pudo abrir la bandeja');
    }
    const { error: messageError } = await client.from('conversation_messages').insert({
      body,
      business_center_id: center.id,
      conversation_id: conversation.id,
      direction: 'inbound',
      message_status: 'received',
      message_type: 'text',
      organization_id: site.organization_id,
      sender_phone: phone,
    });
    if (messageError) {
      throw new BadRequestException(messageError.message);
    }
    return { ok: true };
  }

  private async publicDocument(params: {
    organization: {
      address_line1: string | null;
      city: string | null;
      contact_phone: string | null;
      feature_flags: Record<string, boolean> | null;
      id: string;
      license_status: string | null;
      name: string;
    };
    preview: boolean;
    site: SiteRow;
    verticals: VerticalRow[];
  }) {
    const client = this.supabaseService.getServiceRoleClient();
    const sections = visibleSections(params.verticals, params.site.hidden_sections ?? []);
    const { data: center } = await client
      .from('business_centers')
      .select('business_hours, timezone')
      .eq('organization_id', params.organization.id)
      .eq('is_default', true)
      .maybeSingle<{ business_hours: unknown; timezone: string }>();
    const { data: whatsapp } = await client
      .from('whatsapp_config')
      .select('display_phone_number, connection_status')
      .eq('organization_id', params.organization.id)
      .eq('connection_status', 'connected')
      .limit(1)
      .maybeSingle<{ display_phone_number: string | null }>();
    const phone = whatsapp?.display_phone_number || params.organization.contact_phone;
    const digits = (phone ?? '').replace(/\D/g, '');
    let menu: Array<{ category: string; items: Array<{ id: string; name: string; priceCents: number }> }> = [];
    if (sections.includes('menu')) {
      const { data: products } = await client
        .from('products')
        .select('id, name, unit_price_cents, product_category_links(product_categories(name))')
        .eq('organization_id', params.organization.id)
        .eq('show_on_site', true)
        .eq('is_active', true);
      const groups = new Map<string, Array<{ id: string; name: string; priceCents: number }>>();
      for (const product of products ?? []) {
        const links = (product as { product_category_links?: Array<{ product_categories?: { name?: string } | { name?: string }[] | null }> })
          .product_category_links;
        const categoryName = categoryFromLinks(links) || 'Carta';
        const list = groups.get(categoryName) ?? [];
        list.push({
          id: (product as { id: string }).id,
          name: (product as { name: string }).name,
          priceCents: (product as { unit_price_cents: number }).unit_price_cents,
        });
        groups.set(categoryName, list);
      }
      menu = [...groups.entries()].map(([category, items]) => ({ category, items }));
    }
    let stay: unknown[] = [];
    if (sections.includes('stay')) {
      const { data: units } = await client
        .from('site_stay_units')
        .select('id, name, summary, capacity, amenities, photo_urls')
        .eq('organization_id', params.organization.id)
        .order('sort_order', { ascending: true });
      stay = units ?? [];
    }
    const { data: primaryDomain } = await client
      .from('organization_site_domains')
      .select('hostname')
      .eq('organization_id', params.organization.id)
      .eq('verification_status', 'active')
      .eq('is_primary', true)
      .maybeSingle<{ hostname: string }>();
    return {
      canonicalHost: primaryDomain?.hostname ?? `${params.site.slug}.nexolia.com.ar`,
      contentVersion: params.site.content_version,
      menu,
      mode: params.site.mode,
      organization: {
        address: [params.organization.address_line1, params.organization.city].filter(Boolean).join(', '),
        city: params.organization.city,
        hours: center?.business_hours ?? null,
        name: params.organization.name,
        phone,
        timezone: center?.timezone ?? 'America/Argentina/Cordoba',
        whatsappUrl: digits ? `https://wa.me/${digits}` : null,
      },
      preview: params.preview,
      sections,
      site: {
        about: params.site.about,
        arrivalNotes: params.site.arrival_notes,
        heroSummary: params.site.hero_summary,
        heroTitle: params.site.hero_title || params.organization.name,
        policies: params.site.policies,
      },
      slug: params.site.slug,
      status: params.site.status,
      stay,
      verticals: params.verticals.map((row) => row.slug),
    };
  }

  private async locateByHost(host: string, previewSlug?: string) {
    const client = this.supabaseService.getServiceRoleClient();
    let slug = previewSlug ?? null;
    if (!slug && host.endsWith('.nexolia.com.ar')) {
      const label = host.slice(0, -'.nexolia.com.ar'.length);
      if (!label || label.includes('.') || RESERVED_SLUGS.has(label)) {
        return null;
      }
      slug = label;
    }
    let siteQuery = client.from('organization_sites').select('*');
    if (slug) {
      siteQuery = siteQuery.eq('slug', slug);
    } else {
      const { data: domain } = await client
        .from('organization_site_domains')
        .select('site_id')
        .eq('hostname', host)
        .maybeSingle<{ site_id: string }>();
      if (!domain) {
        return null;
      }
      siteQuery = siteQuery.eq('id', domain.site_id);
    }
    const { data: site } = await siteQuery.maybeSingle<SiteRow>();
    if (!site) {
      return null;
    }
    const { data: organization } = await client
      .from('organizations')
      .select('id, name, license_status, feature_flags, contact_phone, address_line1, city, archived_at')
      .eq('id', site.organization_id)
      .maybeSingle<{
        address_line1: string | null;
        archived_at: string | null;
        city: string | null;
        contact_phone: string | null;
        feature_flags: Record<string, boolean> | null;
        id: string;
        license_status: string | null;
        name: string;
      }>();
    if (!organization || organization.archived_at) {
      return null;
    }
    const verticals = await this.verticalsForOrg(site.organization_id);
    return { organization, site, verticals };
  }

  private editorDocument(site: SiteRow | null, verticals: VerticalRow[]) {
    const allowed = allowedSections(verticals);
    const hidden = new Set(site?.hidden_sections ?? []);
    return {
      allowedSections: allowed,
      hiddenSections: [...hidden].filter((section) => allowed.includes(section)),
      mode: site?.mode ?? 'hosted',
      redirectUrl: site?.redirect_url ?? null,
      site: site
        ? {
            about: site.about,
            arrivalNotes: site.arrival_notes,
            contentVersion: site.content_version,
            heroSummary: site.hero_summary,
            heroTitle: site.hero_title,
            policies: site.policies,
            slug: site.slug,
            status: site.status,
          }
        : null,
      verticals: verticals.map(mapVertical),
      visibleSections: allowed.filter((section) => !hidden.has(section)),
    };
  }

  private async assertOwnerOrStaff(authorizationHeader: string | undefined, organizationId: string) {
    try {
      const user = await resolveAuthUser(this.supabaseService, authorizationHeader);
      const role = await assertOrgMembership({
        organizationId,
        supabaseService: this.supabaseService,
        userId: user.id,
      });
      assertOwnerOrCoOwnerRole(role);
      return;
    } catch (error) {
      if (!(error instanceof ForbiddenException) && !(error instanceof NotFoundException)) {
        try {
          await assertNexoliaStaff(this.supabaseService, authorizationHeader);
          return;
        } catch {
          throw error;
        }
      }
      await assertNexoliaStaff(this.supabaseService, authorizationHeader);
    }
  }

  private async assertAlojamiento(organizationId: string) {
    const verticals = await this.verticalsForOrg(organizationId);
    if (!verticals.some((row) => row.slug === 'alojamiento')) {
      throw new ForbiddenException('Las unidades de estadía requieren el vertical alojamiento.');
    }
  }

  private async featureFlags(organizationId: string) {
    const client = this.supabaseService.getServiceRoleClient();
    const { data } = await client
      .from('organizations')
      .select('feature_flags')
      .eq('id', organizationId)
      .maybeSingle<{ feature_flags: Record<string, boolean> | null }>();
    return data?.feature_flags ?? {};
  }

  private async findSite(organizationId: string) {
    const client = this.supabaseService.getServiceRoleClient();
    const { data } = await client
      .from('organization_sites')
      .select('*')
      .eq('organization_id', organizationId)
      .maybeSingle<SiteRow>();
    return data ?? null;
  }

  private async requireSite(organizationId: string) {
    const site = await this.findSite(organizationId);
    if (!site) {
      throw new NotFoundException('Todavía no hay un sitio. Guardá el borrador para reclamar el slug.');
    }
    return site;
  }

  private async assertSlugChangeAllowed(siteId: string) {
    const client = this.supabaseService.getServiceRoleClient();
    const { data } = await client
      .from('organization_site_domains')
      .select('id')
      .eq('site_id', siteId)
      .eq('verification_status', 'active')
      .limit(1);
    if ((data ?? []).length > 0) {
      throw new ConflictException('No se puede cambiar el slug mientras hay un dominio propio activo.');
    }
  }

  private assertSlug(slug: string) {
    if (!SLUG_PATTERN.test(slug) || RESERVED_SLUGS.has(slug)) {
      throw new BadRequestException('El slug tiene que tener 3 a 40 letras, números o guiones.');
    }
  }

  private async suggestSlug(organizationId: string) {
    const client = this.supabaseService.getServiceRoleClient();
    const { data } = await client.from('organizations').select('name').eq('id', organizationId).maybeSingle<{ name: string }>();
    const base = (data?.name ?? 'sitio')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40);
    const slug = base.length >= 3 ? base : `${base || 'sitio'}-org`.slice(0, 40);
    return RESERVED_SLUGS.has(slug) ? `${slug}-org` : slug;
  }

  private async verticalsForOrg(organizationId: string) {
    const client = this.supabaseService.getServiceRoleClient();
    const { data, error } = await client
      .from('organization_vertical_links')
      .select('organization_verticals(id, slug, display_name, sort_order, public_sections)')
      .eq('organization_id', organizationId);
    if (error) {
      throw new BadRequestException(error.message);
    }
    const rows = (data ?? [])
      .map((row) => unwrapVertical(row.organization_verticals))
      .filter((row): row is VerticalRow => row != null && row.slug.length > 0);
    rows.sort((a, b) => a.sort_order - b.sort_order);
    return rows;
  }

  private async loadVerticalsBySlugs(slugs: string[]) {
    const ordered = [...new Set(slugs.map((slug) => slug.trim().toLowerCase()).filter(Boolean))];
    if (ordered.length === 0) {
      throw new BadRequestException('Elegí al menos un vertical.');
    }
    const client = this.supabaseService.getServiceRoleClient();
    const { data, error } = await client
      .from('organization_verticals')
      .select('id, slug, display_name, sort_order, public_sections, is_active')
      .in('slug', ordered);
    if (error) {
      throw new BadRequestException(error.message);
    }
    const bySlug = new Map((data ?? []).map((row) => [row.slug as string, row]));
    const resolved: VerticalRow[] = [];
    for (const slug of ordered) {
      const row = bySlug.get(slug);
      if (!row || row.is_active === false) {
        throw new BadRequestException(`Vertical desconocido: ${slug}`);
      }
      resolved.push({
        display_name: row.display_name as string,
        id: row.id as string,
        public_sections: (row.public_sections as string[] | null) ?? [],
        slug,
        sort_order: row.sort_order as number,
      });
    }
    return resolved;
  }

  private assertInquiryRate(ip: string) {
    const now = Date.now();
    const recent = (this.inquiryHits.get(ip) ?? []).filter((stamp) => now - stamp < 60_000);
    if (recent.length >= 8) {
      throw new BadRequestException('Esperá un minuto antes de enviar otra consulta.');
    }
    recent.push(now);
    this.inquiryHits.set(ip, recent);
  }
}

function mapVertical(row: VerticalRow) {
  return { displayName: row.display_name, id: row.id, slug: row.slug };
}

function unwrapVertical(value: unknown): VerticalRow | null {
  const row = Array.isArray(value) ? value[0] : value;
  if (!row || typeof row !== 'object') {
    return null;
  }
  const record = row as VerticalRow;
  return record.slug ? record : null;
}

function allowedSections(verticals: VerticalRow[]) {
  const extra = new Set<string>();
  for (const vertical of verticals) {
    for (const section of vertical.public_sections ?? []) {
      extra.add(section);
    }
  }
  return [...BASE_SECTIONS, ...extra];
}

function visibleSections(verticals: VerticalRow[], hidden: string[]) {
  const hiddenSet = new Set(hidden);
  return allowedSections(verticals).filter((section) => !hiddenSet.has(section));
}

function isLicensePublic(status: string | null) {
  return status === 'active' || status === 'trial';
}

function normalizeHost(host: string) {
  return host.split(',')[0]?.trim().toLowerCase().replace(/:\d+$/, '') ?? '';
}

function categoryFromLinks(
  links: Array<{ product_categories?: { name?: string } | { name?: string }[] | null }> | undefined,
) {
  const first = links?.[0]?.product_categories;
  if (Array.isArray(first)) {
    return first[0]?.name ?? '';
  }
  return first?.name ?? '';
}

function previewSecret() {
  return process.env.SITE_PREVIEW_SECRET || 'dev-site-preview';
}

function signPreview(slug: string, exp: number) {
  const body = `${slug}.${exp}`;
  const sig = createHmac('sha256', previewSecret()).update(body).digest('base64url');
  return `${Buffer.from(body).toString('base64url')}.${sig}`;
}

function verifyPreview(token: string): { slug: string } | null {
  const [bodyPart, sig] = token.split('.');
  if (!bodyPart || !sig) {
    return null;
  }
  const body = Buffer.from(bodyPart, 'base64url').toString('utf8');
  const expected = createHmac('sha256', previewSecret()).update(body).digest('base64url');
  const left = Buffer.from(sig);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) {
    return null;
  }
  const [slug, expRaw] = body.split('.');
  const exp = Number(expRaw);
  if (!slug || !Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
    return null;
  }
  return { slug };
}
