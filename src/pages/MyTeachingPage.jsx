import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { Clock, Globe, GraduationCap, Pencil, Plus, Star, Trash2, UsersRound, X } from 'lucide-react'
import { getUserInitials } from '../app/userProfile.js'
import { supabase } from '../lib/supabase.js'
import { listMyClassrooms } from '../app/classrooms.js'
import { fetchRatingSummary } from '../app/coursePosts.js'

const BUCKET = 'post-attachments'
const TONES = ['coral', 'mint', 'lavender']

function EditPostModal({ post, onClose, onSaved }) {
  const [fields, setFields] = useState({
    course_title: post.course_title || '',
    description: post.description || '',
    what_you_will_learn: post.what_you_will_learn || '',
    duration: post.duration || '',
    prerequisite: post.prerequisite || '',
    language: post.language || '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = name => event => setFields(current => ({ ...current, [name]: event.target.value }))

  const submit = async event => {
    event.preventDefault()
    const trimmed = Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, value.trim()]))
    const missing = Object.entries(trimmed).filter(([, value]) => !value).map(([key]) => key.replace(/_/g, ' '))
    if (missing.length) { setError(`Please fill in: ${missing.join(', ')}.`); return }
    setSaving(true)
    setError('')
    const { error: updateError } = await supabase.rpc('update_own_post', {
      p_post_id: post.post_id,
      p_course_title: trimmed.course_title,
      p_description: trimmed.description,
      p_what_you_will_learn: trimmed.what_you_will_learn,
      p_duration: trimmed.duration,
      p_prerequisite: trimmed.prerequisite,
      p_language: trimmed.language,
    })
    setSaving(false)
    if (updateError) { setError(updateError.message); return }
    onSaved()
  }

  return (
    <div className="posts-modal-backdrop" onClick={() => !saving && onClose()}>
      <section className="posts-modal" role="dialog" aria-modal="true" aria-labelledby="edit-post-title" onClick={event => event.stopPropagation()}>
        <button className="posts-modal-close" onClick={() => !saving && onClose()} aria-label="Close"><X size={19} /></button>
        <p>MY TEACHING</p><h2 id="edit-post-title">Edit course post</h2>
        <form onSubmit={submit}>
          <label>Course title<input value={fields.course_title} onChange={set('course_title')} maxLength={200} required /></label>
          <label>One-liner<input value={fields.description} onChange={set('description')} maxLength={200} required /></label>
          <label>What you'll learn<textarea value={fields.what_you_will_learn} onChange={set('what_you_will_learn')} rows={5} maxLength={5000} required /></label>
          <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'grid', gap: 12 }}>
            <legend>Course details</legend>
            <label>Duration<input value={fields.duration} onChange={set('duration')} maxLength={100} required /></label>
            <label>Prerequisite<input value={fields.prerequisite} onChange={set('prerequisite')} maxLength={300} required /></label>
            <label>Language<input value={fields.language} onChange={set('language')} maxLength={100} required /></label>
          </fieldset>
          <div className="posts-form-actions"><button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button></div>
          {error && <p className="posts-error" role="alert">{error}</p>}
        </form>
      </section>
    </div>
  )
}

