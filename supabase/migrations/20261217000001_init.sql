-- Αυθημερόν: αρχικό σχήμα βάσης (Supabase / PostgreSQL)
-- Λογαριασμοί, επαλήθευση εμπόρων και οδηγών, έγγραφα, αποστολές, ζωντανή θέση οδηγού.
-- Το IBAN και τα στοιχεία κάρτας ΔΕΝ αποθηκεύονται εδώ: τα κρατά ο πάροχος πληρωμών (Stripe / Viva).

-- ---------------------------------------------------------------
-- Τύποι
-- ---------------------------------------------------------------
create type public.user_role as enum ('merchant', 'driver', 'admin');
create type public.verification_status as enum ('none', 'pending', 'approved', 'rejected');
create type public.package_size as enum ('S', 'M', 'L', 'XL');
create type public.job_status as enum ('open', 'accepted', 'picked_up', 'delivered', 'cancelled');
create type public.document_kind as enum
  ('id_front', 'id_back', 'selfie', 'licence', 'registration', 'insurance', 'criminal_record');

-- Έλεγχος εγκυρότητας ελληνικού ΑΦΜ (ψηφίο ελέγχου)
create or replace function public.is_valid_afm(afm text)
returns boolean language plpgsql immutable as $$
declare s int := 0;
begin
  if afm is null or afm !~ '^\d{9}$' then return false; end if;
  for i in 1..8 loop
    s := s + substr(afm, i, 1)::int * (2 ^ (9 - i))::int;
  end loop;
  return (s % 11) % 10 = substr(afm, 9, 1)::int;
end $$;

-- ---------------------------------------------------------------
-- Προφίλ (ένα ανά χρήστη του auth.users)
-- ---------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  role        public.user_role not null,
  full_name   text not null,
  phone       text not null check (phone ~ '^\+?\d{10,15}$'),
  email       text,
  created_at  timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- ---------------------------------------------------------------
-- Επαλήθευση εμπόρων
-- ---------------------------------------------------------------
create table public.merchants (
  user_id         uuid primary key references public.profiles (id) on delete cascade,
  afm             text not null check (public.is_valid_afm(afm)),
  company_name    text not null,
  doy             text not null,
  address         text not null,
  area            text not null,
  gemi            text,
  business_type   text not null,
  payment_customer_id text,           -- αναγνωριστικό πελάτη στο Stripe / Viva
  status          public.verification_status not null default 'none',
  reject_reason   text,
  submitted_at    timestamptz,
  reviewed_at     timestamptz,
  reviewed_by     uuid references public.profiles (id),
  terms_accepted_at timestamptz,
  created_at      timestamptz not null default now()
);

-- ---------------------------------------------------------------
-- Επαλήθευση οδηγών
-- ---------------------------------------------------------------
create table public.drivers (
  user_id          uuid primary key references public.profiles (id) on delete cascade,
  afm              text not null check (public.is_valid_afm(afm)),
  doy              text not null,
  date_of_birth    date not null check (date_of_birth <= current_date - interval '18 years'),
  licence_expiry   date not null,
  insurance_expiry date not null,
  car_make_model   text not null,
  plate            text not null,
  capacity         text not null,
  payout_account_id text,              -- λογαριασμός πληρωμών στο Stripe Connect / Viva (εκεί είναι το IBAN)
  status           public.verification_status not null default 'none',
  reject_reason    text,
  submitted_at     timestamptz,
  reviewed_at      timestamptz,
  reviewed_by      uuid references public.profiles (id),
  terms_accepted_at    timestamptz,
  location_consent_at  timestamptz,
  created_at       timestamptz not null default now()
);

