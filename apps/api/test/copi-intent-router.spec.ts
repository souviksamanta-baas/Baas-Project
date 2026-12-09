import { describe, expect, it } from 'vitest';

import {
  buildGreetingReply,
  detectProActionIntent,
  isCopiActionAffirmative,
  isCustomerReplyFollowUp,
  isInboxCustomerReplyDraftRequest,
  isUnclearCopiQuestion,
  selectCopiTools,
  wantsDetailedSalesList,
  wantsSalesCountOnly,
} from '../src/domains/ai/copi-intent-router';
import { inferCopiActionType } from '../src/domains/ai/copi-action.service';

describe('selectCopiTools', () => {
  it('routes today sales without pulling messages_today', () => {
    expect(selectCopiTools('cuanta venta hice hoy?')).toEqual(['sales_today']);
  });

  it('routes yesterday sales', () => {
    expect(selectCopiTools('cuanta venta hice ayer?')).toEqual(['sales_yesterday']);
  });

  it('routes weekly sales by default', () => {
    expect(selectCopiTools('cuanto vendi esta semana?')).toEqual(['sales_summary']);
  });

  it('routes message questions for today', () => {
    expect(selectCopiTools('cuantos mensajes hoy?')).toEqual(['messages_today']);
  });

  it('routes lodging questions away from the appointment agenda', () => {
    expect(selectCopiTools('quién llega hoy al alojamiento?')).toEqual(['lodging_overview']);
  });

  it('routes service bookings away from appointments', () => {
    const question = 'qué reservas de servicios hay hoy?';
    expect(detectProActionIntent(question)).toBe(false);
    expect(selectCopiTools(question)).toContain('services_overview');
  });

  it('routes CRM client questions', () => {
    expect(selectCopiTools('mostrame los clientes del CRM')).toEqual(['crm_clients']);
  });

  it('routes detailed yesterday sales list with accented vendí', () => {
    expect(
      selectCopiTools('Mandame una lista de todo lo que vendí ayer con sus precios y el total'),
    ).toEqual(['sales_yesterday']);
  });

  it('routes cumulative sales until today as sales_summary', () => {
    expect(selectCopiTools('haceme la lista de todos los productos que vendí hasta hoy')).toEqual([
      'sales_summary',
    ]);
  });

  it('routes Argentine count question about sales as sales_summary', () => {
    expect(
      selectCopiTools('Hola Copi, Buenas tardes! cuantos presupuestos de ventas fue creado hasta hoy?'),
    ).toEqual(expect.arrayContaining(['sales_summary', 'list_presupuestos']));
  });

  it('routes sales follow-up details using prior sales context', () => {
    expect(
      selectCopiTools(
        'Necesitaria mas detalles. Me gustaria saber cuales son los productos, cuanta cantidad de cada producto se vendió y las ganancias por las ventas',
        [{ body: 'Buenas Tardes! Cuantas ventas hice con productos en granel?', role: 'owner' }],
      ),
    ).toEqual(expect.arrayContaining(['sales_summary']));
  });

  it('does not treat lista as attention summary', () => {
    expect(selectCopiTools('Mandame una lista de todo lo que vendí ayer con sus precios y el total')).not.toContain(
      'attention_summary',
    );
  });

  it('routes all suggested Copi questions to the matching tools', () => {
    expect(selectCopiTools('¿Qué necesita mi atención hoy?')).toEqual(['attention_summary']);
    expect(selectCopiTools('¿Cuántas ventas hubo esta semana?')).toEqual(['sales_summary']);
    expect(selectCopiTools('¿Qué productos tienen bajo stock?')).toEqual(['low_stock', 'products_overview']);
    expect(selectCopiTools('¿Qué seguimientos están pendientes?')).toEqual(['tasks_overview']);
    expect(selectCopiTools('¿Cuál es la fecha de vencimiento más cercana?')).toEqual(['expiring_lots']);
    expect(selectCopiTools('¿Cuántas conversaciones abiertas tengo?')).toEqual(['open_conversations']);
  });

  it('routes product expiry questions to expiring_lots, not attention', () => {
    expect(selectCopiTools('Cual es la fecha de vencimiento mas cercano que tengo?')).toEqual(['expiring_lots']);
    expect(selectCopiTools('¿Qué vence hoy?')).toEqual(['expiring_lots']);
    expect(selectCopiTools('¿Qué tareas vencen hoy?')).toEqual(
      expect.arrayContaining(['tasks_overview', 'tasks_due_today']),
    );
  });
});

