import { PwaInstallBanner } from './components/common/PwaInstallBanner'
import { ErrorBoundary } from './components/common/ErrorBoundary'
import { ToastContainer } from './components/common/ToastContainer'
import { BottomNav } from './components/layout/BottomNav'
import { Footer } from './components/layout/Footer'
import { Navbar } from './components/layout/Navbar'
import { SideDrawer } from './components/layout/SideDrawer'
import { AppProvider, useApp } from './context/AppContext'
import { CharacterDetailsPage } from './pages/CharacterDetailsPage'
import { DownloadsPage } from './pages/DownloadsPage'
import { DramaDetailsPage } from './pages/DramaDetailsPage'
import { ExplorePage } from './pages/ExplorePage'
import { HomePage } from './pages/HomePage'
import { LibraryPage } from './pages/LibraryPage'
import { RecommendationsPage } from './pages/RecommendationsPage'
import { SchedulePage } from './pages/SchedulePage'
import { SeasonsPage } from './pages/SeasonsPage'
import { SettingsAdminPage } from './pages/SettingsAdminPage'
import { TopCharactersPage } from './pages/TopCharactersPage'
import { TopRankingPage } from './pages/TopRankingPage'

function AppShell() {
  const { nav } = useApp()

  return (
    <div dir="rtl" className="min-h-screen w-full overflow-x-clip bg-[#0b0b0f] text-[#f5f5f7]">
      <Navbar />
      <SideDrawer />
      <ToastContainer />

      {nav.route === 'home' && <HomePage />}
      {nav.route === 'explore' && <ExplorePage />}
      {nav.route === 'details' && nav.dramaId && <DramaDetailsPage dramaId={nav.dramaId} />}
      {nav.route === 'ranking' && <TopRankingPage />}
      {nav.route === 'characters' && <TopCharactersPage />}
      {nav.route === 'character' && nav.characterId && (
        <CharacterDetailsPage characterId={nav.characterId} />
      )}
      {nav.route === 'library' && <LibraryPage />}
      {nav.route === 'seasons' && <SeasonsPage />}
      {nav.route === 'downloads' && <DownloadsPage />}
      {nav.route === 'recommendations' && <RecommendationsPage />}
      {nav.route === 'schedule' && <SchedulePage />}
      {nav.route === 'settings' && <SettingsAdminPage />}

      <PwaInstallBanner />
      <Footer />
      <BottomNav />
    </div>
  )
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </ErrorBoundary>
  )
}
