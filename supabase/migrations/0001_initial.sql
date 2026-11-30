-- Apply with Supabase SQL Editor or Supabase CLI. User-owned metadata only; book files live in Tigris.
create extension if not exists pgcrypto;

create table if not exists public.books (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  author text not null default '',
  format text not null check (format in ('epub','pdf','docx','txt')),
  file_size bigint not null default 0 check (file_size >= 0),
  checksum text,
  cover_cloud_url text,
  tigris_key text,
  progress double precision not null default 0 check (progress between 0 and 1),
  current_position text,
  total_pages integer,
  current_page integer,
  is_favorite boolean not null default false,
  status text not null default 'unread' check (status in ('unread','reading','finished')),
  metadata_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists books_user_updated_idx on public.books(user_id, updated_at desc);

create table if not exists public.bookmarks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  position text not null,
  label text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists bookmarks_user_book_idx on public.bookmarks(user_id, book_id);

create table if not exists public.highlights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  position text not null,
  quote text not null,
  color text not null default '#F6D365',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists highlights_user_book_idx on public.highlights(user_id, book_id);

create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  highlight_id uuid references public.highlights(id) on delete set null,
  position text,
  body text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists notes_user_book_idx on public.notes(user_id, book_id, updated_at desc);

create table if not exists public.reader_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  theme text not null default 'sepia',
  font_family text not null default 'Fraunces',
  font_size double precision not null default 18 check (font_size between 12 and 32),
  line_height double precision not null default 1.6 check (line_height between 1 and 2.2),
  letter_spacing double precision not null default 0,
  horizontal_margin double precision not null default 24,
  brightness double precision check (brightness between 0 and 1),
  spread_mode text not null default 'auto',
  page_animation text not null default 'slide',
  animation_duration_ms integer not null default 240,
  gesture_sensitivity double precision not null default 1,
  updated_at timestamptz not null default now()
);

alter table public.books enable row level security;
alter table public.bookmarks enable row level security;
alter table public.highlights enable row level security;
alter table public.notes enable row level security;
alter table public.reader_preferences enable row level security;

create policy "Users manage their books" on public.books for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage their bookmarks" on public.bookmarks for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage their highlights" on public.highlights for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage their notes" on public.notes for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage their reader preferences" on public.reader_preferences for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

grant select, insert, update, delete on public.books, public.bookmarks, public.highlights, public.notes, public.reader_preferences to authenticated;