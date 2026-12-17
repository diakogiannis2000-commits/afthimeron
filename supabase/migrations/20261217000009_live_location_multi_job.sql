-- Ζωντανή θέση: ο οδηγός μπορεί να έχει πάνω από μία κούρσα σε εξέλιξη.
-- Τη θέση τη βλέπει κάθε έμπορος που έχει δέμα σε εξέλιξη με αυτόν τον οδηγό.
create or replace function public.guard_location()
returns trigger language plpgsql set search_path = public as $$
begin
  if not exists (select 1 from public.jobs
                  where id = new.job_id and driver_id = new.driver_id
                    and status in ('accepted', 'picked_up')) then
    raise exception 'Η θέση στέλνεται μόνο κατά τη διάρκεια κούρσας';
  end if;
  new.updated_at := now();
  return new;
end $$;

drop policy if exists "loc merchant read" on public.driver_locations;
create policy "loc merchant read" on public.driver_locations for select using (
  exists (select 1 from public.jobs j
           where j.driver_id = driver_locations.driver_id and j.merchant_id = auth.uid()
             and j.status in ('accepted', 'picked_up')));

-- Η θέση σβήνεται μόνο όταν ο οδηγός δεν έχει άλλη κούρσα σε εξέλιξη
create or replace function public.clear_location_if_idle()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(old.driver_id, new.driver_id) is not null and new.status in ('delivered', 'cancelled', 'open')
     and not exists (select 1 from public.jobs where driver_id = coalesce(old.driver_id, new.driver_id) and status in ('accepted', 'picked_up')) then
    delete from public.driver_locations where driver_id = coalesce(old.driver_id, new.driver_id);
  end if;
  return null;
end $$;
revoke execute on function public.clear_location_if_idle() from public, anon, authenticated;
drop trigger if exists jobs_clear_location on public.jobs;
create trigger jobs_clear_location after update of status on public.jobs
  for each row execute function public.clear_location_if_idle();

-- Οι ενέργειες δεν σβήνουν πια τη θέση μόνες τους (το κάνει ο trigger πιο πάνω)
create or replace function public.release_job(p_job bigint)
returns public.jobs language plpgsql security definer set search_path = public as $$
declare j public.jobs;
begin
  update public.jobs set status = 'open', driver_id = null, accepted_at = null
   where id = p_job and driver_id = auth.uid() and status = 'accepted'
   returning * into j;
  if j.id is null then raise exception 'Δεν μπορεί να ακυρωθεί'; end if;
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
  return j;
end $$;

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
  return j;
end $$;