-- Ο χρήστης δεν μπορεί να εγκρίνει μόνος του τον εαυτό του.
-- Επιτρέπεται μόνο: none/rejected -> pending (υποβολή). Τα υπόλοιπα μόνο ο διαχειριστής.
create or replace function public.guard_verification()
returns trigger language plpgsql as $$
begin
  if public.is_admin() then
    if new.status is distinct from old.status and new.status in ('approved', 'rejected') then
      new.reviewed_at := now();
      new.reviewed_by := auth.uid();
    end if;
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.status not in ('none', 'pending') then
      raise exception 'Δεν επιτρέπεται αυτή η κατάσταση';
    end if;
  elsif new.status is distinct from old.status then
    if not (old.status in ('none', 'rejected') and new.status = 'pending') then
      raise exception 'Δεν επιτρέπεται αλλαγή κατάστασης από % σε %', old.status, new.status;
    end if;
  elsif old.status in ('pending', 'approved') then
    raise exception 'Τα στοιχεία είναι κλειδωμένα όσο ελέγχονται ή μετά την έγκριση';
  end if;
  if new.status = 'pending' then new.submitted_at := now(); new.reject_reason := null; end if;
  new.reviewed_at := case when tg_op = 'INSERT' then null else old.reviewed_at end;
  new.reviewed_by := case when tg_op = 'INSERT' then null else old.reviewed_by end;
  return new;
end $$;

create trigger merchants_guard before insert or update on public.merchants
  for each row execute function public.guard_verification();
create trigger drivers_guard before insert or update on public.drivers
  for each row execute function public.guard_verification();

-- Οδηγός σε ισχύ: εγκεκριμένος ΚΑΙ με δίπλωμα/ασφάλεια που δεν έχουν λήξει
create or replace function public.is_active_driver(uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.drivers
    where user_id = uid and status = 'approved'
      and licence_expiry >= current_date and insurance_expiry >= current_date);
$$;

create or replace function public.is_approved_merchant(uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.merchants where user_id = uid and status = 'approved');
$$;

-- ---------------------------------------------------------------
-- Έγγραφα (τα αρχεία είναι στο ιδιωτικό bucket "documents", φάκελος = user id)
-- ---------------------------------------------------------------
create table public.documents (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  kind         public.document_kind not null,
  storage_path text not null,
  expires_on   date,
  uploaded_at  timestamptz not null default now(),
  unique (user_id, kind)
);

-- ---------------------------------------------------------------
-- Αποστολές
-- ---------------------------------------------------------------
create table public.jobs (
  id               bigint generated always as identity primary key,
  merchant_id      uuid not null references public.merchants (user_id),
  pickup_area      text not null,
  pickup_address   text not null,
  pickup_lat       double precision,
  pickup_lng       double precision,
  dropoff_area     text not null,
  dropoff_address  text not null,
  dropoff_lat      double precision,
  dropoff_lng      double precision,
  deadline         timestamptz not null,
  size             public.package_size not null,
  price_cents      int not null check (price_cents >= 500),
  platform_fee_bps int not null default 1500,   -- 15%
  notes            text,
  contact_phone    text,
  status           public.job_status not null default 'open',
  driver_id        uuid references public.drivers (user_id),
  payment_intent_id text,                      -- δέσμευση ποσού στην κάρτα
  accepted_at      timestamptz,
  picked_up_at     timestamptz,
  delivered_at     timestamptz,
  cancelled_at     timestamptz,
  proof_photo_path text,                       -- φωτογραφία παράδοσης
  created_at       timestamptz not null default now(),
  check (driver_id is not null or status in ('open', 'cancelled'))
);
create index jobs_open_idx on public.jobs (deadline) where status = 'open';
create index jobs_driver_idx on public.jobs (driver_id, status);
create index jobs_merchant_idx on public.jobs (merchant_id, created_at desc);

-- Ο έμπορος γράφει μόνο τα δικά του πεδία· οι αλλαγές κατάστασης γίνονται με τις συναρτήσεις πιο κάτω
create or replace function public.guard_job_insert()
returns trigger language plpgsql as $$
begin
  if not public.is_approved_merchant(new.merchant_id) then
    raise exception 'Ο λογαριασμός εμπόρου δεν έχει εγκριθεί';
  end if;
  if new.deadline <= now() then raise exception 'Η προθεσμία έχει ήδη περάσει'; end if;
  new.status := 'open'; new.driver_id := null; new.platform_fee_bps := 1500;
  return new;
end $$;
create trigger jobs_guard_insert before insert on public.jobs
  for each row execute function public.guard_job_insert();

-- Οδηγοί που είπαν «όχι» σε μια προσφορά (για να μην την ξαναβλέπουν)
create table public.job_rejections (
  job_id    bigint references public.jobs (id) on delete cascade,
  driver_id uuid references public.drivers (user_id) on delete cascade,
  primary key (job_id, driver_id)
);

