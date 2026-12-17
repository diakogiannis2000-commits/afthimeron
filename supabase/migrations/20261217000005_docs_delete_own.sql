-- Ο χρήστης μπορεί να σβήνει τα δικά του αρχεία (η εφαρμογή σβήνει την παλιά φωτογραφία όταν ανεβαίνει νέα)
create policy "docs delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);
