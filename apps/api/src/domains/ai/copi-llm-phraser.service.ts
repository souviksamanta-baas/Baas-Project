import { Injectable, Logger } from '@nestjs/common';

import { buildGreetingReply, hasGreeting, isUnclearCopiQuestion, unclearCopiReply } from './copi-intent-router';
import { resolveCopiModel } from './copi-model';
import {
  collectProductsFromToolResults,
  ensureCopiProductLinks,
} from './copi-product-link.util';
import type { CopiTokenUsage, CopiToolResult } from './copi.types';
import { CopiPolicyService } from './copi-policy.service';
import { OrganizationLlmCredentialsService } from './organization-llm-credentials.service';
import { buildCopiSystemPrompt } from './prompts/copi-prompt-composer';

@Injectable()
export class CopiLlmPhraserService {
  private readonly logger = new Logger(CopiLlmPhraserService.name);

  constructor(
    private readonly policyService: CopiPolicyService,
    private readonly llmCredentials: OrganizationLlmCredentialsService,
  ) {}

  async phraseAnswer(params: {
    enabled: boolean;
    history?: Array<{ body: string; role: 'owner' | 'assistant' | 'system' }>;
    locale: string;
    organizationId: string;
    ownerDisplayName?: string | null;
    ownerNotes?: string | null;
    question: string;
    tier?: 'basic' | 'pro';
    toolResults: CopiToolResult[];
  }): Promise<{ answer: string; tokenUsage: CopiTokenUsage }> {
    const alreadyGreeted = sessionAlreadyGreeted(params.history ?? []);
    const withLinks = (answer: string): string =>
      ensureCopiProductLinks(answer, collectProductsFromToolResults(params.toolResults));

    if (!params.enabled) {
      return {
        answer: withLinks(
          buildTemplateAnswer(
            params.question,
            params.toolResults,
            alreadyGreeted,
            params.ownerDisplayName,
          ),
        ),
        tokenUsage: this.policyService.emptyUsage(),
      };
    }

    const apiKey = await this.llmCredentials.getApiKeyForOrganization(params.organizationId);
    if (!apiKey) {
      this.logger.warn(
        'Copi phraser is using canned templates because no OpenAI API key is available. Natural replies require OPENAI_API_KEY or a provisioned org key.',
      );
      return {
        answer: withLinks(
          buildTemplateAnswer(
            params.question,
            params.toolResults,
            alreadyGreeted,
            params.ownerDisplayName,
          ),
        ),
        tokenUsage: this.policyService.emptyUsage(),
      };
    }

    const recentHistory = (params.history ?? []).slice(-6);
    const inputText = JSON.stringify({
      alreadyGreetedInSession: alreadyGreeted,
      history: recentHistory,
      locale: params.locale,
      ownerDisplayName: params.ownerDisplayName ?? null,
      ownerNotes: params.ownerNotes ?? null,
      question: params.question,
      toolResults: params.toolResults.map((result) => ({
        key: result.key,
        payload: result.payload,
        summary: result.summary,
      })),
    });

    const estimatedInput = this.policyService.estimateTokens(inputText);
    const budgetDecision = this.policyService.enforceTokenBudget({
      estimatedInputTokens: estimatedInput,
      estimatedOutputTokens: 500,
      // Pro orgs must not be capped by the Basic token budget (phraser used to hardcode basic).
      tier: params.tier ?? 'basic',
    });

    if (budgetDecision === 'policy_denied') {
      this.logger.warn(
        `Copi phraser skipped OpenAI due to Basic token budget (est. input=${estimatedInput}).`,
      );
      return {
        answer: 'Tu consulta supera el límite del plan Basic. Probá una pregunta más corta o activá Copi Pro.',
        tokenUsage: { inputTokens: estimatedInput, outputTokens: 0 },
      };
    }

    try {
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        body: JSON.stringify({
          max_tokens: 500,
          messages: [
            {
              content: buildCopiSystemPrompt('phraser'),
              role: 'system',
            },
            {
              content: inputText,
              role: 'user',
            },
          ],
          model: resolveCopiModel('phrase'),
          temperature: 0.35,
        }),
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        method: 'POST',
      });

