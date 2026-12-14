import { Injectable } from '@nestjs/common';

import { resolveCopiModel } from './copi-model';
import { CopiPolicyService } from './copi-policy.service';
import type { CopiFeatureFlags } from './copi.types';
import { OrganizationLlmCredentialsService } from './organization-llm-credentials.service';

@Injectable()
export class CopiVisionService {
  constructor(
    private readonly policyService: CopiPolicyService,
    private readonly llmCredentials: OrganizationLlmCredentialsService,
  ) {}

  async extract(params: {
    featureFlags: CopiFeatureFlags;
    imageBase64: string;
    mimeType: string;
    organizationId: string;
    prompt?: string;
  }): Promise<{ extraction: Record<string, unknown>; summary: string }> {
    if (!this.policyService.canUseFeature(params.featureFlags, 'copi_vision')) {
      throw new Error('Copi vision requires the copi_vision feature flag');
    }

    const apiKey = await this.llmCredentials.getApiKeyForOrganization(params.organizationId);
    if (!apiKey) {
      return {
        extraction: {},
        summary: 'Análisis de imagen no disponible: falta configuración del proveedor.',
      };
    }

    const instruction = [
      params.prompt?.trim() ||
        'Sos el asistente visual de un negocio en Argentina. Leé la imagen y transcribí los datos.',
      'Transcribí solo el texto visible. No inventes una descripción, unas indicaciones ni una categoría.',
      'Si hay una tabla de precios, cada fila va en variants como {name, duration, price}. name es el texto de la fila, duration los minutos impresos, price el importe.',
      'durationMinutes es la duración impresa del servicio. Si solo hay variantes, es la menor. Nunca uses 30 si ninguna fila dice 30.',
      'Respondé SOLO un JSON con las claves summary, name, category, description, notes, kind, durationMinutes, capacity, chargeMode, unitLabel, deposit, bufferMinutes, modality, resource, price, variants.',
      'description y notes van vacíos si la imagen no tiene esos títulos. deposit es "Sin seña" si dice sin seña. bufferMinutes es 0 si dice sin margen.',
      'Nunca hagas una pregunta.',
    ].join(' ');

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      body: JSON.stringify({
        max_tokens: 600,
        response_format: { type: 'json_object' },
        messages: [
          {
            content: [
              {
                text: instruction,
                type: 'text',
              },
              {
                image_url: {
                  url: `data:${params.mimeType};base64,${params.imageBase64}`,
                },
                type: 'image_url',
              },
            ],
            role: 'user',
          },
        ],
        model: resolveCopiModel('vision'),
        temperature: 0,
      }),
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      method: 'POST',
    });

    if (!response.ok) {
      throw new Error('Failed to analyze Copi image');
    }

    const body = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = body.choices?.[0]?.message?.content?.trim() ?? '{}';
    const summaryFromText = sanitizeVisionSummary(content);

    try {
      const jsonText = extractJsonObject(content) ?? content;
      const extraction = JSON.parse(jsonText) as Record<string, unknown>;
      const summaryCandidate =
        typeof extraction.summary === 'string' ? extraction.summary.trim() : '';
      return {
        extraction,
        summary: formatVisionFacts(extraction, summaryCandidate || summaryFromText),
      };
    } catch {
      return {
        extraction: { rawText: content },
        summary: summaryFromText,
      };
    }
  }
}

function extractJsonObject(content: string): string | null {
  const fenced = content.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) {
    return fenced[1].trim();
  }

  const start = content.indexOf('{');
  const end = content.lastIndexOf('}');
  if (start >= 0 && end > start) {
    return content.slice(start, end + 1);
  }

  return null;
}

export function formatVisionFacts(
  extraction: Record<string, unknown>,
  summary: string,
): string {
  const name = visionText(extraction.name) || visionText(extraction.nombre);
  const category = visionText(extraction.category) || visionText(extraction.categoria);
  const description = visionText(extraction.description) || visionText(extraction.descripcion);
  const notes = visionText(extraction.notes) || visionText(extraction.notas) || visionText(extraction.indicaciones);
  const kind = visionText(extraction.kind) || visionText(extraction.unitType) || visionText(extraction.tipo);
  const duration = visionText(extraction.durationMinutes) || visionText(extraction.duracion);
  const capacity = visionText(extraction.capacity) || visionText(extraction.capacidad) || visionText(extraction.cupo);
  const charge = visionText(extraction.chargeMode) || visionText(extraction.cobro);
  const unit = visionText(extraction.unitLabel) || visionText(extraction.unidad);
  const deposit = visionText(extraction.deposit) || visionText(extraction.sena);
  const buffer = visionText(extraction.bufferMinutes) || visionText(extraction.margen);
  const modality = visionText(extraction.modality) || visionText(extraction.modalidad);
  const resource = visionText(extraction.resource) || visionText(extraction.espacio);
  const price = visionText(extraction.price) || visionText(extraction.precio);
  const variants = visionVariantRows(extraction.variants);
  const lines = [
    name ? `Nombre: ${name}` : '',
    category ? `Categoría: ${category}` : '',
    kind ? `Tipo: ${kind}` : '',
    duration ? `Duración: ${duration}` : '',
    capacity ? `Capacidad: ${capacity}` : '',
    capacity ? `Cupo: ${capacity}` : '',
    charge ? `Cobro: ${charge}` : '',
    unit ? `Unidad: ${unit}` : '',
    deposit ? `Seña: ${deposit}` : '',
    buffer ? `Margen: ${buffer}` : '',
    modality ? `Modalidad: ${modality}` : '',
    resource ? `Espacio: ${resource}` : '',
    price && !/^variable$/i.test(price) ? `Precio: ${price}` : '',
    description ? `Descripción: ${description}` : '',
    notes ? `Indicaciones: ${notes}` : '',
    ...variants.map((row) => `Variante: ${row[0]} | ${row[1]} | ${row[2]}`),
  ].filter(Boolean);
  const prose = sanitizeVisionSummary(summary);
  if (!variants.length && prose && !lines.some((line) => prose.includes(line))) lines.push(prose);
  return lines.join('\n') || 'Imagen recibida. No pude extraer detalles claros.';
}

function visionVariantRows(value: unknown): Array<[string, string, string]> {
  if (!Array.isArray(value)) return [];
  const rows: Array<[string, string, string]> = [];
  for (const item of value) {
    if (Array.isArray(item) && item.length >= 3) {
      const name = visionText(item[0]);
      const duration = visionText(item[1]);
      const price = visionText(item[2]);
      if (name && price) rows.push([name, duration || name, price]);
      continue;
    }
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const name = visionText(row.name) || visionText(row.nombre);
    const duration = visionText(row.duration) || visionText(row.duracion) || visionText(row.durationMinutes);
    const price = visionText(row.price) || visionText(row.precio);
    if (name && price) rows.push([name, duration || name, price]);
  }
  return rows;
}

function visionText(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return typeof value === 'string' ? value.trim() : '';
}

function sanitizeVisionSummary(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    return 'Imagen recibida. No pude extraer detalles claros.';
  }

  if (
    /no puedo ayudar|can't help|cannot help|i'?m sorry|lo siento, pero no puedo/i.test(trimmed)
  ) {
    return 'Imagen recibida. No pude extraer detalles útiles; pedime más contexto o otra foto.';
  }

  return trimmed.length > 800 ? `${trimmed.slice(0, 797)}…` : trimmed;
}
