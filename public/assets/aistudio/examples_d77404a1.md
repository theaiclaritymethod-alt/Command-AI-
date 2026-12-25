# Examples — on-model vs hallucinated

Annotated contrasts so the agent (and you) can see the difference.

## Example 1 — Background

**Request:** "Ember in a forest."

✅ ON-MODEL (user described the background, so it's allowed):
> Flat 2D storybook Ember (orange fur #C8552B, cream belly, teal scarf, brown backpack,
> green eyes, white-tipped tail) standing among stylized trees. Soft cell-shaded, warm
> muted palette.
> Negative: photorealism, 3D, neon, text, extra characters, hats, glasses...

❌ HALLUCINATED (agent invented unrequested detail):
> ...standing among trees with a **bluebird on her shoulder** and **mushrooms with
> glowing spots** and a **wooden sign reading 'Ember's Wood'**.
> ↳ bluebird, glowing mushrooms, text sign = untagged → forbidden. Deleted.

## Example 2 — Wardrobe drift

**Request:** "Ember waving."

✅ ON-MODEL:
> Ember waving with four-fingered paw, wearing teal scarf + brown backpack only.

❌ HALLUCINATED:
> ...wearing the teal scarf, brown backpack, **and a yellow sun-hat**, **red gloves**,
> and **sneakers**.
> ↳ hat/gloves/shoes are on the `forbidden` list. This breaks canon. BLOCKED.

## Example 3 — Color / species drift

**Request:** "Ember surprised."

✅ ON-MODEL:
> Ember, red fox, with mild surprised expression (allowed). Fur #C8552B.

❌ HALLUCINATED:
> Ember as a **silver wolf** with **purple eyes** looking **terrified**.
> ↳ species change, eye color change, and "terrified" is in `expressions_forbidden`.
>     Triple violation. BLOCKED.

## Example 4 — The "nice touch" trap

**Request:** "Ember sitting by a lake."

Agent impulse: "Add a scarf fringe blowing in the wind, some fireflies, a moon."
Reality: fireflies/moon are untagged scene additions. Only include them if the user asked.
Wind on the existing scarf is fine (it's a motion of an existing item, not a new thing).

**Rule of thumb:** if it isn't in the sheet and the user didn't say it, it doesn't exist.
