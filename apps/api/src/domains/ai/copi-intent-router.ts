import {
  mentionsCrmIntent,
  mentionsHospitalityWrite,
  mentionsLodgingIntent,
  mentionsServicesIntent,
} from './copi-hospitality';
import type { CopiToolName } from './copi.types';

const SALES_PATTERN =
  /\b(sale|sales|venta|ventas|factur|ingreso|cobr|ganancia|ganancias|vend(?:i|í|e|é|o|ó|a|á|io|ió|imos|iste|ieron|iendo|ido|ida|idas|idos)?)\b/;
const MESSAGE_PATTERN = /\b(message|messages|chat|chats|inbox|mensaje|mensajes)\b/;
const ATTENTION_PATTERN =
  /\b(atencion|attention|prioridad|resumen del dia|que necesita mi atencion|needs? my attention)\b/;
const CUMULATIVE_SALES_PATTERN =
  /\b(hasta hoy|hasta ahora|todo lo que|todos? los?|todas? las?|historico|historial|acumulad|desde siempre|en total|en general)\b/;
const SALES_DETAIL_PATTERN =
  /\b(lista|listado|detalles?|detallado|desglose|precios?|con precios|item por item|producto por producto|cuales son|que productos|cantidad de cada|mas detalles|mas info|necesitaria|necesito mas|ampliame|mostrame|ganancias por)\b/;
const SALES_COUNT_PATTERN = /\b(cuant[oa]s?|numero)\b/;
const FOLLOW_UP_DETAIL_PATTERN =
  /\b(mas detalles|detalles|mas info|cuales son|que productos|cantidad de cada|necesitaria|necesito mas|amplia|mostrame|de esas|de esos|de eso)\b/;
const PRODUCT_EXPIRY_PATTERN =
  /\b(vencimiento|vencimientos|fecha de venc|caduc|caduca|caducidad|proxim[oa]s? a vencer)\b/;
const APPOINTMENT_PATTERN =
  /\b(turno|turnos|cita|citas|agenda|reserva|reservas|appointment|appointments)\b/;
const GREETING_PATTERN =
  /\b(hola|buenas|buen dia|buenos dias|buenas tardes|buenas noches|que tal|como va|como andas)\b/;

/** Kept for rule-based fallback tool names/descriptions; LLM uses COPI_TOOLS_PROMPT. */
export const COPI_TOOL_CATALOG: Array<{ description: string; name: CopiToolName }> = [
  { description: 'Mensajes entrantes de hoy', name: 'messages_today' },
  { description: 'Productos con stock bajo', name: 'low_stock' },
  { description: 'Seguimientos/tareas pendientes', name: 'pending_follow_ups' },
  {
    description:
      'Ventas acumuladas o de un periodo amplio (semana, hasta hoy, cuántas ventas, historial, follow-ups pidiendo detalle de ventas).',
    name: 'sales_summary',
  },
  { description: 'Ventas solo de hoy (el día de hoy)', name: 'sales_today' },
  { description: 'Ventas solo de ayer', name: 'sales_yesterday' },
  { description: 'Conversaciones abiertas', name: 'open_conversations' },
  { description: 'Borradores de IA pendientes', name: 'pending_ai_drafts' },
  { description: 'Resumen del catálogo de productos', name: 'products_overview' },
  { description: 'Resumen general de atención del día', name: 'attention_summary' },
  {
    description:
      'Lotes de inventario con fecha de vencimiento (hoy, próximos, o el más cercano).',
    name: 'expiring_lots',
  },
  { description: 'Listado de tareas/seguimientos', name: 'tasks_overview' },
  { description: 'Tareas que vencen hoy', name: 'tasks_due_today' },
  { description: 'Tareas atrasadas', name: 'tasks_overdue' },
  { description: 'Tareas filtradas por contacto/cliente', name: 'tasks_by_contact' },
  { description: 'Mis tareas asignadas', name: 'my_tasks' },
  { description: 'Integrantes del equipo', name: 'staff_roster' },
  {
    description: 'Próximos turnos (agenda) — para preguntas sobre turnos/citas/horarios.',
    name: 'appointments_upcoming',
  },
  {
    description: 'Turnos de hoy (agenda del día).',
    name: 'appointments_today',
  },
  { description: 'Buscar un producto por nombre o SKU', name: 'find_product' },
  { description: 'Saldos e movimientos de caja del día', name: 'cash_day' },
  { description: 'Reporte de caja por rango de fechas', name: 'cash_report' },
  { description: 'Hilo reciente de una conversación de WhatsApp', name: 'conversation_thread' },
  { description: 'Listar presupuestos recientes', name: 'list_presupuestos' },
  { description: 'Analizar un presupuesto (totales / estado)', name: 'analyze_presupuesto' },
  {
    description:
      'Alojamiento: unidades, complejos, huéspedes, llegadas de hoy y estadías. Para habitación, cabaña, check-in, ocupación.',
    name: 'lodging_overview',
  },
  {
    description:
      'Servicios: catálogo, equipo, espacios y reservas. Para turnos de servicio, prestadores y comisiones.',
    name: 'services_overview',
  },
  {
    description:
      'CRM de clientes: origen (huésped, servicios, compras), índice, favoritos y lista negra.',
    name: 'crm_clients',
  },
];

