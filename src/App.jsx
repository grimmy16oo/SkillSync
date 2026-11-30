import { useEffect, useRef, useState } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router'
import AppLayout from './layouts/AppLayout.jsx'
import HomePage from './pages/HomePage.jsx'
import AuthPage from './pages/AuthPage.jsx'
import DiscoverPage from './pages/DiscoverPage.jsx'
import MyLearningPage from './pages/MyLearningPage.jsx'
import MyTeachingPage from './pages/MyTeachingPage.jsx'
import RequestsPage from './pages/RequestsPage.jsx'
import ClassroomPage from './pages/ClassroomPage.jsx'
import ProfilePage from './pages/ProfilePage.jsx'
import { pagePath } from './app/pageRoutes.js'
import { supabase } from './lib/supabase.js'
import { getUserName } from './app/userProfile.js'
import { addProfileSkill as insertProfileSkill, createCatalogSkill, loadSkillData, removeProfileSkill as deleteProfileSkill } from './lib/skillService.js'

const PROFILE_PHOTO_BUCKET = 'profile-photos'

async function uploadProfilePhoto(user, file) {
  const extension = file.name.split('.').pop().toLowerCase().replace(/[^a-z0-9]/g, '') || 'img'
  const path = `${user.id}/${crypto.randomUUID()}.${extension}`
  const { error: uploadError } = await supabase.storage.from(PROFILE_PHOTO_BUCKET).upload(path, file, {
    upsert: false,
    contentType: file.type,
  })
  if (uploadError) throw uploadError
  const { data: { publicUrl } } = supabase.storage.from(PROFILE_PHOTO_BUCKET).getPublicUrl(path)
  const { data, error } = await supabase.auth.updateUser({
    data: { ...user.user_metadata, avatar_url: publicUrl },
  })
  if (error) throw error
  return data.user
}

// Pages a logged-out visitor can't open. Discover and Home stay public.
const protectedPages = ['learning', 'teaching', 'requests', 'classroom', 'profile']

// Logged-out visitors who reach a protected URL are sent to /login,
// and come back to that page after they sign in.
function RequireAuth({ user, ready, children }) {
  const { pathname } = useLocation()
  if (!ready) {
    return <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: '#9da2b3', fontSize: 14 }}>Loading…</main>
  }
  return user ? children : <Navigate to="/login" replace state={{ from: pathname }} />
}

