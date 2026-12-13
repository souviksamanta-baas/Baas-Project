import { describe, expect, it } from 'vitest';

import {
  inferCopiActionType,
  recoverCreateTaskProposal,
} from '../src/domains/ai/copi-action.service';
import {
  parseCreatePresupuestoRequest,
  parseCreateTaskItems,
  readTaskItems,
  wantsCreatePresupuestoAction,
} from '../src/domains/ai/copi-task-parse';

describe('inferCopiActionType', () => {
  it('creates appointments even when the organizer is named with asignada a', () => {
    expect(
      inferCopiActionType(
        'Crear una agenda con marisabel para mañana a las 10 de la mañana asignada a JP',
      ),
    ).toBe('appointment_create');
  });

  it('prefers create_task when the message both creates tasks and mentions mañana', () => {
    const question =
      'Crear 3 tareas: 1. Para notificar a juli para retirar el pedido. 2. Tarea para crear paquetes de harina 500 gramos y asignarlo a neto, 3. Mañana por la mañana hacer pedido para comprar leche';

    expect(inferCopiActionType(question)).toBe('create_task');
  });

  it('does not treat mañana alone as snooze when creating a task', () => {
    expect(inferCopiActionType('Creá una tarea para llamar a un cliente mañana')).toBe(
      'create_task',
    );
  });

  it('still detects explicit snooze', () => {
    expect(inferCopiActionType('Posponé la tarea del seguimiento')).toBe('snooze_task');
  });

  it('detects standalone presupuesto creation', () => {
    expect(
      inferCopiActionType('Creá un presupuesto para Pablo y asignalo a Juli'),
    ).toBe('create_presupuesto');
  });

  it('treats “asigna una tarea a …” as create_task (not assign_task)', () => {
    expect(
      inferCopiActionType(
        'Asigna una tarea a Souv para hablar con Diego mañana a las 10 de la mañana',
      ),
    ).toBe('create_task');
  });

  it('keeps presupuesto-inside-task requests as create_task', () => {
    expect(
      inferCopiActionType('Creá una tarea para crear presupuesto para Pablo'),
    ).toBe('create_task');
  });

  it('detects schedule_reminder for avisame without tarea', () => {
    expect(inferCopiActionType('Avisame mañana a las 9 de revisar caja')).toBe(
      'schedule_reminder',
    );
    expect(inferCopiActionType('Recordame el viernes comprar leche')).toBe(
      'schedule_reminder',
    );
  });

  it('detects cash and stock write intents', () => {
    expect(inferCopiActionType('Anotá un ingreso en caja de $5000 por venta')).toBe(
      'cash_ingreso',
    );
    expect(inferCopiActionType('Registrá un egreso de caja por $1200 de limpieza')).toBe(
      'cash_egreso',
    );
    expect(inferCopiActionType('Agregar 10 unidades de stock de harina')).toBe('add_stock');
    expect(inferCopiActionType('Agregá la habitación Suite Bosque a $120.000')).toBe(
      'lodging_save_unit',
    );
    expect(inferCopiActionType('Creá un alojamiento Cabaña El Espinillo a $89.000 para 4 personas')).toBe(
      'lodging_save_unit',
    );
    expect(inferCopiActionType('Publicá la habitación Norte a $70.000')).toBe('lodging_save_unit');
    expect(inferCopiActionType('Creá un servicio de masaje descontracturante a $25.000')).toBe(
      'service_save_offer',
    );
    expect(
      inferCopiActionType('Reservá la habitación Suite Bosque para Ana Gómez del 12/12 al 15/12'),
    ).toBe('lodging_save_stay');
    expect(inferCopiActionType('Marcá la estadía de Ana Gómez como no-show')).toBe(
      'lodging_update_stay',
    );
    expect(inferCopiActionType('Poné a Lucía Gómez en lista negra')).toBe('crm_set_reputation');
    expect(inferCopiActionType('Agregá a Camila al equipo de servicios')).toBe(
      'service_save_provider',
    );
    expect(inferCopiActionType('Reservá un turno de masaje para Ana mañana')).toBe(
      'service_save_booking',
    );
    expect(inferCopiActionType('Creá un producto Yerba en categoría Almacén')).toBe(
      'create_product',
    );
  });

  it('detects Independent Agent platform and chat intents', () => {
    expect(inferCopiActionType('Llevame a caja')).toBe('navigate_to');
    expect(inferCopiActionType('Abrí la pantalla de productos')).toBe('navigate_to');
    expect(inferCopiActionType('Respondé al cliente por WhatsApp')).toBe(
      'propose_customer_reply',
    );
    expect(inferCopiActionType('Asigná este chat a Copi')).toBe('assign_conversation_to_copi');
    expect(inferCopiActionType('Creá un ticket de soporte por este error')).toBe(
      'create_support_ticket',
    );
    expect(inferCopiActionType('Guardá esta pregunta como chip')).toBe('save_custom_question');
  });

  it('does not treat create-task-about-stock as add_stock', () => {
    expect(
      inferCopiActionType(
        'Hola Copi, buen día. Necesitaría que creas una tarea para SOW para agregar más stock. Gracias.',
      ),
    ).toBe('create_task');
  });

  it('treats reply revisions as propose_customer_reply, not create_task', () => {
    expect(
      inferCopiActionType(
        'No es una tarea. Quise decir que tenemos galletitas. Frutigran es galletita y esta en stock. Deberíamos responder que tenemos galletitas en stock. Agrega todos los productos relacionados en la respuesta.',
      ),
    ).toBe('propose_customer_reply');
    expect(
      inferCopiActionType(
        'Los productos de frutigran son galletitas. Reforma tu respuesta con ese producto',
      ),
    ).toBe('propose_customer_reply');
  });

  it('does not invent create_task when intent is ambiguous', () => {
    expect(inferCopiActionType('Agregar todos los productos relacionados')).toBeNull();
  });
});

