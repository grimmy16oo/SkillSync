-- Lets an instructor delete one of their own posts (any status) from My Teaching.
-- Run once in the Supabase SQL editor.
-- It removes the post's attachment rows and the post, and returns the stored file paths
-- so the app can delete the files from Storage afterwards.

create or replace function public.delete_own_post(p_post_id public.posts.post_id%type)
returns table (bucket_id text, object_path text)
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in to delete a post';
  end if;
  if not exists (select 1 from public.posts p where p.post_id = p_post_id and p.user_id = auth.uid()) then
    raise exception 'You can only delete your own posts';
  end if;

  return query
    delete from public.attachments a
    where a.post_id = p_post_id
    returning a.bucket_id::text, a.object_path::text;

  delete from public.posts p where p.post_id = p_post_id and p.user_id = auth.uid();
end $$;

revoke all on function public.delete_own_post(public.posts.post_id%type) from public;
grant execute on function public.delete_own_post(public.posts.post_id%type) to authenticated;
