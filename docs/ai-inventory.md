# AI conversation inventory

Working-tree review on 13 December 2026, based on `fca9b48`. The [reviewer guide](../prompts/README.md) lists topics, attachments and original filenames. This inventory describes local evidence. No publication or change to Git history was performed during recovery.

## Codex

All seven missing threads were located by unambiguous index prefix and verified against the full native ID and source filename. The 11 earlier exports and seven recovered threads comprise five main conversations and 13 Guardian reviews. Guardian records carry their parent's `session_id`. Their own `id` and `parent_thread_id` distinguish them. All 18 thread IDs and all 18 sanitized file hashes are distinct.

The first column gives day and local time in December 2026 (IST). Parent numbers refer to the reviewer guide. Sizes are exact bytes on disk after redaction.

| Start | Codex file | Native thread ID | Parent | Records | Bytes | Coverage |
| --- | --- | --- | --- | ---: | ---: | --- |
| 11 19:14:43 | [02_Tooling_Setup_and_Git_Revert.jsonl](../prompts/codex/02_Tooling_Setup_and_Git_Revert.jsonl) | `01a26559-554b-7233-add3-a2348289df7e` | Main | 241 | 946,635 | Full local file |
| 11 19:45:03 | [03_Guardian_Skills_and_Toolchain.jsonl](../prompts/codex/03_Guardian_Skills_and_Toolchain.jsonl) | `01a26575-1b24-76d3-a3d0-166872739010` | 02 | 70 | 318,365 | Full file, interrupted |
| 11 20:05:07 | [04_Guardian_Git_Revert.jsonl](../prompts/codex/04_Guardian_Git_Revert.jsonl) | `01a26587-7a4d-79b1-a7f8-37407b038ba9` | 02 | 17 | 253,282 | Full local file |
| 11 20:16:37 | [05_Backend_Development_and_API_Tests.jsonl](../prompts/codex/05_Backend_Development_and_API_Tests.jsonl) | `01a26592-0439-7c10-b776-4df4c2169da4` | Main | 2,606 | 6,978,825 | Full local file |
| 11 20:17:52 | [07_Guardian_Database_and_Authentication.jsonl](../prompts/codex/07_Guardian_Database_and_Authentication.jsonl) | `01a26593-28b0-7dd2-a4e6-162ec715ae3d` | 05 | 506 | 1,760,700 | Full local file |
| 12 10:36:10 | [08_Guardian_Booking_API_and_Seed_Tests.jsonl](../prompts/codex/08_Guardian_Booking_API_and_Seed_Tests.jsonl) | `01a268a4-f2f9-7070-a01d-7ef88763981a` | 05 | 280 | 1,080,784 | Full local file |
| 12 23:33:36 | [09_Frontend_Development_and_Readiness_Audit.jsonl](../prompts/codex/09_Frontend_Development_and_Readiness_Audit.jsonl) | `01a26b6c-b7e2-7112-8149-6a3ac1a4bc7d` | Main | 4,712 | 81,900,222 | Full, extended from 3,059 |
| 12 23:39:01 | [10_Guardian_Frontend_and_Lighthouse.jsonl](../prompts/codex/10_Guardian_Frontend_and_Lighthouse.jsonl) | `01a26b71-ad94-73b1-9cf9-b575d1593c0d` | 09 | 141 | 641,472 | Full local file |
| 13 01:12:10 | [11_Guardian_Admin_and_Browser_Sessions.jsonl](../prompts/codex/11_Guardian_Admin_and_Browser_Sessions.jsonl) | `01a26bc6-f38e-7df2-a7b8-9b4b1d2950ae` | 09 | 220 | 1,023,946 | Full local file |
| 13 02:01:27 | [12_Guardian_Coverage_and_Accessibility.jsonl](../prompts/codex/12_Guardian_Coverage_and_Accessibility.jsonl) | `01a26bf4-1497-72a2-85df-96e6e806b457` | 09 | 166 | 850,383 | Full local file |
| 13 10:51:36 | [13_Guardian_GitHub_Attribution.jsonl](../prompts/codex/13_Guardian_GitHub_Attribution.jsonl) | `01a26dd9-7199-7b52-b9a7-c5775452f7a9` | 09 | 219 | 942,550 | Full, extended from 32 |
| 13 11:47:39 | [14_Guardian_Deployment_and_Proxy_Tests.jsonl](../prompts/codex/14_Guardian_Deployment_and_Proxy_Tests.jsonl) | `01a26e0c-c223-7f90-87da-a2ea75dcfb0f` | 09 | 205 | 1,098,728 | Full local file |
| 13 17:24:30 | [15_Security_Assessment_and_Daybreak_Setup.jsonl](../prompts/codex/15_Security_Assessment_and_Daybreak_Setup.jsonl) | `01a26f41-1219-7292-9078-25aa21dd45d5` | Main | 133 | 635,515 | Full archived file¹ |
| 13 17:27:55 | [16_Guardian_Interrupted_Security_Review.jsonl](../prompts/codex/16_Guardian_Interrupted_Security_Review.jsonl) | `01a26f44-47fa-7c63-a878-46ddef3660b0` | 15 | 12 | 78,041 | Full file, interrupted |
| 13 17:28:16 | [17_Guardian_Daybreak_Browser_Access.jsonl](../prompts/codex/17_Guardian_Daybreak_Browser_Access.jsonl) | `01a26f44-99bd-79d3-9a7e-8d08b4abaa41` | 15 | 30 | 164,305 | Full file, interrupted |
| 13 17:34:09 | [18_Security_Performance_CI_and_Archive.jsonl](../prompts/codex/18_Security_Performance_CI_and_Archive.jsonl) | `01a26f49-fb68-7672-b119-ba855eb3d514` | Main | 1,402 | 5,414,303 | Active snapshot² |
| 13 17:34:32 | [19_Guardian_Security_and_CI_Investigation.jsonl](../prompts/codex/19_Guardian_Security_and_CI_Investigation.jsonl) | `01a26f4a-54ba-73b0-a257-905d8c1cbda3` | 18 | 200 | 686,476 | Full file, interrupted |
| 13 18:04:40 | [20_Guardian_Linux_CI_and_Archive_Checks.jsonl](../prompts/codex/20_Guardian_Linux_CI_and_Archive_Checks.jsonl) | `01a26f65-edb5-7f93-8f60-9fea1c9d06f5` | 18 | 74 | 805,484 | Full local file |

