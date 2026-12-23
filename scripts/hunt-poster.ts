// The picture that opens the start page of `?jakt`, made to look like a photograph: the view out of the game
// (`scripts/hunt-image.ts`) goes to an image model with what should be true of it. Costs about a krona a picture:
// without `--yes` it only says what it would do. `bun scripts/hunt-poster.ts <from.jpg> <to.png> [--model m] [--more "…"] --yes`

import { readFileSync, writeFileSync } from 'node:fs';

const [from, to] = process.argv.slice(2), arg = (name: string) => { const i = process.argv.indexOf(name); return i < 0 ? '' : process.argv[i + 1]; };
const MODEL = arg('--model') || 'gemini-3-pro-image';
const TEXT = `Turn this picture from a video game into a photograph: a still from a Scandinavian night thriller, shot on 35 mm film. Keep the composition, the camera height and the framing exactly: the man stands right of the middle, the left 45 percent of the picture stays dark and quiet, since a headline will lie there.

The man: an invented bicycle courier of about 28, dark short messy hair, tired and frightened but steady, looking into the camera. Soaked dark green field jacket over a dark striped shirt, wet jeans with real folds. In his right hand, hanging low, a worn steel crowbar with chipped dark red paint. Natural stance, weight on one leg, real hands. Real skin with pores and uneven light, not smooth.

Behind him, out of focus, seven dead couriers in ordinary wet clothes and one in a suit, grey and pale, heads at wrong angles, standing at different distances on wet grass and paving. Each has a mobile phone strapped to the chest, screen lit cold blue white, lighting their chin and the rain round it. No blood, no wounds.

The place: a small park before a pale yellow brick neoclassical cathedral with a columned porch in Gothenburg, December evening, lit windows, old street lamps with warm sodium light. Heavy rain, lit from behind, wet paving with real reflections.

The light: warm lamps from behind and above as a rim on hair and shoulders, a little cold phone light, deep shadows, faces readable. Slight film grain, slight lens softness toward the edges, imperfect exposure. No text, no logos, no signs, no watermark. Nobody resembles any real or known person.`;
const text = `${TEXT}\n${arg('--more')}`.trim();
console.log(`${MODEL}, one picture in 2K from ${from}: at most $0.14`);
if (!process.argv.includes('--yes')) process.exit(0);
const r = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
  method: 'POST', headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY!, 'content-type': 'application/json' },
  body: JSON.stringify({ model: MODEL, input: [{ type: 'text', text }, { type: 'image', mime_type: 'image/jpeg', data: readFileSync(from).toString('base64') }], response_format: { type: 'image', aspect_ratio: '16:9', image_size: '2K' } }),
});
const j = await r.json() as { error?: { message: string }; steps?: Array<{ type: string; content?: Array<{ type: string; data?: string }> }> };
const data = j.steps?.filter((s) => s.type === 'model_output').flatMap((s) => s.content ?? []).filter((c) => c.type === 'image').at(-1)?.data;
if (!data) { console.error(r.status, j.error?.message ?? JSON.stringify(j).slice(0, 400)); process.exit(1); }
writeFileSync(to, Buffer.from(data, 'base64'));
