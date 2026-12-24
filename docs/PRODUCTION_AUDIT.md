# Command AI: production pipeline audit (24 December 2026)

## What can be reused
| Need | Existing part | State |
|---|---|---|
| Content calendar | ContentCalendarPage, contentCalendarService, `content_calendar_items` | Works; missing fields (below) |
| Calendar to production | `launchCalendarDayToProductionBatch` | Creates a video project and 3 tasks |
| Agents | 12 roles in `agents/roster.ts`, including Executive Director, Creative Director, QA Director | Reuse. There is no "Visual Director" or "Shotlist Director" role |
| Video Studio | Shots, prompts, images, stitcher | Reuse; stitching runs in the browser |
| Quality Control | `qaGateService.ts` | Checks text only, never looks at images, audio or video |
| Approvals, activity log, auth, Firestore rules | Existing | Reuse |
| AI providers | `aiRouterService.ts` | Reuse for text |

## Gaps
1. **Calendar:** no "approved" state, and no audience, platform, format, brand, publication date, call to action or output list.
2. **Tasks:** only Pending / In Progress / Done. No dependencies, outputs, errors, QC result or revision history.
3. **Orchestration:** runs in the open browser tab. Closing it stops production.
4. **Assets:** images and audio are stored in one browser (IndexedDB), so a server cannot reach them.
5. **APIs:** HeyGen is only asked for remaining credits; it never renders video. Video clips exist only through a paid Gemini model (AI Twin), now blocked by default.
6. **Tests:** there were none before this stage.

## Blockers for full autonomy
- **Background running** needs server access to the database (a Firebase service account) and a server that stays awake.
- **Shared asset storage** (Firebase Cloud Storage) requires the Blaze plan.
- **Generated video clips** need a paid provider. Free testing can produce images, narration and a stitched video with camera motion.

## Stages
1. **Done:** work-order engine (`src/packages/production/`): lifecycle, dependencies, parallel runs, retries, QC revisions, recovery, stable IDs. Tested with simulated workers. Not yet connected to the app.
2. Save work orders in Firestore (new collection and rules); add calendar approval and the missing fields; "Start production" button.
3. Connect the workers: script, images, voiceover, captions.
4. QC on real files, browser assembly, final package, report to the Executive Director, calendar update.
5. Production dashboard, filmmaking skill modules, autonomy settings.
6. Background server execution (after the blockers above are decided).

## Running the tests
`npx tsx --test tests/production.test.ts`
