import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LEARNING_COURSES, PRACTICE_QUIZZES } from '../data/learningData';
import { useApp } from '../context/AppContext';
import type {
  MeRewardClaimPreviewResponse,
  MeRewardClaimVerifyResponse,
  MeRewardRegistryStatus,
  RewardActivityKind,
} from '../types';
import {
  fetchRewardRegistryStatus,
  validateRewardClaimPreview,
  verifyRewardClaimOnChain,
} from '../services/mePassWalletService';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  FileCheck2,
  Info,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react';

function truncateHex(val?: string | null, start = 10, end = 8): string {
  if (!val) return '—';
  if (val.length <= start + end + 3) return val;
  return `${val.slice(0, start)}...${val.slice(-end)}`;
}

const CONTRIBUTION_KINDS: Array<{ kind: RewardActivityKind; label: string; defaultSlug: string }> = [
  {
    kind: 'verified_learning_contribution',
    label: 'Verified Learning Contribution (25 EDU)',
    defaultSlug: 'verified-note-2026',
  },
  {
    kind: 'educational_resource_contribution',
    label: 'Educational Resource Contribution (30 EDU)',
    defaultSlug: 'resource-jamb-pack',
  },
  {
    kind: 'community_participation',
    label: 'Community Participation Milestone (15 EDU)',
    defaultSlug: 'community-study-helper',
  },
  {
    kind: 'academic_achievement',
    label: 'Academic Achievement Distinction (50 EDU)',
    defaultSlug: 'dean-honour-roll',
  },
];

