import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { ArrowRight, BookOpen, CalendarDays, Download, ExternalLink, FileText, GraduationCap, Star, UsersRound } from 'lucide-react'
import { getUserInitials } from '../app/userProfile.js'
import { downloadAttachment, fileKind, formatBytes, listMyClassrooms, loadClassroom, MEETING_STATUS_LABEL, postMaterial, rateClassroom, saveMeeting } from '../app/classrooms.js'

const TONES = ['coral', 'mint', 'lavender']

// Only ever link to http(s) addresses.
const safeHref = url => {
  try { return ['http:', 'https:'].includes(new URL(url).protocol) ? url : '' } catch { return '' }
}

// <input type="datetime-local"> wants local time as YYYY-MM-DDTHH:mm.
const toLocalInput = iso => {
  if (!iso) return ''
  const date = new Date(iso)
  const pad = value => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function Avatar({ name, photo, tone }) {
  return (
    <span className={`classroom-person-avatar tone-${tone}`}>
      {photo ? <img src={photo} alt="" style={{ width: '100%', height: '100%', borderRadius: 'inherit', objectFit: 'cover' }} /> : getUserInitials(name)}
    </span>
  )
}

// "Classrooms" in the sidebar: every classroom the user is in, as instructor or learner.
function ClassroomList({ user }) {
  const navigate = useNavigate()
  const [rooms, setRooms] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    listMyClassrooms(user.id)
      .then(rows => { if (active) setRooms(rows) })
      .catch(err => { if (active) { setError(`Your classrooms could not be loaded: ${err.message}`); setRooms([]) } })
    return () => { active = false }
  }, [user.id])
  return (
    <main className="learning-page">
      <div className="learning-layout schema-empty-layout">
        <section className="learning-main">
          <div className="learning-title-row"><h1>Classrooms</h1></div>
          {error && <p className="schema-state schema-state-error" role="alert">{error}</p>}
          {rooms === null ? <p className="schema-state">Loading your classrooms…</p>
            : rooms.length === 0 && !error ? <section className="schema-state"><GraduationCap size={25} /><h2>No classrooms yet</h2><p>A classroom is created when an instructor accepts a learner’s request.</p></section>
              : <section className="learning-course-grid">
                {rooms.map((room, index) => <article className={`learning-course tone-${['mint', 'coral', 'lavender'][index % 3]}`} key={room.postId}>
                  <div className="learning-course-top"><span className="learning-icon"><BookOpen size={22} /></span></div>
                  <h2>{room.title}</h2><p>{room.role === 'instructor' ? `You teach this course · ${room.learnerCount} ${room.learnerCount === 1 ? 'learner' : 'learners'}` : room.instructorName}</p>
                  <button className="open-classroom" onClick={() => navigate(`/classroom/${room.postId}`)}>Open classroom<ArrowRight size={15} /></button>
                </article>)}
              </section>}
        </section>
      </div>
    </main>
  )
}

