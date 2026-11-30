import { supabase } from '../lib/supabase.js'

// Classrooms use the existing database design: one classroom per course post (keyed by post_id).
// A classroom is created by the database when an instructor accepts a request.

const BUCKET = 'post-attachments'

function client() {
  if (!supabase) throw new Error("Supabase isn't configured.")
  return supabase
}

const safeName = name => name.normalize('NFKD').replace(/[^\w.-]+/g, '_').replace(/^\.+/, '').slice(-120) || 'file'

// The database raises codes such as SS_INVALID_RATING; show a readable sentence instead.
const FRIENDLY = {
  SS_SIGN_IN_REQUIRED: 'Please sign in again.',
  SS_CLASSROOM_ACCESS_REQUIRED: 'You are not a member of this classroom.',
  SS_ENROLLED_LEARNER_REQUIRED: 'Only learners in this classroom can rate it.',
  SS_INVALID_RATING: 'Select 1 to 5 stars and enter feedback of 1 to 500 characters.',
  SS_INVALID_MEETING_URL: 'Enter a valid meeting link starting with https://',
  SS_OWN_CLASSROOM_REQUIRED: 'Only the course instructor can change the meeting.',
  SS_CLEAR_UNSCHEDULED_MEETING_FIELDS: 'Add a link or a start time, or clear both.',
  SS_INVALID_MATERIAL_FIELDS: 'The material title or text is not valid.',
  SS_MATERIAL_INCOMPLETE: 'Add text or a file before publishing this material.',
  SS_ATTACHMENT_OUTSIDE_SIZE_LIMIT: 'This file is larger than the allowed size.',
  SS_UPLOAD_OBJECT_FIRST: 'The file did not finish uploading. Please try again.',
  SS_INVALID_ATTACHMENT_PATH_OR_NAME: 'This file name or location is not allowed.',
}
export function friendlyError(error) {
  const text = error?.message || String(error || '')
  const code = Object.keys(FRIENDLY).find(key => text.includes(key))
  return code ? FRIENDLY[code] : text || 'Something went wrong.'
}

async function avatarUrl(bucket, path) {
  if (!bucket || !path) return ''
  try {
    const { data, error } = await client().storage.from(bucket).createSignedUrl(path, 3600)
    return error ? '' : data.signedUrl
  } catch { return '' }
}

// Every classroom the user can see: courses they teach and courses they were accepted into.
export async function listMyClassrooms(userId) {
  const db = client()
  const { data: rooms, error } = await db.from('classrooms')
    .select('post_id,meeting_url,meeting_starts_at,meeting_status,created_at')
    .order('created_at', { ascending: false })
  if (error) throw new Error(friendlyError(error))
  if (!rooms.length) return []

  const postIds = rooms.map(room => room.post_id)
  const [postResult, memberResult] = await Promise.all([
    db.from('posts').select('post_id,course_title,user_id').in('post_id', postIds),
    db.from('classroom_members').select('post_id,learner_id').in('post_id', postIds),
  ])
  if (postResult.error) throw new Error(friendlyError(postResult.error))
  if (memberResult.error) throw new Error(friendlyError(memberResult.error))
  const postById = Object.fromEntries(postResult.data.map(post => [post.post_id, post]))

  const ownerIds = [...new Set(postResult.data.map(post => post.user_id))]
  const { data: people } = ownerIds.length
    ? await db.from('profiles').select('user_id,full_name').in('user_id', ownerIds)
    : { data: [] }
  const nameById = Object.fromEntries((people || []).map(person => [person.user_id, person.full_name]))

  return rooms.filter(room => postById[room.post_id]).map(room => {
    const post = postById[room.post_id]
    return {
      postId: room.post_id,
      title: post.course_title,
      role: post.user_id === userId ? 'instructor' : 'learner',
      instructorName: nameById[post.user_id] || 'Instructor',
      learnerCount: memberResult.data.filter(member => member.post_id === room.post_id).length,
      meetingStatus: room.meeting_status,
      createdAt: room.created_at,
    }
  })
}

