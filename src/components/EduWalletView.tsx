import React, { useEffect, useState } from 'react';
import { REWARD_CATALOG } from '../data/learningData';
import { EduLedgerTransaction, RewardCatalogItem, RewardRedemption } from '../types';
import { useApp } from '../context/AppContext';
import {
  subscribeEduLedger,
  subscribeUserRedemptions,
  redeemRewardInFirestore,
} from '../services/eduRewardsService';
import { MeIdentitySection } from './MeIdentitySection';
import { MeRewardRegistryCard } from './MeRewardRegistryCard';
import {
  Coins,
  Gift,
  ArrowUpRight,
  ArrowDownRight,
  BookOpen,
  MessageSquare,
  FileText,
  ShieldCheck,
  Sparkles,
  LogIn,
  Loader2,
  CheckCircle2,
  Download,
} from 'lucide-react';

function downloadRedemptionDeliverable(redemption: RewardRedemption) {
  const lines = [
    `EDUSPHERE NIGERIA — REWARD REDEMPTION PASS`,
    `================================================`,
    `Reward: ${redemption.rewardTitle}`,
    `Redemption Code: ${redemption.redemptionCode}`,
    `Cost: ${redemption.costEdu} EDU`,
    `Redeemed At: ${redemption.redeemedAt}`,
    ``,
    `Included Academic Deliverable Summary:`,
    `- Verify all UTME / Post-UTME combinations via JAMB IBASS.`,
    `- 5.0 CGPA Formula: Sum(Unit * GradePoint) / Total Credit Units.`,
    `- Keep this pass code for upcoming Phase 3 MePass recognition.`,
  ].join('\n');

  const blob = new Blob([lines], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `edusphere-reward-${redemption.redemptionCode}.txt`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const SOURCE_LABELS: Record<EduLedgerTransaction['sourceType'], string> = {
  course_certificate: 'Course Certificate Earned',
  quiz_completion: 'Practice Quiz Passed',
  resource_contribution: 'Study Material Shared',
  question_bounty_lock: 'Q&A Bounty Locked',
  question_bounty_payout: 'Solution Bounty Won',
  resource_bounty_lock: 'Material Request Bounty Locked',
  resource_bounty_payout: 'Material Request Fulfilled',
  reward_redemption: 'Reward Redeemed',
};

export const EduWalletView: React.FC = () => {
  const {
    currentUser,
    isAuthenticated,
    setIsAuthModalOpen,
    eduWallet,
    userCertificates,
    setCurrentTab,
    showToast,
  } = useApp();

  const [ledger, setLedger] = useState<EduLedgerTransaction[]>([]);
  const [redemptions, setRedemptions] = useState<RewardRedemption[]>([]);
  const [redeemingId, setRedeemingId] = useState<string | null>(null);
  const [rewardCategory, setRewardCategory] = useState<string>('all');
  const [ledgerFilter, setLedgerFilter] = useState<'all' | 'credit' | 'debit'>('all');

  useEffect(() => {
    if (!isAuthenticated || !currentUser.id || currentUser.id === 'guest-visitor') {
      setLedger([]);
      setRedemptions([]);
      return;
    }
    const unsubL = subscribeEduLedger(currentUser.id, setLedger);
    const unsubR = subscribeUserRedemptions(currentUser.id, setRedemptions);
    return () => {
      unsubL();
      unsubR();
    };
  }, [isAuthenticated, currentUser.id]);

  const handleRedeem = async (item: RewardCatalogItem) => {
    if (!isAuthenticated) {
      setIsAuthModalOpen(true);
      return;
    }
    setRedeemingId(item.id);
    try {
      const rec = await redeemRewardInFirestore(item, currentUser.id);
      showToast(`Redeemed "${item.title}"! Code: ${rec.redemptionCode}`, 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to redeem reward right now.', 'warning');
    } finally {
      setRedeemingId(null);
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="view-shell">
        <div className="app-container max-w-2xl mx-auto">
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4 shadow-sm">
            <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center mx-auto">
              <Coins className="w-6 h-6" />
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
              Edu Token (EDU) Wallet &amp; Rewards Hub
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-md mx-auto">
              Sign in with Google to earn EDU tokens from courses, quizzes, study material uploads, and peer Q&amp;A solutions, then exchange tokens for academic packs and bounties.
            </p>
            <div className="pt-2 flex flex-wrap justify-center gap-3">
              <button
                onClick={() => setIsAuthModalOpen(true)}
                className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold rounded-lg inline-flex items-center gap-2"
              >
                <LogIn className="w-4 h-4 text-teal-400" />
                <span>Sign In with Google</span>
              </button>
              <button
                onClick={() => setCurrentTab('academy')}
                className="px-5 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-semibold rounded-lg"
              >
                Explore Learning Academy
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const balance = eduWallet?.balance ?? 0;

  return (
    <div className="view-shell">
      <div className="app-container view-stack">
        {/* Hero Wallet Overview */}
        <section className="hero-card-centered">
          <div className="flex items-center justify-center flex-wrap gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300">
            <Coins className="w-4 h-4" />
            <span>EduSphere Rewards Economy · Provisional Off-Chain Demo Ledger</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight">
            {balance.toLocaleString()} EDU Available
          </h1>
          <p className="text-sm text-slate-300 max-w-2xl mx-auto leading-relaxed">
            Earn Edu Tokens by passing courses and quizzes, contributing verified study materials, and solving peer questions. Redeem tokens for packs or lock bounties for fast academic help.
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 max-w-3xl mx-auto text-left">
            <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-3.5">
              <div className="text-[11px] text-slate-400">Available Balance</div>
              <div className="text-lg font-bold text-amber-300 font-mono tabular-nums">{balance} EDU</div>
            </div>
            <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-3.5">
              <div className="text-[11px] text-slate-400">Lifetime Earned</div>
              <div className="text-lg font-bold text-emerald-400 font-mono tabular-nums">
                +{eduWallet?.totalEarned ?? 0} EDU
              </div>
            </div>
            <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-3.5">
              <div className="text-[11px] text-slate-400">Spent / Bounties</div>
              <div className="text-lg font-bold text-white font-mono tabular-nums">
                {eduWallet?.totalSpent ?? 0} EDU
              </div>
            </div>
            <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-3.5">
              <div className="text-[11px] text-slate-400">Certificates Earned</div>
              <div className="text-lg font-bold text-teal-300 font-mono tabular-nums">
                {userCertificates.length}
              </div>
            </div>
          </div>
        </section>

        {/* Ways to Earn Quick Actions */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <button
            onClick={() => setCurrentTab('academy')}
            className="bg-white border border-slate-200 hover:border-teal-400 rounded-xl p-4 text-left space-y-1.5 transition-colors shadow-sm"
          >
            <div className="flex items-center justify-between text-teal-700 font-bold">
              <span className="inline-flex items-center gap-1.5">
                <BookOpen className="w-4 h-4" />
                Complete Courses &amp; Quizzes
              </span>
              <span className="font-mono">+30 to +100 EDU</span>
            </div>
            <p className="text-slate-600">Finish lessons, pass at 70%+, and collect certificates + EDU rewards.</p>
          </button>

          <button
            onClick={() => setCurrentTab('resources')}
            className="bg-white border border-slate-200 hover:border-teal-400 rounded-xl p-4 text-left space-y-1.5 transition-colors shadow-sm"
          >
            <div className="flex items-center justify-between text-teal-700 font-bold">
              <span className="inline-flex items-center gap-1.5">
                <FileText className="w-4 h-4" />
                Bring Study Materials
              </span>
              <span className="font-mono">+25 EDU / Bounties</span>
            </div>
            <p className="text-slate-600">Share lecture notes (+25 EDU) or fulfill open student material requests.</p>
          </button>

          <button
            onClick={() => setCurrentTab('community')}
            className="bg-white border border-slate-200 hover:border-teal-400 rounded-xl p-4 text-left space-y-1.5 transition-colors shadow-sm"
          >
            <div className="flex items-center justify-between text-teal-700 font-bold">
              <span className="inline-flex items-center gap-1.5">
                <MessageSquare className="w-4 h-4" />
                Solve Community Bounties
              </span>
              <span className="font-mono">10–500 EDU</span>
            </div>
            <p className="text-slate-600">Answer peer questions with open bounties or post bounties for fast help.</p>
          </button>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* Left 2 Cols: Rewards Exchange Store */}
          <div className="lg:col-span-2 space-y-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Gift className="w-5 h-5 text-teal-700" />
                  <span>Exchange EDU Tokens for Rewards</span>
                </h2>
                <span className="text-xs font-mono text-slate-500">Real-Time Redemption</span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {['all', 'Study Pack', 'AI Pass', 'Community Badge', 'Academic Export'].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setRewardCategory(cat)}
                    className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                      rewardCategory === cat
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {cat === 'all' ? 'All Rewards' : cat}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                {REWARD_CATALOG.filter(
                  (item) => rewardCategory === 'all' || item.category === rewardCategory
                ).map((item) => {
                  const canAfford = balance >= item.costEdu;
                  return (
                    <div
                      key={item.id}
                      className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold text-teal-800">{item.category}</span>
                          <span className="font-mono font-bold text-amber-800 tabular-nums">{item.costEdu} EDU</span>
                        </div>
                        <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
                        <p className="text-slate-600 leading-relaxed">{item.description}</p>
                        <p className="text-[11px] text-slate-500">{item.deliverableSummary}</p>
                      </div>

                      <button
                        onClick={() => handleRedeem(item)}
                        disabled={!canAfford || redeemingId === item.id}
                        className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 disabled:opacity-45"
                      >
                        {redeemingId === item.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>{canAfford ? `Redeem (${item.costEdu} EDU)` : `Need ${item.costEdu - balance} more EDU`}</span>
                      </button>
                    </div>
                  );
                })}
              </div>

              {redemptions.length > 0 && (
                <div className="pt-4 border-t border-slate-200 space-y-2.5 text-xs">
                  <h3 className="font-bold text-slate-900">Your Redeemed Rewards ({redemptions.length})</h3>
                  <div className="space-y-2">
                    {redemptions.map((r) => (
                      <div
                        key={r.id}
                        className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-lg flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <div className="font-bold text-slate-900 flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                            <span>{r.rewardTitle}</span>
                          </div>
                          <div className="text-[11px] text-slate-600 font-mono">
                            Code: {r.redemptionCode} · -{r.costEdu} EDU
                          </div>
                        </div>
                        <button
                          onClick={() => downloadRedemptionDeliverable(r)}
                          className="px-3 py-1 bg-white border border-emerald-300 text-emerald-900 rounded font-semibold inline-flex items-center gap-1"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Pass</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Meta Earth (ME) Integration: Testnet MEC, Digital Identity & Transactions */}
            <div className="space-y-3">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs text-slate-700 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-slate-900">Provisional EDU Points vs. Testnet MEC:</strong>{' '}
                  Your <strong>EDU balance ({balance.toLocaleString()} EDU)</strong> above reflects internal off-chain hackathon demo points stored in Cloud Firestore preview storage (not issued blockchain rewards). Below, your <strong>Meta Earth Testnet (mechain_400-1)</strong> connection reads real public testnet <strong className="font-mono">MEC</strong> balances and blockchain transactions with zero monetary value.
                </div>
              </div>
              <MeIdentitySection compact />
              <MeRewardRegistryCard />
            </div>
          </div>

          {/* Right Col: Provisional Ledger */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 shadow-sm text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-teal-700" />
                <span>Token Ledger ({ledger.length})</span>
              </h2>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {[
                { id: 'all', label: 'All' },
                { id: 'credit', label: 'Earned' },
                { id: 'debit', label: 'Spent' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setLedgerFilter(t.id as typeof ledgerFilter)}
                  className={`flex-1 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                    ledgerFilter === t.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {(() => {
              const visibleLedger = ledger.filter(
                (tx) => ledgerFilter === 'all' || tx.direction === ledgerFilter
              );
              if (visibleLedger.length === 0) {
                return (
                  <p className="text-slate-500 py-4 leading-relaxed">
                    {ledger.length === 0
                      ? 'No EDU token activity yet. Pass a quiz, finish a course, or share verified study notes to earn your first tokens.'
                      : 'No transactions matched this filter.'}
                  </p>
                );
              }
              return (
                <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
                  {visibleLedger.map((tx) => {
                    const isCredit = tx.direction === 'credit';
                    return (
                      <div key={tx.id} className="py-3 flex items-start justify-between gap-2">
                        <div className="min-w-0 space-y-0.5">
                          <div className="font-semibold text-slate-900 flex items-center gap-1">
                            {isCredit ? (
                              <ArrowUpRight className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            ) : (
                              <ArrowDownRight className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            )}
                            <span className="truncate">{SOURCE_LABELS[tx.sourceType] || tx.sourceType}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 line-clamp-2">{tx.description}</div>
                          <div className="text-[10px] text-slate-400">
                            {tx.createdAt ? tx.createdAt.split('T')[0] : 'Just now'}
                          </div>
                        </div>
                        <span
                          className={`font-mono font-bold shrink-0 tabular-nums ${
                            isCredit ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {isCredit ? `+${tx.amount}` : `-${tx.amount}`} EDU
                        </span>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        </div>
      </div>
    </div>
  );
};
