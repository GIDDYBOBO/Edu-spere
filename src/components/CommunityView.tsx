import React, { useEffect, useMemo, useState } from 'react';
import { CommunityPost, CommunityReply, StudyCommunity } from '../types';
import { useApp } from '../context/AppContext';
import {
  subscribeStudyCommunities,
  createStudyCommunityInFirestore,
  toggleJoinStudyCommunityInFirestore,
  subscribeCommunityPosts,
  createCommunityPostInFirestore,
  toggleUpvoteCommunityPostInFirestore,
  fetchRepliesForPost,
  addReplyToCommunityPostInFirestore,
  awardCommunityPostBountyInFirestore,
} from '../services/firestoreInstitutionService';
import {
  MessageSquare,
  Users,
  Plus,
  X,
  Send,
  ThumbsUp,
  Search,
  Loader2,
  GraduationCap,
  Coins,
  CheckCircle2,
  BookOpen,
} from 'lucide-react';

const FORUM_CATEGORIES = [
  'all',
  'General Discussion',
  'JAMB Prep',
  'Admission Advice',
  'Coursework & Exams',
  'Campus Life',
  'Scholarships',
  'Postgraduate Study',
];

const COMMUNITY_DISCIPLINES = [
  'Law',
  'Medicine & Doctors',
  'Engineering & Technology',
  'Computer Science & IT',
  'Pharmacy & Nursing',
  'Accounting, Finance & Management',
  'Natural & Applied Sciences',
  'Arts, Social Sciences & Education',
  'JAMB / Admissions Cohort',
  'General Campus Life',
];

const COMMUNITY_FILTER_TABS = [
  { id: 'all', label: 'All Communities' },
  { id: 'school', label: 'Specific Schools' },
  { id: 'Law', label: 'Law' },
  { id: 'Medicine & Doctors', label: 'Medicine / Doctors' },
  { id: 'Engineering & Technology', label: 'Engineering' },
  { id: 'Computer Science & IT', label: 'Computing & Tech' },
  { id: 'school_course', label: 'Particular Courses' },
];

const SCOPE_LABELS: Record<NonNullable<StudyCommunity['communityScope']>, string> = {
  school: 'School Community',
  discipline: 'Profession / Discipline Circle',
  school_course: 'School + Course Circle',
  exam_prep: 'Admissions / Exam Cohort',
};