export type CopiConversationTurn = {
  body: string;
  role: 'owner' | 'assistant' | 'system';
};

export function normalizeCopiQuestion(question: string): string {
  return question
    .toLocaleLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
}

function mentionsTaskIntent(normalizedQuestion: string): boolean {
  return /\b(task|tasks|follow|follow-up|followup|seguimiento|seguimientos|tarea|tareas)\b/.test(
    normalizedQuestion,
  );
}

export function getPriorOwnerQuestion(history: CopiConversationTurn[] = []): string | undefined {
  for (let index = history.length - 1; index >= 0; index -= 1) {
    if (history[index]?.role === 'owner') {
      return history[index]?.body;
    }
  }

  return undefined;
}

export function buildIntentQuestion(question: string, history: CopiConversationTurn[] = []): string {
  const prior = getPriorOwnerQuestion(history);
  if (!prior) {
    return question;
  }

  return `${question}\n\n(Contexto previo del dueño: ${prior})`;
}

export function selectCopiTools(
  question: string,
  history: CopiConversationTurn[] = [],
): CopiToolName[] {
  const normalized = normalizeCopiQuestion(question);
  const prior = getPriorOwnerQuestion(history);
  const priorNormalized = prior ? normalizeCopiQuestion(prior) : '';
  const tools = new Set<CopiToolName>();
  const priorWasSales = Boolean(prior && isSalesRelatedQuestion(prior));
  const followUpDetail = isSalesFollowUpDetail(question, history) && priorWasSales;
  const asksSales =
    isSalesRelatedQuestion(question) ||
    followUpDetail ||
    (/\b(lista|detalle|detalles|detallado|productos?|items?|precios?|total)\b/.test(normalized) &&
      /\b(ayer|hoy|semana|hasta)\b/.test(normalized) &&
      /\bvend/.test(normalized));
  const asksMessages = MESSAGE_PATTERN.test(normalized);
  const wantsCumulativeSales =
    CUMULATIVE_SALES_PATTERN.test(normalized) ||
    (followUpDetail && CUMULATIVE_SALES_PATTERN.test(priorNormalized));

  if (asksSales) {
    const periodSource = followUpDetail ? `${priorNormalized} ${normalized}` : normalized;
    if (/\b(ayer|yesterday)\b/.test(periodSource)) {
      tools.add('sales_yesterday');
    } else if (wantsCumulativeSales || /\bhasta\b/.test(periodSource)) {
      tools.add('sales_summary');
    } else if (/\b(hoy|today)\b/.test(periodSource) && !followUpDetail) {
      tools.add('sales_today');
    } else {
      tools.add('sales_summary');
    }
  }

  if (asksMessages) {
    tools.add('messages_today');
  }

  const wantsMutation = detectProActionIntent(question);
  // "creas una tarea … para agregar stock" is a task mutation, not an inventory query.
  if (
    /\b(low stock|stock|inventory|reorder|bajo stock|inventario)\b/.test(normalized) &&
    !(wantsMutation && mentionsTaskIntent(normalized))
  ) {
    tools.add('low_stock');
    tools.add('products_overview');
  }

  if (/\b(busca|buscar|encontre|encontrar|producto)\b/.test(normalized) && !wantsMutation) {
    tools.add('find_product');
  }

  if (/\b(caja|efectivo|saldo de caja|movimientos de caja)\b/.test(normalized)) {
    if (/\b(semana|rango|desde|hasta|reporte)\b/.test(normalized)) {
      tools.add('cash_report');
    } else {
      tools.add('cash_day');
    }
  }

  if (
    /\b(hilo|thread|esta conversacion|este chat|mensajes del chat)\b/.test(normalized)
  ) {
    tools.add('conversation_thread');
  }

  if (/\b(presupuesto|presupuestos)\b/.test(normalized) && !wantsMutation) {
    if (/\b(analiz|detalle|totales?)\b/.test(normalized)) {
      tools.add('analyze_presupuesto');
    } else {
      tools.add('list_presupuestos');
    }
  }

  if (/\b(conversation|conversacion|conversaciones|abiert)\b/.test(normalized)) {
    tools.add('open_conversations');
  }

  if (
    /\b(draft|borrador|borradores|ai draft)\b/.test(normalized) ||
    wantsPendingDraftsList(question, history)
  ) {
    tools.add('pending_ai_drafts');
  }

  if (ATTENTION_PATTERN.test(normalized)) {
    tools.add('attention_summary');
  }

  const mentionsTask = mentionsTaskIntent(normalized);
  const asksProductExpiry =
    PRODUCT_EXPIRY_PATTERN.test(normalized) ||
    (/\b(vence|vencen|vencer)\b/.test(normalized) && !mentionsTask);

  if (asksProductExpiry) {
    tools.add('expiring_lots');
  }

  if (mentionsTask && !wantsMutation) {
    tools.add('tasks_overview');
  }

  if (
    /\b((tarea|tareas|seguimiento).*(vence|vencen|due)|due today)\b/.test(normalized) ||
    (/\b(vence hoy|hoy vence)\b/.test(normalized) && mentionsTask)
  ) {
    tools.add('tasks_due_today');
  }

  if (/\b(atrasad|overdue|vencid)\b/.test(normalized) && mentionsTask) {
    tools.add('tasks_overdue');
  }

  if (/\b(asignad|my task|mis tarea)\b/.test(normalized)) {
    tools.add('my_tasks');
  }

  const asksLodging = mentionsLodgingIntent(normalized);
  const asksServices = mentionsServicesIntent(normalized);
  const asksCrm = mentionsCrmIntent(normalized);
  if (!wantsMutation && asksLodging) tools.add('lodging_overview');
  if (!wantsMutation && asksServices) tools.add('services_overview');
  if (!wantsMutation && asksCrm) tools.add('crm_clients');

  if (
    /\b(staff|emplead|asignar a)\b/.test(normalized) ||
    (/\bequipo\b/.test(normalized) && !asksServices)
  ) {
    tools.add('staff_roster');
  }

  if (/\b(contact|cliente|clienta|contacto)\b/.test(normalized) && mentionsTask) {
    tools.add('tasks_by_contact');
  }

  const asksAppointments = APPOINTMENT_PATTERN.test(normalized);
  if (asksAppointments && !wantsMutation && !asksLodging && !asksServices) {
    if (/\b(hoy|today)\b/.test(normalized)) {
      tools.add('appointments_today');
    } else {
      tools.add('appointments_upcoming');
    }
  }

  if (
    /\b(buscar|busc[aá]|encontr[aá]|hay|ten[eé]s|tenemos)\b/.test(normalized) &&
    /\b(producto|sku)\b/.test(normalized)
  ) {
    tools.add('find_product');
  }

  if (/\b(caja|efectivo|saldo)\b/.test(normalized) && !wantsMutation) {
    if (/\b(semana|reporte|desde|hasta|rango)\b/.test(normalized)) {
      tools.add('cash_report');
    } else {
      tools.add('cash_day');
    }
  }

  if (
    /\b(presupuesto|presupuestos)\b/.test(normalized) &&
    !wantsMutation &&
    !/\bventas?\b/.test(normalized)
  ) {
    if (/\b(analiz|detalle|desglose|PRES-)\b/i.test(question)) {
      tools.add('analyze_presupuesto');
    } else {
      tools.add('list_presupuestos');
    }
  }

  if (
    /\b(hilo|thread|conversacion)\b/.test(normalized) &&
    /\b(mensaje|chat|whatsapp)\b/.test(normalized)
  ) {
    tools.add('conversation_thread');
  }

  return Array.from(tools);
}

