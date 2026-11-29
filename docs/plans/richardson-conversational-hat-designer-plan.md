# Richardson Conversational Hat Designer — Phased Plan

## Goal

Give Arcon employees a conversation-first way to create Richardson hat concepts for CRM customers, using Richardson product data and CRM artwork. Employees can save concepts to the customer and send an editable email based on an Arcon template.

This is an internal sales tool. Customer accounts, customer self-service, checkout, order submission, inventory reservation, and automated pricing are out of scope for the initial delivery. Pricing can be added in a later phase.

The existing [Hat Mockup Assistant plan](hat-mockup-assistant-plan-v1.md) documents the earlier front-view mockup scope. This plan extends that direction with Richardson as the first catalog, conversation-led design, multiple decorations, and CRM email follow-up.

## Product decisions

- Primary workflow is a natural-language conversation with a live design workbench.
- The AI interprets intent and calls bounded application tools. It does not invent styles, colors, logos, availability, minimums, or prices.
- Richardson is the initial supplier. Arcon has permission to use Richardson inventory data, product images, and other product data.
- Assume a respectful crawler until a supplier feed or API is confirmed. Catalog data is cached in The Arc; design-time requests do not depend on Richardson being available.
- Logos come from the selected CRM customer's artwork library.
- A saved hat concept can include multiple decoration entries, including embroidery, patch, and flat decoration.
- “Flat” is an unresolved business term. Confirm whether it means flat embroidery, transfer/print, or another method before implementing method-specific rules.
- Sending an email is an explicit employee action. The initial email is an editable, version-controlled template, not a general template editor.
- With pricing deferred, the assistant can capture a quantity or budget target as a requirement, but must say that price has not been confirmed and must not claim a design is within budget.
- Generated mockups are concepts, not production proofs. Human review remains necessary.

## Employee workflow

```text
Conversation → identify CRM customer and intent → retrieve Richardson styles and CRM artwork
     → present hat options → employee refines by chat or controls → save concept to CRM
     → choose CRM contact → edit email template → review images and recipient → send
```

The initial prompts should work without a rigid form:

- “I want some ideas for a black trucker hat for Varsity Properties.”
- “48 embroidered hats for a golf outing, something under $20.”

The assistant extracts known constraints, searches only available catalog and CRM records, and asks one concise follow-up at a time for missing decisions. Suggestions should appear as selectable options in the conversation and as synchronized state in the design workbench.

## Phases

### Phase 0 — Confirm Richardson data and define the first catalog

**Deliverables**

- Inspect Richardson's product pages and customizer data requests to identify stable product, color, image, and inventory sources.
- Confirm crawler access patterns, rate limits, cache behavior, image persistence, and permitted use with Richardson.
- Select a representative pilot catalog of styles and colorways; record required fields and source URLs.
- Define the decoration vocabulary, especially the meaning of “flat,” and which methods/locations are allowed for the first styles.
- Establish initial acceptance prompts and expected tool actions for the assistant.

**Acceptance criteria**

- A repeatable read-only crawl can retrieve representative Richardson style, color, image, and inventory data.
- Changes and missing records can be distinguished from transient crawl failures.
- Product and color records can be mapped to stable internal identifiers.
- Business owners confirm method names, locations, and terminology.

**Dependencies / risks**

- Richardson page structure or embedded APIs may change; avoid relying on undocumented page internals without monitoring and fixtures.
- Inventory may be exposed differently from public product information. If no reliable availability data can be collected, label it as unverified rather than implying stock certainty.

### Phase 1 — Richardson catalog foundation

**Deliverables**

- Extend the existing hat catalog for Richardson identifiers, product URLs, descriptions, colorway identifiers, image views, inventory data, and synchronization timestamps.
- Implement a conservative crawler, parser fixtures, image caching, sync logs, and an employee-facing sync status.
- Preserve valid cached data through fetch or parse failures; deactivate products only after a confirmed repeated absence.
- Update the catalog UI and assistant search to use Richardson as the source.

**Acceptance criteria**

