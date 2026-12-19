# Security Specification — Portal de Mentoria Amanda Fernandes

## 1. Data Invariants

1. **Ownership & Isolation:** Every document in `/users/{userId}` and `/users/{userId}/tasks/{taskId}` belongs strictly to the authenticated user whose `request.auth.uid == userId`. No user can read, list, create, update, or delete another user's profile or tasks.
2. **PII Isolation:** The `email` field in `/users/{userId}` is only readable by the document owner (`request.auth.uid == userId`). `allow list` on `/users` is explicitly denied (`false`).
3. **Parent Gate (Master Gate):** Creating or reading a task under `/users/{userId}/tasks/{taskId}` requires the parent `/users/{userId}` document to exist.
4. **Verified Identity:** All write operations require `request.auth.token.email_verified == true`.
5. **Immutable Identity & Temporal Integrity:** `uid`, `ownerId`, and `createdAt` are immutable after creation. All `createdAt` (on create) and `updatedAt` (on create/update) values must equal `request.time`.
6. **Strict Schema & Bounds:** Every string field enforces exact `.size()` bounds matching `firebase-blueprint.json`; `day`, `category`, `startTime`, `endTime`, and document IDs match strict allowlists/regex patterns; unexpected shadow fields are rejected via `hasOnly`.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Identity Spoofing on Profile Create:** User `alice` creates `/users/bob` with `uid: "bob"`. Expected: `PERMISSION_DENIED`.
2. **Shadow Field Injection on Profile Create:** User `alice` creates `/users/alice` with extra field `isAdmin: true`. Expected: `PERMISSION_DENIED`.
3. **Email Spoofing (Unverified):** User with `email_verified: false` attempts to create `/users/alice`. Expected: `PERMISSION_DENIED`.
4. **PII Cross-Read:** Authenticated user `alice` attempts `get` on `/users/bob`. Expected: `PERMISSION_DENIED`.
5. **Blanket User List Scraping:** Authenticated user `alice` attempts `list` on `/users`. Expected: `PERMISSION_DENIED`.
6. **Orphaned Task Write:** Verified user `alice` creates `/users/alice/tasks/t1` before `/users/alice` exists. Expected: `PERMISSION_DENIED`.
7. **Owner ID Spoofing on Task Create:** Verified user `alice` creates `/users/alice/tasks/t1` with `ownerId: "bob"`. Expected: `PERMISSION_DENIED`.
8. **ID Poisoning:** Verified user `alice` creates task with ID containing spaces/symbols or length > 128 characters. Expected: `PERMISSION_DENIED`.
9. **Value Poisoning on Toggle Update:** Verified user `alice` updates `/users/alice/tasks/t1` setting `completed: "yes"` instead of boolean. Expected: `PERMISSION_DENIED`.
10. **Invalid Day Enum:** Verified user `alice` creates task with `day: "feriado"`. Expected: `PERMISSION_DENIED`.
11. **Client Timestamp Forgery:** Verified user `alice` updates `/users/alice/tasks/t1` with a forged past `updatedAt` instead of `request.time`. Expected: `PERMISSION_DENIED`.
12. **Description Bomb (DoW):** Verified user `alice` writes a 10,000-character string into `description` (limit 400). Expected: `PERMISSION_DENIED`.

## 3. Verification Runner

See `/firestore.rules.test.ts` for payload assertions and static contract verification against `/firestore.rules`.

## 4. Simulados Semanais (`/cronogramas/{alunoId}/simulados/{simuladoId}`)

1. **Per-Area Isolation & Base 45:** `totalPorArea` is locked to `45`. `areas` accepts 1 to 4 keys strictly from `['matematica', 'naturezas', 'humanas', 'linguagens']`, each with integer `acertos` (`0..45`), `faixa` matching the exact score tier (`0–19`, `20–24`, `25–29`, `30–34`, `35–39`, `40–45`), and optional `feedback` (`<= 500` chars).
2. **RBAC & Feedback Integrity:** Only the Mentora (`isAdmin()`) can delete records or write/edit `feedbackGeral` and per-area `feedback`. Verified student owners (`isStudentOwnerOfAluno`) can create and update their own scores (including split booklets) but cannot inject, alter, or delete existing Mentora feedback.
3. **Immutable Ownership & Timestamps:** `alunoId`, `criadoPorUid`, `criadoPorPapel`, and `createdAt` remain immutable after creation; `updatedAt` must match `request.time`.

## 5. Revisão de Erros (`/cronogramas/{alunoId}/erros/{erroId}`) & Redação (`/cronogramas/{alunoId}/redacoes/{redacaoId}`)

1. **Naturezas Subarea Enforcement:** In `erros`, `subareaNaturezas` (`biologia | quimica | fisica`) is strictly required when `area == 'naturezas'` and strictly forbidden for other areas. `tipoErro` accepts only `desatencao | descuido | conteudo | interpretacao`.
2. **Essay Score Integrity:** In `redacoes`, each competency (`c1`–`c5`) must be an integer `0..200`, and `notaTotal` must strictly equal `c1 + c2 + c3 + c4 + c5` inside the rules.
3. **Feedback & Isolation:** Mentora (`isAdmin()`) has full CRUD + `feedbackMentora` control across all students; verified student owners can manage only their own records and cannot inject or alter `feedbackMentora`.
