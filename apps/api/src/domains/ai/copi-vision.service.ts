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
      'Transcribí el texto visible: nombre del alojamiento o servicio, tipo, precio y capacidad.',
      'Si hay una tabla de precios, copiá cada fila en notes, una por línea, con duración, personas y precio.',
      'Respondé SOLO un JSON con las claves summary, name, unitType, price, capacity, notes.',
      'summary es una frase con los hechos leídos. name, price y capacity son los valores literales, o "" si no se ven.',
      'Nunca hagas una pregunta. Nunca digas que falta un dato si el texto está en la imagen.',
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
  const unitType = visionText(extraction.unitType) || visionText(extraction.tipo);
  const price = visionText(extraction.price) || visionText(extraction.precio);
  const capacity = visionText(extraction.capacity) || visionText(extraction.capacidad);
  const notes = visionText(extraction.notes) || visionText(extraction.notas);
  const lines = [
    name ? `Nombre: ${name}` : '',
    unitType ? `Tipo: ${unitType}` : '',
    price ? `Precio: ${price}` : '',
    capacity ? `Capacidad: ${capacity}` : '',
    notes ? `Notas: ${notes}` : '',
  ].filter(Boolean);
  const prose = sanitizeVisionSummary(summary);
  if (prose && !lines.some((line) => prose.includes(line))) lines.push(prose);
  return lines.join('\n') || 'Imagen recibida. No pude extraer detalles claros.';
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