- Employees can search and open Richardson styles and see their colorways and product images.
- Cached catalog browsing continues if Richardson is temporarily unavailable.
- Sync results report successful, unchanged, changed, failed, and newly missing records.
- No purchase or price promise is derived from scraped data.

### Phase 2 — Conversation-led design state and multi-decoration concepts

**Deliverables**

- Evolve agent state to capture customer, occasion/use, quantity, budget target, style, color, selected artwork, and a list of decorations.
- Add or update agent tools for Richardson catalog search, style/color details, customer contacts, CRM artwork, and rendering.
- Let the assistant offer a small set of catalog-backed candidates and ask one question at a time when the request is ambiguous.
- Support multiple decoration entries per design, each with artwork, location, method, placement, and production notes.
- Keep the visible workbench synchronized with conversation state; manual picker changes remain authoritative and are fed back into the conversation.
- Add guardrails for unsupported requests, unavailable data, conflicting constraints, unclear CRM matches, and the unpriced budget case.

**Acceptance criteria**

- The Varsity Properties prompt resolves to the correct CRM customer, finds its usable artwork, and offers black trucker options sourced from Richardson.
- The golf outing prompt captures quantity 48, embroidery, occasion, and under-$20 target without presenting unverified pricing.
- The employee can correct a selection conversationally or through controls and see the same resulting state in both places.
- A saved design can represent multiple decorations without losing placement or method details.
- AI tool calls are validated server-side; model output cannot bypass CRM/customer association checks or placement rules.

### Phase 3 — Saved concepts in CRM

**Deliverables**

- Add versioned hat design records linked to CRM customers, with separate decoration records and rendered views.
- Save a snapshot of the catalog variant and design configuration used, including source identifiers and timestamps.
- Add design history and concept status (draft, ready to share, email sent, revised/archived as appropriate).
- Integrate saved concepts into the customer record and the Hat Mockups area.

**Acceptance criteria**

- An employee can save, reopen, revise, and duplicate a concept without overwriting previously shared versions.
- Customer artwork must belong to the selected customer and be eligible for the requested use.
- Concept data remains understandable if the live catalog later changes or a product is removed.
- Mockup images and private artwork follow existing file-access rules.

### Phase 4 — CRM quote/concept email

**Deliverables**

- Add one maintained Hat Concept email template with safe variable substitution for recipient, company, product, colors, decoration summary, notes, and images.
- Allow the employee to choose a CRM contact, edit recipient, subject, and body, and preview the final message.
- Send through the existing Resend integration after explicit employee confirmation.
- Record the immutable email snapshot, recipient, sender, timestamp, provider ID, and design version in CRM activity/history.
- Use clear “concept only / pricing to follow” language when no price has been entered.

**Acceptance criteria**

- No email is sent by the AI or as a side effect of saving a design.
- The employee sees the recipient, subject, body, and included mockups before sending.
- The stored sent record matches the customer-visible email and design version.
- Failed sends are visible and retryable without creating duplicate successful-send records.
- HTML is escaped/sanitized and image links are accessible to the intended recipient.

### Phase 5 — Internal pilot and operational hardening

**Deliverables**

- Pilot with a small group of employees and a curated Richardson catalog.
- Review conversation transcripts/tool traces for incorrect customer, logo, style, color, method, and quantity extraction.
- Add crawler alerts, sync health reporting, latency/error visibility, and model usage monitoring.
- Refine prompts, candidate ranking, and the employee guidance based on observed use.

**Acceptance criteria**

- Pilot employees can complete the end-to-end concept-to-email workflow without direct database intervention.
- Errors preserve employee work and explain the next available action.
- Assistant claims about Richardson products are grounded in cached catalog results.
- Internal pilot feedback is resolved or documented before broad release.

## Later work (not in the initial phases)

- Pricing rules, quantity-based estimates, margin controls, and quote totals.
- True rotating 3D if Richardson-provided assets and licensing/support are available for Arc embedding.
- Supplier order submission, inventory reservation, purchasing, customer checkout, and customer login.
- General-purpose email template administration.
- Production-ready stitch files, digitizing, automatic production proofs, or automatic approval.

