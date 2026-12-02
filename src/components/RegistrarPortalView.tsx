import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { Institution, InstitutionChangeProposal } from '../types';
import {
  submitInstitutionChangeProposal,
  fetchMyChangeProposals,
  NEW_INSTITUTION_SUBMISSION_ID,
} from '../services/firestoreInstitutionService';
import { NIGERIAN_STATES, EDUCATION_LEVEL_LABELS } from '../data/nigerianStates';
import {
  ShieldCheck,
  Building2,
  Upload,
  AlertCircle,
  LogIn,
  Lock,
  Send,
  Search,
  Loader2,
  ArrowRight,
  FileCheck2,
  PlusCircle,
  Edit3,
} from 'lucide-react';

const OWNERSHIP_OPTIONS = ['Federal', 'State', 'Private', 'Missionary', 'Community'] as const;

const ACCREDITATION_BODIES = [
  'National Universities Commission (NUC)',
  'National Board for Technical Education (NBTE)',
  'National Commission for Colleges of Education (NCCE)',
  'State Ministry of Education',
  'Federal Ministry of Education',
  'Other Recognized Regulatory Body',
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

function getDomainMatchStatus(contactEmail: string, websiteUrl?: string): {
  matched: boolean;
  emailDomain: string;
  websiteHost: string;
} {
  const emailDomain = (contactEmail.split('@')[1] || '').trim().toLowerCase();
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

  const [submissionMode, setSubmissionMode] = useState<'existing' | 'new'>('existing');

  // Existing school picker
  const [instFilter, setInstFilter] = useState('');
  const [selectedInstId, setSelectedInstId] = useState<string>(
    currentUser.institutionId || institutions[0]?.id || ''
  );

  // New / Unlisted institution metadata
  const [newSchoolName, setNewSchoolName] = useState('');
  const [newSchoolAcronym, setNewSchoolAcronym] = useState('');
  const [newSchoolState, setNewSchoolState] = useState('Lagos');
  const [newSchoolCity, setNewSchoolCity] = useState('');
  const [newSchoolLga, setNewSchoolLga] = useState('');
  const [newSchoolLevel, setNewSchoolLevel] = useState('private_university');
  const [newSchoolOwnership, setNewSchoolOwnership] = useState('Private');
  const [newSchoolAccreditationBody, setNewSchoolAccreditationBody] = useState(
    ACCREDITATION_BODIES[0]
  );

  // Submitter contact & credentials (direct form, no call scheduling)
  const [submitterName, setSubmitterName] = useState(currentUser.fullName || '');
  const [officialTitle, setOfficialTitle] = useState('Registrar / Admissions Officer');
  const [officialEmail, setOfficialEmail] = useState(currentUser.email || '');
  const [officialPhone, setOfficialPhone] = useState('');
  const [verificationImageData, setVerificationImageData] = useState('');

  // Institutional details / proposed updates
  const [chancellorOrPrincipal, setChancellorOrPrincipal] = useState('');
  const [motto, setMotto] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [schoolFeesRange, setSchoolFeesRange] = useState('');
  const [studentPopulationRange, setStudentPopulationRange] = useState('');
  const [description, setDescription] = useState('');

  // Optional Admissions & Post-UTME Calendar updates
  const [includeAdmissions, setIncludeAdmissions] = useState(false);
  const [academicSession, setAcademicSession] = useState('2025/2026');
  const [generalCutOffMark, setGeneralCutOffMark] = useState<number>(180);
  const [postUtmeFeeNaira, setPostUtmeFeeNaira] = useState<number>(2000);
  const [applicationDeadline, setApplicationDeadline] = useState('');
  const [admissionPortalUrl, setAdmissionPortalUrl] = useState('');
  const [directEntryInfo, setDirectEntryInfo] = useState('');
  const [guidelines, setGuidelines] = useState('');

  const [changeSummary, setChangeSummary] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [mySubmissions, setMySubmissions] = useState<InstitutionChangeProposal[]>([]);
  const [loadingSubmissions, setLoadingSubmissions] = useState(false);

  useEffect(() => {
    if (currentUser.fullName) setSubmitterName(currentUser.fullName);
    if (currentUser.email && !officialEmail) setOfficialEmail(currentUser.email);
  }, [currentUser.fullName, currentUser.email, officialEmail]);

  useEffect(() => {
    if (currentUser.institutionId && institutions.some((i) => i.id === currentUser.institutionId)) {
      setSelectedInstId(currentUser.institutionId);
    }
  }, [currentUser.institutionId, institutions]);

  const filteredInstitutions = useMemo(() => {
    const q = instFilter.trim().toLowerCase();
    if (!q) return institutions.slice(0, 140);
    return institutions
      .filter(
        (i) =>
          i.name.toLowerCase().includes(q) ||
          i.acronym?.toLowerCase().includes(q) ||
          i.state.toLowerCase().includes(q)
      )
      .slice(0, 140);
  }, [institutions, instFilter]);

  const selectedInstitution: Institution | null = useMemo(() => {
    if (submissionMode !== 'existing') return null;
    return institutions.find((i) => i.id === selectedInstId) || filteredInstitutions[0] || null;
  }, [submissionMode, institutions, selectedInstId, filteredInstitutions]);

  // Pre-fill existing institution fields when switching selected institution
  useEffect(() => {
    if (submissionMode === 'existing' && selectedInstitution) {
      setChancellorOrPrincipal(selectedInstitution.chancellorOrPrincipal || '');
      setMotto(selectedInstitution.motto || '');
      setWebsiteUrl(selectedInstitution.websiteUrl || '');
      setEmail(selectedInstitution.email || '');
      setPhone(selectedInstitution.phone || '');
      setAddress(selectedInstitution.address || '');
      setSchoolFeesRange(selectedInstitution.schoolFeesRange || '');
      setStudentPopulationRange(selectedInstitution.studentPopulationRange || '');
      setDescription(selectedInstitution.description || '');
      if (selectedInstitution.admissionInfo) {
        setAcademicSession(selectedInstitution.admissionInfo.academicSession || '2025/2026');
        setGeneralCutOffMark(selectedInstitution.admissionInfo.generalCutOffMark ?? 180);
        setPostUtmeFeeNaira(selectedInstitution.admissionInfo.postUtmeFeeNaira ?? 2000);
        setApplicationDeadline(selectedInstitution.admissionInfo.applicationDeadline || '');
        setAdmissionPortalUrl(selectedInstitution.admissionInfo.admissionPortalUrl || '');
        setDirectEntryInfo(selectedInstitution.admissionInfo.directEntryInfo || '');
        setGuidelines(selectedInstitution.admissionInfo.guidelines || '');
      } else {
        setAcademicSession('2025/2026');
        setGeneralCutOffMark(180);
        setPostUtmeFeeNaira(2000);
        setApplicationDeadline('');
        setAdmissionPortalUrl('');
        setDirectEntryInfo('');
        setGuidelines('');
      }
    }
  }, [submissionMode, selectedInstitution?.id]);

  const handleModeChange = (mode: 'existing' | 'new') => {
    setSubmissionMode(mode);
    setSubmitError(null);
    if (mode === 'new') {
      setChancellorOrPrincipal('');
      setMotto('');
      setWebsiteUrl('');
      setEmail('');
      setPhone('');
      setAddress('');
      setSchoolFeesRange('');
      setStudentPopulationRange('');
      setDescription('');
      setAcademicSession('2025/2026');
      setGeneralCutOffMark(180);
      setPostUtmeFeeNaira(2000);
      setApplicationDeadline('');
      setAdmissionPortalUrl('');
      setDirectEntryInfo('');
      setGuidelines('');
      setIncludeAdmissions(false);
    }
  };

  useEffect(() => {
    if (!isAuthenticated) {
      setMySubmissions([]);
      return;
    }
    let active = true;
    setLoadingSubmissions(true);
    fetchMyChangeProposals(currentUser.id)
      .then((props) => {
        if (active) setMySubmissions(props);
      })
      .catch(() => {
        if (active) setMySubmissions([]);
      })
      .finally(() => {
        if (active) setLoadingSubmissions(false);
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated, currentUser.id]);

  const domainStatus = useMemo(
    () =>
      getDomainMatchStatus(
        officialEmail,
        submissionMode === 'existing' ? selectedInstitution?.websiteUrl : websiteUrl
      ),
    [officialEmail, submissionMode, selectedInstitution?.websiteUrl, websiteUrl]
  );

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSubmitError(null);
    try {
      const compressed = await compressImageToDataUrl(file);
      setVerificationImageData(compressed);
    } catch (err: unknown) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to process image upload.');
    }
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (submissionMode === 'existing' && !selectedInstitution) {
      setSubmitError('Please select the institution you want to update.');
      return;
    }
    if (submissionMode === 'new' && newSchoolName.trim().length < 3) {
      setSubmitError('Please enter the official name of the institution.');
      return;
    }
    if (!submitterName.trim() || !officialEmail.trim()) {
      setSubmitError('Your name and contact email are required.');
      return;
    }
    if (changeSummary.trim().length < 5) {
      setSubmitError('Please provide a clear summary of the school details or updates you are submitting.');
      return;
    }

    const targetInstitution =
      submissionMode === 'existing' && selectedInstitution
        ? { id: selectedInstitution.id, name: selectedInstitution.name }
        : { id: NEW_INSTITUTION_SUBMISSION_ID, name: newSchoolName.trim() };

    const proposedUpdates: Partial<Institution> = {
      motto: motto.trim() || undefined,
      chancellorOrPrincipal: chancellorOrPrincipal.trim() || undefined,
      websiteUrl: websiteUrl.trim() || undefined,
      email: email.trim() || undefined,
      phone: phone.trim() || undefined,
      address: address.trim() || undefined,
      studentPopulationRange: studentPopulationRange.trim() || undefined,
      schoolFeesRange: schoolFeesRange.trim() || undefined,
      description: description.trim() || undefined,
      ...(includeAdmissions
        ? {
            admissionInfo: {
              academicSession: academicSession.trim() || '2025/2026',
              generalCutOffMark: Number(generalCutOffMark) || 160,
              postUtmeFeeNaira: Number(postUtmeFeeNaira) || 2000,
              applicationDeadline: applicationDeadline.trim() || undefined,
              admissionPortalUrl: admissionPortalUrl.trim() || undefined,
              directEntryInfo: directEntryInfo.trim() || undefined,
              guidelines:
                guidelines.trim() ||
                'Admission subject to JAMB CAPS and institutional screening guidelines.',
            },
          }
        : {}),
    };

    setSubmitting(true);
    try {
      const created = await submitInstitutionChangeProposal(
        targetInstitution,
        changeSummary.trim(),
        proposedUpdates,
        {
          ...currentUser,
          fullName: submitterName.trim(),
        },
        {
          officialTitle: officialTitle.trim() || undefined,
          officialEmail: officialEmail.trim(),
          officialPhone: officialPhone.trim() || undefined,
          domainMatched: domainStatus.matched,
          isNewInstitution: submissionMode === 'new',
          verificationImageData: verificationImageData || undefined,
          newInstitutionMeta:
            submissionMode === 'new'
              ? {
                  state: newSchoolState,
                  level: newSchoolLevel,
                  ownership: newSchoolOwnership,
                  accreditationBody: newSchoolAccreditationBody,
                  city: newSchoolCity.trim() || undefined,
                  lga: newSchoolLga.trim() || undefined,
                  acronym: newSchoolAcronym.trim() || undefined,
                }
              : undefined,
        }
      );
      setMySubmissions((prev) => [created, ...prev]);
      setChangeSummary('');
      setVerificationImageData('');
      if (submissionMode === 'new') {
        setNewSchoolName('');
        setNewSchoolAcronym('');
        setNewSchoolCity('');
        setNewSchoolLga('');
      }
      showToast(
        'Submission received! An administrator will review your details and update the live site directly.',
        'success'
      );
    } catch (err: unknown) {
      setSubmitError(
        err instanceof Error ? err.message : 'Could not submit school update form. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="view-shell">
      <div className="app-container view-stack">
        {/* Hero */}
        <section className="hero-card-centered">
          <div className="flex items-center justify-center flex-wrap gap-2 text-xs font-semibold uppercase tracking-wider text-teal-400">
            <ShieldCheck className="w-4 h-4" />
            <span>Direct Institutional Information &amp; Update Desk</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-white">
            Submit School Details &amp; Official Updates
          </h1>
          <p className="text-sm text-slate-300 max-w-2xl mx-auto leading-relaxed">
            School officials, registrars, and verified representatives can submit updated cut-off marks, fee schedules, Post-UTME screening dates, or new unlisted institutions directly. Our editorial administrator reviews your submission and updates the live directory.
          </p>
        </section>

        {!isAuthenticated ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 max-w-2xl mx-auto text-center space-y-4 shadow-sm">
            <div className="w-12 h-12 rounded-xl bg-teal-50 text-teal-700 border border-teal-200 flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              Sign In to Fill the School Update Form
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-lg mx-auto">
              Sign in with Google so our administrator can follow up if clarification is needed and show live approval status on your account. No separate access application is required.
            </p>
            <button
              onClick={() => setIsAuthModalOpen(true)}
              className="px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold rounded-lg inline-flex items-center gap-2 shadow-sm"
            >
              <LogIn className="w-4 h-4 text-teal-400" />
              <span>Sign In with Google to Continue</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
            <form
              onSubmit={handleSubmitForm}
              className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-6 text-xs"
            >
              {/* Mode Toggle */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    School Information Submission Form
                  </h2>
                  <p className="text-slate-500 mt-0.5">
                    Fill out the relevant fields below and submit directly for registry review.
                  </p>
                </div>
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start shrink-0">
                  <button
                    type="button"
                    onClick={() => handleModeChange('existing')}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                      submissionMode === 'existing'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Edit3 className="w-3.5 h-3.5 text-teal-700" />
                    <span>Update Existing School</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleModeChange('new')}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                      submissionMode === 'new'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <PlusCircle className="w-3.5 h-3.5 text-teal-700" />
                    <span>Submit Unlisted School</span>
                  </button>
                </div>
              </div>

              {submitError && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-800 rounded-lg flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{submitError}</span>
                </div>
              )}

              {/* Step 1: Select existing or define new institution */}
              {submissionMode === 'existing' ? (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="font-bold text-slate-900">
                      1. Select Institution to Update *
                    </label>
                    {selectedInstitution && (
                      <button
                        type="button"
                        onClick={() => openInstitutionProfile(selectedInstitution.id)}
                        className="text-[11px] font-semibold text-teal-700 hover:text-teal-800 inline-flex items-center gap-1"
                      >
                        <span>View Current Page</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={instFilter}
                        onChange={(e) => setInstFilter(e.target.value)}
                        placeholder="Search by school name, acronym, state..."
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
                      <Building2 className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                      <span>Website on file:</span>
                      <strong className="font-mono text-slate-900">
                        {domainStatus.websiteHost || selectedInstitution.websiteUrl}
                      </strong>
                    </div>
                  )}
                </div>
              ) : (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                  <h3 className="font-bold text-slate-900">
                    1. Unlisted / New Institution Details
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block font-semibold text-slate-700 mb-1">
                        Official Institution Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={newSchoolName}
                        onChange={(e) => setNewSchoolName(e.target.value)}
                        placeholder="e.g. Federal University of Technology Babura"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Acronym / Short Name
                      </label>
                      <input
                        type="text"
                        value={newSchoolAcronym}
                        onChange={(e) => setNewSchoolAcronym(e.target.value)}
                        placeholder="e.g. FUTB"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">State / FCT *</label>
                      <select
                        value={newSchoolState}
                        onChange={(e) => setNewSchoolState(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                      >
                        {NIGERIAN_STATES.map((s) => (
                          <option key={s.code} value={s.name}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">City / Town</label>
                      <input
                        type="text"
                        value={newSchoolCity}
                        onChange={(e) => setNewSchoolCity(e.target.value)}
                        placeholder="e.g. Babura"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">LGA</label>
                      <input
                        type="text"
                        value={newSchoolLga}
                        onChange={(e) => setNewSchoolLga(e.target.value)}
                        placeholder="Local Government Area"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Institution Type *
                      </label>
                      <select
                        value={newSchoolLevel}
                        onChange={(e) => setNewSchoolLevel(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                      >
                        {Object.entries(EDUCATION_LEVEL_LABELS).map(([key, label]) => (
                          <option key={key} value={key}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Ownership *</label>
                      <select
                        value={newSchoolOwnership}
                        onChange={(e) => setNewSchoolOwnership(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                      >
                        {OWNERSHIP_OPTIONS.map((own) => (
                          <option key={own} value={own}>
                            {own}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Regulatory / Charter Body
                      </label>
                      <select
                        value={newSchoolAccreditationBody}
                        onChange={(e) => setNewSchoolAccreditationBody(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                      >
                        {ACCREDITATION_BODIES.map((body) => (
                          <option key={body} value={body}>
                            {body}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {/* Step 2: Submitter contact information */}
              <div className="space-y-3">
                <h3 className="font-bold text-slate-900">2. Your Contact &amp; Official Role</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-semibold text-slate-800 mb-1">Your Full Name *</label>
                    <input
                      type="text"
                      required
                      value={submitterName}
                      onChange={(e) => setSubmitterName(e.target.value)}
                      placeholder="Full Name"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-800 mb-1">
                      Role / Designation *
                    </label>
                    <select
                      value={officialTitle}
                      onChange={(e) => setOfficialTitle(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                    >
                      <option value="Registrar / Admissions Officer">Registrar / Admissions Officer</option>
                      <option value="Vice-Chancellor / Provost / Rector">Vice-Chancellor / Provost / Rector</option>
                      <option value="Principal / Head of School">Principal / Head of School</option>
                      <option value="Public Relations / ICT Officer">Public Relations / ICT Officer</option>
                      <option value="Academic Staff / Lecturer">Academic Staff / Lecturer</option>
                      <option value="Student / Alumnus Contributor">Student / Alumnus Contributor</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-800 mb-1">
                      Contact / Institutional Email *
                    </label>
                    <input
                      type="email"
                      required
                      value={officialEmail}
                      onChange={(e) => setOfficialEmail(e.target.value)}
                      placeholder="official@school.edu.ng"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                    />
                    {officialEmail.includes('@') && domainStatus.websiteHost && (
                      <p
                        className={`text-[11px] mt-1 font-medium ${
                          domainStatus.matched ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        {domainStatus.matched
                          ? `Official domain matched with ${domainStatus.websiteHost}`
                          : `Submitted via ${domainStatus.emailDomain} (admin will verify against ${domainStatus.websiteHost})`}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-800 mb-1">
                      Direct Phone / WhatsApp (Optional)
                    </label>
                    <input
                      type="tel"
                      value={officialPhone}
                      onChange={(e) => setOfficialPhone(e.target.value)}
                      placeholder="+234 800 000 0000"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>
                </div>
              </div>

              {/* Step 3: Institutional Details & Updates */}
              <div className="space-y-4 pt-2 border-t border-slate-100">
                <h3 className="font-bold text-slate-900">
                  3. School Details &amp; Fields to Update
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-semibold text-slate-800 mb-1">
                      Principal Officer (VC / Rector / Provost / Principal)
                    </label>
                    <input
                      type="text"
                      value={chancellorOrPrincipal}
                      onChange={(e) => setChancellorOrPrincipal(e.target.value)}
                      placeholder="e.g. Prof. Folasade Ogunsola"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-800 mb-1">
                      Institutional Motto
                    </label>
                    <input
                      type="text"
                      value={motto}
                      onChange={(e) => setMotto(e.target.value)}
                      placeholder="e.g. In Deed and In Truth"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-800 mb-1">Official Website</label>
                    <input
                      type="url"
                      value={websiteUrl}
                      onChange={(e) => setWebsiteUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-800 mb-1">
                      Official School / Registry Email
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="info@institution.edu.ng"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-800 mb-1">
                      Official Telephone
                    </label>
                    <input
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+234 ..."
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-800 mb-1">
                      Campus Physical Address
                    </label>
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Street, Town, State"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-800 mb-1">
                      Estimated Tuition / Fee Range
                    </label>
                    <input
                      type="text"
                      value={schoolFeesRange}
                      onChange={(e) => setSchoolFeesRange(e.target.value)}
                      placeholder="e.g. ₦65,000 - ₦145,000 / session"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-800 mb-1">
                      Estimated Student Population
                    </label>
                    <input
                      type="text"
                      value={studentPopulationRange}
                      onChange={(e) => setStudentPopulationRange(e.target.value)}
                      placeholder="e.g. 25,000 - 40,000"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    Institutional Overview &amp; Accredited Programmes Note
                  </label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Share updated school description, new faculties/programmes, or NUC/NBTE/NCCE accreditation details..."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
              </div>

              {/* Optional Admissions & Post-UTME Calendar */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-4">
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="font-bold text-slate-900 text-xs sm:text-sm">
                    Include Admissions, Cut-Off &amp; Post-UTME Calendar Updates
                  </span>
                  <input
                    type="checkbox"
                    checked={includeAdmissions}
                    onChange={(e) => setIncludeAdmissions(e.target.checked)}
                    className="w-4 h-4 accent-teal-700"
                  />
                </label>

                {includeAdmissions && (
                  <div className="space-y-3 pt-2 border-t border-slate-200">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Academic Session
                        </label>
                        <input
                          type="text"
                          value={academicSession}
                          onChange={(e) => setAcademicSession(e.target.value)}
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          General UTME Cut-Off
                        </label>
                        <input
                          type="number"
                          min={100}
                          max={400}
                          value={generalCutOffMark}
                          onChange={(e) => setGeneralCutOffMark(Number(e.target.value))}
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900 tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Post-UTME Fee (₦)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={50000}
                          value={postUtmeFeeNaira}
                          onChange={(e) => setPostUtmeFeeNaira(Number(e.target.value))}
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900 tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Application Deadline
                        </label>
                        <input
                          type="text"
                          value={applicationDeadline}
                          onChange={(e) => setApplicationDeadline(e.target.value)}
                          placeholder="e.g. October 15, 2026"
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block font-semibold text-slate-700 mb-1">
                          Official Admission Portal URL
                        </label>
                        <input
                          type="url"
                          value={admissionPortalUrl}
                          onChange={(e) => setAdmissionPortalUrl(e.target.value)}
                          placeholder="https://admissions..."
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Screening &amp; Direct Entry Guidelines
                      </label>
                      <textarea
                        rows={2}
                        value={guidelines}
                        onChange={(e) => setGuidelines(e.target.value)}
                        placeholder="Key eligibility criteria, screening instructions, or Direct Entry requirements..."
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Optional Supporting Circular / Verification Photo */}
              <div className="border border-dashed border-slate-300 rounded-xl p-4 bg-slate-50 space-y-2.5">
                <label className="block font-bold text-slate-900">
                  4. Supporting Circular, Prospectus Notice, or Official ID (Optional)
                </label>
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <label className="px-4 py-2 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg font-semibold text-slate-800 cursor-pointer inline-flex items-center gap-2 w-fit">
                    <Upload className="w-4 h-4 text-teal-700" />
                    <span>{verificationImageData ? 'Replace Attached Image' : 'Attach Image (Optional)'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                  </label>
                  <span className="text-[11px] text-slate-500">
                    Optional compressed photo visible only to platform administrators for faster verification.
                  </span>
                </div>
                {verificationImageData && (
                  <div className="pt-2 flex items-center gap-3">
                    <img
                      src={verificationImageData}
                      alt="Supporting document preview"
                      className="w-24 h-16 object-cover rounded-lg border border-slate-300 bg-white"
                    />
                    <span className="text-emerald-700 font-semibold flex items-center gap-1">
                      <FileCheck2 className="w-4 h-4" />
                      <span>Supporting document attached</span>
                    </span>
                  </div>
                )}
              </div>

              {/* Required Change Summary */}
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-2">
                <label className="block font-bold text-amber-950">
                  Summary of What Should Be Updated / Added *
                </label>
                <input
                  type="text"
                  required
                  value={changeSummary}
                  onChange={(e) => setChangeSummary(e.target.value)}
                  placeholder="e.g. Updated 2025/2026 Post-UTME screening cut-off, school fees range, and official registrar phone."
                  className="w-full px-3 py-2 bg-white border border-amber-300 rounded-lg text-slate-900"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2.5 bg-teal-700 hover:bg-teal-800 text-white font-semibold rounded-lg inline-flex items-center gap-2 disabled:opacity-60 shadow-sm"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  <span>Submit School Form for Review</span>
                </button>
              </div>
            </form>

            {/* Right Sidebar: Process & Submission Status */}
            <div className="space-y-6">
              <div className="bg-slate-900 text-white rounded-2xl p-5 border border-slate-800 space-y-3 text-xs">
                <h3 className="text-sm font-bold text-teal-400">How Direct Updates Work</h3>
                <ol className="space-y-2 text-slate-300 list-decimal list-inside leading-relaxed">
                  <li>Pick an existing institution or switch to Submit Unlisted School to add a missing institution.</li>
                  <li>Fill in the updated fees, cut-offs, contacts, or accreditation details and submit directly.</li>
                  <li>Our administrator reviews your submission and publishes verified changes straight to the live site.</li>
                </ol>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3 text-xs">
                <h3 className="text-sm font-bold text-slate-900">Your Submitted School Forms</h3>
                {loadingSubmissions ? (
                  <div className="py-4 text-center text-slate-500 flex items-center justify-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-teal-700" />
                    <span>Loading submissions...</span>
                  </div>
                ) : mySubmissions.length === 0 ? (
                  <p className="text-slate-500">
                    No school update forms submitted from this account yet.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {mySubmissions.map((item) => (
                      <div
                        key={item.id}
                        className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <strong className="text-slate-900">{item.institutionName}</strong>
                          <span
                            className={`px-2 py-0.5 rounded font-semibold uppercase text-[10px] shrink-0 ${
                              item.status === 'approved'
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : item.status === 'rejected'
                                  ? 'bg-red-50 text-red-800 border border-red-200'
                                  : 'bg-amber-50 text-amber-800 border border-amber-200'
                            }`}
                          >
                            {item.status}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600">
                          {item.isNewInstitution ? 'New / Unlisted School' : 'Existing Record Update'} ·{' '}
                          {item.createdAt ? item.createdAt.split('T')[0] : 'Recent'}
                        </div>
                        <div className="text-slate-700">{item.summary}</div>
                        {item.reviewedNotes && (
                          <div className="text-[11px] text-slate-700 bg-white border border-slate-200 rounded p-2 mt-1">
                            Admin Note: {item.reviewedNotes}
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
