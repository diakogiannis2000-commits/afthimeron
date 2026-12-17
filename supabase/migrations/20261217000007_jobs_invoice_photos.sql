-- Αποστολές: υποχρεωτικό παραστατικό, φωτογραφία στην παραλαβή και στην παράδοση

alter table public.jobs
  add column if not exists invoice_type text check (invoice_type in ('invoice', 'delivery_note', 'invoice_delivery_note')),
  add column if not exists invoice_number text,
  add column if not exists invoice_path text,
  add column if not exists pickup_photo_path text,
  add column if not exists picked_up_lat double precision,
  add column if not exists picked_up_lng double precision,
  add column if not exists received_by text,
  add column if not exists delivered_lat double precision,
  add column if not exists delivered_lng double precision,
  add column if not exists cancel_reason text check (cancel_reason in ('merchant', 'no_invoice')),
  add column if not exists no_invoice_photo_path text;
comment on column public.jobs.proof_photo_path is 'Φωτογραφία παράδοσης';

-- Χωρίς παραστατικό η αποστολή δεν δημοσιεύεται
create or replace function public.guard_job_insert()
returns trigger language plpgsql set search_path = public, private as $$
begin
  if not private.is_approved_merchant(new.merchant_id) then
    raise exception 'Ο λογαριασμός εμπόρου δεν έχει εγκριθεί';
  end if;
  if new.deadline <= now() then raise exception 'Η προθεσμία έχει ήδη περάσει'; end if;
  if new.invoice_type is null or coalesce(trim(new.invoice_number), '') = '' then
    raise exception 'Συμπλήρωσε το είδος και τον αριθμό του παραστατικού';
  end if;
  if new.invoice_path is null or new.invoice_path not like new.merchant_id::text || '/invoices/%' then
    raise exception 'Ανέβασε φωτογραφία ή PDF του παραστατικού';
  end if;
  new.status := 'open'; new.driver_id := null; new.platform_fee_bps := 1500;
  new.pickup_photo_path := null; new.proof_photo_path := null; new.no_invoice_photo_path := null;
  new.received_by := null; new.cancel_reason := null;
  return new;
end $$;

-- Παλιές εκδόσεις χωρίς φωτογραφία
drop function if exists public.pick_up_job(bigint);
drop function if exists public.deliver_job(bigint, text);

create or replace function public.pick_up_job(p_job bigint, p_photo text, p_lat double precision default null, p_lng double precision default null)
returns public.jobs language plpgsql security definer set search_path = public as $$
declare j public.jobs;
begin
  if p_photo is null or p_photo not like auth.uid()::text || '/jobs/%' then
    raise exception 'Βγάλε φωτογραφία το δέμα μαζί με το παραστατικό';
  end if;
  update public.jobs set status = 'picked_up', picked_up_at = now(), pickup_photo_path = p_photo,
         picked_up_lat = p_lat, picked_up_lng = p_lng
   where id = p_job and driver_id = auth.uid() and status = 'accepted'
   returning * into j;
  if j.id is null then raise exception 'Μη έγκυρη ενέργεια'; end if;
  return j;
end $$;

create or replace function public.deliver_job(p_job bigint, p_photo text, p_received_by text,
  p_lat double precision default null, p_lng double precision default null)
returns public.jobs language plpgsql security definer set search_path = public as $$
declare j public.jobs;
begin
  if p_photo is null or p_photo not like auth.uid()::text || '/jobs/%' then
    raise exception 'Βγάλε φωτογραφία το δέμα εκεί που το άφησες';
  end if;
  if coalesce(trim(p_received_by), '') = '' then
    raise exception 'Γράψε ποιος παρέλαβε το δέμα';
  end if;
  update public.jobs set status = 'delivered', delivered_at = now(), proof_photo_path = p_photo,
         received_by = trim(p_received_by), delivered_lat = p_lat, delivered_lng = p_lng
   where id = p_job and driver_id = auth.uid() and status = 'picked_up'
   returning * into j;
  if j.id is null then raise exception 'Μη έγκυρη ενέργεια'; end if;
  delete from public.driver_locations where driver_id = auth.uid();
  return j;
end $$;

-- Ο οδηγός έφτασε αλλά δεν υπάρχει παραστατικό: η κούρσα ακυρώνεται
create or replace function public.report_missing_invoice(p_job bigint, p_photo text)
returns public.jobs language plpgsql security definer set search_path = public as $$
declare j public.jobs;
begin
  if p_photo is null or p_photo not like auth.uid()::text || '/jobs/%' then
    raise exception 'Βγάλε φωτογραφία το δέμα για απόδειξη';
  end if;
  update public.jobs set status = 'cancelled', cancelled_at = now(), cancel_reason = 'no_invoice',
         no_invoice_photo_path = p_photo
   where id = p_job and driver_id = auth.uid() and status = 'accepted'
   returning * into j;
  if j.id is null then raise exception 'Μη έγκυρη ενέργεια'; end if;
  delete from public.driver_locations where driver_id = auth.uid();
  return j;
end $$;

create or replace function public.cancel_job(p_job bigint)
returns public.jobs language plpgsql security definer set search_path = public as $$
declare j public.jobs;
begin
  update public.jobs set status = 'cancelled', cancelled_at = now(), cancel_reason = 'merchant'
   where id = p_job and merchant_id = auth.uid() and status = 'open'
   returning * into j;
  if j.id is null then raise exception 'Μόνο ανοιχτές αποστολές ακυρώνονται'; end if;
  return j;
end $$;

revoke execute on function public.pick_up_job(bigint, text, double precision, double precision),
  public.deliver_job(bigint, text, text, double precision, double precision),
  public.report_missing_invoice(bigint, text) from public, anon;
grant execute on function public.pick_up_job(bigint, text, double precision, double precision),
  public.deliver_job(bigint, text, text, double precision, double precision),
  public.report_missing_invoice(bigint, text) to authenticated;

-- Ο οδηγός βλέπει το παραστατικό της κούρσας του· ο έμπορος τις φωτογραφίες των δεμάτων του
create policy "job files read" on storage.objects for select to authenticated
  using (bucket_id = 'documents' and exists (
    select 1 from public.jobs j
     where (j.driver_id = auth.uid() and j.invoice_path = storage.objects.name)
        or (j.merchant_id = auth.uid() and storage.objects.name in (j.pickup_photo_path, j.proof_photo_path, j.no_invoice_photo_path))));