function PostCard({ post, index, onEdit, onDelete, onPublish, onArchive, onOpenClassroom, classrooms, ratings, busy }) {
  const classroom = classrooms[post.post_id]
  const rating = ratings[post.post_id]
  const published = post.status === 'published'
  const draft = post.status === 'draft'
  return (
    <article className={`teaching-course tone-${TONES[index % TONES.length]}`}>
      <div className="teaching-course-heading">
        <span className="teaching-course-icon"><GraduationCap size={24} /></span>
        <div>
          <h3>{post.course_title || 'Untitled course'}</h3>
          <p>{post.description}</p>
        </div>
        <span className={`active-pill ${published ? '' : 'draft-pill'}`}>{published ? 'Published' : draft ? 'Draft' : 'Archived'}</span>
      </div>
      <div className="teaching-course-stats">
        {post.duration && <span><Clock size={17} /> {post.duration}</span>}
        {post.language && <span><Globe size={17} /> {post.language}</span>}
        {classroom && <span><UsersRound size={17} /> {classroom.learnerCount} {classroom.learnerCount === 1 ? 'learner' : 'learners'}</span>}
        {published && <span><Star size={17} fill="currentColor" /> {rating?.courseCount ? `${rating.courseAvg.toFixed(1)} · ${rating.courseCount} ${rating.courseCount === 1 ? 'rating' : 'ratings'}` : 'New'}</span>}
        {post.created_at && <span>{new Date(post.created_at).toLocaleDateString()}</span>}
      </div>
      <div className="teaching-course-actions">
        {classroom && <button className="manage-course" onClick={() => onOpenClassroom(classroom)}>Open classroom</button>}
        <button className={classroom ? '' : 'manage-course'} onClick={() => onEdit(post)} disabled={busy}><Pencil size={17} /> Edit</button>
        {draft && <button onClick={() => onPublish(post)} disabled={busy}>Publish</button>}
        {published && <button onClick={() => onArchive(post)} disabled={busy}>Archive</button>}
        <button onClick={() => onDelete(post)} disabled={busy}><Trash2 size={17} /> Delete</button>
      </div>
    </article>
  )
}

function PostSection({ title, posts, emptyText, ...actions }) {
  return (
    <>
      <h2 className="your-courses-title">{title}</h2>
      {posts.length === 0
        ? <p className="schema-state">{emptyText}</p>
        : <section className="teaching-course-grid">{posts.map((post, index) => <PostCard key={post.post_id} post={post} index={index} {...actions} />)}</section>}
    </>
  )
}

