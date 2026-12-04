import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { NIGERIAN_STATES } from '../data/nigerianStates';
import { UserProfile } from '../types';
import { MeIdentitySection } from './MeIdentitySection';
import {
  User,
  GraduationCap,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Bookmark,
  ArrowRight,
  LogIn,
  Search,
  Loader2,
  Award,
  Coins,
  ArrowLeft,
  LogOut,
} from 'lucide-react';

const ACADEMIC_STATUS_OPTIONS: NonNullable<UserProfile['academicStatus']>[] = [
  'Student',
  'Alumnus',
  'Prospective Applicant',
  'Lecturer',
  'Parent',
];

export const ProfileView: React.FC = () => {
  const {
    isAuthenticated,
    currentUser,
    setIsAuthModalOpen,
    publicInstitutions,
    saveUserProfile,
    watchlist,
    openInstitutionProfile,
    setCurrentTab,
    eduWallet,
    userCertificates,
    logoutUser,
  } = useApp();

  const [fullName, setFullName] = useState(currentUser.fullName || '');
  const [academicStatus, setAcademicStatus] = useState<NonNullable<UserProfile['academicStatus']>>(
    currentUser.academicStatus || 'Student'
  );
  const [schoolSearch, setSchoolSearch] = useState('');
  const [schoolName, setSchoolName] = useState(currentUser.schoolName || '');
  const [institutionId, setInstitutionId] = useState(currentUser.institutionId || '');
  const [courseOfStudy, setCourseOfStudy] = useState(currentUser.courseOfStudy || '');
  const [studyLevelOrGradYear, setStudyLevelOrGradYear] = useState(
    currentUser.studyLevelOrGradYear || ''
  );
  const [stateOfOrigin, setStateOfOrigin] = useState(currentUser.stateOfOrigin || 'FCT Abuja');
  const [phone, setPhone] = useState(currentUser.phone || '');
  const [bio, setBio] = useState(currentUser.bio || '');
  const [publicFields, setPublicFields] = useState({
    showCourse: currentUser.publicFields?.showCourse ?? true,
    showLevelOrYear: currentUser.publicFields?.showLevelOrYear ?? true,
    showStateOfOrigin: currentUser.publicFields?.showStateOfOrigin ?? false,
    showBio: currentUser.publicFields?.showBio ?? true,
    showEmail: currentUser.publicFields?.showEmail ?? false,
  });

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setFullName(currentUser.fullName || '');
    setAcademicStatus(currentUser.academicStatus || 'Student');
    setSchoolName(currentUser.schoolName || '');
    setInstitutionId(currentUser.institutionId || '');
    setCourseOfStudy(currentUser.courseOfStudy || '');
    setStudyLevelOrGradYear(currentUser.studyLevelOrGradYear || '');
    setStateOfOrigin(currentUser.stateOfOrigin || 'FCT Abuja');
    setPhone(currentUser.phone || '');
    setBio(currentUser.bio || '');
    setPublicFields({
      showCourse: currentUser.publicFields?.showCourse ?? true,
      showLevelOrYear: currentUser.publicFields?.showLevelOrYear ?? true,
      showStateOfOrigin: currentUser.publicFields?.showStateOfOrigin ?? false,
      showBio: currentUser.publicFields?.showBio ?? true,
      showEmail: currentUser.publicFields?.showEmail ?? false,
    });
  }, [currentUser]);

  const matchingSchools = useMemo(() => {
    const q = schoolSearch.trim().toLowerCase();
    if (!q) return publicInstitutions.slice(0, 100);
    return publicInstitutions
      .filter(
        (inst) =>
          inst.name.toLowerCase().includes(q) ||
          inst.acronym?.toLowerCase().includes(q) ||
          inst.state.toLowerCase().includes(q)
      )
      .slice(0, 100);
  }, [publicInstitutions, schoolSearch]);

  const matchedInstitution = useMemo(
    () =>
      publicInstitutions.find(
        (i) =>
          (institutionId && i.id === institutionId) ||
          i.name.toLowerCase() === schoolName.trim().toLowerCase()
      ) || null,
    [publicInstitutions, institutionId, schoolName]
  );

  const watchlistedInstitutions = useMemo(
    () => publicInstitutions.filter((inst) => watchlist.includes(inst.id)),
    [publicInstitutions, watchlist]
  );

  const handleSelectInstitution = (instId: string) => {
    const picked = publicInstitutions.find((i) => i.id === instId);
    if (picked) {
      setInstitutionId(picked.id);
      setSchoolName(picked.name);
      setSchoolSearch('');
    } else {
      setInstitutionId('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSavedNotice(false);

    if (!fullName.trim()) {
      setErrorMsg('Please enter your full name.');
      return;
    }
    if (schoolName.trim().length < 2) {
      setErrorMsg('Please select or enter the school you attend or have attended.');
      return;
    }

    setSaving(true);
    const res = await saveUserProfile({
      fullName: fullName.trim(),
      academicStatus,
      schoolName: schoolName.trim(),
      institutionId: matchedInstitution?.id || institutionId || undefined,
      courseOfStudy: courseOfStudy.trim(),
      studyLevelOrGradYear: studyLevelOrGradYear.trim(),
      stateOfOrigin,
      phone: phone.trim(),
      bio: bio.trim(),
      publicFields,
    });
    setSaving(false);

    if (!res.ok) {
      setErrorMsg(res.error || 'Could not save your profile right now.');
    } else {
      setSavedNotice(true);
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="view-shell">
        <div className="app-container max-w-2xl mx-auto">
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4 shadow-sm">
            <div className="w-12 h-12 rounded-xl bg-teal-50 text-teal-700 border border-teal-200 flex items-center justify-center mx-auto">
              <User className="w-6 h-6" />
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
              Create Your EduSphere Student & Alumni Profile
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-md mx-auto">
              Sign in with Google to verify your school affiliation, manage your personal school watchlist, and choose which profile details appear publicly.
            </p>
            <div className="pt-2 flex flex-wrap justify-center gap-3">
              <button
                onClick={() => setIsAuthModalOpen(true)}
                className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold rounded-lg inline-flex items-center gap-2 shadow-sm"
              >
                <LogIn className="w-4 h-4 text-teal-400" />
                <span>Sign In with Google</span>
              </button>
              <button
                onClick={() => setCurrentTab('home')}
                className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs sm:text-sm font-semibold rounded-lg"
              >
                Return Home
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="view-shell">
      <div className="app-container view-stack">
        {/* Hero Banner */}
        <section className="hero-card-centered">
          <div className="flex items-center justify-center flex-wrap gap-2 text-xs font-semibold uppercase tracking-wider text-teal-400">
            <GraduationCap className="w-4 h-4" />
            <span>Academic Identity & Privacy Controls</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-white">
            Your Academic Profile & Public Visibility
          </h1>
          <p className="text-sm text-slate-300 max-w-2xl mx-auto leading-relaxed">
            Specify the Nigerian school you currently attend or have attended. Your school affiliation is automatically visible publicly on that institution&apos;s community directory, while all other details respect your privacy toggles below.
          </p>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* Left 2 Cols: Profile Form */}
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-6 text-xs"
          >
            <div className="border-b border-slate-100 pb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">Academic &amp; Personal Details</h2>
                <p className="text-slate-500">Signed in as {currentUser.email}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {savedNotice && (
                  <span className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-md">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Saved</span>
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setCurrentTab('dashboard')}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg font-semibold inline-flex items-center gap-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Dashboard</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await logoutUser();
                    setCurrentTab('home');
                  }}
                  className="px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-lg font-semibold inline-flex items-center gap-1"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>

            {errorMsg && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-800 rounded-lg">
                {errorMsg}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Academic Role *</label>
                <select
                  value={academicStatus}
                  onChange={(e) =>
                    setAcademicStatus(e.target.value as NonNullable<UserProfile['academicStatus']>)
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                >
                  {ACADEMIC_STATUS_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Mandatory Public School Attended / Attending */}
            <div className="bg-teal-50/70 border border-teal-200 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="font-bold text-slate-900 text-xs">
                  School Attended or Currently Attending *
                </label>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-800 bg-white border border-teal-300 px-2 py-0.5 rounded">
                  <Eye className="w-3 h-3" />
                  <span>Always Public</span>
                </span>
              </div>
              <p className="text-[11px] text-slate-600">
                To maintain authentic institutional communities, the school you attend or graduated from is always publicly associated with your profile.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={schoolSearch}
                    onChange={(e) => setSchoolSearch(e.target.value)}
                    placeholder="Filter 700+ Nigerian schools..."
                    className="w-full pl-8 pr-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-1 focus:ring-teal-600"
                  />
                </div>
                <select
                  value={matchedInstitution?.id || ''}
                  onChange={(e) => handleSelectInstitution(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-1 focus:ring-teal-600"
                >
                  <option value="">Select from Nigerian registry...</option>
                  {matchingSchools.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.name} {inst.acronym ? `(${inst.acronym})` : ''} — {inst.state}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Confirmed School Name (or type custom secondary/primary school name if unlisted) *
                </label>
                <input
                  type="text"
                  required
                  value={schoolName}
                  onChange={(e) => {
                    setSchoolName(e.target.value);
                    const exact = publicInstitutions.find(
                      (i) => i.name.toLowerCase() === e.target.value.trim().toLowerCase()
                    );
                    setInstitutionId(exact ? exact.id : '');
                  }}
                  placeholder="e.g. University of Lagos or King's College Lagos"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
            </div>

            {/* Optional Details with Individual Public Visibility Checkboxes */}
            <div className="space-y-4">
              <h3 className="text-sm font-bold text-slate-900">
                Additional Details & Public Privacy Controls
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="font-semibold text-slate-800">Course / Department / Track</label>
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={publicFields.showCourse}
                        onChange={(e) =>
                          setPublicFields((p) => ({ ...p, showCourse: e.target.checked }))
                        }
                        className="rounded border-slate-300 text-teal-700"
                      />
                      <span>Public</span>
                    </label>
                  </div>
                  <input
                    type="text"
                    value={courseOfStudy}
                    onChange={(e) => setCourseOfStudy(e.target.value)}
                    placeholder="e.g. B.Sc. Computer Science or Science Class"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="font-semibold text-slate-800">Level or Graduation Year</label>
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={publicFields.showLevelOrYear}
                        onChange={(e) =>
                          setPublicFields((p) => ({ ...p, showLevelOrYear: e.target.checked }))
                        }
                        className="rounded border-slate-300 text-teal-700"
                      />
                      <span>Public</span>
                    </label>
                  </div>
                  <input
                    type="text"
                    value={studyLevelOrGradYear}
                    onChange={(e) => setStudyLevelOrGradYear(e.target.value)}
                    placeholder="e.g. 300 Level or Class of 2022"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="font-semibold text-slate-800">State / FCT of Origin</label>
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={publicFields.showStateOfOrigin}
                        onChange={(e) =>
                          setPublicFields((p) => ({ ...p, showStateOfOrigin: e.target.checked }))
                        }
                        className="rounded border-slate-300 text-teal-700"
                      />
                      <span>Public</span>
                    </label>
                  </div>
                  <select
                    value={stateOfOrigin}
                    onChange={(e) => setStateOfOrigin(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  >
                    {NIGERIAN_STATES.map((s) => (
                      <option key={s.code} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="font-semibold text-slate-800">Phone Number</label>
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                      <Lock className="w-3 h-3" />
                      <span>Private Only</span>
                    </span>
                  </div>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+234 800 000 0000"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-slate-800">Academic Bio & Interests</label>
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={publicFields.showBio}
                      onChange={(e) =>
                        setPublicFields((p) => ({ ...p, showBio: e.target.checked }))
                      }
                      className="rounded border-slate-300 text-teal-700"
                    />
                    <span>Public</span>
                  </label>
                </div>
                <textarea
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Share your research interests, study clubs, or academic goals..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                />
              </div>

              <label className="flex items-center gap-2 p-3 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer">
                <input
                  type="checkbox"
                  checked={publicFields.showEmail}
                  onChange={(e) =>
                    setPublicFields((p) => ({ ...p, showEmail: e.target.checked }))
                  }
                  className="rounded border-slate-300 text-teal-700"
                />
                <span className="text-slate-700">
                  Allow fellow students to see my email address (<span className="font-mono">{currentUser.email}</span>) publicly
                </span>
              </label>
            </div>

            <div className="pt-3 border-t border-slate-200 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-2.5 bg-teal-700 hover:bg-teal-800 text-white font-semibold rounded-lg inline-flex items-center gap-2 disabled:opacity-60 shadow-sm"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{saving ? 'Saving Profile...' : 'Save My Profile'}</span>
              </button>
            </div>
          </form>

          {/* Right Col: Public Preview + Personal Watchlist */}
          <div className="space-y-6">
            <div className="bg-slate-900 text-white rounded-2xl p-5 border border-slate-800 space-y-4">
              <div className="flex items-center justify-between text-xs text-teal-400 font-semibold uppercase tracking-wider">
                <span>Public Profile Preview</span>
                <Eye className="w-4 h-4" />
              </div>

              <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-sm text-white">{fullName || 'Your Name'}</strong>
                  <span className="text-teal-300 font-medium">{academicStatus}</span>
                </div>

                <div className="text-slate-200 font-medium flex items-center gap-1.5">
                  <GraduationCap className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                  <span>{schoolName.trim() || 'Select your school'}</span>
                </div>

                <div className="space-y-1 pt-1 text-slate-300">
                  {publicFields.showCourse && courseOfStudy.trim() && (
                    <div>Course: {courseOfStudy}</div>
                  )}
                  {publicFields.showLevelOrYear && studyLevelOrGradYear.trim() && (
                    <div>Level / Class: {studyLevelOrGradYear}</div>
                  )}
                  {publicFields.showStateOfOrigin && stateOfOrigin && (
                    <div>State of Origin: {stateOfOrigin}</div>
                  )}
                  {publicFields.showEmail && (
                    <div className="font-mono text-teal-300">{currentUser.email}</div>
                  )}
                  {publicFields.showBio && bio.trim() && (
                    <p className="text-slate-400 italic pt-1 leading-relaxed">&ldquo;{bio}&rdquo;</p>
                  )}
                </div>

                {(!publicFields.showCourse || !publicFields.showBio || !publicFields.showStateOfOrigin) && (
                  <div className="pt-2 border-t border-slate-700/70 text-[11px] text-slate-400 flex items-center gap-1">
                    <EyeOff className="w-3 h-3 shrink-0" />
                    <span>Hidden fields stay private to you only.</span>
                  </div>
                )}
              </div>

              {matchedInstitution && (
                <button
                  type="button"
                  onClick={() => openInstitutionProfile(matchedInstitution.id)}
                  className="w-full py-2 bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5"
                >
                  <span>Visit {matchedInstitution.acronym || matchedInstitution.name} Page</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Coins className="w-4 h-4 text-amber-600" />
                  <span>EDU Wallet &amp; Certificates</span>
                </h3>
                <span className="font-mono font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                  {eduWallet?.balance ?? 0} EDU
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-center bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                <div>
                  <span className="block text-[11px] text-slate-500">Lifetime Earned</span>
                  <strong className="font-mono text-slate-900">{eduWallet?.totalEarned ?? 0} EDU</strong>
                </div>
                <div>
                  <span className="block text-[11px] text-slate-500">Certificates</span>
                  <strong className="font-mono text-slate-900">{userCertificates.length}</strong>
                </div>
              </div>

              {userCertificates.length > 0 ? (
                <div className="divide-y divide-slate-100">
                  {userCertificates.slice(0, 3).map((cert) => (
                    <div key={cert.id} className="py-2 flex items-start gap-2">
                      <Award className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <strong className="text-slate-900 block truncate">{cert.courseTitle}</strong>
                        <span className="text-[11px] text-slate-500 font-mono">
                          {cert.verificationCode} · {cert.scorePercent}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-slate-500 leading-relaxed">
                  Complete courses or graded drills in the Learning Academy to earn verified certificates and EDU tokens.
                </p>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCurrentTab('academy')}
                  className="py-2 px-2.5 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 rounded-lg font-semibold"
                >
                  Learning Academy
                </button>
                <button
                  type="button"
                  onClick={() => setCurrentTab('rewards')}
                  className="py-2 px-2.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg font-semibold"
                >
                  Rewards Store
                </button>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Bookmark className="w-4 h-4 text-teal-700" />
                  <span>My Watchlist ({watchlistedInstitutions.length})</span>
                </h3>
              </div>

              {watchlistedInstitutions.length === 0 ? (
                <p className="text-slate-500 leading-relaxed">
                  You have no institutions saved yet. Explore schools in the directory and bookmark your top choices to customize your homepage spotlight.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {watchlistedInstitutions.map((inst) => (
                    <div key={inst.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <strong className="text-slate-900 block truncate">{inst.name}</strong>
                        <span className="text-[11px] text-slate-500">
                          {inst.state} · Cut-Off: {inst.admissionInfo?.generalCutOffMark || 'N/A'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => openInstitutionProfile(inst.id)}
                        className="px-2.5 py-1 bg-teal-50 text-teal-800 hover:bg-teal-700 hover:text-white rounded font-semibold shrink-0"
                      >
                        Open
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <MeIdentitySection />
      </div>
    </div>
  );
};
