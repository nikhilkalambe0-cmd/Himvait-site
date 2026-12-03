-- HIMVAIT v1.10 database update: each variation can have its own name, images and details.
-- Run AFTER update-v1.4.sql. Safe to run more than once.
-- Supabase > SQL Editor > New query > paste ALL > Run.
alter table variations add column if not exists title      text;
alter table variations add column if not exists images     jsonb not null default '[]'::jsonb;
alter table variations add column if not exists full_desc  text;
alter table variations add column if not exists features   text;
alter table variations add column if not exists benefits   text;
alter table variations add column if not exists uses       text;
alter table variations add column if not exists specs      jsonb not null default '{}'::jsonb;
alter table variations add column if not exists video_url  text;
notify pgrst, 'reload schema';
