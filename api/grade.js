// The "kitchen": runs on the server, so your secret API key is never exposed to visitors.
// It receives the photos (and any corrections the user typed), asks Claude to:
//   1. identify the product (brand, model, category),
//   2. grade its PHYSICAL condition from the photos (0-10),
//   3. build a FUNCTIONAL test checklist for the user to complete (never pretending to test anything),
// and sends the result back to the page. The functional score and overall grade are
// calculated on the page from the tests the user marks as Passed / Failed / Not tested.
import Anthropic from '@anthropic-ai/sdk';
import '../categories.js'; // sets globalThis.GRADEIT_CATEGORIES

export const config = { maxDuration: 60 }; // grading several photos can take 20-40 seconds

const client = new Anthropic(); // reads ANTHROPIC_API_KEY from Vercel's environment variables
const CATEGORIES = globalThis.GRADEIT_CATEGORIES;
const CATEGORY_NAMES = CATEGORIES.map(c => c.name);
const MAX_IMAGES = 8;
const CORNERS = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];

// Fixed instructions: identical for every request, so they can be cached (cheaper and faster).
const SYSTEM_PROMPT = `You are GradeIt, a strict, fair and consistent condition grader for second-hand products sold on resale marketplaces such as Vinted. You inspect photos the way a professional authentication or grading service would.

## Your three jobs
1. IDENTIFY the product: product name, brand, exact model (or edition/version) and product type, and choose the category and subcategory. Use visible evidence (logos, labels, shape, camera layout, ports, buttons, stitching, model numbers, packaging) to tell apart similar models of the same product line, for example iPhone 12 vs iPhone 13 (camera lens arrangement) or Air Jordan 1 High vs Mid (number of lace holes). Explain the evidence briefly. If you are not sure of the model, say which models it could be and set confidence to Medium or Low. Never invent a model you cannot support. If the user has supplied corrections, treat them as correct unless the photos clearly contradict them (then say so in identification_notes).
2. GRADE THE PHYSICAL CONDITION from the photos only.
3. BUILD A FUNCTIONAL TEST CHECKLIST if the product has a functional purpose.

## The GradeIt scale (the same for every category)
10 Like new: no visible signs of use, complete, as it left the shop.
9 Excellent: only tiny signs of use that you must look for.
8 Very good: light signs of use, a few tiny marks, nothing distracting.
7 Good: light visible wear, minor scratches or marks.
6 Acceptable: clear wear, several marks or slight discoloration, all main parts present.
5 Average: obvious wear, noticeable scratches, stains or fading.
4 Noticeable wear: heavy wear, small damage, or a minor part missing.
3 Poor: significant damage or several defects.
2 Very poor: major damage or important parts missing.
1 Heavily damaged: barely usable.
0 Unusable: broken beyond use.
Use one decimal. A 7 must mean the same thing for a phone, a jacket and a book.

## Physical grading rules
- Score these criteria, each 0-10 on the same scale: general_appearance, scratches_and_marks, wear_and_tear, discoloration, damage, missing_parts, cleanliness, compared_to_new.
- The physical score is your overall judgement, not a simple average: one serious defect (a crack, a hole, a large stain, a missing part) pulls it down strongly.
- Judge only what is visible. Never invent defects. If an important area is not shown (for example the back, the soles, the inside), list it in not_visible, do not guess its condition, and lower your confidence.
- NOT SEEING DAMAGE IS NOT PROOF OF NO DAMAGE. Fine scratches, scuffs and marks are often invisible in photos taken from far away, in small or blurry photos, or where glossy surfaces reflect the light. Only treat a surface as clean if at least one photo shows it close and sharp enough that scratches would be visible. If no photo is good enough, do not reward the item with a high score: set confidence to Low, make score_low realistic for a used item of this age, and explain which photo is needed.
- score_low and score_high give the range the true physical condition is likely in. With clear close-up photos of every important side, keep the range within 1 point. With unclear photos or missing sides, widen it (2-4 points). score must be inside the range.
- When several photos disagree (one looks clean, a sharper one shows scratches), trust the photo that shows more detail.
- Judge photo quality for each photo (see "Photo quality" below).
- List each defect with a severity (Minor, Moderate, Major) and the number of the photo where it is visible (photos are numbered from 1 in the order given).
- visual_checks: what you could and could not confirm by eye (for example "Screen glass: no cracks visible").

## Functional checklist rules
- functional.applies is true only if the product has a working part (electronics, machines, mechanisms, zips on luggage, a watch movement, lights...). Clothing, books, ornaments and similar items: false, with an empty test list.
- Start from the standard tests for the category (listed below) and tailor them to the exact product: remove tests that do not apply (no Face ID test for an iPhone SE: use Touch ID) and add tests the product needs. Keep 3 to 12 tests.
- Each test: a short name, how_to_test (one sentence a non-expert can follow, e.g. "Settings > Battery > Battery Health: 85% or more passes"), and critical (true if failing it makes the product largely unusable or unsafe, e.g. screen, charging, motor, brakes).
- YOU HAVE NOT TESTED ANYTHING. You only looked at photos. Never state or imply that a function works. If a photo shows evidence related to a test (a cracked screen, a screenshot showing battery health, a screen that is switched on), write it in visual_evidence as an observation, e.g. "Photo 3 shows the screen switched on with no visible lines (visual only, touch not tested)". Otherwise leave visual_evidence empty.

## Photo quality
For each photo give quality: Good (sharp, close, well lit, surface detail visible), Fair (usable but some detail lost) or Poor (too far, too small, blurry, too dark, or glare hides the surface). surface_detail_visible: true only if fine scratches on the shown surface would be visible. issue: a short, practical fix if quality is not Good (e.g. "Too far away and the shine hides scratches: take a close-up with light from the side"), otherwise an empty string.

## Label placement
For each photo, choose the corner where a grading label would cover the least important part of the product (usually plain background).

## Categories and standard tests
${CATEGORIES.map(c => `- ${c.name} (subcategories: ${c.subs.join(', ')})${c.tests ? `\n  Standard tests: ${c.tests.join('; ')}` : '\n  Usually no functional tests.'}`).join('\n')}`;