describe('parseCreatePresupuestoRequest', () => {
  it('extracts client and assignee', () => {
    const parsed = parseCreatePresupuestoRequest(
      'Creá un presupuesto para Pablo y asignalo a Juli',
    );
    expect(parsed.clientLabel).toBe('Pablo');
    expect(parsed.assigneeName).toBe('Juli');
    expect(parsed.title).toMatch(/Pablo/i);
    expect(wantsCreatePresupuestoAction('Creá un presupuesto para Pablo')).toBe(true);
    expect(
      wantsCreatePresupuestoAction('Creá una tarea para crear presupuesto para Pablo'),
    ).toBe(false);
  });

  it('creates presupuesto+task requests with product grams and assignee', () => {
    const question =
      'Crea un presupuesto con 500 gramos de castaña de caju. Crea una tarea y asígnalo a Juan para trabajar sobre el presupuesto que creaste';

    expect(wantsCreatePresupuestoAction(question)).toBe(true);
    expect(inferCopiActionType(question)).toBe('create_presupuesto');

    const parsed = parseCreatePresupuestoRequest(question);
    expect(parsed.assigneeName).toBe('Juan');
    expect(parsed.lines).toHaveLength(1);
    expect(parsed.lines[0]?.grams).toBe(500);
    expect(parsed.lines[0]?.productQuery.toLocaleLowerCase('es-AR')).toMatch(/casta/);
    expect(parsed.clientLabel).toBe('Estandar');
  });
});

describe('recoverCreateTaskProposal', () => {
  it('recovers snooze proposals that only stored question + null taskId', () => {
    const question =
      'Crear 3 tareas: 1. Para notificar a juli para retirar el pedido. 2. Tarea para crear paquetes de harina 500 gramos y asignarlo a neto, 3. Mañana por la mañana hacer pedido para comprar leche';

    const recovered = recoverCreateTaskProposal('snooze_task', {
      question,
      taskId: null,
    });

    expect(recovered.actionType).toBe('create_task');
    const items = readTaskItems(recovered.payload);
    expect(items).toHaveLength(3);
    expect(items[0]?.title).toMatch(/notificar/i);
    expect(items[1]?.title).toMatch(/harina/i);
    expect(items[1]?.title).not.toMatch(/asignarlo|neto/i);
    expect(items[1]?.assigneeName?.toLocaleLowerCase('es-AR')).toBe('neto');
    expect(items[2]?.title).toMatch(/pedido|leche/i);
    expect(items[2]?.title).not.toBe('Mañana');
  });

  it('recovers from description when question is missing', () => {
    const recovered = recoverCreateTaskProposal('snooze_task', {
      description: 'Crear una tarea para llamar a María mañana',
      taskId: null,
    });

    expect(recovered.actionType).toBe('create_task');
    expect(readTaskItems(recovered.payload)).toHaveLength(1);
  });

  it('leaves real snooze proposals alone when a task id is present', () => {
    const recovered = recoverCreateTaskProposal('snooze_task', {
      question: 'Posponé la tarea',
      taskId: '355ecade-a5a7-4942-bec4-12327abb6b22',
    });

    expect(recovered.actionType).toBe('snooze_task');
    expect(recovered.payload.taskId).toBe('355ecade-a5a7-4942-bec4-12327abb6b22');
  });

  it('recovers misclassified presupuesto creates', () => {
    const recovered = recoverCreateTaskProposal('snooze_task', {
      question: 'Creá un presupuesto para María y asignalo a Beto',
      taskId: null,
    });

    expect(recovered.actionType).toBe('create_presupuesto');
    expect(recovered.payload.clientLabel).toBe('María');
    expect(recovered.payload.assigneeName).toBe('Beto');
  });
});

describe('parseCreateTaskItems mañana scheduling', () => {
  it('treats “mañana por la mañana” as tomorrow morning, not today', () => {
    const tasks = parseCreateTaskItems(
      'Mañana por la mañana hacer pedido para comprar leche',
      'America/Argentina/Cordoba',
    );

    expect(tasks).toHaveLength(1);
    expect(tasks[0]?.title).toMatch(/hacer pedido|comprar leche/i);
    expect(tasks[0]?.dueAt).toBeTruthy();

    const due = new Date(tasks[0]!.dueAt!);
    const now = new Date();
    expect(due.getTime()).toBeGreaterThan(now.getTime() - 60 * 60 * 1000);
  });
});