export const CommunityView: React.FC = () => {
  const {
    currentUser,
    isAuthenticated,
    setIsAuthModalOpen,
    eduWallet,
    showToast,
    publicInstitutions,
  } = useApp();

  const [viewTab, setViewTab] = useState<'discussions' | 'communities'>('discussions');
  const [communities, setCommunities] = useState<StudyCommunity[]>([]);
  const [posts, setPosts] = useState<CommunityPost[]>([]);

  // General Forum vs Community Filter State
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [communityFilterId, setCommunityFilterId] = useState<string>('all'); // 'all' | 'general_only' | comm.id
  const [sortMode, setSortMode] = useState<'latest' | 'trending' | 'most_replies' | 'bounties'>('latest');
  const [search, setSearch] = useState('');

  // Communities Directory Filters
  const [commTabFilter, setCommTabFilter] = useState<string>('all');
  const [commSchoolSearch, setCommSchoolSearch] = useState('');

  // Create Post Modal
  const [isPostModalOpen, setIsPostModalOpen] = useState(false);
  const [newPostTitle, setNewPostTitle] = useState('');
  const [newPostBody, setNewPostBody] = useState('');
  const [newPostCategory, setNewPostCategory] = useState('General Discussion');
  const [newPostCommunityId, setNewPostCommunityId] = useState('');
  const [newPostBounty, setNewPostBounty] = useState<number>(0);
  const [submittingPost, setSubmittingPost] = useState(false);

  // Form Community Modal
  const [isCommunityModalOpen, setIsCommunityModalOpen] = useState(false);
  const [newCommScope, setNewCommScope] = useState<'school' | 'discipline' | 'school_course' | 'exam_prep'>('discipline');
  const [newCommName, setNewCommName] = useState('');
  const [newCommDiscipline, setNewCommDiscipline] = useState('Law');
  const [newCommCourseName, setNewCommCourseName] = useState('');
  const [newCommInstitutionId, setNewCommInstitutionId] = useState('');
  const [newCommInstitutionName, setNewCommInstitutionName] = useState('');
  const [modalSchoolSearch, setModalSchoolSearch] = useState('');
  const [newCommDesc, setNewCommDesc] = useState('');
  const [submittingComm, setSubmittingComm] = useState(false);

  // Thread Drawer / Modal
  const [activePost, setActivePost] = useState<CommunityPost | null>(null);
  const [replies, setReplies] = useState<CommunityReply[]>([]);
  const [loadingReplies, setLoadingReplies] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [submittingReply, setSubmittingReply] = useState(false);
  const [awardingReplyId, setAwardingReplyId] = useState<string | null>(null);

  useEffect(() => {
    const unsubComms = subscribeStudyCommunities((items) => setCommunities(items));
    const unsubPosts = subscribeCommunityPosts((items) => setPosts(items));
    return () => {
      unsubComms();
      unsubPosts();
    };
  }, []);

  const sortedInstitutions = useMemo(
    () => [...publicInstitutions].sort((a, b) => a.name.localeCompare(b.name)),
    [publicInstitutions]
  );

  const modalFilteredInstitutions = useMemo(() => {
    const q = modalSchoolSearch.trim().toLowerCase();
    if (!q) return sortedInstitutions.slice(0, 120);
    return sortedInstitutions
      .filter(
        (i) =>
          i.name.toLowerCase().includes(q) ||
          (i.acronym || '').toLowerCase().includes(q) ||
          i.state.toLowerCase().includes(q)
      )
      .slice(0, 120);
  }, [sortedInstitutions, modalSchoolSearch]);

  const activeCommunityObj = useMemo(
    () => communities.find((c) => c.id === communityFilterId) || null,
    [communities, communityFilterId]
  );

  const openPostThread = async (post: CommunityPost) => {
    setActivePost(post);
    setLoadingReplies(true);
    try {
      const list = await fetchRepliesForPost(post.id);
      setReplies(list);
    } catch {
      setReplies([]);
    } finally {
      setLoadingReplies(false);
    }
  };

  const requireAuthOr = (fn: () => void) => {
    if (!isAuthenticated) {
      setIsAuthModalOpen(true);
      return;
    }
    fn();
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPostTitle.trim() || !newPostBody.trim()) return;
    const pickedComm = communities.find((c) => c.id === newPostCommunityId);
    setSubmittingPost(true);
    try {
      await createCommunityPostInFirestore(
        {
          title: newPostTitle,
          body: newPostBody,
          category: newPostCategory,
          communityId: pickedComm?.id,
          communityName: pickedComm?.name,
          bountyAmount: newPostBounty > 0 ? newPostBounty : 0,
        },
        currentUser
      );
      setNewPostTitle('');
      setNewPostBody('');
      setNewPostCommunityId('');
      setNewPostBounty(0);
      setIsPostModalOpen(false);
      showToast(
        newPostBounty > 0
          ? `Question published with a ${newPostBounty} EDU solution bounty!`
          : 'Discussion post published!',
        'success'
      );
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to create post.', 'warning');
    } finally {
      setSubmittingPost(false);
    }
  };

  const handleCreateCommunity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCommName.trim() || !newCommDesc.trim()) return;
    if ((newCommScope === 'school' || newCommScope === 'school_course') && !newCommInstitutionName.trim()) {
      showToast('Please select the Nigerian school for this community.', 'warning');
      return;
    }

    setSubmittingComm(true);
    const derivedFocus =
      newCommScope === 'school'
        ? 'Campus Community'
        : newCommCourseName.trim()
        ? `${newCommDiscipline} · ${newCommCourseName.trim()}`
        : newCommDiscipline;

    try {
      await createStudyCommunityInFirestore(
        {
          name: newCommName,
          focusArea: derivedFocus,
          communityScope: newCommScope,
          institutionId: newCommInstitutionId || undefined,
          institutionName: newCommInstitutionName.trim() || undefined,
          discipline: newCommScope === 'school' ? 'All Faculties' : newCommDiscipline,
          courseName: newCommCourseName.trim() || undefined,
          description: newCommDesc,
        },
        currentUser
      );
      setNewCommName('');
      setNewCommCourseName('');
      setNewCommInstitutionId('');
      setNewCommInstitutionName('');
      setNewCommDesc('');
      setIsCommunityModalOpen(false);
      showToast('Study community created!', 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not create community.', 'warning');
    } finally {
      setSubmittingComm(false);
    }
  };

  const handleJoinCommunity = async (communityId: string) => {
    if (!isAuthenticated) {
      setIsAuthModalOpen(true);
      return;
    }
    try {
      const joined = await toggleJoinStudyCommunityInFirestore(communityId, currentUser.id);
      showToast(joined ? 'Joined study community.' : 'Left study community.', 'info');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Action failed.', 'warning');
    }
  };

  const handleUpvote = async (postId: string) => {
    if (!isAuthenticated) {
      setIsAuthModalOpen(true);
      return;
    }
    try {
      await toggleUpvoteCommunityPostInFirestore(postId, currentUser.id);
    } catch {
      // ignore transient error
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePost || !replyText.trim()) return;
    if (!isAuthenticated) {
      setIsAuthModalOpen(true);
      return;
    }
    setSubmittingReply(true);
    try {
      await addReplyToCommunityPostInFirestore(activePost.id, replyText, currentUser);
      setReplyText('');
      const updated = await fetchRepliesForPost(activePost.id);
      setReplies(updated);
      showToast('Reply posted!', 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not post reply.', 'warning');
    } finally {
      setSubmittingReply(false);
    }
  };

  const handleAwardBounty = async (reply: CommunityReply) => {
    if (!activePost || !isAuthenticated) return;
    setAwardingReplyId(reply.id);
    try {
      const awarded = await awardCommunityPostBountyInFirestore(activePost, reply, currentUser.id);
      setActivePost({
        ...activePost,
        bountyStatus: 'awarded',
        acceptedReplyId: reply.id,
        bountyRecipientUid: reply.authorUid,
        bountyRecipientName: reply.authorName,
      });
      showToast(`Awarded ${awarded} EDU solution bounty to ${reply.authorName}!`, 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to award bounty.', 'warning');
    } finally {
      setAwardingReplyId(null);
    }
  };

  const filteredPosts = useMemo(() => {
    const matched = posts.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (communityFilterId === 'general_only' && p.communityId) return false;
      if (communityFilterId !== 'all' && communityFilterId !== 'general_only' && p.communityId !== communityFilterId) {
        return false;
      }
      if (sortMode === 'bounties' && !(p.bountyAmount && p.bountyAmount > 0 && p.bountyStatus === 'open')) {
        return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          p.title.toLowerCase().includes(q) ||
          p.body.toLowerCase().includes(q) ||
          p.authorName.toLowerCase().includes(q) ||
          (p.authorSchool || '').toLowerCase().includes(q) ||
          (p.communityName || '').toLowerCase().includes(q)
        );
      }
      return true;
    });

    if (sortMode === 'trending') {
      return [...matched].sort((a, b) => (b.upvoterUids.length || 0) - (a.upvoterUids.length || 0));
    }
    if (sortMode === 'most_replies') {
      return [...matched].sort((a, b) => (b.repliesCount || 0) - (a.repliesCount || 0));
    }
    if (sortMode === 'bounties') {
      return [...matched].sort((a, b) => (b.bountyAmount || 0) - (a.bountyAmount || 0));
    }
    return matched;
  }, [posts, categoryFilter, communityFilterId, sortMode, search]);

  const filteredCommunities = useMemo(() => {
    return communities.filter((comm) => {
      const scope = comm.communityScope || (comm.institutionName ? 'school' : 'discipline');
      const discText = `${comm.discipline || ''} ${comm.focusArea} ${comm.courseName || ''}`.toLowerCase();

      if (commTabFilter === 'school' && scope !== 'school' && !comm.institutionName) return false;
      if (commTabFilter === 'school_course' && scope !== 'school_course' && !comm.courseName) return false;
      if (
        commTabFilter !== 'all' &&
        commTabFilter !== 'school' &&
        commTabFilter !== 'school_course'
      ) {
        const needle = commTabFilter.split(' ')[0].toLowerCase();
        if (comm.discipline !== commTabFilter && !discText.includes(needle)) return false;
      }

      if (commSchoolSearch.trim()) {
        const q = commSchoolSearch.toLowerCase();
        return (
          comm.name.toLowerCase().includes(q) ||
          (comm.institutionName || '').toLowerCase().includes(q) ||
          (comm.discipline || '').toLowerCase().includes(q) ||
          (comm.courseName || '').toLowerCase().includes(q) ||
          comm.focusArea.toLowerCase().includes(q) ||
          comm.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [communities, commTabFilter, commSchoolSearch]);

  return (
    <div className="view-shell">
      <div className="app-container view-stack">
        {/* Header Hero */}
        <div className="hero-card-centered">
          <div className="flex items-center justify-center flex-wrap gap-2 text-xs font-semibold uppercase tracking-wider text-teal-400">
            <span>General Student Forum · School, Profession &amp; Course Communities</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight">
            General Forum &amp; Specialized Study Communities
          </h1>
          <p className="text-sm text-slate-300 max-w-2xl mx-auto leading-relaxed">
            Use the General Forum for nationwide academic Q&amp;A and solution bounties, or join dedicated Study Communities built for specific Nigerian schools, professions (Law, Medicine &amp; Doctors, Engineering), and particular courses.
          </p>
        </div>

        {/* Mode Switcher & Actions */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setViewTab('discussions')}
              className={`px-4 py-2 rounded-lg font-semibold inline-flex items-center gap-1.5 ${
                viewTab === 'discussions'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>General Forum &amp; Q&amp;A ({posts.length})</span>
            </button>
            <button
              onClick={() => setViewTab('communities')}
              className={`px-4 py-2 rounded-lg font-semibold inline-flex items-center gap-1.5 ${
                viewTab === 'communities'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>School &amp; Course Communities ({communities.length})</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => requireAuthOr(() => setIsCommunityModalOpen(true))}
              className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold rounded-lg inline-flex items-center gap-1.5"
            >
              <Users className="w-3.5 h-3.5 text-teal-700" />
              <span>Form School / Course Community</span>
            </button>
            <button
              onClick={() =>
                requireAuthOr(() => {
                  setNewPostCommunityId(
                    communityFilterId !== 'all' && communityFilterId !== 'general_only'
                      ? communityFilterId
                      : ''
                  );
                  setIsPostModalOpen(true);
                })
              }
              className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white font-semibold rounded-lg inline-flex items-center gap-1.5 shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Ask Question / Make Post</span>
            </button>
          </div>
        </div>

        {viewTab === 'discussions' ? (
          <div className="space-y-4">
            {/* Active Community Context Banner */}
            {activeCommunityObj && (
              <div className="bg-teal-50 border border-teal-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-teal-950">
                  <Users className="w-4 h-4 text-teal-700 shrink-0" />
                  <span>
                    Viewing Community Forum: <strong>{activeCommunityObj.name}</strong>
                    {activeCommunityObj.institutionName ? ` (${activeCommunityObj.institutionName})` : ''}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setCommunityFilterId('all')}
                  className="px-3 py-1 bg-white border border-teal-300 text-teal-800 rounded-md font-semibold hover:bg-teal-100"
                >
                  Back to General Forum
                </button>
              </div>
            )}

            {/* Filters & Search */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 text-xs">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
                  {FORUM_CATEGORIES.map((c) => (
                    <button
                      key={c}
                      onClick={() => setCategoryFilter(c)}
                      className={`px-3 py-1.5 rounded-md whitespace-nowrap font-medium ${
                        categoryFilter === c
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {c === 'all' ? 'All Topics' : c}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={communityFilterId}
                    onChange={(e) => setCommunityFilterId(e.target.value)}
                    className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-md text-slate-800"
                  >
                    <option value="all">All Feeds (General + Communities)</option>
                    <option value="general_only">General Forum Only (Cross-Campus)</option>
                    {communities.length > 0 && (
                      <optgroup label="Specific Communities">
                        {communities.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search questions..."
                      className="pl-7 pr-3 py-1.5 bg-slate-50 border border-slate-300 rounded-md text-slate-900"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  {[
                    { id: 'latest', label: 'Latest' },
                    { id: 'trending', label: 'Trending' },
                    { id: 'most_replies', label: 'Most Replies' },
                    { id: 'bounties', label: 'Open EDU Bounties' },
                  ].map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSortMode(s.id as typeof sortMode)}
                      className={`px-3 py-1 rounded-md font-semibold transition-colors ${
                        sortMode === s.id
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                  Showing {filteredPosts.length} discussion{filteredPosts.length === 1 ? '' : 's'}
                </span>
              </div>
            </div>

            {/* Posts List */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm divide-y divide-slate-100">
              {filteredPosts.map((post) => {
                const upvoted = isAuthenticated && post.upvoterUids.includes(currentUser.id);
                return (
                  <div
                    key={post.id}
                    className="p-5 hover:bg-slate-50/70 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
                  >
                    <div
                      onClick={() => openPostThread(post)}
                      className="space-y-1.5 flex-1 cursor-pointer"
                    >
                      <div className="flex flex-wrap items-center gap-2 text-slate-500">
                        <span className="font-semibold text-teal-800">{post.category}</span>
                        <span>·</span>
                        <span className="text-slate-700 font-medium">
                          {post.communityName || 'General Forum'}
                        </span>
                        <span>·</span>
                        <span>
                          By <strong className="text-slate-800">{post.authorName}</strong>
                        </span>
                        {post.authorSchool && (
                          <>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1 text-slate-600">
                              <GraduationCap className="w-3 h-3 text-teal-700" />
                              {post.authorSchool}
                            </span>
                          </>
                        )}
                      </div>
                      <h3 className="text-sm sm:text-base font-bold text-slate-900 hover:text-teal-700 flex flex-wrap items-center gap-2">
                        <span>{post.title}</span>
                        {post.bountyAmount && post.bountyAmount > 0 ? (
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-bold font-mono inline-flex items-center gap-1 ${
                              post.bountyStatus === 'awarded'
                                ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                                : 'bg-amber-50 border border-amber-200 text-amber-900'
                            }`}
                          >
                            <Coins className="w-3 h-3" />
                            {post.bountyStatus === 'awarded'
                              ? `Awarded ${post.bountyAmount} EDU`
                              : `${post.bountyAmount} EDU Bounty`}
                          </span>
                        ) : null}
                      </h3>
                      <p className="text-slate-600 line-clamp-2 leading-relaxed">{post.body}</p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums">
                      <button
                        onClick={() => handleUpvote(post.id)}
                        className={`px-2.5 py-1.5 rounded-md border flex items-center gap-1 font-semibold ${
                          upvoted
                            ? 'bg-teal-700 text-white border-teal-700'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <ThumbsUp className="w-3.5 h-3.5" />
                        <span>{post.upvotesCount}</span>
                      </button>
                      <button
                        onClick={() => openPostThread(post)}
                        className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-md font-semibold flex items-center gap-1.5 font-sans"
                      >
                        <MessageSquare className="w-3.5 h-3.5 text-teal-700" />
                        <span>{post.repliesCount} {post.repliesCount === 1 ? 'reply' : 'replies'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}

              {filteredPosts.length === 0 && (
                <div className="p-10 text-center text-xs text-slate-500 space-y-3">
                  <p>No questions or posts yet in this filter. Start the conversation by asking a question!</p>
                  <button
                    onClick={() => requireAuthOr(() => setIsPostModalOpen(true))}
                    className="px-4 py-2 bg-teal-700 text-white font-semibold rounded-lg"
                  >
                    Ask First Question
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* School, Profession & Course Communities Directory */
          <div className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 text-xs">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
                  {COMMUNITY_FILTER_TABS.map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setCommTabFilter(tab.id)}
                      className={`px-3 py-1.5 rounded-md whitespace-nowrap font-semibold ${
                        commTabFilter === tab.id
                          ? 'bg-teal-700 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="relative min-w-[240px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={commSchoolSearch}
                    onChange={(e) => setCommSchoolSearch(e.target.value)}
                    placeholder="Search school, Law, MBBS, Engineering..."
                    className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-300 rounded-md text-slate-900"
                  />
                </div>
              </div>
            </div>

            <div className="responsive-grid-3">
              {filteredCommunities.map((comm) => {
                const isMember = isAuthenticated && comm.memberUids.includes(currentUser.id);
                const scopeLabel = comm.communityScope
                  ? SCOPE_LABELS[comm.communityScope]
                  : comm.institutionName
                  ? 'School Community'
                  : 'Study Circle';
                return (
                  <div
                    key={comm.id}
                    className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex flex-col justify-between gap-4 text-xs"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-teal-800">{scopeLabel}</span>
                        <span className="font-mono text-slate-600 tabular-nums">
                          {comm.memberCount} {comm.memberCount === 1 ? 'member' : 'members'}
                        </span>
                      </div>

                      <h3 className="text-base font-bold text-slate-900">{comm.name}</h3>

                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 space-y-1 text-[11px] text-slate-700">
                        {comm.discipline && (
                          <div className="flex items-center gap-1.5">
                            <BookOpen className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                            <span>
                              <strong>Discipline:</strong> {comm.discipline}
                            </span>
                          </div>
                        )}
                        {comm.courseName && (
                          <div>
                            <strong>Course / Track:</strong> {comm.courseName}
                          </div>
                        )}
                        <div className="flex items-center gap-1.5">
                          <GraduationCap className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                          <span>
                            {comm.institutionName || 'All Nigerian Institutions (Nationwide)'}
                          </span>
                        </div>
                      </div>

                      <p className="text-slate-600 leading-relaxed">{comm.description}</p>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                      <button
                        onClick={() => {
                          setCommunityFilterId(comm.id);
                          setViewTab('discussions');
                        }}
                        className="text-xs font-semibold text-teal-700 hover:underline"
                      >
                        Open Circle Forum
                      </button>
                      <button
                        onClick={() => handleJoinCommunity(comm.id)}
                        className={`px-3.5 py-1.5 rounded-lg font-semibold ${
                          isMember
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-slate-900 hover:bg-slate-800 text-white'
                        }`}
                      >
                        {isMember ? 'Joined' : 'Join Circle'}
                      </button>
                    </div>
                  </div>
                );
              })}

              {filteredCommunities.length === 0 && (
                <div className="col-span-full bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500 space-y-3">
                  <p>No communities match this school, profession, or course filter yet. Start one for your school, faculty, Law/Medicine/Engineering peers, or specific course!</p>
                  <button
                    onClick={() => requireAuthOr(() => setIsCommunityModalOpen(true))}
                    className="px-4 py-2 bg-teal-700 text-white font-semibold rounded-lg"
                  >
                    Create Community
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Create Post Modal */}
      {isPostModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex justify-between items-center border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Ask a Question or Start a Post</h3>
              <button onClick={() => setIsPostModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreatePost} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Topic Category</label>
                  <select
                    value={newPostCategory}
                    onChange={(e) => setNewPostCategory(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  >
                    {FORUM_CATEGORIES.filter((c) => c !== 'all').map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Post Destination</label>
                  <select
                    value={newPostCommunityId}
                    onChange={(e) => setNewPostCommunityId(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  >
                    <option value="">General Forum (All Students)</option>
                    {communities.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Headline / Question *</label>
                <input
                  type="text"
                  required
                  value={newPostTitle}
                  onChange={(e) => setNewPostTitle(e.target.value)}
                  placeholder="e.g. How do UNILAG aggregate points calculate UTME + Post-UTME?"
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Details / Question Context *</label>
                <textarea
                  rows={4}
                  required
                  value={newPostBody}
                  onChange={(e) => setNewPostBody(e.target.value)}
                  placeholder="Share context so peers and lecturers can give you an accurate answer..."
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                />
              </div>

              <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-lg space-y-2">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-slate-900 inline-flex items-center gap-1.5">
                    <Coins className="w-3.5 h-3.5 text-amber-600" />
                    <span>Offer EDU Solution Bounty (Optional)</span>
                  </label>
                  <span className="font-mono text-[11px] text-amber-900 font-semibold">
                    Balance: {eduWallet?.balance ?? 0} EDU
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[0, 10, 25, 50, 100].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      disabled={amt > (eduWallet?.balance ?? 0)}
                      onClick={() => setNewPostBounty(amt)}
                      className={`px-2.5 py-1 rounded border font-semibold font-mono disabled:opacity-40 ${
                        newPostBounty === amt
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      {amt === 0 ? 'No Bounty' : `${amt} EDU`}
                    </button>
                  ))}
                </div>
                {newPostBounty > 0 && (
                  <p className="text-[11px] text-amber-800">
                    {newPostBounty} EDU will be locked now and released to whichever peer answer you mark as the accepted solution.
                  </p>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsPostModalOpen(false)}
                  className="px-3.5 py-1.5 border border-slate-300 rounded-md text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingPost}
                  className="px-4 py-1.5 bg-teal-700 text-white rounded-md font-semibold disabled:opacity-50"
                >
                  {submittingPost ? 'Posting...' : 'Publish Post'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Community Modal (School, Profession/Discipline, or School + Course) */}
      {isCommunityModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Form a Study Community</h3>
                <p className="text-[11px] text-slate-500">
                  Create a community for a specific Nigerian school, profession (Law, Medicine/Doctors, Engineering), or a particular course.
                </p>
              </div>
              <button onClick={() => setIsCommunityModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateCommunity} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 font-semibold mb-1.5">Community Focus Type *</label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'discipline', label: 'Profession / Discipline (Law, Doctors, Engineering)' },
                    { id: 'school', label: 'Specific School / Campus' },
                    { id: 'school_course', label: 'Specific School + Course' },
                    { id: 'exam_prep', label: 'UTME / Scholarship Cohort' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setNewCommScope(opt.id as 'school' | 'discipline' | 'school_course' | 'exam_prep')
                      }
                      className={`p-2.5 rounded-lg border text-left font-semibold ${
                        newCommScope === opt.id
                          ? 'bg-teal-50 border-teal-600 text-teal-900'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Community Name *</label>
                <input
                  type="text"
                  required
                  value={newCommName}
                  onChange={(e) => setNewCommName(e.target.value)}
                  placeholder="e.g. Nigerian Law & NLS Aspirants Guild, or UNILAG Mechanical Engineering"
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {newCommScope !== 'school' && (
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Discipline / Profession *</label>
                    <select
                      value={newCommDiscipline}
                      onChange={(e) => setNewCommDiscipline(e.target.value)}
                      className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                    >
                      {COMMUNITY_DISCIPLINES.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className={newCommScope === 'school' ? 'sm:col-span-2' : ''}>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Particular Course / Program {newCommScope === 'school_course' ? '*' : '(Optional)'}
                  </label>
                  <input
                    type="text"
                    required={newCommScope === 'school_course'}
                    value={newCommCourseName}
                    onChange={(e) => setNewCommCourseName(e.target.value)}
                    placeholder="e.g. MBBS Medicine & Surgery, LL.B Law, B.Eng Civil Engineering"
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
              </div>

              {/* School Picker */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                <label className="block text-slate-800 font-semibold">
                  Specific Nigerian School {newCommScope === 'school' || newCommScope === 'school_course' ? '*' : '(Optional — leave blank for nationwide)'}
                </label>
                <input
                  type="text"
                  value={modalSchoolSearch}
                  onChange={(e) => setModalSchoolSearch(e.target.value)}
                  placeholder="Search Nigerian institutions..."
                  className="w-full p-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                />
                <select
                  value={newCommInstitutionId}
                  onChange={(e) => {
                    const inst = publicInstitutions.find((i) => i.id === e.target.value);
                    setNewCommInstitutionId(inst?.id || '');
                    setNewCommInstitutionName(inst?.name || '');
                  }}
                  className="w-full p-2 bg-white border border-slate-300 rounded-lg text-slate-900"
                >
                  <option value="">All Nigerian Schools (Nationwide Circle)</option>
                  {modalFilteredInstitutions.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.name} {inst.acronym ? `(${inst.acronym})` : ''} — {inst.state}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Community Purpose *</label>
                <textarea
                  rows={3}
                  required
                  value={newCommDesc}
                  onChange={(e) => setNewCommDesc(e.target.value)}
                  placeholder="Describe what students, doctors, law candidates, or engineers discuss and share here..."
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsCommunityModalOpen(false)}
                  className="px-3.5 py-1.5 border border-slate-300 rounded-md text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingComm}
                  className="px-4 py-1.5 bg-teal-700 text-white rounded-md font-semibold disabled:opacity-50"
                >
                  {submittingComm ? 'Creating...' : 'Create Community'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Post Replies Thread Modal */}
      {activePost && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full p-6 space-y-4 max-h-[88vh] flex flex-col">
            <div className="flex justify-between items-start gap-3 border-b border-slate-200 pb-3">
              <div>
                <span className="text-[11px] font-semibold text-teal-700 uppercase">
                  {activePost.category}
                  {' · '}
                  {activePost.communityName || 'General Forum'}
                  {activePost.authorSchool ? ` · ${activePost.authorSchool}` : ''}
                </span>
                <h3 className="text-base font-bold text-slate-900 mt-0.5">{activePost.title}</h3>
                <span className="text-[11px] text-slate-500">Posted by {activePost.authorName}</span>
              </div>
              <button onClick={() => setActivePost(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-4 leading-relaxed space-y-2">
              <p>{activePost.body}</p>
              {activePost.bountyAmount && activePost.bountyAmount > 0 ? (
                <div
                  className={`p-2.5 rounded-lg border flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold ${
                    activePost.bountyStatus === 'awarded'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-amber-50 border-amber-200 text-amber-900'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Coins className="w-3.5 h-3.5" />
                    {activePost.bountyStatus === 'awarded'
                      ? `${activePost.bountyAmount} EDU Solution Bounty Awarded to ${activePost.bountyRecipientName || 'Contributor'}`
                      : `Open Solution Bounty: ${activePost.bountyAmount} EDU — Best peer answer wins!`}
                  </span>
                </div>
              ) : null}
            </div>

            <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
              <div className="text-xs font-bold text-slate-900">Replies ({replies.length})</div>
              {loadingReplies ? (
                <div className="py-6 text-center text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin mx-auto mb-1 text-teal-700" />
                  Loading replies...
                </div>
              ) : replies.length === 0 ? (
                <p className="text-xs text-slate-500 py-3">No replies yet. Contribute the first helpful answer below!</p>
              ) : (
                replies.map((rep) => {
                  const isAccepted = activePost.acceptedReplyId === rep.id;
                  const canAward =
                    isAuthenticated &&
                    activePost.authorUid === currentUser.id &&
                    activePost.bountyStatus === 'open' &&
                    (activePost.bountyAmount || 0) > 0 &&
                    rep.authorUid !== currentUser.id;
                  return (
                    <div
                      key={rep.id}
                      className={`p-3 rounded-lg text-xs space-y-1.5 border ${
                        isAccepted
                          ? 'bg-emerald-50/70 border-emerald-300'
                          : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] text-slate-500 gap-2">
                        <strong className="text-slate-900">
                          {rep.authorName}
                          {rep.authorSchool ? ` · ${rep.authorSchool}` : ''}
                        </strong>
                        <div className="flex items-center gap-2">
                          {isAccepted && (
                            <span className="px-2 py-0.5 bg-emerald-700 text-white rounded text-[10px] font-bold inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" />
                              Accepted Solution (+{activePost.bountyAmount} EDU)
                            </span>
                          )}
                          <span>{rep.createdAt.split('T')[0]}</span>
                        </div>
                      </div>
                      <p className="text-slate-700 leading-relaxed">{rep.body}</p>
                      {canAward && (
                        <div className="pt-1 flex justify-end">
                          <button
                            type="button"
                            disabled={awardingReplyId === rep.id}
                            onClick={() => handleAwardBounty(rep)}
                            className="px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded font-semibold text-[11px] inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            <Coins className="w-3 h-3" />
                            <span>
                              {awardingReplyId === rep.id
                                ? 'Awarding...'
                                : `Accept Solution & Award ${activePost.bountyAmount} EDU`}
                            </span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <form onSubmit={handleSendReply} className="pt-3 border-t border-slate-200 flex items-center gap-2 text-xs">
              <input
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder={isAuthenticated ? 'Write a helpful reply or solution...' : 'Sign in to contribute an answer...'}
                className="flex-1 px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
              />
              <button
                type="submit"
                disabled={submittingReply || (!replyText.trim() && isAuthenticated)}
                className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white font-semibold rounded-lg inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isAuthenticated ? 'Reply' : 'Sign In'}</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
