# SchoolPoint AI Knowledge Base

This directory contains structured documentation for OpenCode agents working on the SchoolPoint monorepo.

## How to Use This Knowledge Base

1. **Start with AGENTS.md** in the project root for mandatory workflow and rules.
2. **Read the relevant file** for your task area from the table below.
3. **Always verify against source code** — documentation is context, not authority.

## Task Area → Documentation

| Task area | File |
|-----------|------|
| Architecture overview | `architecture.md` |
| Backend (Java/Spring) | `backend.md` |
| Frontend (React/TS) | `frontend.md` |
| Security/Auth | `security.md` |
| Database/Migrations | `database.md` |
| Content Studio | `content-studio.md` |
| Lesson Editor | `lesson-editor.md` |
| Lesson PDF (Lesson Editor integration) | `lesson-pdf.md` |
| Pinned Audio & PDF panel lifecycle (Lesson Editor) | `pinned-audio-pdf-panel.md` |
| Math Editor | `math-editor.md` |
| Homework | `homework.md` |
| Assessment/Quiz | `assessment.md` |
| Audit system | `audit.md` |
| PDF Detector Service (Python/FastAPI/OpenCV) | `pdf-detector-service.md` |
| Navigation | `navigation.md` |
| Testing | `testing.md` |
| Known issues | `known-issues.md` |
| Architecture decisions (ADRs) | `decisions.md` |
| Current development session | `SESSION.md` |

## Authoritative Sources

- **Source code** is always authoritative over documentation.
- **Database migrations** are authoritative over entity definitions.
- **Tests** are authoritative over described behavior.
- **API contracts (DTOs)** are authoritative over endpoint documentation.

## How to Update

After a substantial change to the corresponding area, update the relevant file. Do not update documentation after every minor change. Keep documentation accurate and concise.

## Document Structure

Each document follows this pattern:

```markdown
## Current implementation
(Verified against current source code)

## Historical decisions
(Decisions from agent.md or past discussions, marked as historical)

## Known issues
(Confirmed problems)

## Needs verification
(Items not yet confirmed against current code)
```
