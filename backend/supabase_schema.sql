-- Run this in the Supabase SQL editor to activate the Supabase driver.
-- Then set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in backend/.env and
-- create a PUBLIC storage bucket named `report-images`.

create table if not exists profiles (
  id uuid primary key,
  email text unique not null,
  role text not null check (role in ('citizen','admin')),
  display_name text,
  created_at timestamptz default now()
);

create table if not exists sessions (
  token text primary key,
  user_id uuid not null references profiles(id) on delete cascade,
  created_at timestamptz default now()
);

create table if not exists reports (
  id uuid primary key,
  reported_by text not null,
  title text not null,
  description text not null,
  image_url text,
  transcript text,
  latitude double precision,
  longitude double precision,
  neighborhood text not null default '',
  category text not null,
  priority text not null,
  severity_score integer not null default 0,
  department text not null,
  ai_summary text not null default '',
  ai_reasoning text not null default '',
  recommended_action text not null default '',
  est_response_time text not null default '',
  status text not null default 'Submitted',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  upvotes integer not null default 0,
  field_notes text,
  notification_log jsonb not null default '[]'
);

create index if not exists idx_reports_status on reports(status);
create index if not exists idx_reports_category on reports(category);