-- ---------------------------------------------------------------
-- Ενέργειες πάνω σε αποστολές (ατομικές: δύο οδηγοί δεν παίρνουν ποτέ την ίδια κούρσα)
-- ---------------------------------------------------------------
create or replace function public.accept_job(p_job bigint)
returns public.jobs language plpgsql security definer set search_path = public as $$
declare j public.jobs;
begin
  if not public.is_active_driver() then
    raise exception 'Ο λογαριασμός οδηγού δεν είναι ενεργός';
  end if;
  update public.jobs set status = 'accepted', driver_id = auth.uid(), accepted_at = now()
   where id = p_job and status = 'open' and deadline > now()
   returning * into j;
  if j.id is null then raise exception 'Η προσφορά δεν είναι πια διαθέσιμη'; end if;
  return j;
end $$;

create or replace function public.release_job(p_job bigint)
returns public.jobs language plpgsql security definer set search_path = public as $$
declare j public.jobs;
begin
  update public.jobs set status = 'open', driver_id = null, accepted_at = null
   where id = p_job and driver_id = auth.uid() and status = 'accepted'
   returning * into j;
  if j.id is null then raise exception 'Δεν μπορεί να ακυρωθεί'; end if;
  delete from public.driver_locations where driver_id = auth.uid();
  return j;
end $$;

create or replace function public.pick_up_job(p_job bigint)
returns public.jobs language plpgsql security definer set search_path = public as $$
declare j public.jobs;
begin
  update public.jobs set status = 'picked_up', picked_up_at = now()
   where id = p_job and driver_id = auth.uid() and status = 'accepted'
   returning * into j;
  if j.id is null then raise exception 'Μη έγκυρη ενέργεια'; end if;
  return j;
end $$;

create or replace function public.deliver_job(p_job bigint, p_proof_path text default null)
returns public.jobs language plpgsql security definer set search_path = public as $$
declare j public.jobs;
begin
  update public.jobs set status = 'delivered', delivered_at = now(), proof_photo_path = p_proof_path
   where id = p_job and driver_id = auth.uid() and status = 'picked_up'
   returning * into j;
  if j.id is null then raise exception 'Μη έγκυρη ενέργεια'; end if;
  delete from public.driver_locations where driver_id = auth.uid();
  return j;
end $$;

create or replace function public.cancel_job(p_job bigint)
returns public.jobs language plpgsql security definer set search_path = public as $$
declare j public.jobs;
begin
  update public.jobs set status = 'cancelled', cancelled_at = now()
   where id = p_job and merchant_id = auth.uid() and status = 'open'
   returning * into j;
  if j.id is null then raise exception 'Μόνο ανοιχτές αποστολές ακυρώνονται'; end if;
  return j;
end $$;

create or replace function public.raise_job_price(p_job bigint, p_new_price_cents int)
returns public.jobs language plpgsql security definer set search_path = public as $$
declare j public.jobs;
begin
  update public.jobs set price_cents = p_new_price_cents
   where id = p_job and merchant_id = auth.uid() and status = 'open' and p_new_price_cents > price_cents
   returning * into j;
  if j.id is null then raise exception 'Η τιμή μόνο ανεβαίνει, σε ανοιχτή αποστολή'; end if;
  delete from public.job_rejections where job_id = p_job;   -- ξαναεμφανίζεται σε όσους είπαν όχι
  return j;
end $$;

-- ---------------------------------------------------------------
-- Ζωντανή θέση οδηγού (μία γραμμή ανά οδηγό, μόνο όσο κάνει κούρσα)
-- ---------------------------------------------------------------
create table public.driver_locations (
  driver_id  uuid primary key references public.drivers (user_id) on delete cascade,
  job_id     bigint not null references public.jobs (id) on delete cascade,
  lat        double precision not null check (lat between -90 and 90),
  lng        double precision not null check (lng between -180 and 180),
  heading    real,
  speed_kmh  real,
  updated_at timestamptz not null default now()
);

create or replace function public.guard_location()
returns trigger language plpgsql as $$
begin
  if not exists (select 1 from public.jobs
                  where id = new.job_id and driver_id = new.driver_id
                    and status in ('accepted', 'picked_up')) then
    raise exception 'Η θέση στέλνεται μόνο κατά τη διάρκεια κούρσας';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger driver_locations_guard before insert or update on public.driver_locations
  for each row execute function public.guard_location();