/**
 * True for empty / gibberish / tiny messages that should not trigger default
 * business-summary tools (e.g. “Das”, “asdf”).
 */
export function isUnclearCopiQuestion(question: string): boolean {
  const trimmed = question.trim();
  if (!trimmed) {
    return true;
  }

  const normalized = normalizeCopiQuestion(trimmed)
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized) {
    return true;
  }

  if (GREETING_PATTERN.test(normalized)) {
    return false;
  }

  const knownShort =
    /^(si|sí|no|ok|okay|dale|listo|gracias|copi|hola|stock|ventas?|tareas?|ayuda)$/;
  if (knownShort.test(normalized)) {
    return false;
  }

  const words = normalized.split(/\s+/).filter(Boolean);
  if (words.length === 1 && (words[0]?.length ?? 0) <= 4) {
    return true;
  }

  // Mostly non-letters or a single nonsense token without business intent cues.
  const letters = normalized.replace(/[^a-zñ]/g, '');
  if (letters.length > 0 && letters.length <= 3 && words.length <= 2) {
    return true;
  }

  return false;
}

export function unclearCopiReply(): string {
  return 'No entendí ese mensaje. ¿Podés reformularlo? Por ejemplo: ventas de hoy, stock bajo, o crear una tarea.';
}

export function isSalesRelatedQuestion(question: string): boolean {
  const normalized = normalizeCopiQuestion(question);
  return SALES_PATTERN.test(normalized) || /\bpresupuest/.test(normalized);
}