function MyTeachingPage({ onDiscover, onLearning, onOffer, onRequests, userName, onProfile, onCreatePost, user }) {
  const navigate = useNavigate()
  const [posts, setPosts] = useState([])
  const [classrooms, setClassrooms] = useState({})
  const [ratings, setRatings] = useState({})
  const [loadedUserId, setLoadedUserId] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [editing, setEditing] = useState(null)
  const [busy, setBusy] = useState(false)
  const loading = Boolean(user) && loadedUserId !== user.id

  const loadPosts = useCallback(async () => {
    if (!user || !supabase) return
    const { data, error: queryError } = await supabase.from('posts').select('*')
      .eq('user_id', user.id).eq('posting_role', 'instructor')
      .order('created_at', { ascending: false })
    if (queryError) setError(`Your instructor posts could not be loaded: ${queryError.message}`)
    else { setError(''); setPosts(data || []) }
    setLoadedUserId(user.id)
    // Average course rating for each published post (same database function the details page uses).
    const publishedIds = (data || []).filter(post => post.status === 'published').map(post => post.post_id)
    const summaries = await Promise.all(publishedIds.map(id => fetchRatingSummary(id).then(summary => [id, summary]).catch(() => null)))
    setRatings(Object.fromEntries(summaries.filter(Boolean)))
    // Classrooms are created when requests are accepted; link each course to its classroom (if any).
    try {
      const rooms = await listMyClassrooms(user.id)
      setClassrooms(Object.fromEntries(rooms.filter(room => room.role === 'instructor').map(room => [room.postId, room])))
    } catch { /* classrooms unavailable: cards simply show no classroom button */ }
  }, [user])

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => active && loadPosts())
    return () => { active = false }
  }, [loadPosts])

  const publishPost = async post => {
    setBusy(true); setError(''); setNotice('')
    const { error: statusError } = await supabase.rpc('set_post_status', { p_post_id: post.post_id, p_target_status: 'published' })
    if (statusError) setError(statusError.message)
    else setNotice('Post published.')
    await loadPosts()
    setBusy(false)
  }

  const archivePost = async post => {
    if (!window.confirm(`Archive "${post.course_title || 'this post'}"? It will no longer appear in Discover or accept new requests.`)) return
    setBusy(true); setError(''); setNotice('')
    const { error: statusError } = await supabase.rpc('set_post_status', { p_post_id: post.post_id, p_target_status: 'archived' })
    if (statusError) setError(statusError.message)
    else setNotice('Post archived.')
    await loadPosts()
    setBusy(false)
  }

  const deletePost = async post => {
    if (!window.confirm(`Delete "${post.course_title || 'this post'}"? This cannot be undone.`)) return
    setBusy(true); setError(''); setNotice('')
    // The database function removes the post and its attachment rows, and returns the stored file paths.
    const { data, error: deleteError } = await supabase.rpc('delete_own_post', { p_post_id: post.post_id })
    if (deleteError) {
      setError(deleteError.message)
    } else {
      const paths = (Array.isArray(data) ? data : data ? [data] : []).filter(row => row.object_path)
      for (const bucket of [...new Set(paths.map(row => row.bucket_id || BUCKET))]) {
        const { error: storageError } = await supabase.storage.from(bucket)
          .remove(paths.filter(row => (row.bucket_id || BUCKET) === bucket).map(row => row.object_path))
        if (storageError) setError(`Post deleted, but some attached files could not be removed: ${storageError.message}`)
      }
      setNotice('Post deleted.')
    }
    await loadPosts()
    setBusy(false)
  }

  const published = posts.filter(post => post.status === 'published')
  const drafts = posts.filter(post => post.status === 'draft')
  const archived = posts.filter(post => post.status === 'archived')
  const actions = { onEdit: setEditing, onDelete: deletePost, onPublish: publishPost, onArchive: archivePost, onOpenClassroom: room => navigate(`/classroom/${room.postId}`), classrooms, ratings, busy }

  return (
    <main className="teaching-page">
      <header className="discover-top">
        <nav className="discover-nav" aria-label="Main navigation">
          <button onClick={onDiscover}>Discover</button><button onClick={onLearning}>My Learning</button>
          <span className="current" aria-current="page">My Teaching</span><button onClick={onRequests}>Requests</button>
        </nav>
        <div className="discover-nav-actions"><button className="offer-top" onClick={onOffer}><Plus size={17} /> Offer a Skill</button><button className="nav-avatar" aria-label={`Open ${userName}'s profile`} onClick={onProfile}>{getUserInitials(userName)}</button></div>
      </header>
      <div className="teaching-content">
        <div className="teaching-heading"><div><p>INSTRUCTOR SPACE</p><h1 id="teaching-title">My Teaching</h1></div><button onClick={onCreatePost}><Plus size={21} /> Offer a Skill</button></div>
        <section className="teaching-stats schema-teaching-note"><article><span>YOUR POSTS</span><strong>{posts.length}</strong><small>Instructor posts saved in your account</small></article></section>
        {notice && <p className="posts-notice" role="status">{notice}</p>}
        {error && <p className="schema-state schema-state-error" role="alert">{error}</p>}
        {loading ? <p className="schema-state">Loading your posts…</p>
          : !user ? <section className="schema-state"><GraduationCap size={25} /><h2>Sign in to see your posts</h2><p>Instructor posts are associated with your signed-in account.</p></section>
            : <>
              <PostSection title="Course offerings" posts={published} emptyText="No published course offerings yet. Use “Offer a Skill” to post one." {...actions} />
              <PostSection title="Drafts" posts={drafts} emptyText="No drafts." {...actions} />
              {archived.length > 0 && <PostSection title="Archived" posts={archived} emptyText="" {...actions} />}
            </>}
      </div>
      {editing && <EditPostModal post={editing} onClose={() => setEditing(null)} onSaved={async () => { setEditing(null); setNotice('Post updated.'); await loadPosts() }} />}
    </main>
  )
}

export default MyTeachingPage