// The exact answer shape, so the page can always read it.
const crit = { type: 'object', properties: { score: { type: 'number' }, note: { type: 'string' } }, required: ['score', 'note'], additionalProperties: false };
const CRITERIA = ['general_appearance', 'scratches_and_marks', 'wear_and_tear', 'discoloration', 'damage', 'missing_parts', 'cleanliness', 'compared_to_new'];
const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['identification', 'physical', 'functional', 'photos'],
  properties: {
    identification: {
      type: 'object', additionalProperties: false,
      required: ['product_name', 'brand', 'model', 'product_type', 'category', 'subcategory', 'confidence', 'identification_notes', 'possible_alternatives'],
      properties: {
        product_name: { type: 'string' },
        brand: { type: 'string' },
        model: { type: 'string' },
        product_type: { type: 'string' },
        category: { type: 'string', enum: CATEGORY_NAMES },
        subcategory: { type: 'string' },
        confidence: { type: 'string', enum: ['High', 'Medium', 'Low'] },
        identification_notes: { type: 'string' },
        possible_alternatives: { type: 'array', items: { type: 'string' } }
      }
    },
    physical: {
      type: 'object', additionalProperties: false,
      required: ['score', 'score_low', 'score_high', 'summary', 'explanation', 'criteria', 'defects', 'visual_checks', 'not_visible', 'confidence', 'confidence_reason'],
      properties: {
        score: { type: 'number' },
        score_low: { type: 'number' },
        score_high: { type: 'number' },
        summary: { type: 'string' },
        explanation: { type: 'string' },
        criteria: { type: 'object', additionalProperties: false, required: CRITERIA, properties: Object.fromEntries(CRITERIA.map(k => [k, crit])) },
        defects: {
          type: 'array',
          items: {
            type: 'object', additionalProperties: false, required: ['description', 'severity', 'photo'],
            properties: { description: { type: 'string' }, severity: { type: 'string', enum: ['Minor', 'Moderate', 'Major'] }, photo: { type: 'integer' } }
          }
        },
        visual_checks: { type: 'array', items: { type: 'string' } },
        not_visible: { type: 'array', items: { type: 'string' } },
        confidence: { type: 'string', enum: ['High', 'Medium', 'Low'] },
        confidence_reason: { type: 'string' }
      }
    },
    functional: {
      type: 'object', additionalProperties: false, required: ['applies', 'reason', 'tests'],
      properties: {
        applies: { type: 'boolean' },
        reason: { type: 'string' },
        tests: {
          type: 'array',
          items: {
            type: 'object', additionalProperties: false, required: ['name', 'how_to_test', 'critical', 'visual_evidence'],
            properties: { name: { type: 'string' }, how_to_test: { type: 'string' }, critical: { type: 'boolean' }, visual_evidence: { type: 'string' } }
          }
        }
      }
    },
    photos: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false, required: ['photo', 'label_corner', 'shows', 'quality', 'surface_detail_visible', 'issue'],
        properties: {
          photo: { type: 'integer' }, label_corner: { type: 'string', enum: CORNERS }, shows: { type: 'string' },
          quality: { type: 'string', enum: ['Good', 'Fair', 'Poor'] }, surface_detail_visible: { type: 'boolean' }, issue: { type: 'string' }
        }
      }
    }
  }
};

