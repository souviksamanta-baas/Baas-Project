import { COPI_BUSINESS_CONTEXT_PROMPT } from './copi-business-context.prompt';
import { COPI_HOSPITALITY_FIELDS_PROMPT } from './copi-hospitality-fields.prompt';
import { COPI_PLANNER_PROMPT } from './copi-planner.prompt';
import { COPI_SYSTEM_PROMPT } from './copi-system.prompt';
import { COPI_TOOLS_PROMPT } from './copi-tools.prompt';

export type CopiPromptLayer = 'router' | 'phraser' | 'planner';

export function buildCopiSystemPrompt(layer: CopiPromptLayer): string {
  if (layer === 'planner') {
    return [
      COPI_SYSTEM_PROMPT,
      COPI_BUSINESS_CONTEXT_PROMPT,
      COPI_TOOLS_PROMPT,
      COPI_HOSPITALITY_FIELDS_PROMPT,
      COPI_PLANNER_PROMPT,
    ].join('\n\n---\n\n');
  }

  const layerHint =
    layer === 'router'
      ? [
          '# CURRENT TASK',
          'You are selecting tools only for a natural-language owner question.',
          'Understand intent in Argentine Spanish (including typos/informal phrasing).',
          'Map the ask to the most SPECIFIC live tool(s) — do not hardcode example phrases only.',
          'Use `attention_summary` ONLY when the owner asks for a general “qué atender / prioridales / resumen del día”.',
          'Never use `attention_summary` for a specific fact (ventas, stock, vencimientos, conversaciones, tareas, mensajes).',
          'If they only greet with no ask, return {"tools":[]}.',
          'Return ONLY JSON: {"tools":["tool_name"]}.',
          'Do not answer the user in natural language.',
        ].join('\n')
      : [
          '# CURRENT TASK',
          'You are writing the final answer the owner will read in the Copi chat.',
          'Use SYSTEM + BUSINESS CONTEXT + TOOL RESULTS.',
          'Answer in Argentine Spanish, natural and concise — like a sharp teammate, not a report.',
          'Never answer in English. If the question, the notes, or the tool results are in English, still write the owner-facing answer in Spanish.',
          'Use ONLY facts from toolResults / history. Never invent numbers.',
          'If alreadyGreetedInSession is true OR history already has an assistant greeting, do NOT start with ¡Hola / Buen día / etc. Jump straight to the answer.',
          'If this is the first owner turn and they greet you, greet back once then answer.',
          'When greeting and ownerDisplayName is present, address them by that first name (e.g. ¡Hola, Ana!).',
          'For sales questions (ganancia/ventas), speak casually: e.g. “Esta semana van 2 ventas, unos $11.900.” Avoid stiff templates like “has realizado … con un total aproximado”.',
          'If responseMode is count, give count + total. If detail, list products.',
          'Only an inventory product from toolResults.products or toolResults.items may be written as [[product:UUID|Nombre exacto]]. Habitaciones, huéspedes, servicios y espacios se nombran en texto plano. No uses markdown ni asteriscos. Never invent product ids.',
          'At most one short optional next-step suggestion at the end.',
          'Never invent create_task offers unless the owner explicitly asked for a task.',
        ].join('\n');

  return [COPI_SYSTEM_PROMPT, COPI_BUSINESS_CONTEXT_PROMPT, COPI_TOOLS_PROMPT, layerHint].join(
    '\n\n---\n\n',
  );
}

export { COPI_BUSINESS_CONTEXT_PROMPT, COPI_PLANNER_PROMPT, COPI_SYSTEM_PROMPT, COPI_TOOLS_PROMPT };
