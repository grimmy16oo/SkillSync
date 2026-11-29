import { useCallback, useEffect, useState } from 'react'
import { BellRing, BookOpen, Check, Inbox, Plus, RefreshCw, UserRound, X } from 'lucide-react'
import { supabase } from '../lib/supabase.js'
import { getUserInitials } from '../app/userProfile.js'
import { decideRequest, formatCountdown, loadRequests, timeAgo } from '../app/interestRequests.js'

const TONES = ['violet', 'mint', 'gold', 'coral', 'lavender', 'blue']
const toneFor = id => TONES[[...String(id)].reduce((sum, char) => sum + char.charCodeAt(0), 0) % TONES.length]
const REFRESH_MS = 20000

// Tab -> which request statuses it shows.
const TAB_STATUSES = {
  Received: ['pending'],
  Accepted: ['accepted'],
  Declined: ['rejected', 'expired'],
}
const STATUS_LABEL = { pending: 'Pending', accepted: 'Accepted', rejected: 'Declined', expired: 'Expired' }

function RequestsPage({ onDiscover, onLearning, onTeaching, onProfile, onOffer, userName }) {
  const [userId, setUserId] = useState(null)
  const [authChecked, setAuthChecked] = useState(false)
  const [data, setData] = useState({ received: [], sent: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [activeTab, setActiveTab] = useState('Received')
  const [selectedRequestIds, setSelectedRequestIds] = useState([])
  const [profilePreview, setProfilePreview] = useState(null)
  const [toastDismissed, setToastDismissed] = useState(false)
  const [now, setNow] = useState(() => Date.now())

  // Who is signed in?
  useEffect(() => {
    let active = true
    if (!supabase) { setAuthChecked(true); setLoading(false); return undefined }
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!active) return
      setUserId(session?.user?.id ?? null)
      setAuthChecked(true)
      if (!session) setLoading(false)
    })
    return () => { active = false }
  }, [])

  const refresh = useCallback(async () => {
    if (!userId) return
    try {
      const next = await loadRequests(userId)
      setData(next)
      setError('')
    } catch (err) {
      setError(`Couldn't load requests: ${err.message}`)
    } finally {
      setLoading(false)
      setNow(Date.now())
    }
  }, [userId])

  // Load now, then keep fresh (new requests show up without a reload).
  useEffect(() => {
    if (!userId) return undefined
    Promise.resolve().then(refresh)
    const timer = setInterval(refresh, REFRESH_MS)
    const onFocus = () => refresh()
    window.addEventListener('focus', onFocus)
    return () => { clearInterval(timer); window.removeEventListener('focus', onFocus) }
  }, [userId, refresh])

  const pendingCount = data.received.filter(request => request.status === 'pending').length
  const requests = data.received.filter(request => TAB_STATUSES[activeTab].includes(request.status))

  const decide = async (request, decision) => {
    const result = await decideRequest(request.id, decision)
    if (result === 'expired') throw new Error(`The request from ${request.learnerName} has expired.`)
    return result
  }

  const handleDecision = async (list, decision) => {
    if (!list.length || busy) return
    setBusy(true); setError(''); setNotice('')
    let done = 0
    try {
      for (const request of list) {
        await decide(request, decision)
        done += 1
      }
      setNotice(decision === 'accepted'
        ? `Accepted ${done} ${done === 1 ? 'request' : 'requests'}. A classroom was created with ${done === 1 ? 'this learner' : 'these learners'}.`
        : `Rejected ${done} ${done === 1 ? 'request' : 'requests'}. The ${done === 1 ? 'learner' : 'learners'} will see the rejection.`)
    } catch (err) {
      setError(done ? `Stopped after ${done}: ${err.message}` : err.message)
    } finally {
      setSelectedRequestIds([])
      setBusy(false)
      await refresh()
    }
  }

  const selected = requests.filter(request => selectedRequestIds.includes(request.id))
  const sentRequests = data.sent

  return (
    <main className="requests-page">
      <header className="discover-top request-topnav">
        <nav className="discover-nav" aria-label="Main navigation">
          <button onClick={onDiscover}>Discover</button><button onClick={onLearning}>My Learning</button><button onClick={onTeaching}>My Teaching</button>
          <a className="current" href="#requests-title" onClick={(event) => event.preventDefault()} aria-current="page">Requests</a>
        </nav>
        <div className="discover-nav-actions"><button className="offer-top" onClick={onOffer}><Plus size={17} /> Offer a Skill</button><button className="nav-avatar" aria-label="Open profile" onClick={onProfile}>{getUserInitials(userName)}</button></div>
      </header>
      <section className="requests-content">
        {pendingCount > 0 && activeTab === 'Received' && !toastDismissed && (
          <aside className="request-arrival-toast" role="status">
            <span className="request-toast-icon"><BellRing size={19} /></span>
            <div><strong>Requests waiting for you</strong><p>You have {pendingCount} incoming {pendingCount === 1 ? 'request' : 'requests'} to review.</p></div>
            <button type="button" aria-label="Dismiss notification" onClick={() => setToastDismissed(true)}><X size={17} /></button>
          </aside>
        )}
        <header className="requests-heading" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
          <h1 id="requests-title">Requests</h1>
          {userId && <button type="button" onClick={() => { setLoading(true); refresh() }} disabled={loading || busy} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, height: 40, padding: '0 16px', border: '1px solid rgba(255,255,255,.14)', borderRadius: 999, background: 'rgba(255,255,255,.05)', color: '#d9d6ee', font: 'inherit', fontSize: 13, fontWeight: 600, cursor: loading || busy ? 'default' : 'pointer', opacity: loading || busy ? 0.6 : 1 }}><RefreshCw size={15} /> {loading ? 'Refreshing…' : 'Refresh'}</button>}
        </header>
        {notice && <p className="posts-notice" role="status">{notice}</p>}
        {error && <p className="posts-error" role="alert">{error}</p>}

        {authChecked && !userId ? (
          <div className="empty-requests"><Inbox size={25} /><h2>Sign in to see your requests</h2></div>
        ) : (
          <div className="request-columns">
            <section className="received-column">
              <div className="request-list-heading"><div className="request-tabs" role="tablist" aria-label="Request status">{Object.keys(TAB_STATUSES).map(tab => <button key={tab} role="tab" aria-selected={activeTab === tab} className={activeTab === tab ? 'active' : ''} onClick={() => { setActiveTab(tab); setSelectedRequestIds([]) }}>{tab}{tab === 'Received' && pendingCount > 0 ? ` (${pendingCount})` : ''}</button>)}</div></div>
              {activeTab === 'Received' && requests.length > 0 && (
                <div className="request-bulk-toolbar">
                  <label><input type="checkbox" checked={selected.length === requests.length} onChange={event => setSelectedRequestIds(event.target.checked ? requests.map(request => request.id) : [])} /> Select all</label>
                  <span>{selected.length} selected</span>
                  <button type="button" disabled={!selected.length || busy} className="accept-action" onClick={() => handleDecision(selected, 'accepted')}><Check size={15} /> Accept selected</button>
                  <button type="button" disabled={!selected.length || busy} className="decline-action" onClick={() => handleDecision(selected, 'rejected')}><X size={15} /> Reject selected</button>
                </div>
              )}
              <div className="received-list">
                {loading && !requests.length && <p>Loading requests…</p>}
                {requests.map(request => (
                  <article className={`received-request tone-${toneFor(request.id)}`} key={request.id}>
                    {activeTab === 'Received' && <input className="request-select-checkbox" type="checkbox" aria-label={`Select request from ${request.learnerName}`} checked={selectedRequestIds.includes(request.id)} onChange={event => setSelectedRequestIds(current => event.target.checked ? [...current, request.id] : current.filter(id => id !== request.id))} />}
                    <span className="received-avatar">{getUserInitials(request.learnerName)}</span>
                    <div className="received-copy">
                      <div className="received-person">
                        <button type="button" className="request-profile-link" onClick={() => setProfilePreview(request)}>{request.learnerName}</button>
                        <span>Course: {request.course}</span>
                      </div>
                      <small>
                        {[request.learnerInstitution, timeAgo(request.requestedAt)].filter(Boolean).join(' · ')}
                        {request.status === 'pending' && ` · expires in ${formatCountdown(new Date(request.expiresAt).getTime() - now)}`}
                      </small>
                      {request.message && <p>{request.message}</p>}
                    </div>
                    {request.status === 'pending'
                      ? <div className="request-actions"><button type="button" disabled={busy} className="accept-action" onClick={() => handleDecision([request], 'accepted')}><Check size={16} /> Accept</button><button type="button" disabled={busy} className="decline-action" onClick={() => handleDecision([request], 'rejected')}><X size={16} /> Reject</button></div>
                      : <span className={`request-status-pill ${request.status === 'accepted' ? 'accepted' : 'declined'}`}>{STATUS_LABEL[request.status]}</span>}
                  </article>
                ))}
                {!loading && !requests.length && <div className="empty-requests"><Inbox size={25} /><h2>No {activeTab.toLowerCase()} requests</h2></div>}
              </div>
            </section>
            <aside className="sent-column">
              <h2>Sent by you</h2>
              <div className="sent-list">
                {sentRequests.map(request => (
                  <article className={`sent-request tone-${toneFor(request.id)}`} key={request.id}>
                    <span className="sent-icon"><BookOpen size={21} /></span>
                    <span className="sent-copy"><strong>{request.course}</strong><small>{request.instructorName} · {timeAgo(request.requestedAt)}</small></span>
                    <b className="sent-status">{STATUS_LABEL[request.status] || request.status}</b>
                  </article>
                ))}
                {!loading && !sentRequests.length && <p>You haven't requested to join any course yet.</p>}
              </div>
            </aside>
          </div>
        )}
      </section>
      {profilePreview && <div className="posts-modal-backdrop" onClick={() => setProfilePreview(null)}><section className="posts-modal author-profile-preview" role="dialog" aria-modal="true" aria-labelledby="request-profile-title" onClick={event => event.stopPropagation()}><button className="posts-modal-close" onClick={() => setProfilePreview(null)} aria-label="Close"><X size={19} /></button><span className="author-preview-avatar"><UserRound size={30} /></span><p>LEARNER PROFILE</p><h2 id="request-profile-title">{profilePreview.learnerName}</h2><div className="author-preview-tags"><span>{profilePreview.course}</span><span>Requests</span></div><p>{profilePreview.learnerInstitution || 'Institution not added'}</p></section></div>}
    </main>
  )
}

export default RequestsPage