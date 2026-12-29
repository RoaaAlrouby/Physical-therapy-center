import { useEffect, useState } from 'react'
import LoginPage from './pages/LoginPage/LoginPage'
import PatientPage from './pages/PatientPage/PatientPage'
import { supabase } from './pages/utils/supabase-js'
import AdminPage from './pages/AdminPage/AdminPage'
import ReceptionPage from './pages/ReceptionPage/ReceptionPage'
import DoctorPage from './pages/DoctorPage/DoctorPage'
import FollowUpPage from './pages/FollowUpPage/FollowUpPage'
import LandingPage from './pages/LandingPage/LandingPage'

function App() {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [route, setRoute] = useState(() => window.location.hash)

  useEffect(() => {
    let mounted = true
    const loadSession = async (currentSession) => {
      if (!mounted) return
      if (!currentSession) {
        const { data: { session: fetched } } = await supabase.auth.getSession()
        currentSession = fetched
      }
      if (!mounted) return
      if (currentSession) {
        const { data } = await supabase.from('profiles').select('*').eq('id', currentSession.user.id).single()
        if (!mounted) return
        if (data?.active === false) {
          sessionStorage.setItem('disabledAccountError', 'هذا الحساب موقوف، تواصل مع الأدمن.')
          await supabase.auth.signOut()
          setSession(null)
          setProfile(null)
          setLoading(false)
          window.location.hash = '/login'
          setRoute('#/login')
          return
        }
        setSession(currentSession)
        setProfile(data)
      } else {
        setSession(null)
        setProfile(null)
      }
      setLoading(false)
    }
    loadSession()
    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION') return
      loadSession(nextSession)
    })
    return () => { mounted = false; listener.subscription.unsubscribe() }
  }, [])
  useEffect(() => { const update = () => setRoute(window.location.hash); window.addEventListener('hashchange', update); return () => window.removeEventListener('hashchange', update) }, [])

  const logout = async () => {
    await supabase.auth.signOut()
    setSession(null)
    setProfile(null)
  }

  if (loading) return null
  // The public landing page is always the default entry point.
  if (route === '' || route === '#/' || route === '#home') {
    return <LandingPage onLogin={async () => {
      if (session) await logout()
      window.location.hash = '/login'
      setRoute('#/login')
    }} />
  }
  if (!session && route !== '#/login') return <LandingPage onLogin={() => { window.location.hash = '/login'; setRoute('#/login') }} />
  if (!session) return <LoginPage />
  if (profile?.role === 'admin') return <AdminPage onLogout={logout} />
  if (profile?.role === 'reception') {
    if (route === '#/patient') return <PatientPage onLogout={logout} onBack={() => window.location.hash = '/reception'} />
    if (route === '#/follow-up') return <FollowUpPage onLogout={logout} onBack={() => window.location.hash = '/reception'} onCreatePatient={() => { localStorage.setItem('fromFollowUp', '1'); window.location.hash = '/patient' }} />
    return <ReceptionPage onLogout={logout} onPatient={() => { localStorage.removeItem('fromFollowUp'); window.location.hash = '/patient' }} onFollowUp={() => window.location.hash = '/follow-up'} />
  }
  return <DoctorPage onLogout={logout} />
}

export default App
