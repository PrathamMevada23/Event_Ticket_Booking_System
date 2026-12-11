# Working on the Event Ticket Booking System

## Requirements and approvals

- The official Incubyte assessment PDF takes precedence over generated plans.
- Implement one human-approved specification and behavior at a time. Present open product decisions for approval.
- Get approval before moving to another feature or phase. Keep publishing and deployment subject to explicit approval.

## Test-driven development

- Write a failing test for the approved behavior and run it. Verify that it fails for the expected reason.
- Make the smallest production change that passes, rerun the test, then refactor where it improves clarity. Run the complete relevant regression suite.
- Keep genuine Red–Green–Refactor evidence. Preserve the real history and command results.

## Engineering standards

- Use meaningful names, focused responsibilities, explicit dependencies, and comments that explain the reason for a decision. Apply SOLID where it improves the code.
- During review, check readability, complexity, security, edge cases, and test quality. Explain significant decisions and trade-offs in plain language.
- Validate untrusted input at runtime. Use parameterized SQL, protect credentials and tokens, enforce authorization in the backend, and keep database internals out of HTTP error responses.
- Use an isolated local test database for destructive tests. Hosted databases are outside the test cleanup boundary.

## Approved AI tooling and transparency

- Use Context7 for current library documentation. Consult PostgreSQL Best Practices during database design and review.
- Use the installed Test-Driven Development, Systematic Debugging, and Verification Before Completion skills for those activities. The assessment, approved specifications, and permission boundaries govern their use.
- Record assumptions and limitations. Report observed command results and measurements.
- Preserve every relevant AI conversation in the native format where available. Preserve accurate attribution and keep transcripts complete, with only assessment-permitted redactions.
- Include the actual contributing AI tools on every AI-assisted commit using `Co-authored-by: AI Tool Name <AI@users.noreply.github.com>` with two blank lines before the trailers.
