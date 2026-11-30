import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { User, X, LogOut, AlertCircle, Chrome, GraduationCap, ArrowRight } from 'lucide-react';

export const AuthModal: React.FC = () => {
  const {
    isAuthModalOpen,
    setIsAuthModalOpen,
    isAuthenticated,
    currentUser,
    currentTab,
    signInWithGoogle,
    logoutUser,
    setCurrentTab,
  } = useApp();

  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!isAuthModalOpen) return null;

  const handleGoogleLogin = async () => {
    setErrorMsg('');
    setSubmitting(true);
    const ok = await signInWithGoogle();
    setSubmitting(false);
    if (ok) {
      setIsAuthModalOpen(false);
      if (currentTab !== 'admin') {
        setCurrentTab('dashboard');
      }
    } else {
      setErrorMsg('Google sign-in could not be completed. Please allow popups for this site and select a valid Google account.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-5 my-8 border border-slate-200">
        <div className="flex items-start justify-between border-b border-slate-200 pb-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-teal-700">
              <GraduationCap className="w-3.5 h-3.5" />
              <span>EduSphere Nigeria Account</span>
            </div>
            <h3 className="text-lg font-bold text-slate-900">
              {isAuthenticated ? 'Your Member Account' : 'Sign In to EduSphere Nigeria'}
            </h3>
          </div>
          <button
            onClick={() => setIsAuthModalOpen(false)}
            className="p-1 text-slate-400 hover:text-slate-700 rounded-md"
            aria-label="Close authentication modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {isAuthenticated && (
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Signed in as:</span>
              <strong className="text-slate-900 text-right">{currentUser.fullName}</strong>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Email:</span>
              <span className="font-mono text-slate-700 text-right break-all">{currentUser.email}</span>
            </div>
            {currentUser.schoolName && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">School:</span>
                <span className="font-medium text-teal-800 text-right">{currentUser.schoolName}</span>
              </div>
            )}

            <div className="pt-2 flex items-center gap-2">
              <button
                onClick={() => {
                  setIsAuthModalOpen(false);
                  setCurrentTab('dashboard');
                }}
                className="flex-1 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold flex items-center justify-center gap-1.5 transition-colors"
              >
                <User className="w-3.5 h-3.5 text-teal-400" />
                <span>Student Dashboard</span>
                <ArrowRight className="w-3 h-3" />
              </button>
              <button
                onClick={async () => {
                  await logoutUser();
                  setIsAuthModalOpen(false);
                }}
                className="flex-1 py-2 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-lg font-semibold flex items-center justify-center gap-1.5 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        )}

        <div className="space-y-3.5 text-xs">
          {errorMsg && (
            <div className="p-2.5 bg-red-50 border border-red-200 text-red-700 rounded-lg flex items-start gap-2 text-[11px]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <p className="text-slate-600 leading-relaxed">
            {isAuthenticated
              ? 'Switch Google accounts or update your school profile, privacy settings, and saved watchlist.'
              : 'Sign in with Google to save schools to your Watchlist, set up your student or alumni profile, join study communities, and share academic materials.'}
          </p>

          <button
            type="button"
            disabled={submitting}
            onClick={handleGoogleLogin}
            className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold flex items-center justify-center gap-2 transition-colors shadow-sm disabled:opacity-50"
          >
            <Chrome className="w-4 h-4 text-teal-400" />
            <span>
              {submitting
                ? 'Connecting Google Sign-In...'
                : isAuthenticated
                  ? 'Switch Google Account'
                  : 'Continue with Google'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
