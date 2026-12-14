import { describe, expect, it } from 'vitest';

import { inferCopiActionType } from '../src/domains/ai/copi-action.service';
import { parseCopiTurnPlan } from '../src/domains/ai/copi-llm-turn-planner.service';
import {
  isInternalPlannerNote,
  isInvertedCopiAsk,
  looksLikeEnglishCopiReply,
  ownerFacingClarification,
} from '../src/domains/ai/copi-llm-phraser.service';
import { resolveCopiModel } from '../src/domains/ai/copi-model';
import { buildCopiSystemPrompt } from '../src/domains/ai/prompts/copi-prompt-composer';

describe('planner hospitality contract', () => {
  it('includes the lodging, service and CRM field formats', () => {
    const prompt = buildCopiSystemPrompt('planner');
    expect(prompt).toContain('baseRateCents');
    expect(prompt).toContain('variants:');
    expect(prompt).toContain('lista-negra');
    expect(prompt).toContain('rateCentsPerNight');
    expect(prompt).toContain('chargeMode');
  });
});

describe('resolveCopiModel', () => {
  it('maps planner to gpt-4o and phrasing roles to mini', () => {
    expect(resolveCopiModel('planner')).toBe('gpt-4o');
    expect(resolveCopiModel('phrase')).toBe('gpt-4o-mini');
    expect(resolveCopiModel('whatsapp_draft')).toBe('gpt-4o-mini');
    expect(resolveCopiModel('vision')).toBe('gpt-4o-mini');
    expect(resolveCopiModel('router')).toBe('gpt-4o-mini');
  });
});

describe('buildCopiSystemPrompt(planner)', () => {
  it('includes turn-planner schema and Frutigran-class guidance', () => {
    const prompt = buildCopiSystemPrompt('planner');
    expect(prompt).toContain('TURN PLANNER');
    expect(prompt).toContain('revise_customer_reply');
    expect(prompt).toContain('confirm_pending');
    expect(prompt).toContain('NEVER create_task');
  });
});

describe('parseCopiTurnPlan', () => {
  it('parses a stock answer plan', () => {
    const plan = parseCopiTurnPlan(
      JSON.stringify({
        kind: 'answer',
        tools: ['find_product', 'low_stock'],
        toolArgs: { find_product: { query: 'galletitas Frutigran' } },
        action: null,
        confirmTarget: 'none',
        ownerNotes: 'Responder con stock real',
      }),
    );
    expect(plan?.kind).toBe('answer');
    expect(plan?.tools).toEqual(['find_product', 'low_stock']);
    expect(plan?.toolArgs.find_product).toEqual({ query: 'galletitas Frutigran' });
    expect(plan?.ownerNotes).toBe('Responder con stock real');
  });

  it('parses Frutigran-style revise_customer_reply (not create_task)', () => {
    const plan = parseCopiTurnPlan(`\`\`\`json
{
  "kind": "revise_customer_reply",
  "tools": ["conversation_thread", "find_product"],
  "toolArgs": { "find_product": { "query": "Frutigran" } },
  "action": { "type": "propose_customer_reply", "payload": {} },
  "confirmTarget": "none",
  "ownerNotes": "Reformular respuesta al cliente"
}
\`\`\``);
    expect(plan?.kind).toBe('revise_customer_reply');
    expect(plan?.action?.type).toBe('propose_customer_reply');
    expect(plan?.tools).toContain('conversation_thread');
  });

  it('parses mixed sí al mensaje confirm', () => {
    const plan = parseCopiTurnPlan(
      JSON.stringify({
        kind: 'confirm_pending',
        tools: [],
        toolArgs: {},
        action: null,
        confirmTarget: 'customer_reply',
        ownerNotes: null,
      }),
    );
    expect(plan?.kind).toBe('confirm_pending');
    expect(plan?.confirmTarget).toBe('customer_reply');
  });

  it('parses reject_pending', () => {
    const plan = parseCopiTurnPlan(
      JSON.stringify({
        kind: 'reject_pending',
        tools: [],
        confirmTarget: 'latest_pending',
      }),
    );
    expect(plan?.kind).toBe('reject_pending');
    expect(plan?.confirmTarget).toBe('latest_pending');
  });

  it('drops unknown tools and invalid kinds', () => {
    expect(
      parseCopiTurnPlan(
        JSON.stringify({
          kind: 'hack_db',
          tools: ['find_product', 'run_sql'],
        }),
      ),
    ).toBeNull();

    const plan = parseCopiTurnPlan(
      JSON.stringify({
        kind: 'answer',
        tools: ['find_product', 'run_sql', 'attention_summary'],
      }),
    );
    expect(plan?.tools).toEqual(['find_product', 'attention_summary']);
  });

  it('keeps service, lodging and CRM tools and actions', () => {
    const plan = parseCopiTurnPlan(
      JSON.stringify({
        kind: 'propose_action',
        tools: ['services_overview', 'lodging_overview', 'crm_clients'],
        action: { type: 'service_save_offer', payload: { name: 'Masaje', priceCents: 1500000 } },
        confirmTarget: 'none',
        ownerNotes: 'Falta confirmar el precio',
      }),
    );
    expect(plan?.tools).toEqual(['services_overview', 'lodging_overview', 'crm_clients']);
    expect(plan?.action?.type).toBe('service_save_offer');
    expect(plan?.action?.payload).toEqual({ name: 'Masaje', priceCents: 1500000 });
  });
});

