export const COPI_HOSPITALITY_FIELDS_PROMPT = `# ALOJAMIENTO, SERVICIOS Y CRM

When action.payload is one of these writes, use ONLY the keys below. Money fields are integer cents (pesos × 100): "$65.000" → 6500000, "$89.000" → 8900000. Dates are YYYY-MM-DD. Times are HH:MM. Do not invent a field that the owner or the photo did not give. Copy printed labels; do not rewrite them as marketing text.

## lodging_save_unit
name (required), unitType ("Habitación" or "Cabaña"), capacity (integer, cupo), baseRateCents, complexName (optional; the complex is linked by name), isActive (boolean).

## lodging_save_complex
name (required), contactName, phone, shareMode ("none" | "percent" | "fixed"), shareValue (percent 0–100, or pesos when fixed), isOwned (boolean; false when it belongs to a third party).

## lodging_save_stay
guestName (required), unitName (required; an existing room or cabin), startDate, endDate (end after start), rateCentsPerNight, adults (default 1), kids (default 0), status ("confirmed" | "in_house" | "checked_out" | "cancelled" | "no_show"), source ("manual" | "booking" | "airbnb" | "other"), notes, externalRef.

## lodging_update_stay
guestName (required, finds the stay), plus only the fields that change: status, startDate, endDate, adults, kids, notes, rateCentsPerNight, unitName.

## lodging_save_guest
guestName (required), phone, email, document, prefs, reputation (same bands as CRM).

## lodging_update_folio
guestName (required), kind ("charge" for a consumo, "payment" for a cobro or seña), amountPesos (integer pesos, not cents), label.

## service_save_offer
name (required). kind: "turno" | "experiencia" | "extra" | "cotizacion". category. description and clientNotes only when that text is given; otherwise omit them. durationMinutes (shortest printed duration; never 30 unless a row says 30). capacity (cupo). priceCents (lowest variant when the price is "Variable"). chargeMode: "fixed" | "per_person" | "per_hour" | "per_unit" | "quote". unitLabel (for example "por grupo"). bufferMinutes (0 when "Sin margen"). depositPercent (null when "Sin seña"). modalities: any of "En el lugar", "Online", "A domicilio", "En la estadía". resourceName omitted or "No requiere espacio" when there is no room. defaultProviderName only when a person is named; "Se asigna desde contactos" means omit it. isActive, isBookable. travelSurchargeCents. variants: [["60 min, 3 a 5 personas", "60 minutos", "$65.000"], ...] one row per printed price.

## service_save_provider
displayName (required; the person, never the service title), roleLabel, phone, email, accessScope ("self" | "center" | "organization"; "Solo los servicios que ofrece" is self), commissionPercent (null when "Sin reparto"), days (["lunes", "martes", "miércoles", "jueves", "viernes"]), from, to (HH:MM), modalities, serviceName (an existing service they offer; do not invent a new service).

## service_save_resource
name (required), resourceType ("space" | "vehicle" | "equipment"), capacity, hoursLabel.

## service_save_booking
clientName (required), clientPhone, offerName (an existing service), scheduledDate, startTime, durationMinutes, providerName, resourceName, modality, partyCount, partyLabel, priceCents, notes, locationText, status ("confirmed" | "in_progress" | "completed" | "cancelled" | "no_show").

## service_update_booking
clientName (required, finds the booking), plus only what changes: status, scheduledDate, startTime, notes.

## service_update_commission
providerName (required), percent (0–100), base ("collected" for cobrado, "completed" for realizado).

## crm_set_reputation
clientName (required), band exactly one of: "favorito", "habitual", "nuevo", "observacion", "inactivo", "lista-negra".
`;