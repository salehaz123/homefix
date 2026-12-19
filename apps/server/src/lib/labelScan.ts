import type Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';

import { ApplianceCategory } from '../generated/prisma/enums.js';
import { createMessage, DEFAULT_MODEL, type AppLanguage } from './assistant.js';

// "Photograph the label": the AI reads the sticker on the back of an appliance
// (the rating plate) and fills in the add-appliance form.

const CATEGORIES = Object.values(ApplianceCategory) as [ApplianceCategory, ...ApplianceCategory[]];

const LANGUAGE = { en: 'English', ar: 'Arabic (Palestinian everyday words)', he: 'Hebrew' } as const;

const TOOL: Anthropic.Tool = {
  name: 'fill_appliance',
  description: 'Fill in the appliance form with what is printed on the label in the photo.',
  input_schema: {
    type: 'object',
    properties: {
      found: { type: 'boolean', description: 'true if the photo shows an appliance label or rating plate you can read' },
      category: { type: 'string', enum: CATEGORIES, description: 'Type of appliance; OTHER if unsure' },
      brand: { type: 'string', description: 'Brand / manufacturer exactly as printed, e.g. "Samsung". Empty if not visible.' },
      model: { type: 'string', description: 'Model number exactly as printed (MODEL / MOD. / Type). Empty if not visible.' },
      serialNumber: { type: 'string', description: 'Serial number exactly as printed (S/N, SER. NO.). Empty if not visible.' },
      name: { type: 'string', description: 'A short everyday name for the appliance in the user language, e.g. "غسالة Bosch".' },
    },
    required: ['found', 'category', 'brand', 'model', 'serialNumber', 'name'],
  },
};

const clean = (max: number) =>
  z
    .string()
    .optional()
    .default('')
    .transform((s) => s.replace(/\s+/g, ' ').trim().slice(0, max));

const resultSchema = z.object({
  found: z.boolean().default(false),
  category: z.enum(CATEGORIES).catch('OTHER'),
  brand: clean(60),
  model: clean(60),
  serialNumber: clean(60),
  name: clean(80),
});

export type LabelResult = z.infer<typeof resultSchema>;

export async function readLabel(image: { data: Buffer; mediaType: 'image/jpeg' }, language: AppLanguage) {
  const model = process.env.AI_MODEL || DEFAULT_MODEL;
  const response = await createMessage({
    model,
    max_tokens: 400,
    system:
      'You read the information label (rating plate, sticker) of home appliances from a photo. ' +
      'Copy brand, model and serial number exactly as printed, character by character; never guess or invent. ' +
      'If a value is not clearly readable, leave it empty. ' +
      `Write the short name in ${LANGUAGE[language]}. Always answer by calling fill_appliance.`,
    tools: [TOOL],
    tool_choice: { type: 'tool', name: TOOL.name },
    messages: [
      {
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: image.mediaType, data: image.data.toString('base64') } },
          { type: 'text', text: 'Fill in the appliance form from this label.' },
        ],
      },
    ],
  });

  const call = response.content.find((b) => b.type === 'tool_use');
  const parsed = resultSchema.safeParse(call && call.type === 'tool_use' ? call.input : {});
  const result: LabelResult = parsed.success ? parsed.data : resultSchema.parse({});
  // Nothing useful read: report it as "not found" so the app can say so.
  if (!result.brand && !result.model && !result.serialNumber) result.found = false;

  return {
    label: result,
    usage: { model, inputTokens: response.usage?.input_tokens ?? 0, outputTokens: response.usage?.output_tokens ?? 0 },
  };
}