## Suggested implementation order

1. Phase 0 discovery and crawler spike.
2. Phase 1 Richardson catalog synchronization.
3. Phase 2 conversational state, candidate suggestions, and multiple decorations.
4. Phase 3 CRM saved design versions.
5. Phase 4 editable template email and CRM history.
6. Phase 5 employee pilot and hardening.

Avoid making the email workflow depend on pricing. The design snapshot should support prices later, while the initial customer message clearly communicates that pricing is pending.

## Existing Arc foundations

- Conversational mockup interface: `src/components/mockups/HatMockupAssistant.tsx`
- Claude agent loop: `src/lib/hat-mockup/agent.ts`
- Agent tools for CRM and hat lookup/rendering: `src/lib/hat-mockup/tools.ts`
- Mockup composition and placement: `src/lib/hat-mockup/compose.ts`
- Richardson/RushOrderTees catalog crawl foundation: `src/lib/hat-catalog/`
- CRM artwork endpoint: `src/app/api/marketing/artwork/route.ts`
- Existing Resend email utility: `src/lib/notifications/email.ts`

## Planning notes

- Keep the existing employee authentication model; this plan does not introduce external customer identities.
- Apply the repository's server route authentication rules before privileged Supabase access.
- Every new public-schema table must have RLS enabled and access policies that match the employee-only application model.
- Do not run development server, build, or lint commands autonomously; employees manually validate UI changes.

## Implementation record — 2026-11-29

Phases 0–4 are implemented for an internal pilot. Phase 5 remains an operational pilot and feedback loop rather than a code-only milestone.

### Phase 0 decisions

- The initial catalog uses Richardson products exposed through the existing RushOrderTees brand and product pages. Design sessions use The Arc's cache and never depend on a live supplier request.
- Stable source identifiers are Richardson style number for products and supplier color code for colorways. Internal UUIDs remain the application identifiers.
- The representative pilot is the active Richardson trucker catalog returned by the two configured listing pages. The existing fixtures cover the Richardson 112 and a representative listing.
- Inventory remains `unverified` until a reliable, permitted source is confirmed. The UI and assistant must not imply stock certainty or reservation.
- Supplier pricing is retained only as legacy source data. It is not returned by agent tools, used for candidate ranking, or included as a promise in saved concepts or email.
- “Flat” remains unresolved. The assistant asks whether it means flat embroidery, print/transfer, or another method and does not create a production rule for the word by itself.

### Crawl and change handling

- Supplier access remains allowlisted, serialized, rate-limited, conditional-request aware, and governed by `robots.txt`.
- Fetch and parse failures preserve the last valid cached record.
- A style is marked newly missing after one completed listing crawl and deactivated only after two completed listing crawls omit it.
- Per-style outcomes are recorded as new, changed, unchanged, failed, newly missing, or deactivated.

### Pilot acceptance prompts

For “I want some ideas for a black trucker hat for Varsity Properties,” the assistant should resolve the CRM customer, load only its artwork, search cached Richardson trucker styles, offer catalog-backed black colorways, ask one missing decision at a time, and render only after server validation.

For “48 embroidered hats for a golf outing, something under $20,” the assistant should record quantity 48, the golf outing, embroidery, and the $20 budget target; state that pricing is not confirmed; and continue one question at a time without filtering by scraped price.

### Phase 5 pilot checklist

- Complete both acceptance prompts with at least two pilot employees.
- Confirm picker changes and conversation changes stay synchronized.
- Save, reopen, revise, and duplicate a concept without changing a previously shared version.
- Save a front plus side or back decoration and confirm artwork, location, method, placement, and notes persist.
- Review recipient, subject, message, and concept image before sending; confirm saving never sends email.
- Force one failed email and retry the same record without creating duplicate successful-send history.
- Review transcripts for incorrect customer, artwork, style, color, method, quantity, pricing, or availability claims.
- Confirm sync health reports new, changed, unchanged, failed, and newly missing outcomes.
- Record pilot feedback as issues before broad release.