function App() {
  const navigate = useNavigate()
  const location = useLocation()
  const { pathname } = location
  const page = pathname.split('/')[1] || 'home'
  // The login and signup screens are real pages: /#/login and /#/signup.
  const authMode = page === 'login' || page === 'signup' ? page : null
  const setAuthMode = mode => {
    if (mode) navigate(`/${mode}`, { replace: authMode !== null, state: authMode ? location.state : undefined })
    else if (window.history.state?.idx > 0) navigate(-1)
    else navigate('/', { replace: true })
  }
  const [user, setUser] = useState(null)
  const [sessionReady, setSessionReady] = useState(() => !supabase)
  const [skillData, setSkillData] = useState({ catalog: [], profileSkills: [], roles: [] })
  const [skillLoadError, setSkillLoadError] = useState('')
  const [profileData, setProfileData] = useState(null)
  const [profileLoadError, setProfileLoadError] = useState('')
  const [startPost, setStartPost] = useState(false)
  const [startPostRole, setStartPostRole] = useState('')
  const [sentCourseRequests, setSentCourseRequests] = useState([])
  const onboardingSynced = useRef(new Set())
  const pendingSignupPhoto = useRef(null)
  const photoUploadStarted = useRef(new Set())

  // Opens the login page and remembers where the visitor was trying to go.
  const requestLogin = path => {
    navigate('/login', { state: typeof path === 'string' ? { from: path } : undefined })
  }
  const setPage = destination => {
    if (sessionReady && !user && protectedPages.includes(destination)) {
      requestLogin(pagePath(destination))
      return
    }
    navigate(pagePath(destination))
  }

  useEffect(() => {
    if (!supabase) {
      return undefined
    }
    let alive = true
    supabase.auth.getSession().then(({ data, error }) => {
      if (!alive) return
      if (error) console.error('Unable to restore Supabase session:', error.message)
      setUser(data?.session?.user ?? null)
      setSessionReady(true)
    }).catch(error => {
      if (alive) {
        console.error('Unable to restore Supabase session:', error)
        setSessionReady(true)
      }
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null)
      setSessionReady(true)
      setProfileData(null)
      setProfileLoadError('')
      if (event === 'SIGNED_OUT') {
        setSkillData({ catalog: [], profileSkills: [], roles: [] })
        setSkillLoadError('')
      }
    })
    return () => {
      alive = false
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!user?.id || !pendingSignupPhoto.current || photoUploadStarted.current.has(user.id)) return undefined
    photoUploadStarted.current.add(user.id)
    uploadProfilePhoto(user, pendingSignupPhoto.current)
      .then(updatedUser => setUser(updatedUser))
      .catch(error => console.error('Unable to upload the signup profile photo:', error.message))
      .finally(() => { pendingSignupPhoto.current = null })
    return undefined
  }, [user])

  useEffect(() => {
    if (!user?.id) return undefined
    let alive = true
    loadSkillData(user.id).then(data => {
      if (!alive) return
      setSkillData(data)
      setSkillLoadError('')
    }).catch(error => {
      if (alive) setSkillLoadError(error.message || 'Unable to load your skill profile.')
    })
    return () => { alive = false }
  }, [user?.id])

  useEffect(() => {
    if (!user?.id || !supabase || onboardingSynced.current.has(user.id)) return undefined
    const metadata = user.user_metadata || {}
    if (!metadata.role_choice && !metadata.skills_offering?.length && !metadata.skills_learning?.length) return undefined
    let active = true
    const syncSignupChoices = async () => {
      try {
        let current = await loadSkillData(user.id)
        const wantedRoles = metadata.role_choice === 'both'
          ? ['learner', 'instructor']
          : metadata.role_choice ? [metadata.role_choice] : []
        if (metadata.skills_offering?.length && !wantedRoles.includes('instructor')) wantedRoles.push('instructor')
        if (metadata.skills_learning?.length && !wantedRoles.includes('learner')) wantedRoles.push('learner')
        for (const role of wantedRoles) {
          if (!current.roles.includes(role)) {
            const { error } = await supabase.from('user_roles').insert({ user_id: user.id, role })
            if (error && error.code !== '23505') throw error
          }
        }
        current = await loadSkillData(user.id)
        for (const [skillType, skillNames] of [
          ['offering', metadata.skills_offering || []],
          ['learning', metadata.skills_learning || []],
        ]) for (const skillName of skillNames) {
          const skill = await createCatalogSkill(skillName)
          if (!current.profileSkills.some(item => item.skill_id === skill.skill_id && item.skill_type === skillType)) {
            await insertProfileSkill(user.id, skill.skill_id, skillType)
          }
        }
        current = await loadSkillData(user.id)
        if (active) {
          setSkillData(current)
          onboardingSynced.current.add(user.id)
        }
      } catch (error) {
        console.error('Unable to apply signup profile choices:', error.message)
      }
    }
    syncSignupChoices()
    return () => { active = false }
  }, [user])

  useEffect(() => {
    if (!user?.id || !supabase) return undefined
    let alive = true
    supabase.from('profiles').select('user_id,full_name,institution,bio').eq('user_id', user.id).maybeSingle()
      .then(({ data, error }) => {
        if (!alive) return
        if (error) setProfileLoadError(error.message)
        else { setProfileData(data); setProfileLoadError('') }
      })
    return () => { alive = false }
  }, [user?.id])

  const authenticate = async ({ mode, email, password, fullName, institution, roleChoice, bio, skillsOffering, skillsLearning, avatarFile }) => {
    if (!supabase) throw new Error('Sign-in is temporarily unavailable. Please try again later.')
    pendingSignupPhoto.current = mode === 'signup' ? avatarFile || null : null
    const response = mode === 'signup'
      ? await supabase.auth.signUp({
          email,
          password,
          options: { data: {
            full_name: fullName,
            institution,
            role_choice: roleChoice,
            bio,
            skills_offering: [...new Map(skillsOffering.split(',').map(skill => skill.trim()).filter(Boolean).map(skill => [skill.toLocaleLowerCase(), skill])).values()],
            skills_learning: [...new Map(skillsLearning.split(',').map(skill => skill.trim()).filter(Boolean).map(skill => [skill.toLocaleLowerCase(), skill])).values()],
          } },
        })
      : await supabase.auth.signInWithPassword({ email, password })
    if (response.error) {
      pendingSignupPhoto.current = null
      throw response.error
    }
    if (mode === 'signup' && !response.data.session) {
      return { message: 'Check your email for a confirmation link to finish creating your account.' }
    }
    navigate(location.state?.from || '/discover', { replace: true })
    return null
  }

  const logout = async () => {
    if (!supabase) return
    // Leave protected pages first, so the sign-out doesn't pop up the login screen.
    navigate('/')
    const { error } = await supabase.auth.signOut()
    if (error) console.error('Unable to sign out:', error.message)
  }

  const saveUserProfile = async profile => {
    if (!supabase || !user) throw new Error('You must be signed in to update your profile.')
    const { error: profileError } = await supabase.from('profiles').update({
      full_name: profile.name,
      institution: profile.institution,
      bio: profile.bio,
    }).eq('user_id', user.id)
    if (profileError) throw profileError
    setProfileData({ user_id: user.id, full_name: profile.name, institution: profile.institution, bio: profile.bio })
    const { data, error } = await supabase.auth.updateUser({
      data: {
        ...user.user_metadata,
        full_name: profile.name,
        institution: profile.institution,
        bio: profile.bio,
      },
    })
    if (error) throw error
    setUser(data.user)
  }

  const changeProfileSkill = async (skillId, role, action) => {
    if (!user) throw new Error('Sign in to update your skills.')
    const skillType = role === 'instructor' ? 'offering' : 'learning'
    if (!skillData.roles.includes(role)) throw new Error(`Your account doesn't have the ${role} role.`)
    if (action === 'add') await insertProfileSkill(user.id, skillId, skillType)
    else await deleteProfileSkill(user.id, skillId, skillType)
    setSkillData(await loadSkillData(user.id))
  }

  const createProfileSkill = async skillName => {
    if (!user) throw new Error('Sign in to add a skill.')
    const skill = await createCatalogSkill(skillName)
    setSkillData(current => ({
      ...current,
      catalog: [...current.catalog.filter(item => item.skill_id !== skill.skill_id), skill]
        .sort((left, right) => left.skill_name.localeCompare(right.skill_name)),
    }))
    return skill
  }

  const addProfileRole = async role => {
    if (!user || !supabase) throw new Error('Sign in to update your roles.')
    if (!['learner', 'instructor'].includes(role)) throw new Error('Choose learner or instructor.')
    if (skillData.roles.includes(role)) return
    const { error } = await supabase.from('user_roles').insert({ user_id: user.id, role })
    if (error) throw error
    setSkillData(await loadSkillData(user.id))
  }

  const removeProfileRole = async role => {
    if (!user || !supabase) throw new Error('Sign in to update your roles.')
    if (!['learner', 'instructor'].includes(role)) throw new Error('Choose learner or instructor.')
    const { data, error } = await supabase.from('user_roles')
      .delete()
      .eq('user_id', user.id)
      .eq('role', role)
      .select('role')
      .maybeSingle()
    if (error?.code === '23503' && error.message.includes('posts_user_id_posting_role_fkey')) {
      throw new Error("You can't remove this role while you have existing posts using it.")
    }
    if (error) throw error
    if (!data) throw new Error('No role was removed. Please try again later.')
    setSkillData(current => ({ ...current, roles: current.roles.filter(item => item !== role) }))
  }

  useEffect(() => { window.scrollTo(0, 0) }, [pathname, authMode])

  const sendCourseRequest = course => {
    setSentCourseRequests(current => current.some(request => request.title === course.title) ? current : [
      { title: course.title, teacher: course.teacher, meta: 'just now', status: 'Pending', tone: course.tone },
      ...current,
    ])
  }

  const openOfferForm = () => {
    setStartPost(true)
    setStartPostRole('instructor')
    setPage('discover')
  }

  if (authMode) {
    // Already signed in: skip the login page.
    if (sessionReady && user) return <Navigate to={location.state?.from || '/discover'} replace />
    return <AuthPage mode={authMode} onModeChange={setAuthMode} onBack={() => setAuthMode(null)} onAuthenticate={authenticate} />
  }

  const shell = content => (
    <AppLayout page={page} user={user} onLogout={logout} onNavigate={setPage}>{content}</AppLayout>
  )

  return (
    <Routes>
      <Route path="/" element={<HomePage onAuth={setAuthMode} onExplore={() => setPage('discover')} onOffer={openOfferForm} onClassroom={() => setPage('classroom')} />} />
      <Route path="/discover/:courseId?" element={shell(<DiscoverPage user={user} sessionReady={sessionReady} startPost={startPost} startPostRole={startPostRole} onComposerOpened={() => { setStartPost(false); setStartPostRole('') }} onLogin={requestLogin} onSignup={() => setAuthMode('signup')} userName={getUserName(user)} skillCatalog={skillData.catalog} profileSkills={skillData.profileSkills} skillRoles={skillData.roles} skillLoadError={skillLoadError} onCreateSkill={createProfileSkill} onAddSkill={(skillId, role) => changeProfileSkill(skillId, role, 'add')} onProfile={() => setPage('profile')} onBack={() => setPage('home')} onOffer={openOfferForm} onLearning={() => setPage('learning')} onTeaching={() => setPage('teaching')} onRequests={() => setPage('requests')} onRequest={sendCourseRequest} requestedCourseTitles={sentCourseRequests.map(request => request.title)} />)} />
      <Route path="/learning" element={
        <RequireAuth user={user} ready={sessionReady}>
          {shell(<MyLearningPage user={user} userName={getUserName(user)} onProfile={() => setPage('profile')} onBack={() => setPage('home')} onDiscover={() => setPage('discover')} onOffer={() => setPage('teaching')} onTeaching={() => setPage('teaching')} onRequests={() => setPage('requests')} onClassroom={() => setPage('classroom')} />)}
        </RequireAuth>
      } />
      <Route path="/teaching" element={
        <RequireAuth user={user} ready={sessionReady}>
          {shell(<MyTeachingPage user={user} userName={getUserName(user)} onProfile={() => setPage('profile')} onCreatePost={openOfferForm} onBack={() => setPage('home')} onDiscover={() => setPage('discover')} onLearning={() => setPage('learning')} onOffer={openOfferForm} onRequests={() => setPage('requests')} />)}
        </RequireAuth>
      } />
      <Route path="/requests" element={
        <RequireAuth user={user} ready={sessionReady}>
          {shell(<RequestsPage userName={getUserName(user)} sentRequests={sentCourseRequests} onHome={() => setPage('home')} onDiscover={() => setPage('discover')} onLearning={() => setPage('learning')} onTeaching={() => setPage('teaching')} onProfile={() => setPage('profile')} onOffer={openOfferForm} />)}
        </RequireAuth>
      } />
      <Route path="/classroom/:postId?" element={
        <RequireAuth user={user} ready={sessionReady}>
          {shell(<ClassroomPage user={user} />)}
        </RequireAuth>
      } />
      <Route path="/profile" element={
        <RequireAuth user={user} ready={sessionReady}>
          {shell(<ProfilePage user={user} profileData={profileData} profileLoadError={profileLoadError} skillCatalog={skillData.catalog} profileSkills={skillData.profileSkills} skillRoles={skillData.roles} skillLoadError={skillLoadError} onChangeSkill={changeProfileSkill} onCreateSkill={createProfileSkill} onAddRole={addProfileRole} onRemoveRole={removeProfileRole} onSaveProfile={saveUserProfile} onBack={() => setPage('home')} onOffer={openOfferForm} onRequests={() => setPage('requests')} />)}
        </RequireAuth>
      } />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default App