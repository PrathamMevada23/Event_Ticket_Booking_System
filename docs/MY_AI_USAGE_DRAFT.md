# My AI Usage — material for the final README

**Working draft.** This is not the finalized README section or an original conversation export. Review the personal contribution statements, reconcile attribution and confirm the remaining development/deployment evidence before copying it into `README.md` under the exact heading `My AI Usage`.

## Tools and how I used them

| Tool | Role in Counterfoil | Concrete examples |
|---|---|---|
| ChatGPT | Requirements discussion, architecture planning, technical learning, debugging guidance and review | Compared technologies, reviewed the Claude/OpenCode proposals, discussed concurrency and capacity invariants, prepared controlled development prompts, guided manual PostgreSQL work, and helped with Postman troubleshooting and deployment planning. |
| Claude | Architecture critique and UI brainstorming | Reviewed the initial design for scope, raw SQL, modularity and testing choices; contributed to the Counterfoil visual exploration. |
| OpenCode | Additional architecture review | Compared earlier proposals, raised operational, transaction, test-isolation and security concerns, and produced a consolidated design review for further scrutiny. |
| Codex | AI-assisted implementation and verification | Scaffolded the application, generated tests, implemented backend features and the frontend, helped debug failures, produced audit/hardening reports, and prepared the Cloudflare/Render/Neon deployment integration. |

The development toolkit also included Context7, PostgreSQL best-practice guidance and the Superpowers TDD, systematic-debugging and verification skills. These are supporting tools or instructions used through the coding workflow, not independent human contributors. Bee was evaluated but not installed because the reviewed adapter did not fit the required test-first workflow. Tool availability is not the same as evidence that a tool was invoked; the original sessions identify actual usage.

## My contribution and the boundary between my work and AI work

I used AI assistance rather than claiming that the entire application was written manually. I decided to use a modular monolith, PostgreSQL, explicit SQL and an incremental SDD/TDD process after discussing alternatives. I selected the Counterfoil product direction and the free-tier deployment architecture. I also chose to work directly with the database to learn what the generated code depended on.

I worked through PostgreSQL schema creation and migration execution with ChatGPT guidance, including test-database configuration, normalization constraints and SQL errors. I asked Codex to prepare RED tests without writing the relevant schema migrations, then worked on the SQL myself. That was AI-assisted manual development, not unaided authorship. I used Postman to explore the API, authentication and booking ownership, and reviewed the relationship between request inputs and database behavior.

Codex assisted substantially with application implementation, automated tests, refactoring, frontend development, verification and deployment configuration. I do not claim to have personally authored every generated function or run every automated check reported by Codex. The Git commits and original conversations are the more precise record of who or what contributed to individual changes.

**Confirm before finalizing:** The exact SQL files and Git commits I personally edited, which manual API checks I completed, which production configuration steps I performed, and the final hosted verification outcomes. Do not infer personal authorship from a commit being made under my Git identity.

## Examples where AI output needed review

- A design based only on available-seat limits could prevent a valid cancellation after seats were added. The review introduced a separate capacity invariant.
- A proposed eligibility check combined time evaluation with lock acquisition. The revised design obtains database time after acquiring the event lock to avoid using stale eligibility information.
- The original users-schema tests expected automatic email normalization, while the first CHECK constraint only rejected unnormalized input. This required clarification of the intended behavior and a normalization trigger.
- The initial production Blueprint selected a paid Render plan for automatic pre-deployment migrations, which conflicted with the free-tier goal. The deployment direction changed to Render Free and manual production migrations with a separate direct Neon connection.

These examples include both design-level corrections and implementation/debugging issues. They should not be described as failures observed in production unless supporting evidence exists. The engineering journal gives the fuller context and verification boundaries.

## Attribution and conversation records

The assessment requires a co-author trailer for every AI-assisted commit and specifies two empty lines before the trailer, using this format:

```text
Co-authored-by: AI Tool Name <AI@users.noreply.github.com>
```

An apparent GitHub email-matching collision caused the prescribed address to resolve to an unrelated account named `ai`. Some subsequent commits used alternative attribution. The Stage 4 audit found historical inconsistencies, including attribution in commit subjects, alternative email formats, a commit without an AI trailer (`401caca`) and differences from the prescribed blank-line convention. I should disclose these deviations rather than claim exact compliance or silently change the history. Acceptance of the alternative format by Incubyte has not been confirmed. The actual authorship of `401caca` and the current full-history counts still need checking.

The original AI conversations are required independently of this summary. Preserve every relevant session, including unsuccessful attempts, native Codex exports and any relevant subagent sessions, under `prompts/` or as permitted public share links. Only credentials, personal information and local file paths may be redacted. A formatted or summarized copy, master prompt, architecture document or this draft cannot substitute for the complete original record. Keep the original brainstorming transcript rather than relying solely on its reformatted copy. Review exports for permitted privacy redactions before publication.

## Reflection — proposed wording for my review

AI made it possible to explore alternatives quickly, generate repetitive implementation and test code, and investigate problems within a short assessment window. Its most useful role for me was not simply writing more code: it helped me understand why inventory consistency, database transactions, authentication and reproducible setup matter. It also gave plausible recommendations that required correction. I found that asking for a failing test, inspecting the actual error and reviewing the resulting change was more valuable than accepting a confident explanation. Working through SQL and API requests manually helped me understand the system behind the generated code.

I would use the same controlled workflow again: define the behavior, review alternatives, verify test failures and fixes, and take responsibility for the resulting system. I would also establish the AI-export and commit-attribution process earlier so that disclosure is easier to verify throughout development.

**Before publishing:** Confirm that this reflection accurately represents my own experience and adjust it in my own words where necessary. The final README should state actual current verification results only after the pending polling/logo changes, security assessment and coverage refresh are complete.
