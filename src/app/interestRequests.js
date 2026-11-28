import { supabase } from "../lib/supabase.js";

const COLUMNS = "request_id,post_id,learner_id,status,message,requested_at,expires_at,decided_at";

function requireClient() {
  if (!supabase) throw new Error("Supabase isn't configured.");
  return supabase;
}

// Learner: send a request to join a published course post.
export async function sendJoinRequest(postId, message = "") {
  const { data, error } = await requireClient().rpc("request_to_join", {
    p_post_id: postId,
    p_message: message || null,
  });
  if (error) throw new Error(error.message);
  return data;
}

// Learner: the latest request this user made for one post (or null).
export async function getMyRequestForPost(postId, userId) {
  const { data, error } = await requireClient()
    .from("interest_requests")
    .select(COLUMNS)
    .eq("post_id", postId)
    .eq("learner_id", userId)
    .order("requested_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

// Instructor: accept or reject. Resolves to 'accepted' | 'rejected' | 'expired'.
export async function decideRequest(requestId, decision) {
  const { data, error } = await requireClient().rpc("decide_interest_request", {
    p_request_id: requestId,
    p_decision: decision,
  });
  if (error) throw new Error(error.message);
  return data;
}

// Everything the signed-in user can see: requests they sent and requests on their posts.
export async function loadRequests(userId) {
  const client = requireClient();
  await client.rpc("expire_pending_requests");

  const { data: rows, error } = await client
    .from("interest_requests")
    .select(COLUMNS)
    .order("requested_at", { ascending: false });
  if (error) throw new Error(error.message);
  if (!rows.length) return { received: [], sent: [] };

  const postIds = [...new Set(rows.map(row => row.post_id))];
  const { data: posts, error: postError } = await client
    .from("posts")
    .select("post_id,course_title,user_id")
    .in("post_id", postIds);
  if (postError) throw new Error(postError.message);
  const postById = Object.fromEntries((posts || []).map(post => [post.post_id, post]));

  const personIds = [...new Set([
    ...rows.map(row => row.learner_id),
    ...(posts || []).map(post => post.user_id),
  ])];
  const { data: people, error: peopleError } = await client
    .from("profiles")
    .select("user_id,full_name,institution")
    .in("user_id", personIds);
  if (peopleError) throw new Error(peopleError.message);
  const personById = Object.fromEntries((people || []).map(person => [person.user_id, person]));

  const shape = row => {
    const post = postById[row.post_id];
    const learner = personById[row.learner_id];
    const instructor = post ? personById[post.user_id] : null;
    return {
      id: row.request_id,
      postId: row.post_id,
      status: row.status,
      message: row.message,
      requestedAt: row.requested_at,
      expiresAt: row.expires_at,
      course: post?.course_title || "Course",
      learnerName: learner?.full_name || "SkillSync learner",
      learnerInstitution: learner?.institution || "",
      instructorName: instructor?.full_name || "Instructor",
    };
  };

  return {
    received: rows.filter(row => row.learner_id !== userId).map(shape),
    sent: rows.filter(row => row.learner_id === userId).map(shape),
  };
}

export function timeAgo(iso) {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  return `${Math.floor(hours / 24)} d ago`;
}

export function formatCountdown(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}:${String(total % 60).padStart(2, "0")}`;
}