-- ShowUp off-chain data. Money and reputation live on chain; this holds only text,
-- images and an index of settled results.
-- Reads: public (anon key, RLS select policies). Writes: only API routes using the
-- service role, after they verify a wallet signature (and the on-chain host for events).

-- Event details, keyed by the Event PDA.
create table if not exists public.events (
  event_pda      text primary key,
  host           text not null,
  title          text not null check (char_length(title) between 1 and 80),
  description    text not null default '',
  place          text not null check (char_length(place) between 1 and 120),
  place_detail   text not null default '',
  doors_at       timestamptz,
  ends_at        timestamptz not null,
  banner_url     text,
  banner_focus_y real not null default 0.5 check (banner_focus_y between 0 and 1),
  poster_color   text not null default 'blue' check (poster_color in ('blue', 'gold', 'night')),
  luma_url       text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists events_host_idx on public.events (host);
create index if not exists events_ends_at_idx on public.events (ends_at);

-- Display names for the guest list and the door.
create table if not exists public.profiles (
  wallet       text primary key,
  display_name text not null check (char_length(display_name) between 1 and 40),
  updated_at   timestamptz not null default now()
);

-- Indexed from the program's Claimed / NoShowMarked events (see /api/index/[event]).
create table if not exists public.results (
  event_pda  text not null,
  attendee   text not null,
  outcome    text not null check (outcome in ('attended', 'no_show', 'refund')),
  deposit    bigint not null check (deposit >= 0),
  payout     bigint not null check (payout >= 0),
  tx_sig     text not null,
  block_time timestamptz,
  primary key (event_pda, attendee)
);
create index if not exists results_attendee_idx on public.results (attendee);

-- Indexed from the program's EventFinalized event.
create table if not exists public.event_summaries (
  event_pda        text primary key,
  host             text not null,
  fee              bigint not null,
  distributable    bigint not null,
  attended_count   integer not null,
  registered_count integer not null,
  finalized_at     timestamptz
);

-- Devnet faucet rate limit: one claim per destination per hour.
create table if not exists public.faucet_claims (
  wallet        text primary key,
  last_claim_at timestamptz not null
);

alter table public.events enable row level security;
alter table public.profiles enable row level security;
alter table public.results enable row level security;
alter table public.event_summaries enable row level security;
alter table public.faucet_claims enable row level security;

drop policy if exists "public read" on public.events;
create policy "public read" on public.events for select using (true);
drop policy if exists "public read" on public.profiles;
create policy "public read" on public.profiles for select using (true);
drop policy if exists "public read" on public.results;
create policy "public read" on public.results for select using (true);
drop policy if exists "public read" on public.event_summaries;
create policy "public read" on public.event_summaries for select using (true);
-- faucet_claims: no policies, so only the service role can read or write it.

-- Banner images. Public read; uploads only through /api/banner (service role).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('banners', 'banners', true, 5242880, array['image/jpeg', 'image/png'])
on conflict (id) do nothing;