function isShortAffirmative(question: string): boolean {
  const normalized = normalizeCopiQuestion(question)
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return /^(si|sip|sep|ok|okay|dale|claro|va|bueno|perfecto|listo|por favor|dale si|si por favor|si dale|si gracias|confirmo|confirmalo|envialo|mandalo|manda)$/.test(
    normalized,
  );
}

export function isCopiActionAffirmative(question: string): boolean {
  if (isShortAffirmative(question)) {
    return true;
  }
  const normalized = normalizeCopiQuestion(question)
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // "sí, enviálo" / "dale, confirmá el envío" / "sí al mensaje, no a la tarea"
  if (
    /\b(no\s+(es|quiero|crees?).{0,20}tarea|no\s+a\s+la\s+tarea)\b/.test(normalized) &&
    /\b(si|dale|ok|envi|mand|confirm)\b/.test(normalized)
  ) {
    return true;
  }
  return /^(si|dale|ok|okay|listo|claro).{0,40}\b(envi[aá]|mand[aá]|confirm|mensaje|respuesta|envio)\b/.test(
    normalized,
  );
}

export function isCopiActionNegative(question: string): boolean {
  const normalized = normalizeCopiQuestion(question)
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Mixed: affirming the WhatsApp send while rejecting a task is not a full cancel.
  if (
    /\b(si|dale|ok|envi|mand|confirm)\b/.test(normalized) &&
    /\b(mensaje|envio|envi[aá]|respuesta|whatsapp)\b/.test(normalized)
  ) {
    return false;
  }

  return /^(no|nop|nope|nel|cancel[aeá]|cancelalo|cancelar|mejor no|no envies|no mandes|no gracias|ahora no|no lo envies|no lo mandes|no confirmes)$/.test(
    normalized,
  );
}

