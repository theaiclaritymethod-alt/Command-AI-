# Image Generation Workflow

How to convert a scene request → an on-model image prompt, step by step.
Follow the order. The Fidelity Checklist (`fidelity_checklist.md`) is the gate at the end.

## Input
- Active `character_sheet.yaml`
- User request, e.g. *"Ember standing on a hill at sunset, looking curious."*

## Step 1 — Parse the request
Split into two buckets:
- **Character bucket** (must come from sheet): species, colors, wardrobe, features.
- **Scene bucket** (may come from user): pose, location, time of day, action, camera.

For the example:
- Character bucket: red fox, orange fur #C8552B, cream belly, teal scarf, brown backpack,
  green eyes, white-tipped tail.
- Scene bucket: standing on a hill, sunset, curious expression.

## Step 2 — Pull only needed sheet fields (quote them)
```
fur.primary  = #C8552B
fur.secondary = #F2D9B1
markings     = white-tipped tail, cream blaze
eyes.color   = #2E7D5B
wardrobe     = teal scarf (#1F6F78), brown backpack (#6B4F3A)
expressions  = curious (allowed)
art_direction = flat 2D, soft cell-shaded, storybook
```

## Step 3 — Compose the positive prompt (sheet + requested scene only)
> "Flat 2D soft cell-shaded storybook illustration of Ember, a young red fox standing
> upright on a grassy hill at sunset. Warm orange-red fur (#C8552B) with cream belly and
> muzzle (#F2D9B1), white-tipped fluffy tail, small cream blaze between the eyes, large
> friendly green eyes (#2E7D5B), tall pointed ears with cream inner ear. Wearing a teal
> scarf (#1F6F78) wrapped twice and a small worn brown canvas backpack (#6B4F3A). Curious
> expression. Clean medium ink outline, warm muted palette, simple two-tone shading,
> gentle sunset backlight."

Note what is deliberately **absent**: no hat, no glasses, no city, no other characters,
no text, no photoreal fur. Those are forbidden and were never added.

## Step 4 — Compose the negative prompt (verbatim from `forbidden`)
> "photorealism, 3D render, CGI, gritty, dark, horror, neon colors, heavy fur texture,
> human hands, human feet, opposable thumbs, visible claws, extra limbs, wings, horns,
> different fur colors, glasses, hat, crown, gloves, shoes, jewelry, unrequested
> background objects, cars, buildings, tech, text, logos, extra characters"

## Step 5 — Tag + delete untagged (anti-hallucination)
Go element by element; anything without a `[sheet:]` or `[request:]` tag is deleted.
If you find yourself writing "maybe add a bird" or "add some flowers" — STOP. Those are
untagged → remove unless the user explicitly asked.

## Step 6 — Run Fidelity Checklist, emit Fidelity Report, then generate.

---

## Video extension (deferred — wire in when ready)

When you add image-to-video, the SAME gate applies, but in this order:

1. **Lock the source frame(s).** Generate the on-model image(s) first and pass them through
   the full Fidelity Checklist. The character must be perfect *before* any motion.
2. **Animate only what passed.** Feed the approved frame(s) to the video engine
   (Runway / Kling / Luma / Stable Video Diffusion / your choice). The motion prompt may
   describe camera move, character action, wind, blinking — but MUST NOT alter appearance,
   wardrobe, colors, or add props.
3. **Re-validate the output.** Sample frames from the video and re-check against the sheet.
   If the engine drifted (color shift, extra limb, new prop), regenerate from the locked
   frame with a stricter negative prompt, or restrict the motion prompt to camera-only.
4. **Never let motion introduce detail the sheet forbids.** If the engine can't stay
   on-model, prefer camera moves over character morphs.

The principle is unchanged: the character is a fixed asset; video only moves it.
