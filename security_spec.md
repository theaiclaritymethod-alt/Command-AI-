# CommandAI Firestore Security Specification

## 1. Data Invariants
1. Every tenant-owned document (`missions`, `projects`, `organizations`, `agents`, `tasks`, `approvals`, `activity_logs`, `settings`, `knowledge_docs`, `author_books`, `video_projects`, `video_shots`, `video_prompts`, `video_results`, `video_revisions`, `video_export_packs`, `trading_bots`, `saved_prompts`, `ai_router_configs`, `ai_runs`, `content_calendar_items`, `production_projects`, `production_work_orders`, `production_api_jobs`, `production_settings`) MUST carry `ownerId == request.auth.uid` on creation and preserve `ownerId` immutably on update.
2. User identity records (`users/{userId}`, `profiles/{userId}`, `settings/{userId}`, `ai_router_configs/{userId}`, `production_settings/{userId}`) are strictly private to `request.auth.uid == userId`. No blanket `list` access is permitted on `users`, `profiles`, `settings`, `ai_router_configs`, or `production_settings`.
3. Users cannot self-escalate roles (`users.role` is restricted to `'owner' | 'member'` on creation and immutable on update).
4. All `createdAt` and `updatedAt` timestamps must match `request.time` on creation, and `updatedAt` must match `request.time` on update while `createdAt` remains immutable.
5. `activity_logs`, `video_revisions`, and `video_export_packs` are strictly immutable after creation (`update` denied).
6. Terminal states (`missions.status == 'Archived'`, `projects.status == 'Completed'`, `approvals.status == 'Approved'`) lock further mutations.
7. Every document ID path variable must satisfy `^[a-zA-Z0-9_\-]+$` and length `<= 128`.
8. Every write requires an authenticated, email-verified user (`request.auth != null && request.auth.token.email_verified == true`).
9. Every `video_shots`, `video_results` `failureTags` array is bounded (`<= 10`) and element-allowlisted via `.hasOnly(...)`.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Unauthenticated Mission Create**: `{ ownerId: "anon", title: "Test", goal: "Test", status: "Planning" }` -> `PERMISSION_DENIED`.
2. **Cross-Tenant Mission Spoofing**: Authenticated as `userA`, create mission with `ownerId: "userB"` -> `PERMISSION_DENIED`.
3. **Shadow Field Injection on Project**: Create project with extra `isAdminVerified: true` -> `PERMISSION_DENIED`.
4. **Role Escalation on User Profile**: Create `users/userA` with `role: "superadmin"` -> `PERMISSION_DENIED`.
5. **PII Cross-User Read**: Authenticated as `userA`, `get(/users/userB)` -> `PERMISSION_DENIED`.
6. **Blanket List Query on Missions**: Authenticated as `userA`, `list(/missions)` without `where('ownerId', '==', 'userA')` -> `PERMISSION_DENIED`.
7. **ID Poisoning Attack**: Create `missions/<1500-char-invalid-id>` -> `PERMISSION_DENIED`.
8. **Timestamp Forgery**: Create mission with backdated client `createdAt` != `request.time` -> `PERMISSION_DENIED`.
9. **Immutable Owner Tampering**: Update project attempting to change `ownerId` -> `PERMISSION_DENIED`.
10. **Terminal State Mutation**: Update project whose existing `status == 'Completed'` -> `PERMISSION_DENIED`.
11. **Activity Log Tampering**: Attempt `update` or `delete` on `activity_logs/{logId}` -> `PERMISSION_DENIED`.
12. **Oversized Payload Attack**: Create mission with `goal` > 4000 characters -> `PERMISSION_DENIED`.
