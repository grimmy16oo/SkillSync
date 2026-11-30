import { supabase } from "../lib/supabase.js";

export const BUCKET = "post-attachments";
const FAILED_KEY = "skillsync-failed-post";
const COLUMNS = "post_id,user_id,posting_role,course_title,description,certification,status,created_at";

const safeName = name => name.normalize("NFKD").replace(/[^\w.-]+/g, "_").replace(/^\.+/, "").slice(-120) || "file";

/** Published instructor posts (feed) or the signed-in user's own (mine). */
export async function fetchCoursePosts({ mine = false, userId } = {}) {
  let query = supabase.from("posts").select(COLUMNS)
    .eq("posting_role", "instructor").eq("status", "published")
    .order("created_at", { ascending: false });
  if (mine) query = query.eq("user_id", userId);
  const { data: posts, error } = await query;
  if (error) throw error;
  const postIds = posts.map(p => p.post_id);
  const userIds = [...new Set(posts.map(p => p.user_id))];
  const [files, profiles] = await Promise.all([
    postIds.length ? supabase.from("attachments").select("*").in("post_id", postIds) : { data: [] },
    userIds.length ? supabase.from("profiles").select("user_id,full_name,institution").in("user_id", userIds) : { data: [] },
  ]);
  const authors = Object.fromEntries((profiles.data || []).map(p => [p.user_id, p]));
  return posts.map(post => ({
    ...post,
    author: authors[post.user_id] || null,
    attachments: (files.data || []).filter(f => f.post_id === post.post_id),
  }));
}

export async function fetchRoles(userId) {
  const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", userId);
  if (error) throw error;
  return (data || []).map(r => r.role);
}

/**
 * Creates or updates a course post. Uses your original database flow:
 * insert as draft -> upload files -> register_post_attachment -> set_post_status('published').
 */
export async function submitCoursePost({ user, postId, title, details, certification, files = [] }) {
  const fields = { course_title: title.trim(), description: details.trim(), certification: certification.trim() };
  let id = postId;
  let created = false;
  try {
    if (id) {
      const { error } = await supabase.from("posts").update(fields).eq("post_id", id).eq("user_id", user.id);
      if (error) throw error;
    } else {
      const { data, error } = await supabase.from("posts")
        .insert({ ...fields, user_id: user.id, posting_role: "instructor" })
        .select("post_id").single();
      if (error) throw error;
      id = data.post_id;
      created = true;
    }
    for (const file of files) {
      const path = `${user.id}/${id}/${crypto.randomUUID()}-${safeName(file.name)}`;
      const { error: uploadError } = await supabase.storage.from(BUCKET).upload(path, file, { upsert: false, contentType: file.type });
      if (uploadError) throw uploadError;
      const { error } = await supabase.rpc("register_post_attachment", { p_post_id: id, p_object_path: path, p_original_name: file.name });
      if (error) throw error;
    }
    if (created) {
      const { error } = await supabase.rpc("set_post_status", { p_post_id: id, p_target_status: "published" });
      if (error) throw error;
    }
    return id;
  } catch (error) {
    if (created && id) await supabase.from("posts").delete().eq("post_id", id).eq("user_id", user.id);
    throw error;
  }
}

export async function downloadAttachment(attachment) {
  const { data, error } = await supabase.storage.from(attachment.bucket_id || BUCKET).download(attachment.object_path);
  if (error) throw error;
  const url = URL.createObjectURL(data);
  const a = document.createElement("a");
  a.href = url; a.download = attachment.original_name; a.click();
  URL.revokeObjectURL(url);
}

/** Failed-submit recovery: typed text survives; files can't be stored, so only their names are kept. */
export function saveFailedPost(data) {
  try { window.localStorage.setItem(FAILED_KEY, JSON.stringify(data)); } catch { /* storage unavailable */ }
}
export function loadFailedPost() {
  try { return JSON.parse(window.localStorage.getItem(FAILED_KEY) || "null"); } catch { return null; }
}
export function clearFailedPost() {
  try { window.localStorage.removeItem(FAILED_KEY); } catch { /* ignore */ }
}

/** Average course rating for a post, plus the instructor's average across all their courses. */
export async function fetchRatingSummary(postId) {
  const { data, error } = await supabase.rpc("get_post_rating_summary", { p_post_id: postId });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  return {
    courseAvg: row?.course_avg == null ? null : Number(row.course_avg),
    courseCount: row?.course_count || 0,
    instructorAvg: row?.instructor_avg == null ? null : Number(row.instructor_avg),
    instructorCount: row?.instructor_count || 0,
  };
}