/** True when the owner is refining a proposed WhatsApp reply (not creating a task). */
export function isCustomerReplyFollowUp(
  question: string,
  history: CopiConversationTurn[] = [],
): boolean {
  if (wantsExplicitCreateTask(question)) {
    return false;
  }
  if (isInboxCustomerReplyDraftRequest(question)) {
    return true;
  }
  if (lastAssistantProposedCustomerReply(history)) {
    return true;
  }
  const normalized = normalizeCopiQuestion(question);
  return (
    /\b(reform[aá]|reformul|correg[ií]|cambiá|cambia|agreg[aá]|agrega|inclu[ií]|incluye)\b/.test(
      normalized,
    ) && /\b(respuesta|mensaje|whatsapp|texto|envio|propuesta)\b/.test(normalized)
  );
}

/**
 * Inbox / Asignar-a-Copi style prompts that ask Copi to draft a customer WhatsApp reply.
 * These must never be treated as confirmation of a pending send.
 */
export function isInboxCustomerReplyDraftRequest(question: string): boolean {
  const normalized = normalizeCopiQuestion(question);
  return (
    /\brespond[eé]\s+al\s+cliente\b/.test(normalized) ||
    /\brespond[eé]\s+por\s+whatsapp\b/.test(normalized) ||
    /\bmensaje\s+seleccionado\b/.test(normalized) ||
    /\bmensaje\s+del\s+cliente\b/.test(normalized) ||
    /\binstrucciones\s+del\s+dueño\b/.test(normalized)
  );
}

export function wantsExplicitCreateTask(question: string): boolean {
  const normalized = normalizeCopiQuestion(question);
  if (
    /\b(no\s+es\s+(una\s+)?tarea|no\s+quiero\s+(una\s+)?tarea|sin\s+tarea|no\s+a\s+la\s+tarea)\b/.test(
      normalized,
    )
  ) {
    return false;
  }
  return (
    /\b(?:asign\w*|assign\w*)\s+(?:una\s+|a\s+)?(?:nueva\s+)?(?:tarea|task|seguimiento)\b/.test(
      normalized,
    ) ||
    (/\btareas?\b/.test(normalized) &&
      /\b(crea|crear|creas|creame|necesito\s+que\s+creas?|recorda|recordar|anota|anotar)\b/.test(
        normalized,
      )) ||
    /\b(haceme|haga|hagan)\s+(una\s+)?tarea\b/.test(normalized)
  );
}

function lastAssistantProposedCustomerReply(history: CopiConversationTurn[]): boolean {
  for (let index = history.length - 1; index >= 0; index -= 1) {
    if (history[index]?.role !== 'assistant') {
      continue;
    }
    const normalized = normalizeCopiQuestion(history[index]?.body ?? '');
    return (
      /\b(confirmo el envio|enviar este mensaje al cliente|por whatsapp)\b/.test(normalized) ||
      /\bte propongo enviar\b/.test(normalized)
    );
  }
  return false;
}

export function wantsPendingDraftsList(
  question: string,
  history: CopiConversationTurn[] = [],
): boolean {
  const normalized = normalizeCopiQuestion(question);
  const asksList =
    /\b(mostrame|mostra|list[aá]|cuales|cuáles|ver todos|todo|detalle|detalles)\b/.test(
      normalized,
    );
  if (!asksList && !/\b(draft|borrador|borradores)\b/.test(normalized)) {
    return false;
  }
  if (/\b(draft|borrador|borradores)\b/.test(normalized)) {
    return true;
  }
  return lastAssistantMentionedPendingDrafts(history);
}

