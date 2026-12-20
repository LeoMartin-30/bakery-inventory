-- Private bucket for inventory photos. The phone uploads straight to it with a signed upload URL (step 4),
-- so no image goes through a Vercel function body. Compressed WebP/JPEG are ~150-250 KB; 2 MB is a safety cap.
-- No storage policy: only the service role signs upload and read URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('captures', 'captures', false, 2097152, array['image/webp', 'image/jpeg'])
on conflict (id) do nothing;