// One classroom: course, instructor, learners (with photos), published materials and the learner's own ratings.
export async function loadClassroom(postId, userId) {
  const db = client()
  const [roomResult, postResult, memberResult, materialResult, ratingResult] = await Promise.all([
    db.from('classrooms').select('*').eq('post_id', postId).maybeSingle(),
    db.from('posts').select('post_id,course_title,user_id').eq('post_id', postId).maybeSingle(),
    db.rpc('ss_room_members', { p_post_id: postId }),
    db.from('classroom_materials').select('material_id,title,body,kind,status,created_by,created_at,published_at')
      .eq('post_id', postId).eq('status', 'published').order('created_at', { ascending: false }),
    db.from('ratings').select('*').eq('post_id', postId).eq('learner_id', userId).maybeSingle(),
  ])
  for (const result of [roomResult, postResult, memberResult, materialResult, ratingResult]) {
    if (result.error) throw new Error(friendlyError(result.error))
  }
  if (!roomResult.data || !postResult.data) throw new Error('This classroom was not found, or you are not a member of it.')
  const room = roomResult.data
  const post = postResult.data

  const { data: instructorProfile } = await db.from('profiles')
    .select('user_id,full_name,institution,avatar_bucket,avatar_path').eq('user_id', post.user_id).maybeSingle()

  const materialIds = materialResult.data.map(material => material.material_id)
  const { data: attachmentRows } = materialIds.length
    ? await db.from('attachments')
      .select('attachment_id,material_id,kind,bucket_id,object_path,original_name,mime_type,byte_size,external_url,url')
      .in('material_id', materialIds)
    : { data: [] }

  const [instructorPhoto, memberPhotos] = await Promise.all([
    avatarUrl(instructorProfile?.avatar_bucket, instructorProfile?.avatar_path),
    Promise.all(memberResult.data.map(member => avatarUrl(member.avatar_bucket, member.avatar_path))),
  ])

  return {
    postId,
    title: post.course_title,
    role: post.user_id === userId ? 'instructor' : 'learner',
    room,
    instructor: { id: post.user_id, name: instructorProfile?.full_name || 'Instructor', photo: instructorPhoto },
    members: memberResult.data.map((member, index) => ({
      id: member.learner_id, name: member.full_name, photo: memberPhotos[index], joinedAt: member.joined_at,
    })),
    materials: materialResult.data.map(material => ({
      ...material,
      attachments: (attachmentRows || []).filter(row => row.material_id === material.material_id),
    })),
    myRating: ratingResult.data || null,
  }
}

// Instructor only. Leave both empty to clear the meeting.
export async function saveMeeting(postId, { url, startsAt }) {
  const { error } = await client().rpc('ss_set_meeting', {
    p_post_id: postId,
    p_meeting_url: url || null,
    p_meeting_starts_at: startsAt || null,
    p_meeting_status: null,
  })
  if (error) throw new Error(friendlyError(error))
}

// Instructor: save a material draft, upload + attach the file, then publish it.
// If any step fails the draft (and any uploaded file) is cleaned up again.
export async function postMaterial(postId, userId, file) {
  const db = client()
  const { data: materialId, error: saveError } = await db.rpc('ss_save_material', {
    p_post_id: postId, p_title: file.name.slice(0, 160), p_body: null, p_material_id: null,
  })
  if (saveError) throw new Error(friendlyError(saveError))

  const path = `${userId}/materials/${materialId}/${crypto.randomUUID()}-${safeName(file.name)}`
  let uploaded = false
  let attachmentId = null
  try {
    const { error: uploadError } = await db.storage.from(BUCKET)
      .upload(path, file, { upsert: false, contentType: file.type || 'application/octet-stream' })
    if (uploadError) throw uploadError
    uploaded = true
    const { data: id, error: attachError } = await db.rpc('ss_attach_file', {
      p_object_path: path, p_original_name: file.name, p_post_id: null, p_material_id: materialId,
    })
    if (attachError) throw attachError
    attachmentId = id
    const { error: publishError } = await db.rpc('ss_publish_material', { p_material_id: materialId })
    if (publishError) throw publishError
  } catch (error) {
    try {
      if (attachmentId) await db.rpc('ss_remove_attachment', { p_attachment_id: attachmentId })
      if (uploaded) await db.storage.from(BUCKET).remove([path])
      await db.rpc('ss_delete_material_draft', { p_material_id: materialId })
    } catch { /* best-effort cleanup */ }
    throw new Error(friendlyError(error))
  }
}

export async function downloadAttachment(attachment) {
  const { data, error } = await client().storage.from(attachment.bucket_id || BUCKET).download(attachment.object_path)
  if (error) throw new Error(friendlyError(error))
  const url = URL.createObjectURL(data)
  const link = document.createElement('a')
  link.href = url
  link.download = attachment.original_name || 'download'
  link.click()
  URL.revokeObjectURL(url)
}

// Learner only. target is 'course' or 'instructor'; both a score (1-5) and feedback are required.
export async function rateClassroom(postId, target, score, feedback) {
  const { error } = await client().rpc('ss_rate', {
    p_post_id: postId, p_target: target, p_score: score, p_feedback: feedback,
  })
  if (error) throw new Error(friendlyError(error))
}

export const MEETING_STATUS_LABEL = {
  unscheduled: 'Not scheduled',
  scheduled: 'Scheduled',
  available: 'Link available',
  live: 'Live now',
  ended: 'Ended',
}

export function formatBytes(bytes) {
  if (bytes == null) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function fileKind(attachment) {
  const name = attachment?.original_name || ''
  const extension = name.includes('.') ? name.split('.').pop() : ''
  if (extension && extension.length <= 5) return extension.toUpperCase()
  return attachment?.mime_type || 'File'
}