describe('ownerFacingClarification', () => {
  it('turns an internal service note into a question for the owner', () => {
    const notes =
      'El mensaje del propietario es ambiguo. Preguntar qué datos específicos quiere usar para crear el servicio.';
    expect(isInternalPlannerNote(notes)).toBe(true);
    expect(
      ownerFacingClarification(notes, 'Hola Copi, crea un servicio nuevo con los proximos datos.'),
    ).toBe('Dale. Para crear el servicio necesito el nombre y, si querés, el precio y la duración.');
  });

  it('keeps a question that is already addressed to the owner', () => {
    expect(ownerFacingClarification('¿Cómo se llama el servicio?', 'crea un servicio')).toBe(
      '¿Cómo se llama el servicio?',
    );
  });

  it('rejects a clarification that asks the owner to supply data to Copi', () => {
    expect(isInvertedCopiAsk('Necesitás que te pase el nombre del alojamiento, ¿cuál es?')).toBe(true);
    expect(isInvertedCopiAsk('¿Qué datos específicos necesitás que saque de la foto?')).toBe(true);
    expect(looksLikeEnglishCopiReply('Sure, I can help you update the reservation from the photo.')).toBe(
      true,
    );
    expect(looksLikeEnglishCopiReply('Actualizar el servicio que acabo de crear con los datos de la foto.')).toBe(
      false,
    );
    expect(
      ownerFacingClarification(
        'Necesitás que te pase el nombre del alojamiento, ¿cuál es?',
        'agrega el alojamiento',
      ),
    ).toBe('Dale. Para crearlo necesito el nombre y, si querés, el precio y la capacidad.');
    expect(
      ownerFacingClarification(
        '¿Qué datos específicos necesitás que saque de la foto?',
        'analiza la foto y saca los datos',
      ),
    ).toBe('No pude leer datos claros de la foto. ¿Me la volvés a mandar?');
  });
});

describe('golden Spanish intent fallbacks (regex demoted)', () => {
  it('does not invent create_task when owner rejects task and asks to reply', () => {
    const question =
      'No es una tarea. Deberíamos responder al cliente y agregá en la respuesta que las Frutigran están en stock';
    expect(inferCopiActionType(question)).toBe('propose_customer_reply');
  });

  it('maps explicit WhatsApp reply ask to propose_customer_reply', () => {
    expect(
      inferCopiActionType('Respondé al cliente por WhatsApp que tenemos stock de Frutigran'),
    ).toBe('propose_customer_reply');
  });
});