¹ The archived file contains a source-truncated screenshot in record 87. Its native marker and both surviving fragments are preserved. No complete replacement was inferred. Interrupted threads retain the original interruption rather than an invented conclusion.

² The active thread snapshot ends at ordinal 1401 on 13 December at 20:17:26 IST, including the completed reply ending “The README is ready for your review.” The original 818 records remain a byte-identical prefix. The extension includes archive recovery and README verification. The next export request is excluded. A separate Guardian thread (`01a26fde-7542-7a31-bbad-0110f85f3052`) awaits review and export.

## Verification and redactions

- Checked the project working directory and parent relationships in local Codex session and archive stores. Seventeen copies match the full source lengths at capture. The active copy matches the first 1,402 records. All 11,234 lines parse as JSON. Ordinals are contiguous from zero in each file. Timestamps, record types, roles and tool call identifiers match the native records in order.
- Codex 09 gained 1,653 records and 13 gained 187. Their previous 3,059 and 32 records respectively remain byte-identical prefixes. Newly recovered lines were compared byte-for-byte against the source with only the permitted masks applied. The private original stores were left intact.
- The official assessment permits masking credentials, personal information and local file paths. Existing masks were retained. New masks cover local database passwords, personal names and email addresses, private account or worker identifiers, personal conversation links, home paths and temporary or runner directories. No generic deletion of tool output, timestamps or approval history was performed.
- The initial review screened all 18 threads and eight pasted attachments for credentials, token formats, personal identifiers and local paths. Checked 187 embedded image data references, including the native fragment, with hash comparison, thumbnail inspection and local OCR of 117 distinct payloads or previews. Four previously protected images recurred in record 3494 of Codex 09. The same four redacted copies were used again, bringing the total to 16 protected occurrences. Other image references match their source bytes.
- No live credential was confirmed. Public repository references, placeholder addresses, documentation tokens, test fixtures and generic system paths can remain. Pattern matching and OCR can miss private content. Opaque provider data was preserved without decryption. Historic Git objects were outside this working-tree check.
- The Codex 18 extension used the same text masks. Four embedded previews were checked with local OCR. At ordinal 866, one contact sheet repeated four private reference thumbnails. Only that image payload was replaced with `[redacted-private-image-preview]`. The other three images and the original private session remain intact. The README prompt was screened separately.
- All nine referenced pasted text files match their original bytes, including repeated submissions with distinct attachment identifiers. The largest individual file is 81,900,222 bytes (78.11 MiB). Every file in prompts is below 100,000,000 bytes and [GitHub's 100 MiB ceiling](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github). Codex 09 exceeds the 50 MiB warning threshold.

## Other tools and manual evidence

Local checks covered likely export folders, downloaded ZIP indexes, Claude session locations, the OpenCode session database and project design files. The local Pro_Bridge API was unavailable. Provider account histories were not verified. An absent local export does not prove a session never existed.

- **ChatGPT.** The [schema](../prompts/chatgpt/02_PostgreSQL_Schema_and_Migrations.txt) and [authentication](../prompts/chatgpt/03_Registration_and_JWT_Authentication.txt) excerpts lack opening context. The [security prompt](../prompts/chatgpt/04_Security_and_Performance_Test_Prompt.txt) matches two Codex attachments. Its originating discussion, if any, is unverified. The [F1 discussion](../prompts/chatgpt/01_Assessment_and_F1_Architecture.txt) has no independently verified full export. No separate provider transcript of live provisioning was located.
- **Claude.** The [architecture review](../prompts/claude/01_Architecture_Review_and_Recommendations.md) is byte-identical to the local standalone design document. Its parent exchange is missing. The [UI text](../prompts/claude/02_Interface_Design_and_Visual_Direction.txt) lacks a verified provider history and artifact inventory.
- **OpenCode.** The [comparison](../prompts/opencode/01_F1_and_Claude_Design_Comparison.md) is byte-identical to the standalone final design review. No matching session was found by project path, title or assessment terms in the local message store.
- A complete provider export, a permitted public share link or a complete copy when the provider cannot export is still needed for missing exchanges. The text records in Codex 01 and 06 remain separate evidence.

## Historical attribution

At the earlier 31-commit audit, Git recognized co-author trailers in 27 of 31 commits. Of those, 23 use the assessment email and four use an alternate address. No stored message has the two blank lines required in the PDF.

- `f32a176`, `bfc0ec6`, `6addc54` place the credit directly below the title without a blank separator. Git treats it as part of the subject paragraph.
- `2b63345`, `94b0e0e`, `e7217ed`, `b32c1e6` use `codex@example.invalid`. The [backend discussion](../prompts/codex/06_Backend_TDD_and_Readiness_Notes.txt) records the switch in proposed credits.
- `401caca` has no trailer. It added the three-line UUID users migration. The [schema conversation](../prompts/chatgpt/02_PostgreSQL_Schema_and_Migrations.txt) records manual SQL intent, AI setup and debugging assistance and a proposed ChatGPT credit. Codex prepared earlier tests. These records do not establish who wrote the SQL or the exact assistance applied to the commit. The applicant must clarify.
- GitHub displayed the name Codex with the account [@ai](https://github.com/ai) on [3b3eb41](https://github.com/PrathamMevada23/Event_Ticket_Booking_System/commit/3b3eb41). The required address matches a [legacy username-based noreply address](https://docs.github.com/en/account-and-profile/reference/email-addresses-reference). GitHub account association is not evidence of participation by that person. See [GitHub co-author guidance](https://docs.github.com/en/pull-requests/committing-changes-to-your-project/creating-and-editing-commits/creating-a-commit-with-multiple-authors).

Keep the historical commits intact. Disclose the discrepancies and confirm the required email with the assessor. Earlier Git objects still contain pre-redaction personal metadata. Review exposure before making a repository or share link public. A Git bundle includes historic objects too.

## Targeted reference image redaction

The native Codex transcript ending in `01a26b6c-b7e2-7112-8149-6a3ac1a4bc7d.jsonl` received the assessment-permitted privacy redaction for third-party information. Four reference images were edited to remove names, profile imagery, and machine-readable passes or associated identifiers. The four originals appeared in records 413, 951 and 1941. At that checkpoint only those 12 embedded PNG payloads changed. Recovery also protected the four later repeats in record 3494. The native record order and surrounding content are preserved.

During the earlier privacy remediation, the four then-unpublished commits were reconstructed with their original messages, author and committer dates, and attribution. The published base and the earlier audit checkpoint are unchanged.

| Original commit | Reconstructed commit |
| --- | --- |
| `98beb2647283` | `64b8b3a8a141` |
| `089b64f011a1` | `44c0d58c7570` |
| `eaaa9cbc5fd0` | `428dba426d16` |
| `a3064f4ad2cd` | `6c99b0250b80` |

The original images are absent from the reconstructed branch. The private local recovery reference retains the original branch for recovery and is excluded from publication.