-- ---------------------------------------------------------------
-- Δικαιώματα ανά γραμμή (Row Level Security)
-- ---------------------------------------------------------------
alter table public.profiles         enable row level security;
alter table public.merchants        enable row level security;
alter table public.drivers          enable row level security;
alter table public.documents        enable row level security;
alter table public.jobs             enable row level security;
alter table public.job_rejections   enable row level security;
alter table public.driver_locations enable row level security;

-- profiles
create policy "own profile read"   on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy "own profile insert" on public.profiles for insert with check (id = auth.uid() and role <> 'admin');
create policy "own profile update" on public.profiles for update using (id = auth.uid())
  with check (id = auth.uid() and role = (select p.role from public.profiles p where p.id = auth.uid()));

-- merchants / drivers: ο καθένας τα δικά του, ο διαχειριστής όλα
create policy "merchant own read"   on public.merchants for select using (user_id = auth.uid() or public.is_admin());
create policy "merchant own insert" on public.merchants for insert with check (user_id = auth.uid());
create policy "merchant own update" on public.merchants for update using (user_id = auth.uid() or public.is_admin());
create policy "driver own read"     on public.drivers for select using (user_id = auth.uid() or public.is_admin());
create policy "driver own insert"   on public.drivers for insert with check (user_id = auth.uid());
create policy "driver own update"   on public.drivers for update using (user_id = auth.uid() or public.is_admin());

-- documents
create policy "docs own read"   on public.documents for select using (user_id = auth.uid() or public.is_admin());
create policy "docs own write"  on public.documents for insert with check (user_id = auth.uid());
create policy "docs own update" on public.documents for update using (user_id = auth.uid());

-- jobs: ο έμπορος βλέπει τις δικές του· ο ενεργός οδηγός βλέπει τις ανοιχτές και όσες έχει αναλάβει
create policy "jobs merchant read" on public.jobs for select using (merchant_id = auth.uid());
create policy "jobs driver read"   on public.jobs for select using (
  (status = 'open' and public.is_active_driver()) or driver_id = auth.uid());
create policy "jobs admin read"    on public.jobs for select using (public.is_admin());
create policy "jobs merchant insert" on public.jobs for insert with check (merchant_id = auth.uid());
-- (καμία πολιτική UPDATE/DELETE: οι αλλαγές γίνονται μόνο μέσω των συναρτήσεων)

-- job_rejections
create policy "rej own" on public.job_rejections for all
  using (driver_id = auth.uid()) with check (driver_id = auth.uid());

-- driver_locations: γράφει ο οδηγός· διαβάζει ο έμπορος της ενεργής κούρσας
create policy "loc driver write"  on public.driver_locations for insert with check (driver_id = auth.uid());
create policy "loc driver update" on public.driver_locations for update using (driver_id = auth.uid());
create policy "loc driver read"   on public.driver_locations for select using (driver_id = auth.uid());
create policy "loc merchant read" on public.driver_locations for select using (
  exists (select 1 from public.jobs j where j.id = job_id and j.merchant_id = auth.uid()
          and j.status in ('accepted', 'picked_up')));

-- Μόνο οι συνδεδεμένοι χρήστες μπορούν να καλούν τις ενέργειες
revoke execute on function public.accept_job, public.release_job, public.pick_up_job,
  public.deliver_job, public.cancel_job, public.raise_job_price from public, anon;
grant execute on function public.accept_job, public.release_job, public.pick_up_job,
  public.deliver_job, public.cancel_job, public.raise_job_price to authenticated;

-- ---------------------------------------------------------------
-- Ιδιωτικός χώρος για έγγραφα και φωτογραφίες παράδοσης
-- ---------------------------------------------------------------
insert into storage.buckets (id, name, public) values ('documents', 'documents', false)
  on conflict (id) do nothing;

create policy "docs upload own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "docs read own or admin" on storage.objects for select to authenticated
  using (bucket_id = 'documents' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
create policy "docs replace own" on storage.objects for update to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------
-- Ζωντανές ενημερώσεις (νέες προσφορές, αλλαγές κατάστασης, θέση οδηγού)
-- ---------------------------------------------------------------
alter publication supabase_realtime add table public.jobs, public.driver_locations;
