/**
 * Look at a product photo with Claude and suggest the listing: name, bike details, a description with a
 * specification table, a category and SEO text. Only suggestions: the admin checks them before saving.
 *
 * Needs ANTHROPIC_API_KEY in the server's environment (cPanel > Setup Node.js App). Never logged.
 */

const MODEL = 'claude-opus-5-5';
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

let clientPromise = null;
async function getClient() {
  if (!process.env.ANTHROPIC_API_KEY) {
    const err = new Error('AI suggestions are not set up yet (no Anthropic API key on the server).');
    err.status = 503;
    throw err;
  }
  if (!clientPromise) {
    // Loaded on first use, so the shop keeps running even if the package is not installed yet.
    clientPromise = import('@anthropic-ai/sdk')
      .then(({ default: Anthropic }) => ({ Anthropic, client: new Anthropic({ maxRetries: 2, timeout: 90_000 }) }))
      .catch(() => {
        clientPromise = null;
        const err = new Error('AI suggestions are not installed on the server yet (run NPM Install in cPanel).');
        err.status = 503;
        throw err;
      });
  }
  return clientPromise;
}

const str = { type: 'string' };
const SCHEMA = {
  type: 'object',
  properties: {
    is_bicycle: { type: 'boolean' },
    product_name: str,
    brand: str,
    condition: str,
    category: str,
    specs: {
      type: 'object',
      properties: {
        make: str,
        model: str,
        bike_type: str,
        frame_material: str,
        frame_size: str,
        gears: str,
        brakes: str,
        wheel_size: str,
        tyre_size: str,
        suspension: str,
        colour: str
      },
      required: ['make', 'model', 'bike_type', 'frame_material', 'frame_size', 'gears', 'brakes', 'wheel_size', 'tyre_size', 'suspension', 'colour'],
      additionalProperties: false
    },
    intro: str,
    highlights: { type: 'array', items: str },
    check_before_listing: { type: 'array', items: str },
    seo_title: str,
    seo_description: str,
    seo_keywords: str
  },
  required: ['is_bicycle', 'product_name', 'brand', 'condition', 'category', 'specs', 'intro', 'highlights', 'check_before_listing', 'seo_title', 'seo_description', 'seo_keywords'],
  additionalProperties: false
};

function instructions(categoryNames) {
  return `You help Station Bicycles, a bike shop in Walthamstow, London that sells new and second-hand bicycles, parts and accessories, write product listings from a photo.

Look at the photo and fill in the listing in British English.

Rules:
- Only state what you can see or read in the photo (brand names, decals, model names, components). If you cannot tell, use an empty string. Never invent a frame size, year, price or serial number: frame size is almost never visible, so leave it empty unless a size sticker is readable.
- "condition": "Used" unless the photo clearly shows a brand-new item (shop packaging, tags); add nothing else.
- "category": choose the single best match from this list of the shop's categories, copied exactly, or an empty string if none fits: ${categoryNames.join(' | ')}
- "product_name": like the shop's own names, e.g. "Trek 7.2 FX Hybrid Bike", "Raleigh Pioneer Hybrid Bicycle". Brand + model + type.
- "intro": one or two plain sentences for customers, no prices, no promises about warranty or servicing.
- "highlights": up to 4 short points a buyer cares about that are visible (e.g. "Front suspension fork", "Mudguards and rear rack fitted").
- "check_before_listing": things the shop must check or fill in by hand, e.g. "Measure the frame size", "Confirm the number of gears", anything you were unsure about.
- SEO: "seo_title" up to 60 characters; "seo_description" up to 155 characters and mentions Walthamstow or London; "seo_keywords" 5 to 8 comma-separated phrases people search for.
- If the photo is not a bicycle (a part or accessory), set "is_bicycle" false, put what the item is in "bike_type", and fill the other fields that apply.`;
}

const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The shop's description layout: name, intro, highlights, then a bordered specification table. */
export function descriptionFromSuggestion(s) {
  const rows = [
    ['Make', s.specs.make], ['Model', s.specs.model], ['Bike Type', s.specs.bike_type], ['Condition', s.condition],
    ['Frame Material', s.specs.frame_material], ['Frame Size', s.specs.frame_size], ['Gears', s.specs.gears],
    ['Brakes', s.specs.brakes], ['Wheel Size', s.specs.wheel_size], ['Tyre Size', s.specs.tyre_size],
    ['Suspension', s.specs.suspension], ['Colour', s.specs.colour]
  ].filter(([, v]) => String(v || '').trim());
  let html = `<p><strong>${esc(s.product_name)}</strong></p>`;
  if (s.intro) html += `<p>${esc(s.intro)}</p>`;
  if (s.highlights?.length) html += `<ul>${s.highlights.slice(0, 6).map((h) => `<li>${esc(h)}</li>`).join('')}</ul>`;
  if (rows.length) {
    html += '<p>Specification:</p><table border="1"><tbody>';
    html += rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('');
    html += '</tbody></table>';
  }
  return html;
}

/**
 * @param {{ data: string, mediaType: string, categoryNames: string[] }} input base64 image (no data: prefix)
 */
export async function suggestProductFromImage({ data, mediaType, categoryNames }) {
  if (!IMAGE_TYPES.has(mediaType)) {
    const err = new Error('Please use a JPG, PNG or WebP photo.');
    err.status = 400;
    throw err;
  }
  if (!data || !/^[A-Za-z0-9+/=]+$/.test(data) || Math.floor(data.length * 0.75) > MAX_IMAGE_BYTES) {
    const err = new Error('The photo is missing or too large (max 4 MB).');
    err.status = 400;
    throw err;
  }
  const { Anthropic, client } = await getClient();
  let response;
  try {
    response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      system: instructions(categoryNames.slice(0, 400)),
      messages: [{
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: mediaType, data } },
          { type: 'text', text: 'Write the product listing for this photo.' }
        ]
      }]
    });
  } catch (error) {
    const err = new Error('The AI service could not be reached. Please try again.');
    err.status = 502;
    if (error instanceof Anthropic.AuthenticationError) err.message = 'The Anthropic API key on the server is not valid.';
    else if (error instanceof Anthropic.RateLimitError) err.message = 'Too many AI requests just now. Please wait a minute and try again.';
    else if (error instanceof Anthropic.BadRequestError) err.message = 'The AI service could not read this photo. Try another photo.';
    else if (error instanceof Anthropic.APIError) err.message = `The AI service returned an error (${error.status}). Please try again.`;
    console.error('[ai-suggest] request failed', error?.status || error?.name || 'error');
    throw err;
  }

  if (response.stop_reason === 'refusal') {
    const err = new Error('The AI declined to describe this photo. Please write the description by hand.');
    err.status = 422;
    throw err;
  }
  const text = response.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  let suggestion;
  try {
    suggestion = JSON.parse(text);
  } catch {
    const err = new Error('The AI reply was incomplete. Please try again.');
    err.status = 502;
    throw err;
  }
  // Only accept a category that really exists.
  if (!categoryNames.includes(suggestion.category)) suggestion.category = '';
  return {
    ...suggestion,
    descriptionHtml: descriptionFromSuggestion(suggestion),
    usage: { input: response.usage?.input_tokens || 0, output: response.usage?.output_tokens || 0 }
  };
}
