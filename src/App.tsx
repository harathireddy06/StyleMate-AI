import React, { useState } from 'react';
import {
  Calendar,
  Camera,
  CheckSquare,
  Compass,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Palette,
  Settings,
  Shirt,
  Sparkles,
  User,
  Wallet,
  Wand2,
  X,
  FileText,
} from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingPage } from './pages/LandingPage';
import { AuthPage } from './pages/AuthPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { DashboardHome } from './pages/DashboardHome';
import { OutfitGeneratorPage } from './pages/OutfitGeneratorPage';
import { VirtualTryOnPage } from './pages/VirtualTryOnPage';
import { DigitalWardrobePage } from './pages/DigitalWardrobePage';
import { StyleExistingClothesPage } from './pages/StyleExistingClothesPage';
import { CompatibilityScorePage } from './pages/CompatibilityScorePage';
import { ColorAnalysisPage } from './pages/ColorAnalysisPage';
import { FashionChatbotPage } from './pages/FashionChatbotPage';
import { BudgetPlannerPage } from './pages/BudgetPlannerPage';
import { OccasionLookPage } from './pages/OccasionLookPage';
import { ReviewSummarizerPage } from './pages/ReviewSummarizerPage';
import { DiscoverProductsPage } from './pages/DiscoverProductsPage';
import { ProfilePage } from './pages/ProfilePage';
import { SettingsPage } from './pages/SettingsPage';
import type { AppPage } from './types/stylemate';

const NAV_ITEMS: Array<{ id: AppPage; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'outfit-generator', label: 'AI Outfit Generator', icon: Sparkles },
  { id: 'virtual-try-on', label: 'Virtual Try-On', icon: Camera },
  { id: 'digital-wardrobe', label: 'Digital Wardrobe', icon: Shirt },
  { id: 'style-existing', label: 'Style My Existing Clothes', icon: Wand2 },
  { id: 'compatibility-score', label: 'Clothing Compatibility Score', icon: CheckSquare },
  { id: 'color-analysis', label: 'Personal Color Analysis', icon: Palette },
  { id: 'fashion-chatbot', label: 'AI Fashion Chatbot', icon: MessageSquare },
  { id: 'budget-planner', label: 'Budget-Based Outfit Planner', icon: Wallet },
  { id: 'occasion-look', label: 'Occasion-Based Complete Look', icon: Calendar },
  { id: 'review-summarizer', label: 'Customer Review Summarizer', icon: FileText },
  { id: 'discover-products', label: 'Discover Products', icon: Compass },
  { id: 'profile', label: 'My Profile', icon: User },
  { id: 'settings', label: 'Settings', icon: Settings },
];

