-- Στοιχεία της άλλης πλευράς μιας κούρσας. Τα τηλέφωνα φαίνονται μόνο όσο η κούρσα είναι σε εξέλιξη.
create or replace function public.job_contacts()
returns table (job_id bigint, name text, phone text, company text, car text, plate text)
language sql stable security definer set search_path = public as $$
  select j.id, p.full_name,
         case when j.status in ('accepted', 'picked_up') then p.phone end,
         null::text, d.car_make_model, d.plate
    from public.jobs j join public.profiles p on p.id = j.driver_id join public.drivers d on d.user_id = j.driver_id
   where j.merchant_id = auth.uid()
  union all
  select j.id, p.full_name,
         case when j.status in ('accepted', 'picked_up') then coalesce(j.contact_phone, p.phone) end,
         m.company_name, null, null
    from public.jobs j join public.profiles p on p.id = j.merchant_id join public.merchants m on m.user_id = j.merchant_id
   where j.driver_id = auth.uid() and j.status in ('accepted', 'picked_up', 'delivered', 'cancelled');
$$;
revoke execute on function public.job_contacts() from public, anon;
grant execute on function public.job_contacts() to authenticated;
