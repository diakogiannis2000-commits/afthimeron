alter table public.merchants drop constraint merchants_reviewed_by_fkey,
  add constraint merchants_reviewed_by_fkey foreign key (reviewed_by) references public.profiles (id) on delete set null;
alter table public.drivers drop constraint drivers_reviewed_by_fkey,
  add constraint drivers_reviewed_by_fkey foreign key (reviewed_by) references public.profiles (id) on delete set null;
