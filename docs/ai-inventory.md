# AI conversation inventory

Assessment repository through `7933d5f`, 13 December 2026. This is an index. The conversation records are in [prompts](../prompts/).

## Codex

Local discovery found three user threads and eight Guardian review threads. Source locations follow `~/.codex/sessions/YYYY/MM/DD/<filename>`. Parentage comes from native `parent_thread_id`. Each link uses the exact source filename. Dates in the first column are IST.

| Start | Thread | Parent | Records | Before audit | Export status |
| --- | --- | --- | ---: | --- | --- |
| 11 Dec 19:14:43 | [01a26559](../prompts/codex/rollout-2026-12-11T19-14-43-01a26559-554b-7233-add3-a2348289df7e.jsonl) | Main | 241 | 241 | Complete |
| 11 Dec 19:45:03 | [01a26575](../prompts/codex/rollout-2026-12-11T19-45-03-01a26575-1b24-76d3-a3d0-166872739010.jsonl) | 01a26559 | 70 | 70 | Complete including abort |
| 11 Dec 20:05:07 | [01a26587](../prompts/codex/rollout-2026-12-11T20-05-07-01a26587-7a4d-79b1-a7f8-37407b038ba9.jsonl) | 01a26559 | 17 | 17 | Complete |
| 11 Dec 20:16:37 | [01a26592](../prompts/codex/rollout-2026-12-11T20-16-37-01a26592-0439-7c10-b776-4df4c2169da4.jsonl) | Main | 2606 | Absent | Complete |
| 11 Dec 20:17:52 | [01a26593](../prompts/codex/rollout-2026-12-11T20-17-52-01a26593-28b0-7dd2-a4e6-162ec715ae3d.jsonl) | 01a26592 | 506 | 123 of 506 | Complete |
| 12 Dec 10:36:10 | [01a268a4](../prompts/codex/rollout-2026-12-12T10-36-10-01a268a4-f2f9-7070-a01d-7ef88763981a.jsonl) | 01a26592 | 280 | Absent | Complete |
| 12 Dec 23:33:36 | [01a26b6c](../prompts/codex/rollout-2026-12-12T23-33-36-01a26b6c-b7e2-7112-8149-6a3ac1a4bc7d.jsonl) | Main | 3059 | Absent | Active snapshot |
| 12 Dec 23:39:01 | [01a26b71](../prompts/codex/rollout-2026-12-12T23-39-01-01a26b71-ad94-73b1-9cf9-b575d1593c0d.jsonl) | 01a26b6c | 141 | Absent | Complete |
| 13 Dec 01:12:10 | [01a26bc6](../prompts/codex/rollout-2026-12-13T01-12-10-01a26bc6-f38e-7df2-a7b8-9b4b1d2950ae.jsonl) | 01a26b6c | 220 | Absent | Complete |
| 13 Dec 02:01:27 | [01a26bf4](../prompts/codex/rollout-2026-12-13T02-01-27-01a26bf4-1497-72a2-85df-96e6e806b457.jsonl) | 01a26b6c | 166 | Absent | Complete |
| 13 Dec 10:51:36 | [01a26dd9](../prompts/codex/rollout-2026-12-13T10-51-36-01a26dd9-7199-7b52-b9a7-c5775452f7a9.jsonl) | 01a26b6c | 32 | Absent | Review snapshot, may grow |

Checked 7,338 JSONL records. Complete means all records in the corresponding local source at capture time. It does not guarantee that the provider retained every interaction. The two open snapshots must be checked again after the thread closes. A final answer cannot appear in its own export.

The four pre-existing JSONL files matched the corresponding native record sequences after reproducing the earlier redactions. One ended 383 records early. The files now include original tool interactions, attachments embedded in JSONL and provider metadata, with targeted redactions of personal identifiers, local paths and credential values. Four [pasted text attachments](../prompts/codex/attachments/) referenced by user messages were copied byte-for-byte. Native source files were left intact.

## Other tools and manual evidence

- **ChatGPT.** Compare the full brainstorming and F1 design, PostgreSQL schema and authentication threads with the [saved text](../prompts/chatgpt/). The schema and authentication files begin mid-discussion. Supply native exports or complete share links covering missing turns and attachments. Check the origin of the backend and Counterfoil master prompts, later UI references and deployment or audit discussions against your account. Include every additional assessment thread used.
- **Claude.** The [design review](../prompts/claude/Claude_brainstrom%20%26%20Comparison.md) matches a standalone design document. Supply its parent conversation. Verify the [UI brainstorming text](../prompts/claude/UI_BrainStrom.txt) against the full Claude conversation, including any generated artifacts and follow-ups.
- **OpenCode.** The [comparison](../prompts/opencode/BrainStrom%20%26%20Comparing.md) matches a standalone final document. No associated session was located in the local stores checked. Supply the original session or a complete provider-supported copy.
- Preserve the original records. Only redact credentials, personal information and local paths. A design document, extracted answer or manually selected excerpt cannot establish conversation completeness.

## Historical attribution

Git recognizes co-author trailers in 27 of 31 commits. Of those, 23 use the assessment email and four use an alternate address. No stored message has the two blank lines required in the PDF.

- `f32a176`, `bfc0ec6`, `6addc54` place the credit directly below the title without a blank separator. Git treats it as part of the subject paragraph.
- `2b63345`, `94b0e0e`, `e7217ed`, `b32c1e6` use `codex@example.invalid`. The [backend discussion](../prompts/codex/BackendConvo.txt) records the switch in proposed credits.
- `401caca` has no trailer. It added the three-line UUID users migration. The [schema conversation](../prompts/chatgpt/PostgreSQL_Schema_Development.txt) records manual SQL intent, AI setup and debugging assistance and a proposed ChatGPT credit. Codex prepared earlier tests. These records do not establish who wrote the SQL or the exact assistance applied to the commit. The applicant must clarify.
- GitHub displayed the name Codex with the account [@ai](https://github.com/ai) on [3b3eb41](https://github.com/PrathamMevada23/Event_Ticket_Booking_System/commit/3b3eb41). The required address matches a [legacy username-based noreply address](https://docs.github.com/en/account-and-profile/reference/email-addresses-reference). GitHub account association is not evidence of participation by that person. See [GitHub co-author guidance](https://docs.github.com/en/pull-requests/committing-changes-to-your-project/creating-and-editing-commits/creating-a-commit-with-multiple-authors).

Keep the historical commits intact. Disclose the discrepancies and confirm the required email with the assessor. Earlier Git objects still contain pre-redaction personal metadata. Review exposure before making a repository or share link public. A Git bundle includes historic objects too.

## Targeted reference image redaction

The native Codex transcript ending in `01a26b6c-b7e2-7112-8149-6a3ac1a4bc7d.jsonl` received the assessment-permitted privacy redaction for third-party information. Four reference images were edited to remove names, profile imagery, and machine-readable passes or associated identifiers. The four originals appeared in records 413, 951 and 1941. Only those 12 embedded PNG payloads changed. The native record order and surrounding content are preserved.

The four unpublished commits were reconstructed with their original messages, author and committer dates, and attribution. The published base and the earlier audit checkpoint are unchanged.

| Original commit | Reconstructed commit |
| --- | --- |
| `98beb2647283` | `64b8b3a8a141` |
| `089b64f011a1` | `44c0d58c7570` |
| `eaaa9cbc5fd0` | `428dba426d16` |
| `a3064f4ad2cd` | `6c99b0250b80` |

The original images are absent from the reconstructed branch. The private local recovery reference retains the original branch for recovery and is excluded from publication.
