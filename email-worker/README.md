# Forwarding inbox worker

Receives mail sent to `in-<token>@gradrise.app` and stores it for that student until their next visit
(see `ingest_forward` in `supabase/schema.sql`). Deployed as a Cloudflare Worker named `gradrise-inbox`,
with an Email Routing catch-all rule on gradrise.app sending to it. `hello@gradrise.app` keeps its own rule.
