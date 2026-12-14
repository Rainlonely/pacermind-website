# One-line training planner

The public homepage link is hidden by default. It can be enabled for Chinese-language visitors only via PUBLIC_ENTRY_ENABLED after the staging API and matching iOS build pass. Open /plan-inbox.html directly in staging.

- The page itself and the manual editor don't require an account. First paid generation prompts for Apple authorization; typed text stays in the browser tab while the login popup is active.
- Mount the isolated API at the same HTTPS origin with /plan-api/ rewritten to its backend path. Forward Origin, Authorization and Set-Cookie, and bypass web/CDN caching for this prefix. Configure the exact Apple return URL for the staging website. Preserve the production site and existing Plan Editor.
- The webpage passes only the typed schedule, selected Monday and explicit AI consent. It previews the canonical Plan v2 result, including workout quantities and all seven civil days, before allowing Send. Copy JSON remains a manual fallback after generation.
- Local checks: node --test scripts/plan-inbox-display.test.mjs followed by node scripts/plan-inbox-browser-smoke.mjs. The latter drives Chrome at phone width with a local fixture replacing Apple and model credentials. It checks that sending is separate from generating and that login doesn't lose the typed input.

