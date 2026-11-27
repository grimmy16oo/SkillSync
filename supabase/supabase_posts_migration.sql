-- SkillSync post flow: everything that should exist in Supabase.
-- Already applied in your project? Don't re-run. This is your record.
-- The posts table uses: course_title, description (course details), certification.

-- Permissions (the table grants access column by column)
grant select (course_title, description, certification), insert (course_title, description, certification),
      update (course_title, description, certification) on public.posts to authenticated;
grant select, insert, update on public.posts to authenticated;
grant select on public.attachments to authenticated;

alter table public.posts alter column status set default 'draft';  -- app publishes via set_post_status

-- Optional cleanup: unused columns I added earlier
-- alter table public.posts drop column if exists title, drop column if exists details;

-- Row level security: instructors create/edit their own posts, everyone signed in reads published ones
drop policy if exists "skillsync insert own instructor post" on public.posts;
create policy "skillsync insert own instructor post" on public.posts for insert to authenticated
with check (user_id = auth.uid() and posting_role = 'instructor'
  and exists (select 1 from public.user_roles r where r.user_id = auth.uid() and r.role::text = 'instructor'));

drop policy if exists "skillsync select own posts" on public.posts;
create policy "skillsync select own posts" on public.posts for select to authenticated using (user_id = auth.uid());

drop policy if exists "skillsync select published posts" on public.posts;
create policy "skillsync select published posts" on public.posts for select to authenticated using (status = 'published');

drop policy if exists "skillsync update own posts" on public.posts;
create policy "skillsync update own posts" on public.posts for update to authenticated
using (user_id = auth.uid()) with check (user_id = auth.uid());

-- SR6: only instructors can create posts, enforced in the database
create or replace function public.enforce_instructor_post() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.posting_role <> 'instructor' or not exists
     (select 1 from public.user_roles where user_id = new.user_id and role::text = 'instructor') then
    raise exception 'Only instructors can create posts';
  end if;
  return new;
end $$;
drop trigger if exists posts_instructor_only on public.posts;
create trigger posts_instructor_only before insert on public.posts
for each row execute function public.enforce_instructor_post();

-- SR8 / NFR8: attachments can be any file or a link, with no size/type limit
alter table public.attachments add column if not exists kind text not null default 'file', add column if not exists url text;
alter table public.attachments alter column object_path drop not null;
alter table public.attachments alter column byte_size   drop not null;
alter table public.attachments alter column mime_type   drop not null;
alter table public.attachments alter column bucket_id   drop not null;
-- Also drop any size/mime CHECK constraints on attachments, and:
update storage.buckets set file_size_limit = null, allowed_mime_types = null where id = 'post-attachments';

create or replace function public.add_post_attachment(
  p_post_id public.posts.post_id%type, p_kind text, p_object_path text, p_original_name text,
  p_mime_type text, p_byte_size bigint, p_url text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.posts where post_id = p_post_id and user_id = auth.uid()) then
    raise exception 'You can only attach files to your own posts';
  end if;
  insert into public.attachments (post_id, kind, bucket_id, object_path, original_name, mime_type, byte_size, url)
  values (p_post_id, p_kind, case when p_kind = 'file' then 'post-attachments' end,
          p_object_path, p_original_name, p_mime_type, p_byte_size, p_url);
end $$;

create or replace function public.remove_post_attachment(p_attachment_id public.attachments.attachment_id%type)
returns table (bucket_id text, object_path text)
language plpgsql security definer set search_path = public as $$
begin
  return query delete from public.attachments a using public.posts p
  where a.attachment_id = p_attachment_id and a.post_id = p.post_id and p.user_id = auth.uid()
  returning a.bucket_id::text, a.object_path::text;
end $$;
grant execute on function public.add_post_attachment(public.posts.post_id%type, text, text, text, text, bigint, text) to authenticated;
grant execute on function public.remove_post_attachment(public.attachments.attachment_id%type) to authenticated;