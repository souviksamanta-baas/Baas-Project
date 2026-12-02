# Servicios, Gastronomía, Hotelería

Jira epic: [KAN-496](https://souviksamanta.atlassian.net/browse/KAN-496).

The desk for services, gastronomy, and lodging inside the app uses org feature flags `services`, `gastronomy`, and `hoteleria`.

The public organization site is a separate surface. It is published from the desktop Sitio screen and rendered on `{slug}.nexolia.com.ar`. The design lives on the BaaS Confluence page [Organization sites](https://souviksamanta.atlassian.net/wiki/spaces/BaaS/pages/70451202/Organization+sites).

Do not treat the desk flags as the switch for that public page. The public page uses `public_site` and the organization's vertical links.

## Product decisions

- Vertical slug: `hoteleria` (not `alojamiento`).
- Independent org feature flags: `services`, `gastronomy`, `hoteleria`.
- All charges and liquidaciones go through `sell_quotes` (presupuestos) → `invoices` (facturas). No parallel payment/payout ledgers.
- `sell_quotes.source` + optional `source_id` power Facturación counters/filters (`pos`, `service_booking`, `service_commission`, `lodging_stay`, `gastro_tab`, `gastro_order`, `manual`).
- Folio cross-links (`lodging_stay_id` on bookings/orders/tabs) only matter when both gastronomy and hotelería flags are on.

## Migrations

| File | Purpose |
|---|---|
| `20261122150000_hospitality_foundation.sql` | Vertical, flags, contacts, products.kind, sell_quotes.source |
| `20261122150100_servicios_schema.sql` | Offers, providers, resources, bookings, commissions |
| `20261122150200_hoteleria_schema.sql` | Units, stays, overlap exclusion |
| `20261122150300_gastronomia_schema.sql` | Floor → tabs / recipes / waste |
| `20261122150400_hospitality_cross_links.sql` | Folio FKs |
| `20261122150500_seed_posada_champaqui.sql` | Demo org **Posada Champaqui** |

## Demo org

- Name: Posada Champaqui  
- Owner: `souvik.samanta@gmail.com`  
- Flags: services + gastronomy + hoteleria  
- Fixed org id: `a1000000-0000-4000-8000-000000000001`

## API

Nest modules: `apps/api/src/domains/services`, `lodging`, `gastronomy` (JWT + org membership). See Confluence **Hospitality API — Services, Lodging, Gastronomy**.

## Desk / guía

- nexolia-webapp: Más destinations for Servicios / Gastronomía / Hotelería; Billing source counters.
- nexolia-web: `/guia` sections 13–16.

## Out of scope

- Full OTA sync beyond stay `source` + `external_ref`
- Replacing Copi `appointments` in one shot
