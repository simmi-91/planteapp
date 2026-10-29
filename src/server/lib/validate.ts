import { z } from 'zod';

// Felles validering for rutene
export const idSchema = z.string().min(1).max(36);
export const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Dato må være YYYY-MM-DD');
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Leser og validerer JSON-body; gir null ved ugyldig JSON */
export async function jsonBody(req: { json: () => Promise<unknown> }) {
  return req.json().catch(() => null);
}
