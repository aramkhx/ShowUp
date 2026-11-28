-- Explicit table privileges for Supabase's API roles. Newer projects don't grant new
-- tables to these roles automatically, so 0001 alone gives "permission denied".
-- RLS (from 0001) still decides which rows each role sees.

grant usage on schema public to anon, authenticated, service_role;

-- Public, read-only data.
grant select on public.events, public.profiles, public.results, public.event_summaries
  to anon, authenticated;

-- API routes (service role) write everything after verifying a wallet signature.
grant select, insert, update, delete
  on public.events, public.profiles, public.results, public.event_summaries, public.faucet_claims
  to service_role;

-- faucet_claims stays invisible to anon and authenticated: no grant, no policy.