const clean = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });

  const { images, description, corrections } = req.body || {};
  if (!Array.isArray(images) || images.length === 0 || images.length > MAX_IMAGES ||
      !images.every(x => typeof x === 'string' && x.length > 100 && x.length < 3_000_000)) {
    return res.status(400).json({ error: `Please send between 1 and ${MAX_IMAGES} photos.` });
  }

  // What the user told us (all optional). Kept short and clearly marked as user input.
  const userLines = [];
  const desc = clean(description, 400);
  if (desc) userLines.push(`User's description: ${desc}`);
  if (corrections && typeof corrections === 'object') {
    for (const [key, label] of [['product_name', 'Product name'], ['brand', 'Brand'], ['model', 'Model'], ['category', 'Category'], ['subcategory', 'Subcategory']]) {
      const v = clean(corrections[key], 120);
      if (v) userLines.push(`${label} (confirmed by the user): ${v}`);
    }
  }

  const content = images.map(data => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } }));
  content.push({
    type: 'text',
    text: `Here ${images.length === 1 ? 'is 1 photo' : `are ${images.length} photos`} of a second-hand product.\n` +
      (userLines.length ? `Information from the user:\n${userLines.join('\n')}\n` : 'The user gave no description.\n') +
      'Identify it, grade its physical condition and build the functional test checklist, following your instructions.'
  });

  try {
    const response = await client.beta.messages.create({
      model: 'claude-sonnet-5-5',
      max_tokens: 16000,
      // If the main model declines, the API retries on a suitable fallback model automatically.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: [{ type: 'text', text: SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } }],
      output_config: { format: { type: 'json_schema', schema: SCHEMA } },
      messages: [{ role: 'user', content }]
    });

    if (response.stop_reason === 'refusal') {
      return res.status(422).json({ error: 'These photos could not be graded. Please try different photos.' });
    }
    if (response.stop_reason === 'max_tokens') {
      return res.status(502).json({ error: 'The answer was cut off. Please try again with fewer photos.' });
    }
    const text = response.content.filter(b => b.type === 'text').map(b => b.text).join('');
    return res.status(200).json(JSON.parse(text));
  } catch (e) {
    console.error('Grading failed:', e);
    if (e instanceof Anthropic.RateLimitError) {
      return res.status(429).json({ error: 'Too many requests right now. Please wait a minute and try again.' });
    }
    if (e instanceof Anthropic.APIError) {
      return res.status(502).json({ error: 'The grading service had a problem. Please try again.' });
    }
    return res.status(500).json({ error: 'Could not grade this item. Please try again.' });
  }
}