function lastAssistantMentionedPendingDrafts(history: CopiConversationTurn[]): boolean {
  for (let index = history.length - 1; index >= 0; index -= 1) {
    if (history[index]?.role !== 'assistant') {
      continue;
    }
    const normalized = normalizeCopiQuestion(history[index]?.body ?? '');
    return /\b(borrador|borradores|draft)\b/.test(normalized);
  }
  return false;
}

function lastAssistantOfferedSalesDetails(history: CopiConversationTurn[]): boolean {
  for (let index = history.length - 1; index >= 0; index -= 1) {
    if (history[index]?.role !== 'assistant') {
      continue;
    }

    const normalized = normalizeCopiQuestion(history[index]?.body ?? '');
    return /\b(mas detalles|detalle(s)?|list(e|ar|a)|productos?|desglose|queres (ver|que)|te gustaria|mostrarte|ver el detalle)\b/.test(
      normalized,
    );
  }

  return false;
}

/** True when the owner is asking for a sales breakdown / product list (including short “sí”). */
export function isSalesFollowUpDetail(
  question: string,
  history: CopiConversationTurn[] = [],
): boolean {
  if (FOLLOW_UP_DETAIL_PATTERN.test(normalizeCopiQuestion(question))) {
    return true;
  }

  if (!isShortAffirmative(question)) {
    return false;
  }

  const prior = getPriorOwnerQuestion(history);
  return Boolean(
    (prior && isSalesRelatedQuestion(prior)) || lastAssistantOfferedSalesDetails(history),
  );
}

export function detectProActionIntent(question: string): boolean {
  const normalized = normalizeCopiQuestion(question);
  // Keep conjugations in sync with inferCopiActionType / copi-task-parse
  // ("creas una tarea", "asigna una tarea…", "necesito que crees…", "creame…", "anotá…").
  // Use asign\w*|assign\w* so "asigna"/"asignar"/"asigname" match (plain "asign" does not:
  // there is no word boundary between "asign" and the trailing "a").
  return (
    /\b(creas?|crear|creame|crees?|asign\w*|assign\w*|marca|marcar|complet|cancel|pospon|snooze|recorda|recordar|recordame|avisame|anota|anotar|reagenda|reagendar|reprograma|reprogramar|reservar|reservame|agregar|sumar|reponer|registra|registrar|llevame|abr[ií]|abrir|guardar|guarda|respond[eé]|responder|respuesta|contest[aá]|contestar)\b/.test(
      normalized,
    ) ||
    /\bnecesito\s+que\s+creas?\b/.test(normalized) ||
    /\b(haceme|haga|hagan)\s+(una\s+)?tarea\b/.test(normalized) ||
    /\b(agenda(r|me)?|programa(r|me)?)\s+(un|una)?\s*(turno|cita)\b/.test(normalized) ||
    /\b(ingreso|egreso|gasto)\b/.test(normalized) ||
    /\b(ticket|soporte)\b/.test(normalized) ||
    (mentionsHospitalityWrite(normalized) &&
      /\b(pone|poner|actualiz\w*|cambi\w*|desactiv\w*|cobr\w*|carg\w*|marc\w*|reserva|reservar|reservame|agrega|agregar|agregame|crea|crear|creame|guarda|guardar|public\w*|alta)\b/.test(
        normalized,
      ))
  );
}

export function mentionsAppointmentIntent(question: string): boolean {
  return APPOINTMENT_PATTERN.test(normalizeCopiQuestion(question));
}

