import React, { useEffect, useMemo, useState } from 'react';
import { INITIAL_RESOURCES } from '../data/initialData';
import { ResourceBountyRequest, SharedResourceItem } from '../types';
import {
  subscribeResourceMetrics,
  incrementResourceMetricInFirestore,
  subscribeSharedResources,
  createSharedResourceInFirestore,
  incrementSharedResourceDownloadInFirestore,
} from '../services/firestoreInstitutionService';
import {
  subscribeResourceRequests,
  createResourceBountyRequestInFirestore,
  submitResourceFulfillmentInFirestore,
  approveResourceBountyPayoutInFirestore,
  reopenResourceRequestInFirestore,
} from '../services/eduRewardsService';
import {
  Download,
  Search,
  Plus,
  X,
  ExternalLink,
  FileText,
  Loader2,
  Coins,
  CheckCircle2,
  Gift,
  GraduationCap,
  BookOpen,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

const ACADEMIC_LEVELS = [
  '100 Level',
  '200 Level',
  '300 Level',
  '400 Level',
  '500 Level',
  '600 Level / Law & Clinical',
  'Postgraduate (PGD/MSc/PhD)',
  'UTME / Direct Entry / JUPEB',
  'Secondary / SSCE (WAEC/NECO)',
];

const LEVEL_FILTER_TABS = [
  { id: 'all', label: 'All Levels' },
  { id: '100 Level', label: '100 Lvl' },
  { id: '200 Level', label: '200 Lvl' },
  { id: '300 Level', label: '300 Lvl' },
  { id: '400 Level', label: '400 Lvl' },
  { id: '500 Level', label: '500 Lvl' },
  { id: '600 Level / Law & Clinical', label: '600 Lvl / Law & Med' },
  { id: 'Postgraduate (PGD/MSc/PhD)', label: 'Postgraduate' },
  { id: 'UTME / Direct Entry / JUPEB', label: 'UTME / JUPEB' },
  { id: 'Secondary / SSCE (WAEC/NECO)', label: 'SSCE' },
];

const COURSE_DEPARTMENTS = [
  'General Studies (GST)',
  'Medicine & Surgery (MBBS)',
  'Law (LL.B)',
  'Engineering & Technology',
  'Computer Science & IT',
  'Pharmacy & Nursing',
  'Natural & Applied Sciences',
  'Social & Management Sciences',
  'Accounting, Banking & Finance',
  'Arts & Humanities',
  'Education',
  'Agriculture & Forestry',
  'Environmental Design & Architecture',
];

function triggerTextFileDownload(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function isSafeHttpUrl(url?: string): boolean {
  return Boolean(url && /^https?:\/\/[^\s]+$/i.test(url.trim()));
}

function matchesLevelFilter(itemLevel: string, selectedLevel: string): boolean {
  if (selectedLevel === 'all') return true;
  if (itemLevel === selectedLevel) return true;
  const norm = itemLevel.toLowerCase();
  if (selectedLevel === 'UTME / Direct Entry / JUPEB' && norm.includes('utme')) return true;
  if (selectedLevel === 'Secondary / SSCE (WAEC/NECO)' && (norm.includes('secondary') || norm.includes('ssce'))) return true;
  if (selectedLevel === 'Postgraduate (PGD/MSc/PhD)' && norm.includes('postgraduate')) return true;
  return false;
}

export const ResourcesView: React.FC = () => {
  const {
    showToast,
    isAuthenticated,
    currentUser,
    eduWallet,
    setIsAuthModalOpen,
    publicInstitutions,
  } = useApp();

  const [subTab, setSubTab] = useState<'materials' | 'requests'>('materials');
  const [search, setSearch] = useState('');
  const [schoolFilterId, setSchoolFilterId] = useState<string>('all'); // 'all' | 'general' | inst.id
  const [levelFilter, setLevelFilter] = useState<string>('all');
  const [courseFilter, setCourseFilter] = useState<string>('all');
  const [formatFilter, setFormatFilter] = useState<string>('all');

  const [metricsMap, setMetricsMap] = useState<Record<string, number>>({});
  const [sharedResources, setSharedResources] = useState<SharedResourceItem[]>([]);
  const [requests, setRequests] = useState<ResourceBountyRequest[]>([]);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  // Share Material Modal (+25 EDU reward)
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [shareSchoolSearch, setShareSchoolSearch] = useState('');
  const [formState, setFormState] = useState({
    title: '',
    category: 'Lecture Notes',
    institutionId: '',
    institutionName: '',
    educationLevel: '100 Level',
    courseDepartment: 'General Studies (GST)',
    targetSubject: '',
    description: '',
    resourceUrl: '',
  });

  // Request Material with Bounty Modal
  const [isReqModalOpen, setIsReqModalOpen] = useState(false);
  const [reqSubmitting, setReqSubmitting] = useState(false);
  const [reqSchoolSearch, setReqSchoolSearch] = useState('');
  const [reqForm, setReqForm] = useState({
    title: '',
    institutionId: '',
    institutionName: '',
    educationLevel: '100 Level',
    courseDepartment: 'Engineering & Technology',
    subject: '',
    details: '',
    bountyAmount: 25,
  });

  // Fulfill Request Modal
  const [fulfillTarget, setFulfillTarget] = useState<ResourceBountyRequest | null>(null);
  const [fulfillTitle, setFulfillTitle] = useState('');
  const [fulfillNotes, setFulfillNotes] = useState('');
  const [fulfillUrl, setFulfillUrl] = useState('');
  const [fulfillSubmitting, setFulfillSubmitting] = useState(false);
  const [processingReqId, setProcessingReqId] = useState<string | null>(null);

  useEffect(() => {
    const unsubMetrics = subscribeResourceMetrics((counts) => setMetricsMap(counts));
    const unsubShared = subscribeSharedResources((items) => setSharedResources(items));
    const unsubRequests = subscribeResourceRequests((items) => setRequests(items));
    return () => {
      unsubMetrics();
      unsubShared();
      unsubRequests();
    };
  }, []);

  const sortedInstitutions = useMemo(
    () => [...publicInstitutions].sort((a, b) => a.name.localeCompare(b.name)),
    [publicInstitutions]
  );

  const userMatchedSchool = useMemo(() => {
    if (!isAuthenticated || !currentUser.schoolName) return null;
    return (
      publicInstitutions.find(
        (i) =>
          (currentUser.institutionId && i.id === currentUser.institutionId) ||
          i.name.toLowerCase() === currentUser.schoolName?.trim().toLowerCase()
      ) || null
    );
  }, [isAuthenticated, currentUser, publicInstitutions]);

  const shareFilteredInstitutions = useMemo(() => {
    const q = shareSchoolSearch.trim().toLowerCase();
    if (!q) return sortedInstitutions.slice(0, 120);
    return sortedInstitutions
      .filter(
        (i) =>
          i.name.toLowerCase().includes(q) ||
          (i.acronym || '').toLowerCase().includes(q) ||
          i.state.toLowerCase().includes(q)
      )
      .slice(0, 120);
  }, [sortedInstitutions, shareSchoolSearch]);

  const reqFilteredInstitutions = useMemo(() => {
    const q = reqSchoolSearch.trim().toLowerCase();
    if (!q) return sortedInstitutions.slice(0, 120);
    return sortedInstitutions
      .filter(
        (i) =>
          i.name.toLowerCase().includes(q) ||
          (i.acronym || '').toLowerCase().includes(q) ||
          i.state.toLowerCase().includes(q)
      )
      .slice(0, 120);
  }, [sortedInstitutions, reqSchoolSearch]);

  const schoolsWithMaterials = useMemo(() => {
    const map = new Map<string, string>();
    sharedResources.forEach((item) => {
      if (item.institutionId && item.institutionName) {
        map.set(item.institutionId, item.institutionName);
      }
    });
    requests.forEach((req) => {
      if (req.institutionId && req.institutionName) {
        map.set(req.institutionId, req.institutionName);
      }
    });
    if (userMatchedSchool) {
      map.set(userMatchedSchool.id, userMatchedSchool.name);
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [sharedResources, requests, userMatchedSchool]);

  const filteredShared = useMemo(() => {
    return sharedResources.filter((r) => {
      if (schoolFilterId === 'general' && r.institutionId) return false;
      if (schoolFilterId !== 'all' && schoolFilterId !== 'general') {
        const pickedInst = publicInstitutions.find((i) => i.id === schoolFilterId);
        const matchesId = r.institutionId === schoolFilterId;
        const matchesName =
          pickedInst &&
          r.institutionName &&
          r.institutionName.toLowerCase() === pickedInst.name.toLowerCase();
        if (!matchesId && !matchesName) return false;
      }

      if (!matchesLevelFilter(r.educationLevel, levelFilter)) return false;

      if (courseFilter !== 'all') {
        const dept = (r.courseDepartment || '').toLowerCase();
        const subj = r.targetSubject.toLowerCase();
        const needle = courseFilter.split(' ')[0].toLowerCase();
        if (r.courseDepartment !== courseFilter && !dept.includes(needle) && !subj.includes(needle)) {
          return false;
        }
      }

      if (formatFilter !== 'all') {
        const cat = r.category.toLowerCase();
        if (formatFilter === 'notes' && !cat.includes('note') && !cat.includes('handout')) return false;
        if (formatFilter === 'past_questions' && !cat.includes('past') && !cat.includes('question') && !cat.includes('exam')) return false;
        if (formatFilter === 'guides' && !cat.includes('guide') && !cat.includes('summary') && !cat.includes('syllabus')) return false;
        if (formatFilter === 'books' && !cat.includes('book') && !cat.includes('text')) return false;
      }

      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          r.title.toLowerCase().includes(q) ||
          r.targetSubject.toLowerCase().includes(q) ||
          (r.courseDepartment || '').toLowerCase().includes(q) ||
          (r.institutionName || '').toLowerCase().includes(q) ||
          r.educationLevel.toLowerCase().includes(q) ||
          r.category.toLowerCase().includes(q) ||
          r.authorName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [sharedResources, schoolFilterId, levelFilter, courseFilter, formatFilter, search, publicInstitutions]);

  const filteredRequests = useMemo(() => {
    return requests.filter((req) => {
      if (schoolFilterId === 'general' && req.institutionId) return false;
      if (schoolFilterId !== 'all' && schoolFilterId !== 'general') {
        if (req.institutionId !== schoolFilterId) return false;
      }
      if (!matchesLevelFilter(req.educationLevel, levelFilter)) return false;
      if (courseFilter !== 'all' && req.courseDepartment && req.courseDepartment !== courseFilter) {
        return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          req.title.toLowerCase().includes(q) ||
          req.subject.toLowerCase().includes(q) ||
          (req.institutionName || '').toLowerCase().includes(q) ||
          (req.courseDepartment || '').toLowerCase().includes(q) ||
          req.details.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [requests, schoolFilterId, levelFilter, courseFilter, search]);

  const filteredOfficial = useMemo(() => {
    return INITIAL_RESOURCES.filter((r) => {
      if (schoolFilterId !== 'all' && schoolFilterId !== 'general') return false;
      if (!matchesLevelFilter(r.educationLevel, levelFilter)) return false;
      if (formatFilter !== 'all') {
        const cat = r.category.toLowerCase();
        if (formatFilter === 'notes' && !cat.includes('note') && !cat.includes('handout')) return false;
        if (formatFilter === 'past_questions' && !cat.includes('past') && !cat.includes('question')) return false;
        if (formatFilter === 'guides' && !cat.includes('guide') && !cat.includes('curriculum') && !cat.includes('pack')) return false;
        if (formatFilter === 'books' && !cat.includes('book') && !cat.includes('text')) return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          r.title.toLowerCase().includes(q) ||
          r.targetSubject.toLowerCase().includes(q) ||
          r.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [schoolFilterId, levelFilter, formatFilter, search]);

  const openShareModal = () => {
    if (!isAuthenticated) {
      setIsAuthModalOpen(true);
      return;
    }
    const defaultInst =
      schoolFilterId !== 'all' && schoolFilterId !== 'general'
        ? publicInstitutions.find((i) => i.id === schoolFilterId)
        : userMatchedSchool;
    setFormState((prev) => ({
      ...prev,
      institutionId: defaultInst?.id || '',
      institutionName: defaultInst?.name || currentUser.schoolName || '',
      educationLevel: levelFilter !== 'all' ? levelFilter : prev.educationLevel,
      courseDepartment: courseFilter !== 'all' ? courseFilter : prev.courseDepartment,
    }));
    setIsShareOpen(true);
  };

  const openRequestModal = () => {
    if (!isAuthenticated) {
      setIsAuthModalOpen(true);
      return;
    }
    const defaultInst =
      schoolFilterId !== 'all' && schoolFilterId !== 'general'
        ? publicInstitutions.find((i) => i.id === schoolFilterId)
        : userMatchedSchool;
    setReqForm((prev) => ({
      ...prev,
      institutionId: defaultInst?.id || '',
      institutionName: defaultInst?.name || currentUser.schoolName || '',
      educationLevel: levelFilter !== 'all' ? levelFilter : prev.educationLevel,
      courseDepartment: courseFilter !== 'all' ? courseFilter : prev.courseDepartment,
    }));
    setIsReqModalOpen(true);
  };

  const handleDownloadOfficial = async (res: (typeof INITIAL_RESOURCES)[number]) => {
    setDownloadingId(res.id);
    const guideText = [
      `EDUSPHERE NIGERIA — VERIFIED ACADEMIC RESOURCE`,
      `=================================================`,
      `Title: ${res.title}`,
      `Category: ${res.category}`,
      `Education Level: ${res.educationLevel}`,
      `Target Subject / Discipline: ${res.targetSubject}`,
      `Verified By: ${res.verifiedBy}`,
      `Downloaded At: ${new Date().toISOString()}`,
      ``,
      `Summary & Curriculum Guidance:`,
      `1. Always cross-check subject combinations against the current JAMB IBASS brochure.`,
      `2. Verify institutional faculty accreditation status before UTME Direct Entry or transfer.`,
      `3. For official portal verification, refer to ${res.verifiedBy} statutory circulars.`,
    ].join('\n');

    triggerTextFileDownload(`${res.id}-edusphere-pack.txt`, guideText);

    try {
      await incrementResourceMetricInFirestore(res.id);
      showToast(`Downloaded & recorded real-time download for: ${res.title}`, 'success');
    } catch {
      showToast(`Downloaded: ${res.title}`, 'info');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleTrackSharedDownload = async (item: SharedResourceItem, triggerFile: boolean) => {
    setDownloadingId(item.id);
    if (triggerFile) {
      const text = [
        `EDUSPHERE NIGERIA — SCHOOL & COURSE STUDY MATERIAL`,
        `===================================================`,
        `Title: ${item.title}`,
        `School: ${item.institutionName || 'Cross-School / National'}`,
        `Academic Level: ${item.educationLevel}`,
        `Course / Department: ${item.courseDepartment || 'General'}`,
        `Course Code / Subject: ${item.targetSubject}`,
        `Category: ${item.category}`,
        `Contributed By: ${item.authorName}`,
        ``,
        `Study Notes:`,
        item.description || 'Community shared study summary.',
      ].join('\n');
      triggerTextFileDownload(`study-material-${item.id}.txt`, text);
    }

    try {
      await incrementSharedResourceDownloadInFirestore(item.id);
    } catch {
      // Non-fatal counter error
    } finally {
      setDownloadingId(null);
    }
  };

  const handleCreateShared = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.title.trim() || !formState.targetSubject.trim()) return;
    if (formState.resourceUrl.trim() && !isSafeHttpUrl(formState.resourceUrl)) {
      showToast('Please enter a valid http:// or https:// document link.', 'warning');
      return;
    }
    if (formState.description.trim().length < 20) {
      showToast('Please write at least 20 characters in Summary / Key Notes to earn +25 EDU.', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      const reward = await createSharedResourceInFirestore(
        {
          title: formState.title,
          category: formState.category,
          educationLevel: formState.educationLevel,
          targetSubject: formState.targetSubject,
          institutionId: formState.institutionId || undefined,
          institutionName: formState.institutionName || undefined,
          courseDepartment: formState.courseDepartment || undefined,
          description: formState.description,
          resourceUrl: formState.resourceUrl,
        },
        currentUser
      );
      setFormState({
        title: '',
        category: 'Lecture Notes',
        institutionId: '',
        institutionName: '',
        educationLevel: '100 Level',
        courseDepartment: 'General Studies (GST)',
        targetSubject: '',
        description: '',
        resourceUrl: '',
      });
      setIsShareOpen(false);
      showToast(
        reward > 0
          ? `Study material published! +${reward} EDU credited to your wallet.`
          : 'Study material published to Cloud Firestore!',
        'success'
      );
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to publish resource right now.', 'warning');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reqForm.title.trim() || !reqForm.subject.trim() || !reqForm.details.trim()) return;
    setReqSubmitting(true);
    try {
      await createResourceBountyRequestInFirestore(
        {
          title: reqForm.title,
          subject: reqForm.subject,
          educationLevel: reqForm.educationLevel,
          institutionId: reqForm.institutionId || undefined,
          institutionName: reqForm.institutionName || undefined,
          courseDepartment: reqForm.courseDepartment || undefined,
          details: reqForm.details,
          bountyAmount: reqForm.bountyAmount,
        },
        currentUser
      );
      setReqForm({
        title: '',
        institutionId: '',
        institutionName: '',
        educationLevel: '100 Level',
        courseDepartment: 'Engineering & Technology',
        subject: '',
        details: '',
        bountyAmount: 25,
      });
      setIsReqModalOpen(false);
      showToast(`Material request posted with a ${reqForm.bountyAmount} EDU bounty!`, 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to create material request.', 'warning');
    } finally {
      setReqSubmitting(false);
    }
  };

  const handleFulfillRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fulfillTarget || !fulfillTitle.trim() || fulfillNotes.trim().length < 10) return;
    if (fulfillUrl.trim() && !isSafeHttpUrl(fulfillUrl)) {
      showToast('Please enter a valid http:// or https:// document link.', 'warning');
      return;
    }
    setFulfillSubmitting(true);
    try {
      await submitResourceFulfillmentInFirestore(
        fulfillTarget.id,
        {
          fulfilledResourceTitle: fulfillTitle,
          fulfilledNotes: fulfillNotes,
          fulfilledUrl: fulfillUrl.trim() || undefined,
          subject: fulfillTarget.subject,
          educationLevel: fulfillTarget.educationLevel,
          institutionId: fulfillTarget.institutionId,
          institutionName: fulfillTarget.institutionName,
          courseDepartment: fulfillTarget.courseDepartment,
        },
        currentUser
      );
      setFulfillTarget(null);
      setFulfillTitle('');
      setFulfillNotes('');
      setFulfillUrl('');
      showToast(
        'Material submitted! Once the requester verifies it, the EDU bounty releases to your wallet.',
        'success'
      );
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not submit material.', 'warning');
    } finally {
      setFulfillSubmitting(false);
    }
  };

  const handleReleaseBounty = async (req: ResourceBountyRequest) => {
    setProcessingReqId(req.id);
    try {
      await approveResourceBountyPayoutInFirestore(req);
      showToast(`Verified material & released ${req.bountyAmount} EDU to ${req.fulfillerName}!`, 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not release bounty.', 'warning');
    } finally {
      setProcessingReqId(null);
    }
  };

  const handleReopenRequest = async (reqId: string) => {
    setProcessingReqId(reqId);
    try {
      await reopenResourceRequestInFirestore(reqId);
      showToast('Material request reopened for another contributor.', 'info');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to reopen request.', 'warning');
    } finally {
      setProcessingReqId(null);
    }
  };

  return (
    <div className="view-shell">
      <div className="app-container view-stack">
        {/* Header Hero */}
        <div className="hero-card-centered">
          <div className="flex items-center justify-center flex-wrap gap-2 text-xs font-semibold uppercase tracking-wider text-teal-400">
            <span>School-by-School Materials · 100 Level to 500 Level+ · Courses &amp; Past Questions</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight">
            Academic Resources &amp; Study Material Exchange
          </h1>
          <p className="text-sm text-slate-300 max-w-2xl mx-auto leading-relaxed">
            Browse lecture notes, handouts, and past questions organized by Nigerian school, academic level (100L–500L, Clinicals, Law School &amp; Postgraduate), and course. Share materials for +25 EDU or fulfill student bounties.
          </p>
        </div>

        {/* Sub-Tabs + Actions + School / Level / Course Segmentation */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4 text-xs shadow-sm">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setSubTab('materials')}
                className={`px-4 py-2 rounded-lg font-semibold inline-flex items-center gap-1.5 ${
                  subTab === 'materials'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>School &amp; Course Materials ({filteredShared.length + filteredOfficial.length})</span>
              </button>
              <button
                onClick={() => setSubTab('requests')}
                className={`px-4 py-2 rounded-lg font-semibold inline-flex items-center gap-1.5 ${
                  subTab === 'requests'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Gift className="w-3.5 h-3.5 text-amber-500" />
                <span>Material Requests &amp; Bounties ({filteredRequests.length})</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={openRequestModal}
                className="px-3.5 py-2 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 rounded-lg font-semibold inline-flex items-center gap-1.5"
              >
                <Coins className="w-3.5 h-3.5 text-amber-600" />
                <span>Request Material (+EDU)</span>
              </button>

              <button
                onClick={openShareModal}
                className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg font-semibold inline-flex items-center gap-1.5 shadow-sm"
              >
                <Plus className="w-4 h-4" />
                <span>Share Material (+25 EDU)</span>
              </button>
            </div>
          </div>

          {/* School + Course + Search Row */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-3 border-t border-slate-100">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Filter by School / Institution
              </label>
              <div className="flex items-center gap-1.5">
                <select
                  value={schoolFilterId}
                  onChange={(e) => setSchoolFilterId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                >
                  <option value="all">All Nigerian Schools &amp; National</option>
                  <option value="general">Cross-School / National Only</option>
                  {schoolsWithMaterials.length > 0 && (
                    <optgroup label="Schools with Active Materials / Requests">
                      {schoolsWithMaterials.map((s) => (
                        <option key={`active-${s.id}`} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <optgroup label="All Nigerian Institutions">
                    {sortedInstitutions.map((inst) => (
                      <option key={inst.id} value={inst.id}>
                        {inst.name} {inst.acronym ? `(${inst.acronym})` : ''}
                      </option>
                    ))}
                  </optgroup>
                </select>
                {userMatchedSchool && schoolFilterId !== userMatchedSchool.id && (
                  <button
                    type="button"
                    onClick={() => setSchoolFilterId(userMatchedSchool.id)}
                    className="px-2.5 py-2 bg-teal-50 text-teal-800 border border-teal-200 rounded-lg font-semibold whitespace-nowrap hover:bg-teal-100"
                    title={`Filter to ${userMatchedSchool.name}`}
                  >
                    My School
                  </button>
                )}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Filter by Course / Department
              </label>
              <select
                value={courseFilter}
                onChange={(e) => setCourseFilter(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
              >
                <option value="all">All Courses &amp; Departments</option>
                {COURSE_DEPARTMENTS.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Search Course Code, Topic or School
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="e.g. CSC 201, LAW 301, UNILAG, Anatomy..."
                  className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-1 focus:ring-teal-600"
                />
              </div>
            </div>
          </div>

          {/* 100 Level to 500 Level+ Segmented Bar */}
          <div className="pt-2 border-t border-slate-100 space-y-1.5">
            <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Academic Level Segment (100 Level – 500 Level &amp; Beyond)
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {LEVEL_FILTER_TABS.map((lvl) => (
                <button
                  key={lvl.id}
                  type="button"
                  onClick={() => setLevelFilter(lvl.id)}
                  className={`px-3 py-1.5 rounded-md whitespace-nowrap font-semibold transition-colors ${
                    levelFilter === lvl.id
                      ? 'bg-teal-700 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {lvl.label}
                </button>
              ))}
            </div>
          </div>
          {/* Material Format Filter */}
          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto max-w-full">
              {[
                { id: 'all', label: 'All Materials' },
                { id: 'past_questions', label: 'Past Questions' },
                { id: 'notes', label: 'Lecture Notes' },
                { id: 'guides', label: 'Study Guides' },
                { id: 'books', label: 'Textbooks & PDFs' },
              ].map((fmt) => (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => setFormatFilter(fmt.id)}
                  className={`px-3 py-1 rounded-md whitespace-nowrap font-semibold transition-colors ${
                    formatFilter === fmt.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {fmt.label}
                </button>
              ))}
            </div>

            {(schoolFilterId !== 'all' || levelFilter !== 'all' || courseFilter !== 'all' || formatFilter !== 'all' || search.trim()) && (
              <button
                type="button"
                onClick={() => {
                  setSchoolFilterId('all');
                  setLevelFilter('all');
                  setCourseFilter('all');
                  setFormatFilter('all');
                  setSearch('');
                }}
                className="text-xs font-semibold text-teal-700 hover:underline"
              >
                Reset All Filters
              </button>
            )}
          </div>
        </div>

        {subTab === 'materials' ? (
          <>
            {/* Primary Section: School & Course Materials */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    School Notes, Handouts &amp; Course Past Questions ({filteredShared.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Segmented by institution, 100–500 Level+, and faculty/course. Share verified study notes (20+ chars) to earn +25 EDU automatically.
                  </p>
                </div>
              </div>

              {filteredShared.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500 space-y-3">
                  <BookOpen className="w-7 h-7 text-teal-700 mx-auto" />
                  <p className="max-w-md mx-auto leading-relaxed">
                    No materials found for this school, level, or course filter yet. Be the first student or lecturer to contribute notes or past questions and earn <strong className="text-slate-800">+25 EDU</strong>!
                  </p>
                  <button
                    type="button"
                    onClick={openShareModal}
                    className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg font-semibold inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Upload Notes for This Course (+25 EDU)</span>
                  </button>
                </div>
              ) : (
                <div className="responsive-grid-3">
                  {filteredShared.map((item) => {
                    const hasSafeLink = isSafeHttpUrl(item.resourceUrl);
                    return (
                      <div
                        key={item.id}
                        className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 hover:shadow-md transition-shadow flex flex-col justify-between"
                      >
                        <div className="space-y-2.5 text-xs">
                          <div className="flex justify-between items-center gap-2">
                            <span className="font-semibold text-teal-800">{item.category}</span>
                            <span className="px-2 py-0.5 bg-slate-100 text-slate-800 rounded font-mono text-[11px] font-semibold">
                              {item.educationLevel}
                            </span>
                          </div>

                          <h3 className="text-sm font-bold text-slate-900 leading-snug">{item.title}</h3>

                          <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 space-y-1 text-[11px] text-slate-700">
                            <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                              <GraduationCap className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                              <span className="truncate">{item.institutionName || 'Cross-School / General Nigeria'}</span>
                            </div>
                            {item.courseDepartment && (
                              <div>
                                <strong>Department:</strong> {item.courseDepartment}
                              </div>
                            )}
                            <div>
                              <strong>Course:</strong> {item.targetSubject}
                            </div>
                            <div>
                              <strong>Shared By:</strong> {item.authorName}
                            </div>
                          </div>

                          {item.description && (
                            <p className="text-slate-600 line-clamp-3 leading-relaxed">{item.description}</p>
                          )}
                        </div>

                        <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                          <span className="text-slate-600 font-mono tabular-nums">
                            {item.downloadCount.toLocaleString()} {item.downloadCount === 1 ? 'download' : 'downloads'}
                          </span>
                          {hasSafeLink ? (
                            <a
                              href={item.resourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => handleTrackSharedDownload(item, false)}
                              className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-md font-semibold flex items-center gap-1.5"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>Open Link</span>
                            </a>
                          ) : (
                            <button
                              onClick={() => handleTrackSharedDownload(item, true)}
                              disabled={downloadingId === item.id}
                              className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-md font-semibold flex items-center gap-1.5"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Download</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Secondary Section: National Regulatory & JAMB/NUC/WAEC Packs */}
            {filteredOfficial.length > 0 && (
              <section className="space-y-3 pt-6 border-t border-slate-200">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    National Syllabi &amp; Regulatory Packs ({filteredOfficial.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Cross-institution JAMB IBASS, WAEC, and NUC CCMAS reference benchmarks.
                  </p>
                </div>
                <div className="responsive-grid-3">
                  {filteredOfficial.map((res) => {
                    const liveDownloads = metricsMap[res.id] ?? 0;
                    return (
                      <div
                        key={res.id}
                        className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 hover:shadow-md transition-shadow flex flex-col justify-between"
                      >
                        <div className="space-y-3">
                          <div className="flex justify-between items-center text-xs">
                            <span className="font-semibold text-teal-800">{res.category}</span>
                            <span className="text-slate-500 font-mono text-[11px]">{res.fileFormat}</span>
                          </div>

                          <h3 className="text-sm font-bold text-slate-900 leading-snug">{res.title}</h3>

                          <div className="text-xs text-slate-600 space-y-1">
                            <div><strong>Level:</strong> {res.educationLevel}</div>
                            <div><strong>Focus:</strong> {res.targetSubject}</div>
                            <div><strong>Issued By:</strong> {res.verifiedBy}</div>
                          </div>
                        </div>

                        <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                          <span className="text-slate-600 font-mono tabular-nums">
                            {liveDownloads.toLocaleString()} {liveDownloads === 1 ? 'download' : 'downloads'}
                          </span>
                          <button
                            onClick={() => handleDownloadOfficial(res)}
                            disabled={downloadingId === res.id}
                            className="px-3 py-1.5 bg-teal-700 hover:bg-teal-800 text-white rounded-md font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
                          >
                            {downloadingId === res.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Download className="w-3.5 h-3.5" />
                            )}
                            <span>Download</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </>
        ) : (
          /* Material Requests & Bounties Tab */
          <section className="space-y-4">
            <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-4 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong>Bring Materials in Exchange for EDU Rewards:</strong> Fulfill open student requests for specific schools, levels (100L–500L+), or courses to earn locked EDU bounties upon verification.
              </span>
              {isAuthenticated && (
                <span className="font-mono font-bold">Wallet: {eduWallet?.balance ?? 0} EDU</span>
              )}
            </div>

            {filteredRequests.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500 space-y-3">
                <Gift className="w-7 h-7 text-amber-500 mx-auto" />
                <p>No material requests match these filters yet. Need lecture notes or past questions for a specific course? Offer an EDU bounty!</p>
              </div>
            ) : (
              <div className="responsive-grid-3">
                {filteredRequests.map((req) => {
                  const isRequester = isAuthenticated && req.requesterUid === currentUser.id;
                  return (
                    <div
                      key={req.id}
                      className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex flex-col justify-between gap-4 text-xs"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`px-2 py-0.5 rounded font-semibold uppercase text-[10px] ${
                              req.status === 'fulfilled'
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : req.status === 'submitted'
                                ? 'bg-blue-50 text-blue-800 border border-blue-200'
                                : 'bg-amber-50 text-amber-900 border border-amber-200'
                            }`}
                          >
                            {req.status === 'submitted' ? 'Awaiting Review' : req.status}
                          </span>
                          <span className="font-mono font-bold text-amber-800 inline-flex items-center gap-1">
                            <Coins className="w-3.5 h-3.5 text-amber-600" />
                            {req.bountyAmount} EDU
                          </span>
                        </div>

                        <h3 className="text-sm font-bold text-slate-900">{req.title}</h3>
                        <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 space-y-1 text-[11px] text-slate-700">
                          <div><strong>School:</strong> {req.institutionName || 'Any Nigerian School'}</div>
                          <div><strong>Level:</strong> {req.educationLevel}</div>
                          {req.courseDepartment && <div><strong>Course Area:</strong> {req.courseDepartment}</div>}
                          <div><strong>Course Code / Subject:</strong> {req.subject}</div>
                          <div><strong>Requested By:</strong> {req.requesterName}</div>
                        </div>
                        <p className="text-slate-600 leading-relaxed">{req.details}</p>

                        {req.status !== 'open' && req.fulfilledResourceTitle && (
                          <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1 text-[11px]">
                            <div className="font-semibold text-slate-900">
                              Submitted by {req.fulfillerName}: {req.fulfilledResourceTitle}
                            </div>
                            {req.fulfilledNotes && <p className="text-slate-600 line-clamp-2">{req.fulfilledNotes}</p>}
                            {isSafeHttpUrl(req.fulfilledUrl) && (
                              <a
                                href={req.fulfilledUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-teal-700 font-semibold inline-flex items-center gap-1 hover:underline"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>Inspect Submitted Link</span>
                              </a>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="pt-3 border-t border-slate-100 flex flex-wrap gap-2">
                        {req.status === 'open' && !isRequester && (
                          <button
                            onClick={() => {
                              if (!isAuthenticated) {
                                setIsAuthModalOpen(true);
                                return;
                              }
                              setFulfillTarget(req);
                              setFulfillTitle(`${req.subject} — ${req.title}`);
                            }}
                            className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold"
                          >
                            Bring Material &amp; Claim {req.bountyAmount} EDU
                          </button>
                        )}

                        {req.status === 'open' && isRequester && (
                          <span className="text-[11px] text-slate-500">
                            Waiting for a peer contributor to fulfill your request.
                          </span>
                        )}

                        {req.status === 'submitted' && isRequester && (
                          <>
                            <button
                              disabled={processingReqId === req.id}
                              onClick={() => handleReleaseBounty(req)}
                              className="flex-1 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-semibold inline-flex items-center justify-center gap-1 disabled:opacity-50"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Verify &amp; Release {req.bountyAmount} EDU</span>
                            </button>
                            <button
                              disabled={processingReqId === req.id}
                              onClick={() => handleReopenRequest(req.id)}
                              className="px-3 py-2 border border-slate-300 text-slate-700 rounded-lg font-semibold"
                            >
                              Reopen
                            </button>
                          </>
                        )}

                        {req.status === 'fulfilled' && (
                          <span className="text-[11px] font-bold text-emerald-700 inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Bounty Released to {req.fulfillerName}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>

      {/* Share Material Modal */}
      {isShareOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Share School &amp; Course Study Material</h3>
                <p className="text-[11px] text-amber-800 font-semibold">
                  Include helpful notes (20+ chars) to earn +25 EDU automatically.
                </p>
              </div>
              <button onClick={() => setIsShareOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateShared} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Material Title *</label>
                <input
                  type="text"
                  required
                  value={formState.title}
                  onChange={(e) => setFormState((s) => ({ ...s, title: e.target.value }))}
                  placeholder="e.g. UNILAG CSC 201 Data Structures Handout & Past Questions"
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                />
              </div>

              {/* School selector */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                <label className="block font-semibold text-slate-800">
                  Target School / Institution (Leave blank for Cross-School)
                </label>
                <input
                  type="text"
                  value={shareSchoolSearch}
                  onChange={(e) => setShareSchoolSearch(e.target.value)}
                  placeholder="Quick search Nigerian schools..."
                  className="w-full p-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                />
                <select
                  value={formState.institutionId}
                  onChange={(e) => {
                    const inst = publicInstitutions.find((i) => i.id === e.target.value);
                    setFormState((s) => ({
                      ...s,
                      institutionId: inst?.id || '',
                      institutionName: inst?.name || '',
                    }));
                  }}
                  className="w-full p-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                >
                  <option value="">Cross-School / General Nigeria</option>
                  {shareFilteredInstitutions.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.name} {inst.acronym ? `(${inst.acronym})` : ''} — {inst.state}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Academic Level (100L–500L+) *</label>
                  <select
                    value={formState.educationLevel}
                    onChange={(e) => setFormState((s) => ({ ...s, educationLevel: e.target.value }))}
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  >
                    {ACADEMIC_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Material Type</label>
                  <select
                    value={formState.category}
                    onChange={(e) => setFormState((s) => ({ ...s, category: e.target.value }))}
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  >
                    <option value="Lecture Notes">Lecture Notes</option>
                    <option value="Past Questions">Past Questions</option>
                    <option value="Course Handout">Course Handout</option>
                    <option value="Lab Manual / Practical">Lab Manual / Practical</option>
                    <option value="Course Syllabus">Course Syllabus</option>
                    <option value="JAMB / Post-UTME Prep">JAMB / Post-UTME Prep</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Faculty / Course Department *</label>
                  <select
                    value={formState.courseDepartment}
                    onChange={(e) => setFormState((s) => ({ ...s, courseDepartment: e.target.value }))}
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  >
                    {COURSE_DEPARTMENTS.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Course Code &amp; Topic *</label>
                  <input
                    type="text"
                    required
                    value={formState.targetSubject}
                    onChange={(e) => setFormState((s) => ({ ...s, targetSubject: e.target.value }))}
                    placeholder="e.g. LAW 201 — Contract Law, MEE 301"
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">External Study Document Link (Optional HTTPS URL)</label>
                <input
                  type="url"
                  value={formState.resourceUrl}
                  onChange={(e) => setFormState((s) => ({ ...s, resourceUrl: e.target.value }))}
                  placeholder="https://drive.google.com/..."
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Summary / Key Notes (min 20 characters) *</label>
                <textarea
                  rows={4}
                  required
                  minLength={20}
                  value={formState.description}
                  onChange={(e) => setFormState((s) => ({ ...s, description: e.target.value }))}
                  placeholder="Paste key formulas, case citations, course outline, or solved past questions..."
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsShareOpen(false)}
                  className="px-3.5 py-1.5 border border-slate-300 rounded-md text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 bg-teal-700 text-white rounded-md font-semibold disabled:opacity-50"
                >
                  {submitting ? 'Publishing...' : 'Publish & Earn +25 EDU'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Request Material with EDU Bounty Modal */}
      {isReqModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Request School / Course Material with EDU Bounty</h3>
                <p className="text-[11px] text-slate-500">Wallet Balance: {eduWallet?.balance ?? 0} EDU</p>
              </div>
              <button onClick={() => setIsReqModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateRequest} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Material Needed *</label>
                <input
                  type="text"
                  required
                  value={reqForm.title}
                  onChange={(e) => setReqForm((s) => ({ ...s, title: e.target.value }))}
                  placeholder="e.g. OAU MEE 304 Thermodynamics Past Questions (2019-2025)"
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                />
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                <label className="block font-semibold text-slate-800">Target School (Optional)</label>
                <input
                  type="text"
                  value={reqSchoolSearch}
                  onChange={(e) => setReqSchoolSearch(e.target.value)}
                  placeholder="Search Nigerian schools..."
                  className="w-full p-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                />
                <select
                  value={reqForm.institutionId}
                  onChange={(e) => {
                    const inst = publicInstitutions.find((i) => i.id === e.target.value);
                    setReqForm((s) => ({
                      ...s,
                      institutionId: inst?.id || '',
                      institutionName: inst?.name || '',
                    }));
                  }}
                  className="w-full p-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                >
                  <option value="">Any Nigerian School / Cross-School</option>
                  {reqFilteredInstitutions.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.name} {inst.acronym ? `(${inst.acronym})` : ''} — {inst.state}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Academic Level *</label>
                  <select
                    value={reqForm.educationLevel}
                    onChange={(e) => setReqForm((s) => ({ ...s, educationLevel: e.target.value }))}
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  >
                    {ACADEMIC_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Course Department *</label>
                  <select
                    value={reqForm.courseDepartment}
                    onChange={(e) => setReqForm((s) => ({ ...s, courseDepartment: e.target.value }))}
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  >
                    {COURSE_DEPARTMENTS.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Course Code / Specific Subject *</label>
                <input
                  type="text"
                  required
                  value={reqForm.subject}
                  onChange={(e) => setReqForm((s) => ({ ...s, subject: e.target.value }))}
                  placeholder="e.g. MEE 304 / GST 102 / LAW 301"
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Reward Bounty (10 – 500 EDU) *</label>
                <div className="flex flex-wrap gap-1.5">
                  {[15, 25, 50, 100].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      disabled={amt > (eduWallet?.balance ?? 0)}
                      onClick={() => setReqForm((s) => ({ ...s, bountyAmount: amt }))}
                      className={`px-3 py-1 rounded border font-mono font-semibold disabled:opacity-40 ${
                        reqForm.bountyAmount === amt
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      {amt} EDU
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">What Exactly Do You Need? *</label>
                <textarea
                  rows={3}
                  required
                  value={reqForm.details}
                  onChange={(e) => setReqForm((s) => ({ ...s, details: e.target.value }))}
                  placeholder="Describe the semester, lecturer topics, or solved past questions needed..."
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsReqModalOpen(false)}
                  className="px-3.5 py-1.5 border border-slate-300 rounded-md text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={reqSubmitting || reqForm.bountyAmount > (eduWallet?.balance ?? 0)}
                  className="px-4 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-md font-semibold disabled:opacity-50"
                >
                  {reqSubmitting ? 'Posting...' : `Lock ${reqForm.bountyAmount} EDU & Post Request`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Fulfill Request Modal */}
      {fulfillTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex justify-between items-center border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Fulfill Request (+{fulfillTarget.bountyAmount} EDU)
                </h3>
                <p className="text-[11px] text-slate-500">
                  {fulfillTarget.institutionName ? `${fulfillTarget.institutionName} · ` : ''}
                  {fulfillTarget.educationLevel} · {fulfillTarget.subject}
                </p>
              </div>
              <button onClick={() => setFulfillTarget(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleFulfillRequest} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Material Title *</label>
                <input
                  type="text"
                  required
                  value={fulfillTitle}
                  onChange={(e) => setFulfillTitle(e.target.value)}
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">HTTPS Document Link (Optional)</label>
                <input
                  type="url"
                  value={fulfillUrl}
                  onChange={(e) => setFulfillUrl(e.target.value)}
                  placeholder="https://drive.google.com/..."
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Study Notes / Solution Content *</label>
                <textarea
                  rows={4}
                  required
                  minLength={10}
                  value={fulfillNotes}
                  onChange={(e) => setFulfillNotes(e.target.value)}
                  placeholder="Provide the detailed study notes, past question answers, or summary..."
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setFulfillTarget(null)}
                  className="px-3.5 py-1.5 border border-slate-300 rounded-md text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={fulfillSubmitting}
                  className="px-4 py-1.5 bg-teal-700 text-white rounded-md font-semibold disabled:opacity-50"
                >
                  {fulfillSubmitting ? 'Submitting...' : 'Submit Material for Verification'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
