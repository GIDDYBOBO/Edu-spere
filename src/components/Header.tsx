import React, { useState } from 'react';
import { useApp, NavigationTab } from '../context/AppContext';
import { Menu, X, ChevronDown, User, LogIn, Coins, LayoutDashboard } from 'lucide-react';

export const Header: React.FC = () => {
  const {
    currentTab,
    setCurrentTab,
    isLiveDatabase,
    setSelectedInstitutionId,
    isAuthenticated,
    currentUser,
    setIsAuthModalOpen,
    eduWallet,
  } = useApp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);

  const navItems: { label: string; tab: NavigationTab }[] = [
    { label: 'Explore Schools', tab: 'schools' },
    { label: 'AI Career Guide', tab: 'career_guide' },
    { label: 'Admissions & JAMB', tab: 'admissions' },
    { label: 'Scholarships', tab: 'scholarships' },
    { label: 'Education News', tab: 'news' },
    { label: 'Rankings', tab: 'rankings' },
  ];

  const secondaryNavItems: { label: string; tab: NavigationTab }[] = [
    { label: 'Learning & Quizzes', tab: 'academy' },
    { label: 'Edu Token Rewards', tab: 'rewards' },
    { label: 'Academic Resources', tab: 'resources' },
    { label: 'Community', tab: 'community' },
    { label: 'Students & Lecturers', tab: 'students' },
  ];

  const handleNavClick = (tab: NavigationTab) => {
    setSelectedInstitutionId(null);
    setCurrentTab(tab);
    setMobileMenuOpen(false);
    setMoreMenuOpen(false);
  };

  const userInitial = (currentUser.fullName || 'M').trim().charAt(0).toUpperCase();

  return (
    <header className="sticky top-0 z-50 bg-slate-900 text-white border-b border-slate-800 shadow-sm">
      {/* Platform Environment Notice Strip (Subtle Top Line) */}
      <div className="bg-slate-950 border-b border-slate-800/60">
        <div className="app-container py-1.5 text-xs text-slate-400 flex flex-col sm:flex-row items-center justify-between gap-1 text-center sm:text-left">
          <div className="flex items-center justify-center sm:justify-start gap-2 sm:gap-3 flex-wrap">
            <span className="text-teal-400 font-medium">Federal Republic of Nigeria</span>
            <span className="text-slate-600">·</span>
            <span>Unified Education Intelligence System</span>
          </div>
          <div className="flex items-center justify-center sm:justify-end gap-3 text-[11px]">
            <span className="text-slate-400">
              {isLiveDatabase ? (
                <span className="text-emerald-400 font-medium">Cloud Firestore Connected</span>
              ) : (
                <span className="text-amber-400 font-medium">Connecting Database...</span>
              )}
            </span>
          </div>
        </div>
      </div>

      {/* Main Navigation Bar */}
      <div className="app-container">
        <div className="flex items-center justify-between h-16 gap-6">
          
          {/* Zone 1: Single text element wordmark */}
          <button
            onClick={() => handleNavClick('home')}
            className="flex items-center gap-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 rounded-md py-1 shrink-0"
          >
            <div className="w-8 h-8 rounded-lg bg-teal-600 flex items-center justify-center font-bold text-white shadow-inner">
              E
            </div>
            <div className="flex flex-col">
              <span className="text-lg font-bold tracking-tight text-white whitespace-nowrap leading-none">
                EduSphere<span className="text-teal-400">.ng</span>
              </span>
              <span className="text-[10px] tracking-wider uppercase text-slate-400 mt-0.5">
                Nigeria Education Intelligence
              </span>
            </div>
          </button>

          {/* Zone 2: Clean single-line text navigation links */}
          <nav className="hidden lg:flex items-center gap-5 text-sm font-medium">
            {navItems.map((item) => {
              const isActive = currentTab === item.tab;
              return (
                <button
                  key={item.tab}
                  onClick={() => handleNavClick(item.tab)}
                  className={`whitespace-nowrap transition-colors py-1 focus:outline-none ${
                    isActive
                      ? 'text-teal-400 font-semibold border-b-2 border-teal-400'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}

            {/* Secondary dropdown */}
            <div className="relative">
              <button
                onClick={() => setMoreMenuOpen(!moreMenuOpen)}
                className="flex items-center gap-1 text-slate-300 hover:text-white whitespace-nowrap py-1 focus:outline-none text-sm font-medium"
              >
                <span>Ecosystem</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>

              {moreMenuOpen && (
                <div
                  className="absolute left-0 mt-2 w-48 bg-slate-900 border border-slate-800 rounded-lg shadow-xl py-1 z-50"
                  onMouseLeave={() => setMoreMenuOpen(false)}
                >
                  {secondaryNavItems.map((item) => (
                    <button
                      key={item.tab}
                      onClick={() => handleNavClick(item.tab)}
                      className="w-full text-left px-4 py-2 text-xs text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </nav>

          {/* Zone 3: Member Account / Profile Action (Neutral, Zero Admin Badges) */}
          <div className="hidden lg:flex items-center gap-2 shrink-0">
            {isAuthenticated ? (
              <>
                <button
                  onClick={() => handleNavClick('rewards')}
                  title="Open Edu Token Wallet & Rewards Store"
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors font-mono tabular-nums ${
                    currentTab === 'rewards'
                      ? 'bg-amber-600/20 border-amber-400 text-amber-300'
                      : 'bg-slate-800 border-slate-700 text-amber-300 hover:bg-slate-700'
                  }`}
                >
                  <Coins className="w-3.5 h-3.5 text-amber-400" />
                  <span>{eduWallet?.balance ?? 0} EDU</span>
                </button>
                <button
                  onClick={() => handleNavClick('dashboard')}
                  title="Open Student Dashboard"
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                    currentTab === 'dashboard'
                      ? 'bg-teal-700 border-teal-500 text-white'
                      : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  <span className="w-5 h-5 rounded-md bg-teal-600 text-white flex items-center justify-center text-[11px] font-bold">
                    {userInitial}
                  </span>
                  <span className="max-w-[120px] truncate">{currentUser.fullName.split(' ')[0] || 'Dashboard'}</span>
                </button>
              </>
            ) : (
              <button
                onClick={() => setIsAuthModalOpen(true)}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold transition-colors"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
            )}
          </div>

          {/* Mobile Menu Toggle */}
          <div className="flex items-center gap-2 shrink-0 lg:hidden">
            {isAuthenticated ? (
              <button
                onClick={() => handleNavClick('dashboard')}
                className="p-2 text-teal-400 hover:text-white"
                aria-label="Student Dashboard"
              >
                <LayoutDashboard className="w-5 h-5" />
              </button>
            ) : (
              <button
                onClick={() => setIsAuthModalOpen(true)}
                className="px-2.5 py-1 bg-teal-600 text-white rounded-md text-xs font-semibold"
              >
                Sign In
              </button>
            )}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 text-slate-400 hover:text-white focus:outline-none"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-slate-950 border-t border-slate-800 px-4 pt-3 pb-6 space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 px-2 py-1">
            Navigation
          </div>
          <button
            onClick={() => handleNavClick('home')}
            className={`w-full text-left px-3 py-2 text-sm rounded-md ${
              currentTab === 'home' ? 'bg-teal-950/60 text-teal-300 font-medium' : 'text-slate-300'
            }`}
          >
            Home
          </button>
          {navItems.map((item) => (
            <button
              key={item.tab}
              onClick={() => handleNavClick(item.tab)}
              className={`w-full text-left px-3 py-2 text-sm rounded-md ${
                currentTab === item.tab ? 'bg-teal-950/60 text-teal-300 font-medium' : 'text-slate-300'
              }`}
            >
              {item.label}
            </button>
          ))}
          <div className="pt-2 border-t border-slate-800 text-xs font-semibold uppercase tracking-wider text-slate-400 px-2">
            More Ecosystem Hubs
          </div>
          {secondaryNavItems.map((item) => (
            <button
              key={item.tab}
              onClick={() => handleNavClick(item.tab)}
              className={`w-full text-left px-3 py-2 text-sm rounded-md ${
                currentTab === item.tab ? 'bg-teal-950/60 text-teal-300 font-medium' : 'text-slate-300'
              }`}
            >
              {item.label}
            </button>
          ))}
          <div className="pt-2 border-t border-slate-800 space-y-1">
            {isAuthenticated ? (
              <>
                <button
                  onClick={() => handleNavClick('dashboard')}
                  className={`w-full text-left px-3 py-2 text-sm rounded-md font-medium flex items-center gap-2 ${
                    currentTab === 'dashboard' ? 'bg-teal-950/60 text-teal-300' : 'text-teal-300'
                  }`}
                >
                  <LayoutDashboard className="w-4 h-4" />
                  <span>Student Dashboard</span>
                </button>
                <button
                  onClick={() => handleNavClick('rewards')}
                  className="w-full text-left px-3 py-2 text-sm rounded-md text-amber-300 font-medium flex items-center justify-between"
                >
                  <span className="flex items-center gap-2">
                    <Coins className="w-4 h-4" />
                    <span>Edu Token Wallet</span>
                  </span>
                  <span className="font-mono text-xs">{eduWallet?.balance ?? 0} EDU</span>
                </button>
                <button
                  onClick={() => handleNavClick('profile')}
                  className="w-full text-left px-3 py-2 text-sm rounded-md text-slate-300 font-medium flex items-center gap-2"
                >
                  <User className="w-4 h-4" />
                  <span>My Profile &amp; Watchlist</span>
                </button>
              </>
            ) : (
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  setIsAuthModalOpen(true);
                }}
                className="w-full text-left px-3 py-2 text-sm rounded-md text-teal-300 font-medium flex items-center gap-2"
              >
                <LogIn className="w-4 h-4" />
                <span>Sign In with Google</span>
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
