# Firefox Add-ons (AMO) listing — Site Safety Check

## Title
Site Safety Check

## Short description
Warns you about suspicious websites using AI-powered safety scanning.

## Long description
Site Safety Check scans websites with your own AI provider key (Groq, Google Gemini, or OpenAI) and shows a warning modal when a page looks suspicious. The extension has no local heuristics — no blocklist, no lookalike detection, no pressure-language checks, and no RDAP domain-age lookups.

Setup is one step: the extension opens a setup window on first install where you pick a provider (Groq, Google Gemini, or OpenAI) and paste your API key. You can reopen it anytime from the popup. Each page is analyzed by sending its URL, domain, title, visible text, and links to your chosen AI provider, which returns a safety verdict. A warning modal appears on suspicious pages with skip/reset options. Your API key and scan results are stored locally in the browser; page content is sent only to your AI provider. No analytics or telemetry from the extension itself.

Version 0.3.0.

## Category
Security & privacy

## Permissions justification
- storage: API key, settings, and scan results kept locally in browser storage.local.
- tabs: open new tabs from the popup.
- webNavigation: count visits per domain so known sites aren't re-scanned.
- host_permissions https://api.groq.com/*, https://generativelanguage.googleapis.com/*, https://api.openai.com/*: AI API calls to your chosen provider (Groq, Google, OpenAI). Only these API hosts are accessed; nothing else.
- No webRequest/webRequestBlocking permissions: warnings are shown via an in-page modal, not by blocking or replacing page responses.

## Privacy summary
API key and scan results are stored locally in browser storage.local. Page content (URL, domain, title, visible text, links) is sent to your chosen AI provider for analysis. The provider's privacy policy applies. No analytics or telemetry from the extension itself.

## Add-on ID
site-safety-check@scamshield.local

## Signing
Sign with `web-ext sign` using AMO API credentials, or submit via addons.mozilla.org for review and signing.

## Testing notes
Load `dist/scamshield-firefox.zip` as a temporary add-on in `about:debugging`. Verify the setup window opens on first install, the popup's **Open setup window** button, a warning modal on newly visited suspicious pages, and skip/reset behavior. Confirm no page blocking or replacement occurs.

## Assets needed
- Icons: 16/32/48/128 PNG (in `icons/`).
- Screenshots of the warning modal and popup (placeholder in README only; capture real screenshots before submitting).
