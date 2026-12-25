# Fidelity Checklist — the hard gate

The agent runs this BEFORE calling the image (or video) tool. All boxes must be checked
or the generation is BLOCKED.

## 1. Sheet loaded?
- [ ] Active `character_sheet.yaml` is loaded and the named character exists.
- [ ] If not, agent stopped and asked — did NOT guess.

## 2. Source-tagging (anti-hallucination core)
For every visible element in the planned prompt, confirm a source tag exists:
- [ ] Each character attribute maps to a `sheet:` field (quote it).
- [ ] Each scene/action element maps to a `request:` statement from the user.
- [ ] ZERO untagged elements remain. (If any were found, they were deleted, and the
      deletions are listed in the Fidelity Report.)

## 3. Forbidden-list sweep
- [ ] None of the sheet's `forbidden` items appear in the positive prompt.
- [ ] Every `forbidden` item is present in the negative prompt.
- [ ] No extra props, background objects, or extra characters were added.

## 4. Wardrobe & color lock
- [ ] Only wardrobe items from the sheet are present, in the listed colors.
- [ ] Fur / eye / marking colors exactly match the sheet hex values (or named equivalents).
- [ ] No color shifts, no new accessories.

## 5. Expression lock
- [ ] Expression (if specified) is in `expressions_allowed`.
- [ ] No `expressions_forbidden` state was used.

## 6. Art-direction lock
- [ ] Style, linework, palette, and shading match `art_direction`.
- [ ] No photoreal / 3D / gritty / neon drift.

## 7. Deviation handling
- [ ] If the user requested something off-sheet, it was flagged as a DEVIATION.
- [ ] If it was on the `forbidden` list, explicit user confirmation was obtained.
- [ ] If allowed, it is tagged `request:` and the user was told to update the sheet.

## Decision
- [ ] ALL boxes checked → Status: **PASS** → emit Fidelity Report → generate.
- [ ] ANY box unchecked → Status: **BLOCKED** → fix or ask the user. Do NOT generate.