function StyleMateShell() {
  const { user, authReady, profile, profileLoading, logout, resendVerification } = useAuth();
  const [publicView, setPublicView] = useState<'landing' | 'auth'>('landing');
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [activePage, setActivePage] = useState<AppPage>('dashboard');
  const [skipOnboarding, setSkipOnboarding] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [verificationSent, setVerificationSent] = useState(false);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FAF9F6] flex items-center justify-center text-sm text-[#5C5852]">
        Loading StyleMate AI...
      </div>
    );
  }

  if (!user) {
    if (publicView === 'auth') {
      return <AuthPage initialMode={authMode} onBack={() => setPublicView('landing')} />;
    }
    return (
      <LandingPage
        onGetStarted={() => {
          setAuthMode('signup');
          setPublicView('auth');
        }}
        onLogin={() => {
          setAuthMode('login');
          setPublicView('auth');
        }}
      />
    );
  }

  // Email verification gate for newly registered email/password users
  if (!user.emailVerified) {
    return (
      <div className="min-h-screen bg-[#FAF9F6] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#E5E0D8] rounded-xl p-8 space-y-5">
          <h1 className="font-editorial text-2xl font-semibold">Verify your email address</h1>
          <p className="text-sm text-[#5C5852] leading-relaxed">
            We sent a verification link to <strong>{user.email}</strong>. Please click the link in your inbox and reload this page to unlock your private database workspace.
          </p>
          {verificationSent && (
            <div className="text-xs text-[#166534] bg-[#F0F7F4] border border-[#BCE0CF] p-3 rounded-lg">
              Verification email resent.
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-[#141413] text-[#FAF9F6] text-xs font-medium rounded-lg cursor-pointer"
            >
              I Verified My Email
            </button>
            <button
              type="button"
              onClick={async () => {
                await resendVerification();
                setVerificationSent(true);
              }}
              className="px-4 py-2 border border-[#D9D3C9] text-xs font-medium rounded-lg cursor-pointer"
            >
              Resend Verification
            </button>
            <button
              type="button"
              onClick={logout}
              className="text-xs text-[#5C5852] underline cursor-pointer"
            >
              Logout
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (profileLoading && !profile) {
    return (
      <div className="min-h-screen bg-[#FAF9F6] flex items-center justify-center text-sm text-[#5C5852]">
        Loading your style profile...
      </div>
    );
  }

  if (profile && !profile.onboardingCompleted && !skipOnboarding) {
    return <OnboardingPage onComplete={() => setSkipOnboarding(true)} />;
  }

  const navigate = (page: AppPage) => {
    setActivePage(page);
    setMobileMenuOpen(false);
  };

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard':
        return <DashboardHome onNavigate={navigate} />;
      case 'outfit-generator':
        return <OutfitGeneratorPage />;
      case 'virtual-try-on':
        return <VirtualTryOnPage />;
      case 'digital-wardrobe':
        return <DigitalWardrobePage />;
      case 'style-existing':
        return <StyleExistingClothesPage onNavigate={navigate} />;
      case 'compatibility-score':
        return <CompatibilityScorePage />;
      case 'color-analysis':
        return <ColorAnalysisPage />;
      case 'fashion-chatbot':
        return <FashionChatbotPage />;
      case 'budget-planner':
        return <BudgetPlannerPage />;
      case 'occasion-look':
        return <OccasionLookPage />;
      case 'review-summarizer':
        return <ReviewSummarizerPage />;
      case 'discover-products':
        return <DiscoverProductsPage />;
      case 'profile':
        return <ProfilePage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <DashboardHome onNavigate={navigate} />;
    }
  };

  const currentNavLabel = NAV_ITEMS.find((n) => n.id === activePage)?.label || 'Dashboard';

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#141413] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex flex-col w-64 shrink-0 bg-white border-r border-[#E5E0D8] sticky top-0 h-screen">
        <div className="h-16 px-5 flex items-center border-b border-[#E5E0D8]">
          <button
            type="button"
            onClick={() => navigate('dashboard')}
            className="font-editorial text-2xl font-semibold tracking-tight text-[#141413] whitespace-nowrap cursor-pointer"
          >
            StyleMate AI
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                type="button"
                key={item.id}
                onClick={() => navigate(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors text-left cursor-pointer ${
                  active
                    ? 'bg-[#141413] text-[#FAF9F6]'
                    : 'text-[#524E48] hover:bg-[#F3F1ED] hover:text-[#141413]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#E5E0D8] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold truncate">{profile?.displayName || user.email}</div>
            <div className="text-[11px] text-[#6B665E] truncate">{user.email}</div>
          </div>
          <button
            type="button"
            onClick={logout}
            title="Logout"
            className="p-2 text-[#5C5852] hover:text-[#991B1B] cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-[#E5E0D8] px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-[#141413] cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-xs text-[#6B665E] hidden sm:inline">StyleMate Studio</span>
            <span className="text-xs text-[#6B665E] hidden sm:inline">/</span>
            <span className="text-sm font-semibold truncate">{currentNavLabel}</span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigate('discover-products')}
              className="px-3.5 py-1.5 text-xs font-medium bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg hover:border-[#141413] whitespace-nowrap cursor-pointer"
            >
              Browse Catalogue
            </button>
          </div>
        </header>

        <main className="flex-1 p-5 sm:p-8 max-w-[1200px] w-full mx-auto">
          {renderPage()}
        </main>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div className="fixed inset-0 bg-black/40" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-72 max-w-[85vw] bg-white h-full flex flex-col z-50">
            <div className="h-16 px-5 flex items-center justify-between border-b border-[#E5E0D8]">
              <span className="font-editorial text-2xl font-semibold">StyleMate AI</span>
              <button type="button" onClick={() => setMobileMenuOpen(false)} className="p-2 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                return (
                  <button
                    type="button"
                    key={item.id}
                    onClick={() => navigate(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-medium rounded-lg text-left cursor-pointer ${
                      active ? 'bg-[#141413] text-[#FAF9F6]' : 'text-[#524E48] hover:bg-[#F3F1ED]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-[#E5E0D8] flex items-center justify-between">
              <span className="text-xs truncate">{profile?.displayName || user.email}</span>
              <button type="button" onClick={logout} className="text-xs text-[#991B1B] font-medium cursor-pointer">
                Logout
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <StyleMateShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
