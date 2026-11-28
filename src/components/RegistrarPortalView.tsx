import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { Institution, InstitutionChangeProposal, RegistrarAccessRequest } from '../types';
import {
  submitRegistrarAccessRequest,
  fetchMyRegistrarAccessRequests,
  submitInstitutionChangeProposal,
  fetchMyChangeProposals,
} from '../services/firestoreInstitutionService';
import {
  ShieldCheck,
  Building2,
  PhoneCall,
  Calendar,
  Clock,
  Upload,
  CheckCircle2,
  AlertCircle,
  LogIn,
  Lock,
  Send,
  Search,
  Loader2,
  ArrowRight,
  FileCheck2,
} from 'lucide-react';

const CALL_SLOTS_WAT = [
  '09:00 AM - 10:00 AM WAT',
  '11:00 AM - 12:00 PM WAT',
  '02:00 PM - 03:00 PM WAT',
  '04:00 PM - 05:00 PM WAT',
];

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read uploaded file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Uploaded file is not a valid image.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxDim = 680;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas compression unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        if (dataUrl.length > 145000) {
          resolve(canvas.toDataURL('image/jpeg', 0.52));
        } else {
          resolve(dataUrl);
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function getDomainMatchStatus(officialEmail: string, websiteUrl?: string): {
  matched: boolean;
  emailDomain: string;
  websiteHost: string;
} {
  const emailDomain = (officialEmail.split('@')[1] || '').trim().toLowerCase();
  if (!websiteUrl || !emailDomain) {
    return { matched: false, emailDomain, websiteHost: '' };
  }
  try {
    const host = new URL(websiteUrl.startsWith('http') ? websiteUrl : `https://${websiteUrl}`).hostname
      .replace(/^www\./, '')
      .toLowerCase();
    const matched = Boolean(
      host && (emailDomain === host || emailDomain.endsWith(`.${host}`))
    );
    return { matched, emailDomain, websiteHost: host };
  } catch {
    return { matched: false, emailDomain, websiteHost: '' };
  }
}

export const RegistrarPortalView: React.FC = () => {
  const {
    isAuthenticated,
    currentUser,
    setIsAuthModalOpen,
    institutions,
    openInstitutionProfile,
    showToast,
  } = useApp();

  const isScopedInstitutionAdmin =
    isAuthenticated &&
    currentUser.role === 'institution_admin' &&
    Boolean(currentUser.institutionId);

  const assignedInstitution: Institution | null = useMemo(() => {
    if (!isScopedInstitutionAdmin || !currentUser.institutionId) return null;
    return institutions.find((i) => i.id === currentUser.institutionId) || null;
  }, [isScopedInstitutionAdmin, currentUser.institutionId, institutions]);

  // --- Access Request Form State (Unapproved / Requesting Officials) ---
  const [instFilter, setInstFilter] = useState('');
  const [selectedInstId, setSelectedInstId] = useState(institutions[0]?.id || '');
  const [applicantName, setApplicantName] = useState(currentUser.fullName || '');
  const [officialTitle, setOfficialTitle] = useState('Registrar');
  const [officialEmail, setOfficialEmail] = useState('');
  const [officialPhone, setOfficialPhone] = useState('');
  const [verificationImageData, setVerificationImageData] = useState('');
  const [preferredCallDate, setPreferredCallDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    return d.toISOString().split('T')[0];
  });
  const [preferredCallTimeWat, setPreferredCallTimeWat] = useState(CALL_SLOTS_WAT[0]);
  const [callChannel, setCallChannel] = useState<'Phone Call' | 'WhatsApp Call' | 'Zoom / Google Meet'>('Phone Call');
  const [authorizationNotes, setAuthorizationNotes] = useState('');
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [myRequests, setMyRequests] = useState<RegistrarAccessRequest[]>([]);
  const [loadingRequests, setLoadingRequests] = useState(false);

  // --- Scoped Editor State (Approved institution_admin for ONLY their school) ---
  const [motto, setMotto] = useState('');
  const [chancellorOrPrincipal, setChancellorOrPrincipal] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [studentPopulationRange, setStudentPopulationRange] = useState('');
  const [schoolFeesRange, setSchoolFeesRange] = useState('');
  const [description, setDescription] = useState('');
  const [academicSession, setAcademicSession] = useState('2025/2026');
  const [generalCutOffMark, setGeneralCutOffMark] = useState<number>(180);
  const [postUtmeFeeNaira, setPostUtmeFeeNaira] = useState<number>(2000);
  const [applicationDeadline, setApplicationDeadline] = useState('');
  const [admissionPortalUrl, setAdmissionPortalUrl] = useState('');
  const [directEntryInfo, setDirectEntryInfo] = useState('');
  const [guidelines, setGuidelines] = useState('');
  const [changeSummary, setChangeSummary] = useState('');
  const [submittingProposal, setSubmittingProposal] = useState(false);
  const [proposalError, setProposalError] = useState<string | null>(null);
  const [myProposals, setMyProposals] = useState<InstitutionChangeProposal[]>([]);

  useEffect(() => {
    if (currentUser.fullName) setApplicantName(currentUser.fullName);
  }, [currentUser.fullName]);

  useEffect(() => {
    if (!assignedInstitution) return;
    setMotto(assignedInstitution.motto || '');
    setChancellorOrPrincipal(assignedInstitution.chancellorOrPrincipal || '');
    setWebsiteUrl(assignedInstitution.websiteUrl || '');
    setEmail(assignedInstitution.email || '');
    setPhone(assignedInstitution.phone || '');
    setAddress(assignedInstitution.address || '');
    setStudentPopulationRange(assignedInstitution.studentPopulationRange || '');
    setSchoolFeesRange(assignedInstitution.schoolFeesRange || '');
    setDescription(assignedInstitution.description || '');
    setAcademicSession(assignedInstitution.admissionInfo?.academicSession || '2025/2026');
    setGeneralCutOffMark(assignedInstitution.admissionInfo?.generalCutOffMark ?? 180);
    setPostUtmeFeeNaira(assignedInstitution.admissionInfo?.postUtmeFeeNaira ?? 2000);
    setApplicationDeadline(assignedInstitution.admissionInfo?.applicationDeadline || '');
    setAdmissionPortalUrl(assignedInstitution.admissionInfo?.admissionPortalUrl || '');
    setDirectEntryInfo(assignedInstitution.admissionInfo?.directEntryInfo || '');
    setGuidelines(assignedInstitution.admissionInfo?.guidelines || '');
  }, [assignedInstitution]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;
    setLoadingRequests(true);
    Promise.all([
      fetchMyRegistrarAccessRequests(currentUser.id).catch(() => []),
      isScopedInstitutionAdmin ? fetchMyChangeProposals(currentUser.id).catch(() => []) : Promise.resolve([]),
    ])
      .then(([reqs, props]) => {
        if (!active) return;
        setMyRequests(reqs);
        setMyProposals(props);
      })
      .finally(() => {
        if (active) setLoadingRequests(false);
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated, currentUser.id, isScopedInstitutionAdmin]);

  const filteredInstitutions = useMemo(() => {
    const q = instFilter.trim().toLowerCase();
    if (!q) return institutions.slice(0, 120);
    return institutions
      .filter(
        (i) =>
          i.name.toLowerCase().includes(q) ||
          i.acronym?.toLowerCase().includes(q) ||
          i.state.toLowerCase().includes(q)
      )
      .slice(0, 120);
  }, [institutions, instFilter]);

  const selectedInstitution = useMemo(
    () => institutions.find((i) => i.id === selectedInstId) || filteredInstitutions[0] || null,
    [institutions, selectedInstId, filteredInstitutions]
  );

  const domainStatus = useMemo(
    () => getDomainMatchStatus(officialEmail, selectedInstitution?.websiteUrl),
    [officialEmail, selectedInstitution?.websiteUrl]
  );

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRequestError(null);
    try {
      const compressed = await compressImageToDataUrl(file);
      setVerificationImageData(compressed);
    } catch (err: unknown) {
      setRequestError(err instanceof Error ? err.message : 'Unable to process image upload.');
    }
  };

  const handleSubmitAccessRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setRequestError(null);
    if (!selectedInstitution) {
      setRequestError('Please select the institution you represent.');
      return;
    }
    if (!applicantName.trim() || !officialTitle.trim() || !officialEmail.trim() || !officialPhone.trim()) {
      setRequestError('Full name, official title, official email, and telephone number are required.');
      return;
    }
    if (!verificationImageData) {
      setRequestError('Please upload a clear photo of your institutional ID card or official appointment letter for verification.');
      return;
    }
    if (!preferredCallDate || !preferredCallTimeWat) {
      setRequestError('Please select a preferred date and WAT time window for verification call confirmation.');
      return;
    }

    setSubmittingRequest(true);
    try {
      const created = await submitRegistrarAccessRequest(
        {
          applicantName,
          officialTitle,
          institution: selectedInstitution,
          officialEmail,
          officialPhone,
          verificationImageData,
          preferredCallDate,
          preferredCallTimeWat,
          callChannel,
          authorizationNotes,
        },
        currentUser
      );
      setMyRequests((prev) => [created, ...prev]);
      setAuthorizationNotes('');
      setVerificationImageData('');
      showToast('Verified institutional access application submitted for review.', 'success');
    } catch (err: unknown) {
      setRequestError(err instanceof Error ? err.message : 'Could not submit access application.');
    } finally {
      setSubmittingRequest(false);
    }
  };

  const handleSubmitScopedProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    setProposalError(null);
    if (!assignedInstitution) return;
    if (changeSummary.trim().length < 5) {
      setProposalError('Please provide a clear summary of the official changes you are submitting.');
      return;
    }

    setSubmittingProposal(true);
    try {
      const created = await submitInstitutionChangeProposal(
        assignedInstitution,
        changeSummary.trim(),
        {
          motto,
          chancellorOrPrincipal,
          websiteUrl,
          email,
          phone,
          address,
          studentPopulationRange,
          schoolFeesRange,
          description,
          admissionInfo: {
            academicSession,
            generalCutOffMark: Number(generalCutOffMark) || 150,
            postUtmeFeeNaira: Number(postUtmeFeeNaira) || 2000,
            applicationDeadline,
            admissionPortalUrl,
            directEntryInfo,
            guidelines,
          },
        },
        currentUser
      );
      setMyProposals((prev) => [created, ...prev]);
      setChangeSummary('');
      showToast('Update submitted! Changes are queued for final approval before going live publicly.', 'success');
    } catch (err: unknown) {
      setProposalError(err instanceof Error ? err.message : 'Could not submit update proposal.');
    } finally {
      setSubmittingProposal(false);
    }
  };

  return (
    <div className="view-shell">
      <div className="app-container view-stack">
        {/* Hero */}
        <section className="hero-card-centered">
          <div className="flex items-center justify-center flex-wrap gap-2 text-xs font-semibold uppercase tracking-wider text-teal-400">
            <ShieldCheck className="w-4 h-4" />
            <span>Institutional Registrar & Vice-Chancellor Verification Portal</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-white">
            Scoped Institution Update & Verification Desk
          </h1>
          <p className="text-sm text-slate-300 max-w-2xl mx-auto leading-relaxed">
            Accredited Vice-Chancellors, Chancellors, Registrars, and Admissions Officers can verify their official credentials to manage only their own school&apos;s academic calendar, post-UTME screening dates, and quotas. Every submitted update requires final platform verification before going live publicly.
          </p>
        </section>

        {!isAuthenticated ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 max-w-2xl mx-auto text-center space-y-4 shadow-sm">
            <div className="w-12 h-12 rounded-xl bg-teal-50 text-teal-700 border border-teal-200 flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              Sign In to Verify Institutional Authority
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-lg mx-auto">
              To safeguard national educational records against unauthorized edits, institutional officials must first authenticate via Google and complete email domain, official ID photo, telephone, and call-schedule verification.
            </p>
            <button
              onClick={() => setIsAuthModalOpen(true)}
              className="px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold rounded-lg inline-flex items-center gap-2 shadow-sm"
            >
              <LogIn className="w-4 h-4 text-teal-400" />
              <span>Sign In with Google to Continue</span>
            </button>
          </div>
        ) : isScopedInstitutionAdmin && assignedInstitution ? (
          /* APPROVED SCOPED EDITOR: STRICTLY LOCKED TO assignedInstitution ONLY */
          <div className="space-y-6">
            <div className="bg-emerald-950 text-white rounded-2xl p-5 sm:p-6 border border-emerald-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Verified Institutional Access · Single-School Scope Only</span>
                </div>
                <h2 className="text-xl font-bold text-white">{assignedInstitution.name}</h2>
                <p className="text-xs text-emerald-200">
                  Signed in as {currentUser.fullName} ({currentUser.email}). All edits submitted here apply strictly to{' '}
                  <strong>{assignedInstitution.acronym || assignedInstitution.name}</strong> and stay staged until approved for public release.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openInstitutionProfile(assignedInstitution.id)}
                className="px-4 py-2 bg-white text-emerald-950 hover:bg-emerald-50 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
              >
                <span>View Public School Page</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <form
              onSubmit={handleSubmitScopedProposal}
              className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-6 text-xs"
            >
              <div className="border-b border-slate-100 pb-3">
                <h3 className="text-base font-bold text-slate-900">
                  Propose Official Updates for {assignedInstitution.acronym || assignedInstitution.name}
                </h3>
                <p className="text-slate-500">
                  Submit updated official cut-offs, screening dates, fees, contact channels, and Senate circulars. Public pages update only after final verification acceptance.
                </p>
              </div>

              {proposalError && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-800 rounded-lg flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{proposalError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Principal Officer / VC / Provost</label>
                  <input
                    type="text"
                    value={chancellorOrPrincipal}
                    onChange={(e) => setChancellorOrPrincipal(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Institutional Motto</label>
                  <input
                    type="text"
                    value={motto}
                    onChange={(e) => setMotto(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Official Website</label>
                  <input
                    type="url"
                    value={websiteUrl}
                    onChange={(e) => setWebsiteUrl(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Official Registry Email</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Official Telephone</label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Campus Physical Address</label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Estimated Fee Range</label>
                  <input
                    type="text"
                    value={schoolFeesRange}
                    onChange={(e) => setSchoolFeesRange(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Student Population Range</label>
                  <input
                    type="text"
                    value={studentPopulationRange}
                    onChange={(e) => setStudentPopulationRange(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-800 mb-1">Institutional Overview & Profile</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                />
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-4">
                <h4 className="font-bold text-slate-900 text-sm">Admissions, Cut-Offs & Post-UTME Calendar</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Academic Session</label>
                    <input
                      type="text"
                      value={academicSession}
                      onChange={(e) => setAcademicSession(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">General UTME Cut-Off</label>
                    <input
                      type="number"
                      min={100}
                      max={400}
                      value={generalCutOffMark}
                      onChange={(e) => setGeneralCutOffMark(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Post-UTME Screening Fee (₦)</label>
                    <input
                      type="number"
                      min={0}
                      max={20000}
                      value={postUtmeFeeNaira}
                      onChange={(e) => setPostUtmeFeeNaira(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Application Deadline</label>
                    <input
                      type="text"
                      value={applicationDeadline}
                      onChange={(e) => setApplicationDeadline(e.target.value)}
                      placeholder="e.g. October 15, 2026"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">Official Admission Portal URL</label>
                    <input
                      type="url"
                      value={admissionPortalUrl}
                      onChange={(e) => setAdmissionPortalUrl(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Post-UTME Screening & Direct Entry Guidelines</label>
                  <textarea
                    rows={2}
                    value={guidelines}
                    onChange={(e) => setGuidelines(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
              </div>

              <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-2">
                <label className="block font-bold text-amber-950">
                  Summary of Official Changes for Verification Review *
                </label>
                <input
                  type="text"
                  required
                  value={changeSummary}
                  onChange={(e) => setChangeSummary(e.target.value)}
                  placeholder="e.g. Updated 2026/2027 Post-UTME screening date and Senate-approved departmental cut-offs."
                  className="w-full px-3 py-2 bg-white border border-amber-300 rounded-lg text-slate-900"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submittingProposal}
                  className="px-6 py-2.5 bg-teal-700 hover:bg-teal-800 text-white font-semibold rounded-lg inline-flex items-center gap-2 disabled:opacity-60 shadow-sm"
                >
                  {submittingProposal ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  <span>Submit Update for Final Review</span>
                </button>
              </div>
            </form>

            {/* Staged Proposals Status Tracker */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-3 text-xs">
              <h3 className="text-base font-bold text-slate-900">Your Staged Update Submissions</h3>
              {myProposals.length === 0 ? (
                <p className="text-slate-500">No update proposals submitted yet.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {myProposals.map((p) => (
                    <div key={p.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <strong className="text-slate-900 block">{p.summary}</strong>
                        <span className="text-slate-500">Submitted {p.createdAt.split('T')[0]}</span>
                        {p.reviewedNotes && (
                          <div className="text-slate-700 mt-1">Reviewer Note: {p.reviewedNotes}</div>
                        )}
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded font-semibold uppercase text-[11px] self-start ${
                          p.status === 'approved'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : p.status === 'rejected'
                              ? 'bg-red-50 text-red-800 border border-red-200'
                              : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {p.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* VERIFICATION APPLICATION FORM FOR UNAPPROVED REGISTRARS / VCs */
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
            <form
              onSubmit={handleSubmitAccessRequest}
              className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5 text-xs"
            >
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-base font-bold text-slate-900">
                  Apply for Verified Institution-Scoped Access
                </h2>
                <p className="text-slate-500 mt-0.5">
                  Strict verification protocol: upload official identification, verify your institutional email domain, and schedule a confirmation call with our verification desk. Approved officials receive access strictly for their selected school only.
                </p>
              </div>

              {requestError && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-800 rounded-lg flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{requestError}</span>
                </div>
              )}

              {/* Select Institution */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <label className="block font-bold text-slate-900">
                  1. Select Your Institution (Single-School Access Scope) *
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={instFilter}
                      onChange={(e) => setInstFilter(e.target.value)}
                      placeholder="Filter institutions by name, acronym, state..."
                      className="w-full pl-8 pr-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>
                  <select
                    value={selectedInstitution?.id || ''}
                    onChange={(e) => setSelectedInstId(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                  >
                    {filteredInstitutions.map((inst) => (
                      <option key={inst.id} value={inst.id}>
                        {inst.name} ({inst.state})
                      </option>
                    ))}
                  </select>
                </div>
                {selectedInstitution?.websiteUrl && (
                  <div className="text-[11px] text-slate-600 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-teal-700" />
                    <span>Official Institutional Domain on Record: </span>
                    <strong className="font-mono text-slate-900">{domainStatus.websiteHost || selectedInstitution.websiteUrl}</strong>
                  </div>
                )}
              </div>

              {/* Official Identity & Domain Email */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Full Name (VC / Registrar) *</label>
                  <input
                    type="text"
                    required
                    value={applicantName}
                    onChange={(e) => setApplicantName(e.target.value)}
                    placeholder="Prof. / Dr. / Mr. / Mrs. Full Name"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Official Institutional Title *</label>
                  <select
                    value={officialTitle}
                    onChange={(e) => setOfficialTitle(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  >
                    <option value="Vice-Chancellor">Vice-Chancellor (VC)</option>
                    <option value="Chancellor / Proprietor">Chancellor / Proprietor</option>
                    <option value="Registrar">Registrar</option>
                    <option value="Rector / Provost">Rector / Provost</option>
                    <option value="Director of Admissions">Director of Admissions</option>
                    <option value="Principal / Head of School">Principal / Head of School</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Official Institutional Email *</label>
                  <input
                    type="email"
                    required
                    value={officialEmail}
                    onChange={(e) => setOfficialEmail(e.target.value)}
                    placeholder="registrar@unilag.edu.ng"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  />
                  {officialEmail.includes('@') && (
                    <p className={`text-[11px] mt-1 font-medium ${domainStatus.matched ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {domainStatus.matched
                        ? `Domain verified against ${domainStatus.websiteHost}`
                        : `Non-matching domain — secondary phone & ID verification required`}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Official Direct Telephone *</label>
                  <input
                    type="tel"
                    required
                    value={officialPhone}
                    onChange={(e) => setOfficialPhone(e.target.value)}
                    placeholder="+234 800 000 0000"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
              </div>

              {/* Photo ID / Appointment Letter Upload */}
              <div className="border border-dashed border-slate-300 rounded-xl p-4 bg-slate-50 space-y-2.5">
                <label className="block font-bold text-slate-900">
                  2. Upload Official Staff ID Card, Senate Appointment Letter, or Portrait Verification *
                </label>
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <label className="px-4 py-2 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg font-semibold text-slate-800 cursor-pointer inline-flex items-center gap-2 w-fit">
                    <Upload className="w-4 h-4 text-teal-700" />
                    <span>{verificationImageData ? 'Replace Verification Photo' : 'Upload Verification Image'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                  </label>
                  <span className="text-[11px] text-slate-500">
                    Automatically compressed securely before upload. Visible only to verification reviewers.
                  </span>
                </div>
                {verificationImageData && (
                  <div className="pt-2 flex items-center gap-3">
                    <img
                      src={verificationImageData}
                      alt="Verification preview"
                      className="w-24 h-16 object-cover rounded-lg border border-slate-300 bg-white"
                    />
                    <span className="text-emerald-700 font-semibold flex items-center gap-1">
                      <FileCheck2 className="w-4 h-4" />
                      <span>Verification document attached</span>
                    </span>
                  </div>
                )}
              </div>

              {/* Call Verification Scheduling */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                  <PhoneCall className="w-4 h-4 text-teal-700" />
                  <span>3. Schedule Mandatory Identity Verification Call</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-slate-500" />
                      <span>Preferred Date *</span>
                    </label>
                    <input
                      type="date"
                      required
                      value={preferredCallDate}
                      onChange={(e) => setPreferredCallDate(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-slate-500" />
                      <span>Call Window (WAT) *</span>
                    </label>
                    <select
                      value={preferredCallTimeWat}
                      onChange={(e) => setPreferredCallTimeWat(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                    >
                      {CALL_SLOTS_WAT.map((slot) => (
                        <option key={slot} value={slot}>
                          {slot}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Preferred Call Channel *</label>
                    <select
                      value={callChannel}
                      onChange={(e) => setCallChannel(e.target.value as any)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                    >
                      <option value="Phone Call">Direct Phone Call</option>
                      <option value="WhatsApp Call">WhatsApp Video / Voice Call</option>
                      <option value="Zoom / Google Meet">Zoom / Google Meet Video</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Registry Authorization Notes (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={authorizationNotes}
                    onChange={(e) => setAuthorizationNotes(e.target.value)}
                    placeholder="Provide Senate/Council reference or registrar desk extension..."
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submittingRequest}
                  className="px-6 py-2.5 bg-teal-700 hover:bg-teal-800 text-white font-semibold rounded-lg inline-flex items-center gap-2 disabled:opacity-60 shadow-sm"
                >
                  {submittingRequest ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  <span>Submit Verified Access Request</span>
                </button>
              </div>
            </form>

            {/* Right Sidebar: Application Status & Safeguards */}
            <div className="space-y-6">
              <div className="bg-slate-900 text-white rounded-2xl p-5 border border-slate-800 space-y-3 text-xs">
                <h3 className="text-sm font-bold text-teal-400">How Scoped Institutional Access Works</h3>
                <ol className="space-y-2 text-slate-300 list-decimal list-inside leading-relaxed">
                  <li>You submit your institutional email, telephone, official ID image, and verification call time.</li>
                  <li>Our registry desk confirms your identity by call and grants access <strong>strictly to your single institution</strong>.</li>
                  <li>Any cut-off, calendar, or fee updates you submit remain staged until final platform approval.</li>
                </ol>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3 text-xs">
                <h3 className="text-sm font-bold text-slate-900">Your Access Request Status</h3>
                {loadingRequests ? (
                  <div className="py-4 text-center text-slate-500 flex items-center justify-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-teal-700" />
                    <span>Checking requests...</span>
                  </div>
                ) : myRequests.length === 0 ? (
                  <p className="text-slate-500">No verification requests submitted from this account yet.</p>
                ) : (
                  <div className="space-y-3">
                    {myRequests.map((req) => (
                      <div key={req.id} className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <strong className="text-slate-900">{req.institutionName}</strong>
                          <span
                            className={`px-2 py-0.5 rounded font-semibold uppercase text-[10px] shrink-0 ${
                              req.status === 'approved'
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : req.status === 'call_scheduled'
                                  ? 'bg-blue-50 text-blue-800 border border-blue-200'
                                  : req.status === 'rejected'
                                    ? 'bg-red-50 text-red-800 border border-red-200'
                                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                            }`}
                          >
                            {req.status.replace('_', ' ')}
                          </span>
                        </div>
                        <div className="text-slate-600">{req.officialTitle} · {req.officialEmail}</div>
                        <div className="text-[11px] text-slate-500">
                          Call Window: {req.preferredCallDate} ({req.preferredCallTimeWat}) via {req.callChannel}
                        </div>
                        {req.adminNotes && (
                          <div className="text-[11px] text-slate-700 bg-white border border-slate-200 rounded p-2 mt-1">
                            Reviewer Note: {req.adminNotes}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
