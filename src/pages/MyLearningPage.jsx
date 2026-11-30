import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { ArrowRight, BookOpen, Compass, Plus } from 'lucide-react'
import { getUserInitials } from '../app/userProfile.js'
import { listMyClassrooms } from '../app/classrooms.js'

const TONES = ['mint', 'coral', 'lavender']

function MyLearningPage({ user, onDiscover, onOffer, onTeaching, onRequests, userName, onProfile }) {
  const navigate = useNavigate()
  const [classrooms, setClassrooms] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    listMyClassrooms(user.id)
      .then(rows => { if (active) setClassrooms(rows.filter(room => room.role === 'learner')) })
      .catch(err => { if (active) { setError(`Your classrooms could not be loaded: ${err.message}`); setClassrooms([]) } })
    return () => { active = false }
  }, [user.id])

  return (
    <main className="learning-page">
      <header className="discover-top">
        <nav className="discover-nav" aria-label="Main navigation">
          <button onClick={onDiscover}>Discover</button>
          <span className="current" aria-current="page">My Learning</span>
          <button onClick={onTeaching}>My Teaching</button><button onClick={onRequests}>Requests</button>
        </nav>
        <div className="discover-nav-actions"><button className="offer-top" onClick={onOffer}><Plus size={17} /> Offer a Skill</button><button className="nav-avatar" aria-label={`Open ${userName}'s profile`} onClick={onProfile}>{getUserInitials(userName)}</button></div>
      </header>
      <div className="learning-layout schema-empty-layout">
        <section className="learning-main">
          <div className="learning-title-row"><h1 id="learning-title">My Learning</h1><button className="find-course-button" onClick={onDiscover}><Compass size={19} fill="currentColor" /> Discover posts</button></div>
          {error && <p className="schema-state schema-state-error" role="alert">{error}</p>}
          {classrooms === null ? <p className="schema-state">Loading your courses…</p>
            : classrooms.length === 0 && !error ? <section className="schema-state"><BookOpen size={25} /><h2>No courses yet</h2><p>When an instructor accepts your request, the course appears here.</p><button onClick={onDiscover}><Compass size={16} /> Discover posts</button></section>
              : <section className="learning-course-grid">
                {classrooms.map((room, index) => <article className={`learning-course tone-${TONES[index % TONES.length]}`} key={room.postId}>
                  <div className="learning-course-top"><span className="learning-icon"><BookOpen size={22} /></span></div>
                  <h2>{room.title}</h2><p>{room.instructorName}</p>
                  <button className="open-classroom" onClick={() => navigate(`/classroom/${room.postId}`)}>Open classroom<ArrowRight size={15} /></button>
                </article>)}
              </section>}
        </section>
      </div>
    </main>
  )
}

export default MyLearningPage