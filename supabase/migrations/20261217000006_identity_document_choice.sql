-- Ο οδηγός ταυτοποιείται με ταυτότητα, διαβατήριο ή δίπλωμα οδήγησης
alter type public.document_kind add value if not exists 'passport';
alter type public.document_kind add value if not exists 'licence_back';
alter table public.drivers add column if not exists id_document_type text not null default 'id_card'
  check (id_document_type in ('id_card', 'passport', 'licence'));
-- Ο χρήστης σβήνει έγγραφα που δεν χρειάζονται πια (π.χ. άλλαξε από ταυτότητα σε διαβατήριο)
create policy "docs own delete" on public.documents for delete using (user_id = auth.uid());