describe('wantsDetailedSalesList / wantsSalesCountOnly', () => {
  it('detects list requests with prices and total', () => {
    expect(wantsDetailedSalesList('Mandame una lista de todo lo que vendí ayer con sus precios y el total')).toBe(
      true,
    );
    expect(wantsSalesCountOnly('Mandame una lista de todo lo que vendí ayer con sus precios y el total')).toBe(false);
  });

  it('detects all products sold until today as detail', () => {
    expect(wantsDetailedSalesList('haceme la lista de todos los productos que vendí hasta hoy')).toBe(true);
  });

  it('treats cuantos presupuestos/ventas as count-only', () => {
    expect(
      wantsSalesCountOnly('Hola Copi, Buenas tardes! cuantos presupuestos de ventas fue creado hasta hoy?'),
    ).toBe(true);
    expect(
      wantsDetailedSalesList('Hola Copi, Buenas tardes! cuantos presupuestos de ventas fue creado hasta hoy?'),
    ).toBe(false);
  });

  it('treats follow-up detail request as detail, not count', () => {
    const history = [
      { body: 'Buenas Tardes! Cuantas ventas hice con productos en granel?', role: 'owner' as const },
    ];
    const followUp =
      'Necesitaria mas detalles. Me gustaria saber cuales son los productos, cuanta cantidad de cada producto se vendió y las ganancias por las ventas';

    expect(wantsDetailedSalesList(followUp, history)).toBe(true);
    expect(wantsSalesCountOnly(followUp, history)).toBe(false);
  });

  it('treats short affirmatives after a sales ask as detail follow-ups', () => {
    const history = [
      { body: '¿Cuántas ventas hubo esta semana?', role: 'owner' as const },
      {
        body: 'Esta semana hubo 3 ventas registradas, por un total aproximado de $19.400. ¿Te gustaría ver más detalles sobre estas ventas?',
        role: 'assistant' as const,
      },
    ];

    expect(selectCopiTools('Si', history)).toEqual(['sales_summary']);
    expect(selectCopiTools('Sí', history)).toEqual(['sales_summary']);
    expect(selectCopiTools('dale', history)).toEqual(['sales_summary']);
    expect(wantsDetailedSalesList('Si', history)).toBe(true);
    expect(wantsSalesCountOnly('Si', history)).toBe(false);
  });

  it('does not treat bare Si as sales detail without sales context', () => {
    expect(selectCopiTools('Si')).toEqual([]);
    expect(wantsDetailedSalesList('Si')).toBe(false);
  });
});

describe('detectProActionIntent / create-task vs stock', () => {
  it('detects Spanish “creas una tarea” conjugations', () => {
    expect(
      detectProActionIntent(
        'Hola Copi, buen día. Necesitaría que creas una tarea para SOW para agregar más stock. Gracias.',
      ),
    ).toBe(true);
    expect(detectProActionIntent('creame una tarea para revisar stock')).toBe(true);
    expect(
      detectProActionIntent(
        'Asigna una tarea a Souv para hablar con Diego mañana a las 10 de la mañana',
      ),
    ).toBe(true);
    expect(detectProActionIntent('¿Qué productos tienen bajo stock?')).toBe(false);
  });

  it('infers create_task for “asigna una tarea a …”', () => {
    expect(
      inferCopiActionType(
        'Asigna una tarea a Souv para hablar con Diego mañana a las 10 de la mañana',
      ),
    ).toBe('create_task');
  });

  it('does not route create-task-about-stock to low_stock tools', () => {
    expect(
      selectCopiTools(
        'Hola Copi, buen día. Necesitaría que creas una tarea para SOW para agregar más stock. Gracias.',
      ),
    ).toEqual([]);
  });

  it('still routes true low-stock questions', () => {
    expect(selectCopiTools('¿Qué productos tienen bajo stock?')).toEqual([
      'low_stock',
      'products_overview',
    ]);
  });

  it('infers create_task for the SOW stock request', () => {
    expect(
      inferCopiActionType(
        'Hola Copi, buen día. Necesitaría que creas una tarea para SOW para agregar más stock. Gracias.',
      ),
    ).toBe('create_task');
  });

  it('detects customer-reply intent from chat assignment seeds', () => {
    expect(
      detectProActionIntent(
        'Respondé al cliente por WhatsApp en este chat abc. Proponé el texto exacto a enviar.',
      ),
    ).toBe(true);
    expect(
      detectProActionIntent(
        'Analizá este mensaje y proponé una respuesta para el chat',
      ),
    ).toBe(true);
  });
});

describe('isUnclearCopiQuestion', () => {
  it('flags tiny gibberish tokens', () => {
    expect(isUnclearCopiQuestion('Das')).toBe(true);
    expect(isUnclearCopiQuestion('asdf')).toBe(true);
    expect(isUnclearCopiQuestion('??')).toBe(true);
  });

  it('allows greetings and short known replies', () => {
    expect(isUnclearCopiQuestion('hola')).toBe(false);
    expect(isUnclearCopiQuestion('dale')).toBe(false);
    expect(isUnclearCopiQuestion('ok')).toBe(false);
  });

  it('allows normal business questions', () => {
    expect(isUnclearCopiQuestion('cuánto vendí hoy?')).toBe(false);
    expect(isUnclearCopiQuestion('qué necesita mi atención hoy?')).toBe(false);
  });
});

describe('buildGreetingReply', () => {
  it('returns afternoon greeting', () => {
    expect(buildGreetingReply('Hola Copi, Buenas tardes! cuantos ventas hice?')).toBe('¡Buenas tardes!');
  });

  it('greets using the owner first name', () => {
    expect(buildGreetingReply('hola copi', new Date('2026-07-13T15:00:00Z'), 'Souvik Samanta')).toBe(
      '¡Hola, Souvik!',
    );
  });

  it('includes the owner name in time-of-day greetings', () => {
    expect(buildGreetingReply('buenas tardes', new Date(), 'Ana')).toBe('¡Buenas tardes, Ana!');
  });
});

describe('inbox customer-reply draft vs confirm', () => {
  const inboxDraft = `Respondé al cliente por WhatsApp en este chat 86b20796-e151-4d19-80a1-7bd84590dcad.
Contacto: Souvik. Canal: whatsapp.
Mensaje seleccionado: Me podrías mandar un turno para degustación de ese café?`;

  it('detects inbox draft requests', () => {
    expect(isInboxCustomerReplyDraftRequest(inboxDraft)).toBe(true);
    expect(isCustomerReplyFollowUp(inboxDraft)).toBe(true);
  });

  it('does not treat inbox draft requests as send confirmation', () => {
    expect(isCopiActionAffirmative(inboxDraft)).toBe(false);
  });

  it('still treats explicit sí as confirmation', () => {
    expect(isCopiActionAffirmative('sí')).toBe(true);
    expect(isCopiActionAffirmative('envialo')).toBe(true);
    expect(isCopiActionAffirmative('dale')).toBe(true);
  });
});
