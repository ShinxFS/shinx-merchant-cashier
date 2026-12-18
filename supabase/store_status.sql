alter table public.profiles
  add column if not exists store_is_open boolean not null default true,
  add column if not exists store_auto_open_close boolean not null default false,
  add column if not exists store_open_time time not null default '08:00',
  add column if not exists store_close_time time not null default '22:00';