      if (!response.ok) {
        const errorBody = await response.text().catch(() => '');
        this.logger.error(
          `Copi phraser OpenAI request failed (${response.status} ${response.statusText}); falling back to templates. ${errorBody.slice(0, 500)}`,
        );
        return {
          answer: withLinks(
            buildTemplateAnswer(
              params.question,
              params.toolResults,
              alreadyGreeted,
              params.ownerDisplayName,
            ),
          ),
          tokenUsage: this.policyService.emptyUsage(),
        };
      }

      const body = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };

      const rawAnswer =
        body.choices?.[0]?.message?.content?.trim() ||
        buildTemplateAnswer(
          params.question,
          params.toolResults,
          alreadyGreeted,
          params.ownerDisplayName,
        );
      const answer = await this.ensureSpanish({
        apiKey,
        fallback: buildTemplateAnswer(
          params.question,
          params.toolResults,
          alreadyGreeted,
          params.ownerDisplayName,
        ),
        text: rawAnswer,
      });

      return {
        answer: withLinks(answer),
        tokenUsage: {
          inputTokens: body.usage?.prompt_tokens ?? estimatedInput,
          outputTokens: body.usage?.completion_tokens ?? 0,
        },
      };
    } catch (error) {
      this.logger.error(
        `Copi phraser OpenAI request threw; falling back to templates. ${error instanceof Error ? error.message : String(error)}`,
      );
      return {
        answer: withLinks(
          buildTemplateAnswer(
            params.question,
            params.toolResults,
            alreadyGreeted,
            params.ownerDisplayName,
          ),
        ),
        tokenUsage: this.policyService.emptyUsage(),
      };
    }
  }

  /**
   * Turns the planner's internal clarify note into the one question the owner reads.
   * ownerNotes is a hint, never the chat text.
   */
  async phraseClarification(params: {
    enabled: boolean;
    organizationId: string;
    ownerNotes: string | null;
    question: string;
  }): Promise<{ answer: string; tokenUsage: CopiTokenUsage }> {
    const fallback = ownerFacingClarification(params.ownerNotes, params.question);
    if (!params.enabled) {
      return { answer: fallback, tokenUsage: this.policyService.emptyUsage() };
    }

    const apiKey = await this.llmCredentials.getApiKeyForOrganization(params.organizationId);
    if (!apiKey) {
      return { answer: fallback, tokenUsage: this.policyService.emptyUsage() };
    }

    const inputText = JSON.stringify({
      locale: 'es-AR',
      ownerMessage: params.question,
      plannerNote: params.ownerNotes,
    });

    try {
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        body: JSON.stringify({
          max_tokens: 180,
          messages: [
            { content: CLARIFICATION_SYSTEM_PROMPT, role: 'system' },
            { content: inputText, role: 'user' },
          ],
          model: resolveCopiModel('phrase'),
          temperature: 0.2,
        }),
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        method: 'POST',
      });

      if (!response.ok) {
        const errorBody = await response.text().catch(() => '');
        this.logger.error(
          `Copi clarification OpenAI failed (${response.status}); using a direct question. ${errorBody.slice(0, 400)}`,
        );
        return { answer: fallback, tokenUsage: this.policyService.emptyUsage() };
      }

      const body = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      const raw = body.choices?.[0]?.message?.content?.trim() ?? '';
      const spanish = await this.ensureSpanish({ apiKey, fallback, text: raw });
      const answer = spanish && !isInternalPlannerNote(spanish) && !isInvertedCopiAsk(spanish) ? spanish : fallback;
      return {
        answer,
        tokenUsage: {
          inputTokens: body.usage?.prompt_tokens ?? 0,
          outputTokens: body.usage?.completion_tokens ?? 0,
        },
      };
    } catch (error) {
      this.logger.error(
        `Copi clarification OpenAI threw; using a direct question. ${error instanceof Error ? error.message : String(error)}`,
      );
      return { answer: fallback, tokenUsage: this.policyService.emptyUsage() };
    }
  }

  /**
   * Drafts the exact WhatsApp text to send to a customer (Argentine Spanish),
   * using conversation + org-enabled system tools/capabilities. Returns only the message body.
   */
  async phraseCustomerWhatsAppReply(params: {
    capabilitiesPrompt: string;
    enabled: boolean;
    organizationId: string;
    question: string;
    tier?: 'basic' | 'pro';
    toolResults: CopiToolResult[];
  }): Promise<{ body: string; tokenUsage: CopiTokenUsage }> {
    const fallback = fallbackCustomerWhatsAppReply(params.toolResults);

    if (!params.enabled) {
      return { body: fallback, tokenUsage: this.policyService.emptyUsage() };
    }

    const apiKey = await this.llmCredentials.getApiKeyForOrganization(params.organizationId);
    if (!apiKey) {
      this.logger.warn(
        'Copi customer-reply draft is using a tool-based fallback because no OpenAI API key is available.',
      );
      return { body: fallback, tokenUsage: this.policyService.emptyUsage() };
    }

    const inputText = JSON.stringify({
      locale: 'es-AR',
      ownerRequest: params.question,
      task: 'customer_whatsapp_reply',
      toolResults: params.toolResults.map((result) => ({
        key: result.key,
        payload: result.payload,
        summary: result.summary,
      })),
    });

    const estimatedInput = this.policyService.estimateTokens(
      `${params.capabilitiesPrompt}\n${inputText}`,
    );
    const budgetDecision = this.policyService.enforceTokenBudget({
      estimatedInputTokens: estimatedInput,
      estimatedOutputTokens: 400,
      tier: params.tier ?? 'basic',
    });
    if (budgetDecision === 'policy_denied') {
      return { body: fallback, tokenUsage: { inputTokens: estimatedInput, outputTokens: 0 } };
    }

    try {
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        body: JSON.stringify({
          max_tokens: 400,
          messages: [
            {
              content: [
                'Sos Copi. Redactás el mensaje EXACTO que el negocio enviará al cliente por WhatsApp.',
                'Idioma: español rioplatense (Argentina). Natural, claro, breve. Nunca inglés, aunque el cliente haya escrito en inglés.',
                params.capabilitiesPrompt,
                'Usá hechos de toolResults (hilo, productos, agenda, presupuestos, etc.). No inventes stock, precios ni disponibilidad.',
                'Si hay productos relevantes, mencionalos con stock y precio cuando estén en toolResults.',
                'Si el cliente pide un turno/cita/degustación y la agenda está habilitada, ofrecé coordinarlo y pedí día/horario (nunca digas que no hay sistema de turnos).',
                'Si pide presupuesto y está habilitado, ofrecé armarlo y pedí lo que falte.',
                'Si no hay match de productos cuando corresponde, pedí una aclaración amable sin inventar catálogo.',
                'NO empieces con saludo (Hola / Buenos días / Buenas tardes / Buenas noches): el sistema puede anteponer uno.',
                'NO escribas para el dueño. NO digas “te propongo” ni “¿confirmo?” ni “¿lo envío?”.',
                'NO digas al cliente que ya creaste turnos, tareas o presupuestos internos.',
                'NO uses markdown de productos [[product:...]].',
                'Devolvé ÚNICAMENTE el texto del mensaje al cliente, sin comillas envolventes ni prefijos.',
              ].join('\n'),
              role: 'system',
            },
            {
              content: inputText,
              role: 'user',
            },
          ],
          model: resolveCopiModel('whatsapp_draft'),
          temperature: 0.4,
        }),
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        method: 'POST',
      });

      if (!response.ok) {
        const errorBody = await response.text().catch(() => '');
        this.logger.error(
          `Copi customer-reply OpenAI failed (${response.status}); using fallback. ${errorBody.slice(0, 400)}`,
        );
        return { body: fallback, tokenUsage: this.policyService.emptyUsage() };
      }

      const body = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      const drafted = body.choices?.[0]?.message?.content?.trim() || fallback;
      const spanish = await this.ensureSpanish({
        apiKey,
        fallback,
        text: drafted.replace(/^['«"]+|['»"]+$/g, '').trim() || fallback,
      });
      return {
        body: spanish,
        tokenUsage: {
          inputTokens: body.usage?.prompt_tokens ?? estimatedInput,
          outputTokens: body.usage?.completion_tokens ?? 0,
        },
      };
    } catch (error) {
      this.logger.error(
        `Copi customer-reply OpenAI threw; using fallback. ${error instanceof Error ? error.message : String(error)}`,
      );
      return { body: fallback, tokenUsage: this.policyService.emptyUsage() };
    }
  }

  private async ensureSpanish(params: { apiKey: string; fallback: string; text: string }): Promise<string> {
    const text = params.text.trim();
    if (!text || !looksLikeEnglishCopiReply(text)) return text || params.fallback;
    try {
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        body: JSON.stringify({
          max_tokens: 400,
          messages: [
            {
              content:
                'Traducí el texto al español rioplatense (voseo). Devolvé solo la traducción. Nunca dejes la respuesta en inglés.',
              role: 'system',
            },
            { content: text, role: 'user' },
          ],
          model: resolveCopiModel('phrase'),
          temperature: 0,
        }),
        headers: {
          Authorization: `Bearer ${params.apiKey}`,
          'Content-Type': 'application/json',
        },
        method: 'POST',
      });
      if (!response.ok) return params.fallback;
      const body = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
      const rewritten = body.choices?.[0]?.message?.content?.trim() ?? '';
      if (rewritten && !looksLikeEnglishCopiReply(rewritten)) return rewritten;
    } catch (error) {
      this.logger.warn(
        `Copi could not rewrite an English reply into Spanish. ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    return params.fallback;
  }
}

function fallbackCustomerWhatsAppReply(toolResults: CopiToolResult[]): string {
  const findProduct = toolResults.find((result) => result.key === 'find_product');
  const products = Array.isArray(findProduct?.payload?.products)
    ? (findProduct?.payload?.products as Array<{
        name?: string;
        quantityOnHand?: number;
        unitPriceCents?: number;
      }>)
    : [];
  if (products.length > 0) {
    const lines = products.slice(0, 8).map((product) => {
      const name = String(product.name ?? 'Producto').trim();
      const stock =
        typeof product.quantityOnHand === 'number' ? `${product.quantityOnHand} u.` : 'stock n/d';
      const price =
        typeof product.unitPriceCents === 'number'
          ? `$${(product.unitPriceCents / 100).toLocaleString('es-AR', {
              maximumFractionDigits: 2,
              minimumFractionDigits: 0,
            })}`
          : '';
      return `• ${name} — ${stock}${price ? ` — ${price}` : ''}`;
    });
    return ['Según nuestro stock:', ...lines, '¿Te interesa alguno?'].join('\n');
  }

  const appointments = toolResults.find(
    (result) => result.key === 'appointments_today' || result.key === 'appointments_upcoming',
  );
  if (appointments && appointments.payload.enabled !== false) {
    return 'Claro, podemos coordinar un turno. ¿Qué día y horario te viene bien?';
  }

  const presupuestos = toolResults.find(
    (result) => result.key === 'list_presupuestos' || result.key === 'analyze_presupuesto',
  );
  if (presupuestos) {
    return 'Dale, te armo un presupuesto. Decime qué productos o cantidades necesitás.';
  }

  return 'Gracias por tu mensaje. Enseguida te paso la información que pediste.';
}

const CLARIFICATION_SYSTEM_PROMPT = `You write the one message Copi says to the business owner when a detail is missing.
Copi is the one who needs the fact. Ask the owner for it in one short Argentine Spanish question.
Good: "¿Cómo se llama el alojamiento?" or "En la foto no veo el precio. ¿Cuánto sale?"
Bad: "Necesitás que te pase el nombre" or "¿Qué datos necesitás que saque de la foto?". Never flip it so the owner needs Copi to hand them the data.
Never say "el propietario", "el mensaje del propietario", or start with "Preguntar".
If the photo context already has the name, price, or capacity, do not ask for that field.
The question is always in Spanish. Never English.
Return only the message. No quotes. No JSON.`;

export function looksLikeEnglishCopiReply(text: string): boolean {
  const sample = text.trim();
  if (sample.length < 16) return false;
  if (/[¿¡áéíóúñ]/i.test(sample)) return false;
  const spanish = sample.match(
    /\b(el|la|los|las|que|para|con|una|del|por|hola|gracias|decime|servicio|listo|precio|reserva|foto|alojamiento|necesito|quiero|buenas|buenos)\b/gi,
  );
  if ((spanish?.length ?? 0) >= 2) return false;
  const english = sample.match(
    /\b(the|you|your|what|please|here|this|that|with|from|would|should|hello|thanks|could|about|which|where|when|have|don't|can't|sure|update|updated|created|reservation|booking|customer|message|let|help|need|want)\b/gi,
  );
  return (english?.length ?? 0) >= 2;
}

export function isInvertedCopiAsk(text: string): boolean {
  const normalized = text
    .toLocaleLowerCase('es-AR')
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
  return (
    /necesit[aá]s que te /.test(normalized) ||
    /quer[eé]s que te (pase|saque|diga)/.test(normalized) ||
    /que datos especificos necesit/.test(normalized)
  );
}

export function isInternalPlannerNote(text: string): boolean {
  const normalized = text
    .toLocaleLowerCase('es-AR')
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
  return (
    /\b(propietario|preguntar que|el mensaje del)\b/.test(normalized) ||
    /^\s*(preguntar|ask|decirle que)\b/.test(normalized)
  );
}

/** Local question when the phraser is unavailable or the note is still an instruction. */
export function ownerFacingClarification(notes: string | null, question: string): string {
  const trimmed = notes?.trim() ?? '';
  if (trimmed && !isInternalPlannerNote(trimmed) && !isInvertedCopiAsk(trimmed) && /[¿?]/.test(trimmed)) {
    return trimmed;
  }

  const source = `${question}\n${trimmed}`
    .toLocaleLowerCase('es-AR')
    .normalize('NFD')
    .replace(/\p{M}/gu, '');

  if (/\bservicios?\b/.test(source) && /\b(crea\w*|nuevo|nueva|guarda\w*|alta)\b/.test(source)) {
    return 'Dale. Para crear el servicio necesito el nombre y, si querés, el precio y la duración.';
  }
  if (/\b(foto|imagen)\b/.test(source) && /\b(analiz|sac|datos|lee)\b/.test(source)) {
    return 'No pude leer datos claros de la foto. ¿Me la volvés a mandar?';
  }
  if (/\b(habitacion|cabana|alojamiento|complejo)\b/.test(source)) {
    return 'Dale. Para crearlo necesito el nombre y, si querés, el precio y la capacidad.';
  }
  if (/\b(reputacion|lista negra|favorito|crm)\b/.test(source)) {
    return 'Dale. Decime el cliente y la reputación: favorito, habitual, nuevo, observación, inactivo o lista negra.';
  }
  if (/\b(reserva|turno)\b/.test(source) && /\bservicio/.test(source)) {
    return 'Dale. Para la reserva decime el cliente, el servicio y el día.';
  }
  return 'Contame un poco más así lo hago bien.';
}

function sessionAlreadyGreeted(
  history: Array<{ body: string; role: 'owner' | 'assistant' | 'system' }>,
): boolean {
  return history.some((message) => {
    if (message.role !== 'assistant') {
      return false;
    }

    return /¡?(hola|buen d[ií]a|buenas tardes|buenas noches)/i.test(message.body);
  });
}

function buildTemplateAnswer(
  question: string,
  toolResults: CopiToolResult[],
  alreadyGreeted: boolean,
  ownerDisplayName?: string | null,
): string {
  const body = toolResults.map((result) => result.summary).join('\n\n');
  if (!body) {
    if (isUnclearCopiQuestion(question)) {
      return unclearCopiReply();
    }
    if (alreadyGreeted || !hasGreeting(question)) {
      return 'No encontré datos para esa consulta. Podés preguntarme por atención del día, ventas, stock, vencimientos de lote, conversaciones o seguimientos.';
    }
  }

  if (alreadyGreeted || !hasGreeting(question)) {
    return body;
  }

  const greeting = buildGreetingReply(question, new Date(), ownerDisplayName);
  return [greeting, body].filter(Boolean).join('\n\n');
}