export const MeRewardRegistryCard: React.FC = () => {
  const { currentUser, isAuthenticated, userCertificates, showToast } = useApp();

  const [registryStatus, setRegistryStatus] = useState<MeRewardRegistryStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [showBlockingDetails, setShowBlockingDetails] = useState(false);

  const [previewKind, setPreviewKind] = useState<RewardActivityKind>('course_completion');
  const [selectedCourseId, setSelectedCourseId] = useState<string>(
    () => userCertificates[0]?.courseId || LEARNING_COURSES[0]?.id || 'course-jamb-mastery'
  );
  const [selectedQuizId, setSelectedQuizId] = useState<string>(
    () => PRACTICE_QUIZZES[0]?.id || 'quiz-quantitative-math'
  );
  const [contributionSlug, setContributionSlug] = useState<string>('verified-note-2026');

  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewResult, setPreviewResult] = useState<MeRewardClaimPreviewResponse | null>(null);

  const [verifyClaimIdInput, setVerifyClaimIdInput] = useState<string>('');
  const [verifyLoading, setVerifyLoading] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifyResult, setVerifyResult] = useState<MeRewardClaimVerifyResponse | null>(null);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const certifiedCourseIds = useMemo(
    () => new Set(userCertificates.map((c) => c.courseId)),
    [userCertificates]
  );

  useEffect(() => {
    if (userCertificates.length > 0 && !certifiedCourseIds.has(selectedCourseId)) {
      setSelectedCourseId(userCertificates[0].courseId);
    }
  }, [userCertificates, certifiedCourseIds, selectedCourseId]);

  const activeActivityId = useMemo(() => {
    if (previewKind === 'course_completion') return selectedCourseId;
    if (previewKind === 'quiz_completion') return selectedQuizId;
    return contributionSlug.trim();
  }, [previewKind, selectedCourseId, selectedQuizId, contributionSlug]);

  const loadRegistryStatus = useCallback(async () => {
    setStatusLoading(true);
    setStatusError(null);
    try {
      const status = await fetchRewardRegistryStatus();
      setRegistryStatus(status);
    } catch (err) {
      setStatusError(
        err instanceof Error ? err.message : 'Unable to fetch Reward Registry status.'
      );
    } finally {
      setStatusLoading(false);
    }
  }, []);

  const runClaimVerify = useCallback(async (claimIdToCheck: string) => {
    const cleaned = claimIdToCheck.trim();
    if (!cleaned) {
      setVerifyError('Enter or preview a 66-character 0x... deterministic claimId to verify.');
      return;
    }
    setVerifyLoading(true);
    setVerifyError(null);
    try {
      const res = await verifyRewardClaimOnChain(cleaned);
      setVerifyResult(res);
      if (res.status === 'invalid_claim_id' && res.error) {
        setVerifyError(res.error);
      }
    } catch (err) {
      setVerifyResult(null);
      setVerifyError(
        err instanceof Error ? err.message : 'Unable to verify claim on Meta Earth RPC.'
      );
    } finally {
      setVerifyLoading(false);
    }
  }, []);

  const runClaimPreview = useCallback(
    async (kindOverride?: RewardActivityKind, idOverride?: string) => {
      if (!isAuthenticated) {
        setPreviewError('Sign in with Google to generate a server-validated reward eligibility preview.');
        return;
      }
      const targetKind = kindOverride || previewKind;
      const targetId = (idOverride ?? activeActivityId).trim();
      if (!targetId) {
        setPreviewError('Select or enter an educational activity identifier.');
        return;
      }

      setPreviewLoading(true);
      setPreviewError(null);
      try {
        const res = await validateRewardClaimPreview({
          activityKind: targetKind,
          activityId: targetId,
        });
        setPreviewResult(res);
        if (res.claimPreview?.claimId) {
          setVerifyClaimIdInput(res.claimPreview.claimId);
          void runClaimVerify(res.claimPreview.claimId);
        }
      } catch (err) {
        setPreviewResult(null);
        setPreviewError(
          err instanceof Error ? err.message : 'Unable to validate reward claim preview.'
        );
      } finally {
        setPreviewLoading(false);
      }
    },
    [isAuthenticated, previewKind, activeActivityId, runClaimVerify]
  );

  const initialPreviewUserRef = useRef<string | null>(null);

  useEffect(() => {
    void loadRegistryStatus();
  }, [loadRegistryStatus]);

  useEffect(() => {
    if (isAuthenticated && currentUser.id && currentUser.id !== 'guest-visitor') {
      if (initialPreviewUserRef.current !== currentUser.id) {
        initialPreviewUserRef.current = currentUser.id;
        void runClaimPreview();
      }
    } else {
      initialPreviewUserRef.current = null;
      setPreviewResult(null);
      setVerifyResult(null);
    }
  }, [isAuthenticated, currentUser.id, runClaimPreview]);

  const handleCopy = async (key: string, value?: string | null) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      showToast('Could not copy value to clipboard.', 'warning');
    }
  };

  const preview = previewResult?.claimPreview;

  // Explicit 4-state clarity required by Phase C.5
  const eligibilityState = useMemo(() => {
    if (!preview) {
      return {
        label: 'Not previewed yet',
        tone: 'slate' as const,
        detail: 'Select an academy course, quiz, or contribution to compute deterministic eligibility.',
      };
    }
    if (preview.activityCompleted && preview.proofTrustLevel === 'server_attested') {
      return {
        label: 'Eligible for preview',
        tone: 'emerald' as const,
        detail: `Server-attested completion verified (${preview.attestationSummary?.scorePercent ?? 100}%). Deterministic claimId ready for registry preview.`,
      };
    }
    if (preview.proofTrustLevel === 'legacy_unattested_client_record') {
      return {
        label: 'Re-attestation required',
        tone: 'amber' as const,
        detail:
          'A legacy client-side record exists, but on-chain registry eligibility strictly requires server-graded assessment submission.',
      };
    }
    return {
      label: 'Activity not completed',
      tone: 'slate' as const,
      detail: preview.activityVerificationNote,
    };
  }, [preview]);

  const deploymentState = useMemo(() => {
    if (!registryStatus) {
      return {
        label: 'Checking deployment...',
        tone: 'slate' as const,
      };
    }
    if (registryStatus.deployed && registryStatus.contractAddress) {
      return {
        label: 'Deployed on ME Testnet',
        tone: 'emerald' as const,
      };
    }
    return {
      label: 'Awaiting deployment',
      tone: 'amber' as const,
    };
  }, [registryStatus]);

  const onChainIssuanceState = useMemo(() => {
    if (verifyResult?.verified && verifyResult.claim) {
      return {
        label: 'Confirmed on-chain',
        tone: 'emerald' as const,
        detail: `Verified in EduSphereRewardRegistry at ${truncateHex(verifyResult.contractAddress)}`,
      };
    }
    return {
      label: 'Not issued on-chain',
      tone: 'slate' as const,
      detail:
        verifyResult?.message ||
        'No on-chain claim transaction has been issued or confirmed for this activity.',
    };
  }, [verifyResult]);

  return (
    <section
      aria-labelledby="me-reward-registry-readiness-heading"
      className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm"
    >
      {/* Header Bar */}
      <div className="bg-slate-900 text-white px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800">
        <div className="space-y-0.5">
          <div className="text-[11px] font-semibold text-teal-400 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>
              Non-Financial Academic Registry ·{' '}
              {registryStatus?.targetNetwork.cosmosChainId || 'mechain_400-1'} (EVM Chain{' '}
              {registryStatus?.targetNetwork.evmChainId ?? 400})
            </span>
          </div>
          <h2
            id="me-reward-registry-readiness-heading"
            className="text-base sm:text-lg font-bold tracking-tight text-white"
          >
            Reward Registry Readiness &amp; Claim Preview
          </h2>
        </div>

        <button
          type="button"
          onClick={() => {
            void loadRegistryStatus();
            if (isAuthenticated) {
              void runClaimPreview();
            }
          }}
          disabled={statusLoading || previewLoading}
          className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 disabled:opacity-60 whitespace-nowrap shrink-0 self-start sm:self-center"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${statusLoading || previewLoading ? 'animate-spin' : ''}`}
          />
          <span>Refresh Registry</span>
        </button>
      </div>

      <div className="p-5 sm:p-6 space-y-5 text-xs">
        {statusError && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-900 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{statusError}</span>
            </div>
            <button
              type="button"
              onClick={() => void loadRegistryStatus()}
              className="px-2.5 py-1 bg-red-700 text-white rounded text-[11px] font-semibold whitespace-nowrap shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {/* Registry Status Summary Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
            <div className="text-[11px] text-slate-500 font-medium">Contract Compilation</div>
            <div className="font-bold text-slate-900 flex items-center gap-1.5">
              {registryStatus?.compiled ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              )}
              <span>
                {registryStatus
                  ? registryStatus.compiled
                    ? 'Compiled Ready'
                    : 'Not Compiled'
                  : 'Checking...'}
              </span>
            </div>
            <div className="text-[11px] text-slate-500 font-mono tabular-nums">
              {registryStatus
                ? `Solidity ${registryStatus.compilerVersion} · ${registryStatus.evmVersion}`
                : 'EduSphereRewardRegistry.sol'}
            </div>
          </div>

          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
            <div className="text-[11px] text-slate-500 font-medium">Deployment Status</div>
            <div
              className={`font-bold flex items-center gap-1.5 ${
                deploymentState.tone === 'emerald'
                  ? 'text-emerald-700'
                  : deploymentState.tone === 'amber'
                    ? 'text-amber-800'
                    : 'text-slate-700'
              }`}
            >
              {deploymentState.tone === 'emerald' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <Clock className="w-4 h-4 shrink-0" />
              )}
              <span>{deploymentState.label}</span>
            </div>
            <div className="text-[11px] text-slate-500 font-mono truncate">
              {registryStatus?.deployed && registryStatus.contractAddress ? (
                registryStatus.explorerContractUrl ? (
                  <a
                    href={registryStatus.explorerContractUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-teal-700 hover:underline inline-flex items-center gap-1"
                  >
                    <span>{truncateHex(registryStatus.contractAddress)}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                ) : (
                  truncateHex(registryStatus.contractAddress)
                )
              ) : (
                'No contract address published'
              )}
            </div>
          </div>

          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
            <div className="text-[11px] text-slate-500 font-medium">Target Network</div>
            <div className="font-bold text-slate-900 font-mono tabular-nums">
              {registryStatus?.targetNetwork.cosmosChainId || 'mechain_400-1'}
            </div>
            <div className="text-[11px] text-slate-500 font-mono tabular-nums">
              EVM ID {registryStatus?.targetNetwork.evmChainId ?? 400} · RPC{' '}
              {registryStatus?.targetNetwork.evmRpcConfigured ? 'Configured' : 'Not configured'}
            </div>
          </div>

          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
            <div className="text-[11px] text-slate-500 font-medium">Live On-Chain Issuance</div>
            <div
              className={`font-bold flex items-center gap-1.5 ${
                registryStatus?.issuerArchitecture.liveIssuanceEnabled
                  ? 'text-emerald-700'
                  : 'text-slate-800'
              }`}
            >
              {registryStatus?.issuerArchitecture.liveIssuanceEnabled ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <Lock className="w-4 h-4 text-slate-500 shrink-0" />
              )}
              <span>
                {registryStatus?.issuerArchitecture.liveIssuanceEnabled
                  ? 'Issuance Enabled'
                  : 'Disabled (Preview Only)'}
              </span>
            </div>
            <div className="text-[11px] text-slate-500">
              Locks:{' '}
              <span className="font-mono">
                {registryStatus?.issuerArchitecture.claimLockPersistenceMode ===
                'firestore_atomic_transactions'
                  ? 'Firestore atomic'
                  : 'In-memory only'}
              </span>
            </div>
          </div>
        </div>

        {/* Clean Unboxed Architecture & Blocking Summary */}
        {registryStatus && (
          <div className="border-t border-b border-slate-100 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-slate-600">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-semibold text-slate-800">{registryStatus.contractName}</span>
              <span aria-hidden="true">·</span>
              <span>Non-ERC20 Registry</span>
              <span aria-hidden="true">·</span>
              <span>Zero Monetary Value</span>
              <span aria-hidden="true">·</span>
              <span>Proof Authority: Server-Attested Only</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">
                Identity: {registryStatus.privacyControls.activeIdentityVersion} (
                {registryStatus.privacyControls.uidPrivacySaltConfigured
                  ? 'HMAC salt active'
                  : 'preview salt'}
                )
              </span>
            </div>

            {registryStatus.issuerArchitecture.blockingReasons.length > 0 && (
              <button
                type="button"
                onClick={() => setShowBlockingDetails((prev) => !prev)}
                className="text-teal-700 hover:text-teal-900 font-semibold whitespace-nowrap shrink-0 self-start sm:self-center"
              >
                {showBlockingDetails
                  ? 'Hide Readiness Blockers'
                  : `View ${registryStatus.issuerArchitecture.blockingReasons.length} Readiness Blockers`}
              </button>
            )}
          </div>
        )}

        {showBlockingDetails && registryStatus && (
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-1.5 text-[11px] text-slate-700">
            <div className="font-semibold text-slate-900">
              Active Pre-Deployment Safeguards ({registryStatus.issuerArchitecture.blockingReasons.length})
            </div>
            <ul className="list-disc pl-4 space-y-1">
              {registryStatus.issuerArchitecture.blockingReasons.map((reason, idx) => (
                <li key={idx}>{reason}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Interactive Reward Eligibility Preview */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <FileCheck2 className="w-4 h-4 text-teal-700 shrink-0" />
                <span>Reward Eligibility Preview (Server-Validated)</span>
              </h3>
              <p className="text-[11px] text-slate-600">
                Inspect server-computed eligibility, deterministic <span className="font-mono">claimId</span>, and authoritative registry units without broadcasting any blockchain transaction.
              </p>
            </div>
            <span className="text-[11px] font-mono text-slate-500 whitespace-nowrap shrink-0">
              issuanceExecuted: false
            </span>
          </div>

          {/* Activity Selector Controls */}
          <div className="space-y-3">
            <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
              {[
                { id: 'course_completion' as const, label: 'Academy Courses' },
                { id: 'quiz_completion' as const, label: 'Practice Quizzes' },
                { id: 'verified_learning_contribution' as const, label: 'Contributions' },
              ].map((tab) => {
                const isActive =
                  tab.id === 'verified_learning_contribution'
                    ? previewKind !== 'course_completion' && previewKind !== 'quiz_completion'
                    : previewKind === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setPreviewKind(tab.id);
                      if (tab.id === 'course_completion') {
                        void runClaimPreview('course_completion', selectedCourseId);
                      } else if (tab.id === 'quiz_completion') {
                        void runClaimPreview('quiz_completion', selectedQuizId);
                      } else {
                        void runClaimPreview('verified_learning_contribution', contributionSlug);
                      }
                    }}
                    className={`px-3 py-1.5 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              {previewKind === 'course_completion' && (
                <select
                  aria-label="Select EduSphere course for claim preview"
                  value={selectedCourseId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setSelectedCourseId(nextId);
                    void runClaimPreview('course_completion', nextId);
                  }}
                  className="flex-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                >
                  {LEARNING_COURSES.map((course) => (
                    <option key={course.id} value={course.id}>
                      {certifiedCourseIds.has(course.id) ? '[Earned] ' : ''}
                      {course.title} (+{course.rewardEdu} EDU)
                    </option>
                  ))}
                </select>
              )}

              {previewKind === 'quiz_completion' && (
                <select
                  aria-label="Select EduSphere practice quiz for claim preview"
                  value={selectedQuizId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setSelectedQuizId(nextId);
                    void runClaimPreview('quiz_completion', nextId);
                  }}
                  className="flex-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                >
                  {PRACTICE_QUIZZES.map((quiz) => (
                    <option key={quiz.id} value={quiz.id}>
                      {quiz.title} (+{quiz.rewardEdu} EDU)
                    </option>
                  ))}
                </select>
              )}

              {previewKind !== 'course_completion' && previewKind !== 'quiz_completion' && (
                <div className="flex-1 flex flex-col sm:flex-row gap-2">
                  <select
                    aria-label="Select contribution reward category"
                    value={previewKind}
                    onChange={(e) => {
                      const nextKind = e.target.value as RewardActivityKind;
                      const def = CONTRIBUTION_KINDS.find((c) => c.kind === nextKind);
                      setPreviewKind(nextKind);
                      if (def) setContributionSlug(def.defaultSlug);
                    }}
                    className="sm:w-64 px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  >
                    {CONTRIBUTION_KINDS.map((c) => (
                      <option key={c.kind} value={c.kind}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={contributionSlug}
                    onChange={(e) => setContributionSlug(e.target.value)}
                    placeholder="Opaque activity slug (e.g. verified-note-2026)"
                    className="flex-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              )}

              <button
                type="button"
                onClick={() => void runClaimPreview()}
                disabled={previewLoading || !isAuthenticated}
                className="px-4 py-2 bg-teal-700 hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-500 text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
              >
                {previewLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ShieldCheck className="w-3.5 h-3.5" />
                )}
                <span>Validate Preview</span>
              </button>
            </div>
          </div>

          {previewError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-[11px] text-red-900">
              {previewError}
            </div>
          )}

          {/* 3-Stage Explicit State Readout + Preview Metadata */}
          {preview && (
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
              {/* Explicit Distinction Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pb-3 border-b border-slate-100">
                <div className="space-y-0.5">
                  <div className="text-[10px] font-medium text-slate-500">1. Eligibility</div>
                  <div
                    className={`font-bold flex items-center gap-1.5 ${
                      eligibilityState.tone === 'emerald'
                        ? 'text-emerald-700'
                        : eligibilityState.tone === 'amber'
                          ? 'text-amber-700'
                          : 'text-slate-700'
                    }`}
                  >
                    {eligibilityState.tone === 'emerald' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{eligibilityState.label}</span>
                  </div>
                </div>

                <div className="space-y-0.5">
                  <div className="text-[10px] font-medium text-slate-500">2. Contract Status</div>
                  <div
                    className={`font-bold flex items-center gap-1.5 ${
                      deploymentState.tone === 'emerald' ? 'text-emerald-700' : 'text-amber-800'
                    }`}
                  >
                    {deploymentState.tone === 'emerald' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{deploymentState.label}</span>
                  </div>
                </div>

                <div className="space-y-0.5">
                  <div className="text-[10px] font-medium text-slate-500">3. Blockchain Issuance</div>
                  <div
                    className={`font-bold flex items-center gap-1.5 ${
                      onChainIssuanceState.tone === 'emerald'
                        ? 'text-emerald-700'
                        : 'text-slate-700'
                    }`}
                  >
                    {onChainIssuanceState.tone === 'emerald' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <Info className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    )}
                    <span>{onChainIssuanceState.label}</span>
                  </div>
                </div>
              </div>

              {/* Preview Details Table-like Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2.5 text-[11px]">
                <div>
                  <span className="text-slate-500">Activity:</span>{' '}
                  <strong className="text-slate-900">{preview.activityTitle}</strong>{' '}
                  <span className="font-mono text-slate-500">({preview.canonicalActivityId})</span>
                </div>

                <div className="tabular-nums">
                  <span className="text-slate-500">Server-Authoritative Units:</span>{' '}
                  <strong className="font-mono text-teal-700">
                    {preview.serverAuthoritativeRewardUnits} {preview.unitLabel}
                  </strong>
                </div>

                <div className="flex items-center justify-between gap-2 sm:col-span-2">
                  <div className="min-w-0">
                    <span className="text-slate-500">Deterministic Claim ID:</span>{' '}
                    <strong className="font-mono text-slate-900 break-all">{preview.claimId}</strong>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopy('claimId', preview.claimId)}
                    className="text-slate-500 hover:text-teal-700 shrink-0"
                    title="Copy deterministic claimId"
                  >
                    {copiedKey === 'claimId' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                <div>
                  <span className="text-slate-500">Proof Trust Level:</span>{' '}
                  <strong className="font-mono text-slate-900">{preview.proofTrustLevel}</strong>
                  {preview.attestationSummary && (
                    <span className="text-slate-500 font-mono">
                      {' '}
                      · Score {preview.attestationSummary.scorePercent}%
                    </span>
                  )}
                </div>

                <div>
                  <span className="text-slate-500">Recipient Wallet Binding:</span>{' '}
                  <strong className="font-mono text-slate-900">
                    {preview.walletSessionConnected && preview.recipientEvmAddress
                      ? truncateHex(preview.recipientEvmAddress, 8, 6)
                      : 'Not connected in session'}
                  </strong>
                </div>

                <div className="sm:col-span-2">
                  <span className="text-slate-500">Pseudonymous Identity Hash ({preview.identityVersion}):</span>{' '}
                  <span className="font-mono text-slate-800">{truncateHex(preview.studentUidHash, 14, 10)}</span>
                </div>
              </div>

              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-700 leading-relaxed">
                {eligibilityState.detail}
              </div>
            </div>
          )}
        </div>

        {/* Claim Verification Lookup (GET /api/me/rewards/verify-claim) */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              On-Chain Claim Verification Lookup
            </h3>
            <p className="text-[11px] text-slate-600">
              Query <span className="font-mono">EduSphereRewardRegistry.verifyClaim(claimId)</span> on Meta Earth Testnet. Verified claim records and contract references appear only after contract deployment and confirmed minting.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runClaimVerify(verifyClaimIdInput);
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <input
              type="text"
              value={verifyClaimIdInput}
              onChange={(e) => setVerifyClaimIdInput(e.target.value)}
              placeholder="Enter 0x... 64-hex-character claimId"
              className="flex-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
            <button
              type="submit"
              disabled={verifyLoading}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {verifyLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Search className="w-3.5 h-3.5" />
              )}
              <span>Verify Claim Status</span>
            </button>
          </form>

          {verifyError && (
            <div className="p-2.5 bg-red-50 border border-red-200 text-red-800 rounded-lg text-[11px]">
              {verifyError}
            </div>
          )}

          {verifyResult && verifyResult.status !== 'invalid_claim_id' && (
            <div className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-2 text-[11px]">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <div className="font-bold flex items-center gap-1.5">
                  {verifyResult.status === 'verified' ? (
                    <span className="text-emerald-700 inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Confirmed on-chain</span>
                    </span>
                  ) : verifyResult.status === 'contract_not_deployed' ? (
                    <span className="text-amber-800 inline-flex items-center gap-1.5">
                      <Clock className="w-4 h-4 shrink-0" />
                      <span>Awaiting deployment · Not issued on-chain</span>
                    </span>
                  ) : verifyResult.status === 'not_found' ? (
                    <span className="text-slate-700 inline-flex items-center gap-1.5">
                      <Info className="w-4 h-4 text-slate-500 shrink-0" />
                      <span>Not issued on-chain</span>
                    </span>
                  ) : (
                    <span className="text-red-700 inline-flex items-center gap-1.5">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>Verification unavailable ({verifyResult.status})</span>
                    </span>
                  )}
                </div>

                {verifyResult.deployed && verifyResult.contractAddress && (
                  <span className="font-mono text-slate-500">
                    Contract: {truncateHex(verifyResult.contractAddress)}
                  </span>
                )}
              </div>

              <p className="text-slate-700">
                {verifyResult.message ||
                  verifyResult.error ||
                  (verifyResult.verified
                    ? 'Claim record verified directly from EduSphereRewardRegistry smart contract.'
                    : 'No on-chain claim record found for this claimId on the registry contract.')}
              </p>

              {/* Show verified on-chain fields ONLY when legitimately verified on-chain */}
              {verifyResult.verified && verifyResult.claim && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 font-mono text-slate-700">
                  <div className="sm:col-span-2 break-all">
                    <span className="text-slate-500">Claim ID:</span>{' '}
                    <strong className="text-slate-900">{verifyResult.claim.claimId}</strong>
                  </div>
                  <div className="break-all">
                    <span className="text-slate-500">Recipient:</span>{' '}
                    <strong className="text-slate-900">{verifyResult.claim.recipient}</strong>
                  </div>
                  <div className="tabular-nums">
                    <span className="text-slate-500">Units:</span>{' '}
                    <strong className="text-teal-700">{verifyResult.claim.rewardUnits} EDU</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Activity:</span>{' '}
                    <strong>{verifyResult.claim.activityId}</strong>
                  </div>
                  <div className="tabular-nums">
                    <span className="text-slate-500">Claimed At:</span>{' '}
                    <strong>{verifyResult.claim.claimedAt}</strong>
                  </div>
                  <div className="sm:col-span-2 break-all">
                    <span className="text-slate-500">Authorized Issuer:</span>{' '}
                    <strong>{verifyResult.claim.issuer}</strong>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
