create table public.sponsor_bookings (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid references auth.users(id) on delete set null,
  week_start date not null check (extract(isodow from week_start) = 1),
  company_name text not null check (char_length(company_name) between 1 and 80),
  website_url text not null,
  logo_url text not null,
  tagline text not null check (char_length(tagline) between 1 and 160),
  status text not null default 'pending' check (status in ('pending', 'paid', 'cancelled')),
  checkout_expires_at timestamptz not null,
  lemon_order_id text unique,
  created_at timestamptz not null default now(),
  check (status <> 'paid' or lemon_order_id is not null)
);

create unique index sponsor_bookings_one_active_week
  on public.sponsor_bookings (week_start) where status in ('pending', 'paid');

create unique index sponsor_bookings_one_pending_buyer
  on public.sponsor_bookings (buyer_id) where status = 'pending';

alter table public.sponsor_bookings enable row level security;
revoke all on public.sponsor_bookings from public, anon, authenticated;
grant select, insert, update on public.sponsor_bookings to service_role;