function Classroom({ postId, user }) {
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [activeTab, setActiveTab] = useState('Overview')
  const [rating, setRating] = useState(0)
  const [hoveredRating, setHoveredRating] = useState(0)
  const [feedback, setFeedback] = useState('')
  const [message, setMessage] = useState('')
  const [reviewTarget, setReviewTarget] = useState('classroom')
  const [meetingUrl, setMeetingUrl] = useState('')
  const [meetingStart, setMeetingStart] = useState('')
  const [meetingMessage, setMeetingMessage] = useState('')
  const [materialMessage, setMaterialMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const reload = useCallback(async () => {
    const next = await loadClassroom(postId, user.id)
    setData(next)
    return next
  }, [postId, user.id])

  useEffect(() => {
    let active = true
    loadClassroom(postId, user.id)
      .then(next => {
        if (!active) return
        setData(next)
        setMeetingUrl(next.room.meeting_url || '')
        setMeetingStart(toLocalInput(next.room.meeting_starts_at))
      })
      .catch(err => { if (active) setLoadError(err.message) })
    return () => { active = false }
  }, [postId, user.id])

  if (loadError) {
    return <main className="classroom-page schema-classroom-page"><div className="classroom-breadcrumb"><button onClick={() => navigate('/classroom')}>Classrooms</button></div><p className="schema-state schema-state-error" role="alert">{loadError}</p></main>
  }
  if (!data) {
    return <main className="classroom-page schema-classroom-page"><p className="schema-state">Loading classroom…</p></main>
  }

  const { title, role, room, instructor, members, materials, myRating } = data
  const isInstructor = role === 'instructor'
  const tabs = isInstructor ? ['Overview', 'Materials', 'Meetings', 'Members'] : ['Overview', 'Materials', 'Meetings', 'Members', 'Feedback']
  const meetingHref = safeHref(room.meeting_url || '')
  const meetingWhen = room.meeting_starts_at ? new Date(room.meeting_starts_at).toLocaleString() : (meetingHref ? 'Meeting link shared' : 'Not scheduled yet')
  const meetingStatus = MEETING_STATUS_LABEL[room.meeting_status] || room.meeting_status
  const memberCount = members.length + 1

  // The learner's own saved score/feedback for the selected target (the database keeps one rating per learner per course).
  const savedFor = target => target === 'classroom'
    ? { score: myRating?.course_rating || 0, text: myRating?.course_feedback || '' }
    : { score: myRating?.instructor_rating || 0, text: myRating?.instructor_feedback || '' }
  const dbTarget = target => (target === 'classroom' ? 'course' : 'instructor')
  const saved = savedFor(reviewTarget)

  // Switching between "Classroom" and "Instructor" shows the learner's earlier rating so it can be edited (FR35).
  const selectTarget = target => {
    const next = savedFor(target)
    setReviewTarget(target)
    setRating(next.score)
    setFeedback(next.text)
    setMessage('')
  }

  const submitFeedback = async event => {
    event.preventDefault()
    if (!rating) { setMessage('Choose a star rating before submitting.'); return }
    if (!feedback.trim()) { setMessage('Add a little feedback about your experience.'); return }
    setBusy(true)
    try {
      await rateClassroom(postId, dbTarget(reviewTarget), rating, feedback.trim())
      await reload()
      setMessage('Thanks for sharing your feedback! You can edit it any time.')
    } catch (err) {
      setMessage(err.message)
    } finally {
      setBusy(false)
    }
  }

  const onPostMaterial = async event => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setBusy(true); setMaterialMessage('')
    try {
      await postMaterial(postId, user.id, file)
      await reload()
      setMaterialMessage('Material posted.')
    } catch (err) {
      setMaterialMessage(`Couldn’t post this material: ${err.message}`)
    } finally {
      setBusy(false)
    }
  }

  const onDownload = async attachment => {
    setMaterialMessage('')
    try { await downloadAttachment(attachment) } catch (err) { setMaterialMessage(`Couldn’t download ${attachment.original_name}: ${err.message}`) }
  }

  const saveMeetingLink = async event => {
    event.preventDefault()
    const url = meetingUrl.trim()
    if (url && !safeHref(url)) { setMeetingMessage('Enter a valid meeting URL starting with https://'); return }
    setBusy(true)
    try {
      await saveMeeting(postId, { url, startsAt: meetingStart ? new Date(meetingStart).toISOString() : null })
      const next = await reload()
      setMeetingUrl(next.room.meeting_url || '')
      setMeetingStart(toLocalInput(next.room.meeting_starts_at))
      setMeetingMessage(url || meetingStart ? 'Meeting saved.' : 'Meeting cleared.')
    } catch (err) {
      setMeetingMessage(err.message)
    } finally {
      setBusy(false)
    }
  }

  const meetingForm = id => isInstructor && (
    <form className="classroom-meeting-form" onSubmit={saveMeetingLink}>
      <label htmlFor={id}>Meeting link</label>
      <div><input id={id} type="url" value={meetingUrl} onChange={event => setMeetingUrl(event.target.value)} placeholder="https://meet.google.com/..." /></div>
      <label htmlFor={`${id}-start`}>Starts at (optional)</label>
      <div><input id={`${id}-start`} type="datetime-local" value={meetingStart} onChange={event => setMeetingStart(event.target.value)} /><button type="submit" disabled={busy}>Save meeting</button></div>
    </form>
  )
  const meetingExtras = <>
    {meetingMessage && <p className="classroom-inline-message" role="status">{meetingMessage}</p>}
    {meetingHref && <a className="classroom-join-link" href={meetingHref} target="_blank" rel="noreferrer">Join live meeting</a>}
  </>

  const materialDetail = material => {
    const first = material.attachments[0]
    if (first?.kind === 'file') return `${fileKind(first)} · ${formatBytes(first.byte_size)}`
    if (first) return 'Link'
    return material.kind === 'learner_note' ? 'Note' : 'Text'
  }
  const materialActions = material => material.attachments.map(attachment => {
    const href = safeHref(attachment.external_url || attachment.url || '')
    return attachment.kind === 'file'
      ? <button key={attachment.attachment_id} onClick={() => onDownload(attachment)} aria-label={`Download ${attachment.original_name || material.title}`}><Download size={18} /></button>
      : href ? <a key={attachment.attachment_id} href={href} target="_blank" rel="noreferrer" aria-label={`Open ${material.title}`}><ExternalLink size={18} /></a> : null
  })

  return (
    <main className="classroom-page schema-classroom-page">
      <div className="classroom-breadcrumb"><button onClick={() => navigate(isInstructor ? '/teaching' : '/learning')}>{isInstructor ? 'My Teaching' : 'My Learning'}</button><span>›</span><strong>{title}</strong></div>
      <header className="classroom-heading"><div><h1>{title}</h1></div></header>
      <nav className="classroom-tabs" role="tablist" aria-label="Course sections">{tabs.map(tab => <button key={tab} role="tab" aria-selected={activeTab === tab} className={activeTab === tab ? 'active' : ''} onClick={() => setActiveTab(tab)}>{tab}</button>)}</nav>
      {activeTab === 'Overview' && <section className="classroom-grid schema-classroom-grid">
        <article className="classroom-card about-card"><h2>COURSE OVERVIEW</h2><p>Course materials, live sessions, members, and feedback for {title}.</p><div className="classroom-tags"><span>Course: {title}</span>{isInstructor ? <span>Learners: {members.length}</span> : <span>Your rating: {myRating?.course_rating ? `${myRating.course_rating} ★` : 'not rated yet'}</span>}</div><h3 className="recent-materials-title">RECENT MATERIALS</h3><div className="recent-materials">{materials.length === 0 ? <p>No materials posted yet.</p> : materials.slice(0, 2).map((material, index) => <article key={material.material_id}><span className={`material-icon tone-${TONES[index % TONES.length]}`}><FileText size={21} /></span><span><strong>{material.title}</strong><small>{materialDetail(material)}</small></span></article>)}</div></article>
        <article className="classroom-card meeting-class-card"><h2>LIVE MEETING</h2><div className="class-meeting"><span className="class-date"><CalendarDays size={20} /></span><span><strong>{meetingWhen}</strong><small>{meetingStatus}</small></span></div>{meetingForm('classroom-meeting-url')}{meetingExtras}<div className="classroom-instructor-preview"><Avatar name={instructor.name} photo={instructor.photo} tone="mint" /><span><strong>{instructor.name}</strong><small>Course instructor</small></span>{!isInstructor && <button type="button" onClick={() => { selectTarget('instructor'); setActiveTab('Feedback') }}>Rate instructor</button>}</div></article>
        <article className="class-announcement"><span><UsersRound size={26} /></span><div><strong>Course members</strong><p>{memberCount} members</p></div><button onClick={() => setActiveTab('Members')}>View members</button></article>
      </section>}
      {activeTab === 'Materials' && <section className="classroom-tab-content"><div className="classroom-section-heading"><div><h2>Course materials</h2><p>{isInstructor ? 'Choose a file to share it with everyone in this course.' : 'Files your instructor has shared with this course.'}</p></div>{isInstructor && <label className="classroom-upload-button">{busy ? 'Uploading…' : '＋ Post material'}<input type="file" onChange={onPostMaterial} disabled={busy} /></label>}</div>{materialMessage && <p className="classroom-inline-message" role="status">{materialMessage}</p>}<div className="material-list">{materials.length === 0 && <p>No materials posted yet.</p>}{materials.map((material, index) => <article className="material-row" key={material.material_id}><span className={`material-icon tone-${TONES[index % TONES.length]}`}><FileText size={22} /></span><div><strong>{material.title}</strong><small>{materialDetail(material)}</small></div>{materialActions(material)}</article>)}</div></section>}
      {activeTab === 'Meetings' && <section className="classroom-tab-content"><div className="classroom-section-heading"><div><h2>Live meetings</h2><p>{isInstructor ? 'Add a meeting URL and start time for this course.' : 'The meeting details for this course.'}</p></div></div><article className="meeting-row"><span className="class-date"><CalendarDays size={20} /></span><div><strong>{meetingWhen}</strong><small>Status: {meetingStatus}</small></div></article>{meetingForm('classroom-meeting-url-tab')}{meetingExtras}</section>}
      {activeTab === 'Members' && <section className="classroom-tab-content"><div className="classroom-section-heading"><div><h2>Course members</h2><p>Instructor and learners</p></div><span>{memberCount} members</span></div><div className="member-grid"><article className="member-card"><Avatar name={instructor.name} photo={instructor.photo} tone="mint" /><span><strong>{instructor.name}</strong><small>Instructor</small></span></article>{members.map((member, index) => <article className="member-card" key={member.id}><Avatar name={member.name} photo={member.photo} tone={TONES[index % TONES.length]} /><span><strong>{member.name}</strong><small>Learner</small></span></article>)}</div></section>}
      {activeTab === 'Feedback' && !isInstructor && <section className="classroom-tab-content classroom-feedback">
        <div className="classroom-section-heading"><div><h2>Rate the {reviewTarget}</h2><p>Share what’s working well and what could be better.</p></div><span>{saved.score ? `${saved.score} ★ · your rating` : '— ★ · not rated yet'}</span></div>
        <form className="classroom-feedback-form" onSubmit={submitFeedback}>
          <div className="classroom-rate-target"><label><input type="radio" name="review-target" value="classroom" checked={reviewTarget === 'classroom'} onChange={() => selectTarget('classroom')} /> Classroom</label><label><input type="radio" name="review-target" value="instructor" checked={reviewTarget === 'instructor'} onChange={() => selectTarget('instructor')} /> Instructor</label></div>
          <fieldset className="classroom-rating-field"><legend>Your rating</legend><div className="classroom-star-picker" onMouseLeave={() => setHoveredRating(0)}>{[1, 2, 3, 4, 5].map(value => <button key={value} type="button" className={(hoveredRating || rating) >= value ? 'selected' : ''} aria-label={`${value} ${value === 1 ? 'star' : 'stars'}`} aria-pressed={rating === value} onMouseEnter={() => setHoveredRating(value)} onFocus={() => setHoveredRating(value)} onBlur={() => setHoveredRating(0)} onClick={() => setRating(value)}><Star size={30} fill="currentColor" /></button>)}</div></fieldset>
          <label className="classroom-feedback-label" htmlFor="classroom-feedback-text">Your feedback<textarea id="classroom-feedback-text" value={feedback} onChange={event => setFeedback(event.target.value)} maxLength={500} placeholder="What did you enjoy? What would improve your learning experience?" rows={5} /></label>
          <div className="classroom-feedback-submit"><span>{feedback.length}/500</span><button type="submit" disabled={busy}>{saved.score ? 'Update feedback' : 'Submit feedback'}</button></div>
          {message && <p className="classroom-feedback-message" role="status">{message}</p>}
        </form>
        {saved.score > 0 && <div className="classroom-reviews"><h3>{reviewTarget === 'instructor' ? 'Your instructor feedback' : 'Your classroom feedback'}</h3><article className="classroom-review"><div className="classroom-review-top"><span className="classroom-review-stars" aria-label={`${saved.score} out of 5 stars`}>{'★'.repeat(saved.score)}{'☆'.repeat(5 - saved.score)}</span><time>{myRating?.updated_at ? new Date(myRating.updated_at).toLocaleDateString() : ''}</time></div><p>{saved.text}</p></article></div>}
      </section>}
    </main>
  )
}

function ClassroomPage({ user }) {
  const { postId } = useParams()
  // key resets all classroom state when the user opens a different classroom
  return postId ? <Classroom key={postId} postId={postId} user={user} /> : <ClassroomList user={user} />
}

export default ClassroomPage