export function wantsDetailedSalesList(
  question: string,
  history: CopiConversationTurn[] = [],
): boolean {
  if (wantsSalesCountOnly(question, history)) {
    return false;
  }

  const normalized = normalizeCopiQuestion(question);
  if (SALES_DETAIL_PATTERN.test(normalized) || isSalesFollowUpDetail(question, history)) {
    return true;
  }

  return /\b(lista de (todo|todos|productos)|haceme la lista|mandame la lista)\b/.test(normalized);
}

export function wantsSalesCountOnly(
  question: string,
  history: CopiConversationTurn[] = [],
): boolean {
  const normalized = normalizeCopiQuestion(question);
  if (wantsDetailedSalesListWithoutCountGuard(question) || isSalesFollowUpDetail(question, history)) {
    return false;
  }

  if (/\bcantidad de cada\b/.test(normalized)) {
    return false;
  }

  // "cuánta cantidad" in a follow-up about products is detail, not "how many sales"
  if (/\bcuant[oa]s?\s+cantidad\b/.test(normalized)) {
    return false;
  }

  return SALES_COUNT_PATTERN.test(normalized);
}

function wantsDetailedSalesListWithoutCountGuard(question: string): boolean {
  const normalized = normalizeCopiQuestion(question);
  return (
    SALES_DETAIL_PATTERN.test(normalized) ||
    /\b(lista de (todo|todos|productos)|haceme la lista|mandame la lista)\b/.test(normalized)
  );
}

export function extractSalesProductFilter(
  question: string,
  history: CopiConversationTurn[] = [],
): string | null {
  const prior = getPriorOwnerQuestion(history);
  const combined = normalizeCopiQuestion(`${prior ?? ''} ${question}`);
  if (/\bgranel\b/.test(combined)) {
    return 'granel';
  }

  return null;
}

export function hasGreeting(question: string): boolean {
  return GREETING_PATTERN.test(normalizeCopiQuestion(question));
}

export function ownerFirstName(fullName: string | null | undefined): string | null {
  const trimmed = fullName?.trim();
  if (!trimmed) {
    return null;
  }

  const first = trimmed.split(/\s+/)[0]?.trim();
  return first || null;
}

export function buildGreetingReply(
  question: string,
  now = new Date(),
  ownerName?: string | null,
): string | null {
  if (!hasGreeting(question)) {
    return null;
  }

  const name = ownerFirstName(ownerName);
  const named = name ? `, ${name}` : '';
  const normalized = normalizeCopiQuestion(question);
  if (/\bbuenas noches\b/.test(normalized)) {
    return `¡Buenas noches${named}!`;
  }
  if (/\bbuenas tardes\b/.test(normalized)) {
    return `¡Buenas tardes${named}!`;
  }
  if (/\b(buen dia|buenos dias)\b/.test(normalized)) {
    return `¡Buen día${named}!`;
  }
  if (/\bhola\b/.test(normalized)) {
    if (name) {
      return `¡Hola, ${name}!`;
    }
    const hour = now.getHours();
    if (hour >= 20 || hour < 5) {
      return '¡Hola! Buenas noches.';
    }
    if (hour >= 13) {
      return '¡Hola! Buenas tardes.';
    }
    return '¡Hola! Buen día.';
  }

  return name ? `¡Hola, ${name}!` : '¡Hola!';
}

export function isCumulativeSalesQuestion(
  question: string,
  history: CopiConversationTurn[] = [],
): boolean {
  const prior = getPriorOwnerQuestion(history);
  const combined = normalizeCopiQuestion(`${prior ?? ''} ${question}`);
  return CUMULATIVE_SALES_PATTERN.test(combined);
}

export function sanitizeSelectedTools(tools: unknown): CopiToolName[] {
  const allowed = new Set(COPI_TOOL_CATALOG.map((tool) => tool.name));
  if (!Array.isArray(tools)) {
    return [];
  }

  const unique = new Set<CopiToolName>();
  for (const tool of tools) {
    if (typeof tool === 'string' && allowed.has(tool as CopiToolName)) {
      unique.add(tool as CopiToolName);
    }
  }

  return Array.from(unique);
}
