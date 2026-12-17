create or replace function public.guard_verification()
returns trigger language plpgsql set search_path = public, private as $$
begin
  -- Οι κανόνες ισχύουν για τους χρήστες της εφαρμογής, όχι για τον server ή εσωτερικές ενέργειες της βάσης
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if private.is_admin() then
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
revoke execute on function public.guard_verification() from public, anon, authenticated;
