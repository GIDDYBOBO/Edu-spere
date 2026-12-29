import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { GLOBAL_ADMISSION_SYSTEMS } from '../data/globalAdmissions';
import { Search, CheckCircle2, ExternalLink, Globe, ShieldCheck } from 'lucide-react';

export const AdmissionsJambView: React.FC = () => {
  const { publicInstitutions, openInstitutionProfile } = useApp();
  const [searchTerm, setSearchTerm] = useState('');
  const [sectorFilter, setSectorFilter] = useState('all');
  const [selectedCountryCode, setSelectedCountryCode] = useState('NG');
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const selectedSystem =
    GLOBAL_ADMISSION_SYSTEMS.find((s) => s.countryCode === selectedCountryCode) ||
    GLOBAL_ADMISSION_SYSTEMS[0];

  const admissionInstitutions = useMemo(() => {
    return publicInstitutions.filter((inst) => {
      if (sectorFilter !== 'all' && inst.level !== sectorFilter) {
        return false;
      }
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase().trim();
        return (
          inst.name.toLowerCase().includes(q) ||
          inst.acronym?.toLowerCase().includes(q) ||
          inst.state.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [publicInstitutions, searchTerm, sectorFilter]);

  const totalPages = Math.max(1, Math.ceil(admissionInstitutions.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return admissionInstitutions.slice(start, start + pageSize);
  }, [admissionInstitutions, safePage]);

  const officialNationalMinimums = [
    {
      sector: 'Universities (Federal, State & Private)',
      score: 150,
      note: 'National minimum UTME floor approved at the JAMB Policy Meeting; top federal and professional courses require higher.',
    },
    {
      sector: 'Colleges of Nursing Sciences',
      score: 150,
      note: 'Mandatory minimum UTME benchmark across accredited Schools and Colleges of Nursing Sciences nationwide.',
    },
    {
      sector: 'Polytechnics & Monotechnics (ND)',
      score: 100,
      note: 'Official JAMB national minimum for National Diploma programmes across Federal, State, and Private Polytechnics.',
    },
    {
      sector: 'Colleges of Education & Agriculture',
      score: 100,
      note: 'Official JAMB national minimum for NCE and Innovation Enterprise Institutions (IEIs).',
    },
  ];

  return (
    <div className="view-shell">
      <div className="app-container view-stack">
        {/* Header Hero */}
        <div className="hero-card-centered">
          <div className="flex items-center justify-center flex-wrap gap-2 text-xs font-semibold uppercase tracking-wider text-teal-400">
            <span>Central Admissions Processing System (CAPS)</span>
            <span>·</span>
            <span>Official JAMB Policy Meeting Directives</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight">
            Admissions &amp; JAMB Intelligence Desk
          </h1>
          <p className="text-sm text-slate-300 max-w-2xl mx-auto leading-relaxed">
            Verify official JAMB national minimum cut-off marks, institutional screening thresholds, Post-UTME fee caps, and O-Level policies across Nigeria.
          </p>
        </div>

        {/* Official Accepted JAMB National Minimum Cut-Off Marks */}
        <section className="bg-slate-900 text-white border border-slate-800 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-teal-400">
                Updated 2025/2026 &amp; 2026/2027 Policy Benchmark
              </span>
              <h2 className="text-lg font-bold text-white">
                Official Accepted JAMB National Minimum Cut-Off Marks
              </h2>
            </div>
            <span className="text-xs text-slate-400">
              Individual institutions may set higher merit cut-offs
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs">
            {officialNationalMinimums.map((item) => (
              <div
                key={item.sector}
                className="bg-slate-800/80 border border-slate-700 rounded-xl p-4 flex flex-col justify-between gap-2"
              >
                <div className="space-y-1">
                  <div className="text-[11px] font-semibold text-teal-300">{item.sector}</div>
                  <div className="text-3xl font-bold font-mono tabular-nums text-white">
                    {item.score}
                    <span className="text-xs font-normal text-slate-400"> / 400 min</span>
                  </div>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">{item.note}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 4 Core Pillars of Nigerian Admissions */}
        <div className="responsive-grid-4 text-xs">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-2">
            <span className="font-bold text-slate-900 block text-sm">1. Post-UTME Fee Cap</span>
            <p className="text-slate-600">
              By Federal Ministry of Education directive, no institution may exceed ₦2,000 for Post-UTME screening form processing.
            </p>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-2">
            <span className="font-bold text-slate-900 block text-sm">2. JAMB CAPS Acceptance</span>
            <p className="text-slate-600">
              Candidates must monitor their JAMB CAPS profile to formally accept or reject course admission offers before matriculation.
            </p>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-2">
            <span className="font-bold text-slate-900 block text-sm">3. O-Level Sitting Policy</span>
            <p className="text-slate-600">
              Most science and engineering faculties accept WAEC/NECO at two sittings; Medicine (MBBS) strictly mandates single-sitting passes.
            </p>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-2">
            <span className="font-bold text-slate-900 block text-sm">4. Age Eligibility</span>
            <p className="text-slate-600">
              Candidates must meet the statutory minimum matriculation age directive verified during JAMB &amp; Post-UTME screening.
            </p>
          </div>
        </div>

        {/* Cut-off Mark Table & Search */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Institutional UTME Cut-Off Directory ({admissionInstitutions.length})
              </h2>
              <p className="text-xs text-slate-500">
                Institutional minimum scores required for Post-UTME screening eligibility.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 text-xs">
              <select
                value={sectorFilter}
                onChange={(e) => {
                  setSectorFilter(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-600"
              >
                <option value="all">All Sectors</option>
                <option value="federal_university">Federal Universities</option>
                <option value="state_university">State Universities</option>
                <option value="private_university">Private Universities</option>
                <option value="polytechnic">Polytechnics</option>
                <option value="college_of_education">Colleges of Education</option>
              </select>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search university or state..."
                  className="pl-8 pr-3 py-1.5 w-full sm:w-56 text-xs bg-slate-50 border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-1 focus:ring-teal-600"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold">
                <tr>
                  <th className="py-3 px-3">Institution Name</th>
                  <th className="py-3 px-3">Sector</th>
                  <th className="py-3 px-3">State</th>
                  <th className="py-3 px-3">UTME Cut-Off</th>
                  <th className="py-3 px-3">Post-UTME Fee</th>
                  <th className="py-3 px-3">Application Status</th>
                  <th className="py-3 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginated.map((inst) => (
                  <tr key={inst.id} className="hover:bg-slate-50/80">
                    <td className="py-3 px-3 font-semibold text-slate-900">
                      {inst.name}
                      {inst.acronym && (
                        <span className="text-slate-400 block font-normal text-[11px]">{inst.acronym}</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-slate-600 capitalize">{inst.level.replace(/_/g, ' ')}</td>
                    <td className="py-3 px-3 text-slate-600">{inst.state}</td>
                    <td className="py-3 px-3 font-mono tabular-nums font-bold text-teal-800 text-sm">
                      {inst.admissionInfo ? `${inst.admissionInfo.generalCutOffMark}+` : 'Check CAPS'}
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums text-slate-700">
                      {inst.admissionInfo?.postUtmeFeeNaira !== undefined
                        ? `₦${inst.admissionInfo.postUtmeFeeNaira.toLocaleString()}`
                        : '₦2,000 max'}
                    </td>
                    <td className="py-3 px-3">
                      <span className="text-emerald-700 font-medium flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>CAPS Active</span>
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button
                        onClick={() => openInstitutionProfile(inst.id)}
                        className="px-3 py-1 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-700 hover:text-white rounded transition-colors"
                      >
                        Requirements
                      </button>
                    </td>
                  </tr>
                ))}
                {paginated.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-10 px-4 text-center text-xs text-slate-500">
                      No institutions match your current search or sector filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 text-xs text-slate-600">
              <span>
                Showing {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, admissionInstitutions.length)} of{' '}
                <strong className="text-slate-900">{admissionInstitutions.length}</strong> institutions
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  disabled={safePage === 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1 bg-white border border-slate-300 rounded hover:bg-slate-50 disabled:opacity-40 font-medium"
                >
                  Previous
                </button>
                <span className="px-2 font-mono">
                  Page {safePage} / {totalPages}
                </span>
                <button
                  disabled={safePage === totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1 bg-white border border-slate-300 rounded hover:bg-slate-50 disabled:opacity-40 font-medium"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>

        {/* GLOBAL & NIGERIAN ADMISSIONS FRAMEWORKS */}
        <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Globe className="w-4 h-4 text-teal-700" />
                <span>Official Examination Portals &amp; International Frameworks</span>
              </h2>
              <p className="text-xs text-slate-500">
                Nigeria remains EduSphere&apos;s primary verified market. Other country systems are structured as reference frameworks — not claimed as live API integrations.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {GLOBAL_ADMISSION_SYSTEMS.map((sys) => (
                <button
                  key={sys.countryCode}
                  type="button"
                  onClick={() => setSelectedCountryCode(sys.countryCode)}
                  className={`px-3 py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap ${
                    selectedCountryCode === sys.countryCode
                      ? 'bg-teal-700 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {sys.countryName}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <strong className="text-base text-slate-900">{selectedSystem.countryName}</strong>
                <span className="text-slate-500">· {selectedSystem.region}</span>
              </div>
              <span
                className={`px-2 py-0.5 rounded border text-[11px] font-semibold inline-flex items-center gap-1 ${
                  selectedSystem.status === 'active_primary'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>
                  {selectedSystem.status === 'active_primary'
                    ? 'Primary Official Links Checked'
                    : 'Reference Framework Only'}
                </span>
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="border border-slate-200 rounded-xl p-4 space-y-2.5">
                <h3 className="font-bold text-slate-900 text-sm">Examination Bodies</h3>
                <div className="space-y-2.5">
                  {selectedSystem.examBodies.map((body) => (
                    <div key={body.acronym} className="space-y-0.5 border-b border-slate-100 pb-2 last:border-b-0 last:pb-0">
                      <div className="flex items-center justify-between gap-2">
                        <strong className="text-slate-900">{body.acronym} — {body.name}</strong>
                        <a
                          href={body.officialUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-teal-700 hover:text-teal-900 font-semibold inline-flex items-center gap-1 shrink-0"
                        >
                          <span>Official</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                      <p className="text-slate-600 leading-relaxed">{body.purpose}</p>
                      {body.feedStatus && (
                        <p className="text-[11px] text-slate-500">Data access: {body.feedStatus}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl p-4 space-y-2.5">
                <h3 className="font-bold text-slate-900 text-sm">Admission Platforms &amp; Portals</h3>
                <div className="space-y-2.5">
                  {selectedSystem.admissionPlatforms.map((platform) => (
                    <div key={platform.name} className="space-y-0.5 border-b border-slate-100 pb-2 last:border-b-0 last:pb-0">
                      <div className="flex items-center justify-between gap-2">
                        <strong className="text-slate-900">{platform.name}</strong>
                        <a
                          href={platform.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-teal-700 hover:text-teal-900 font-semibold inline-flex items-center gap-1 shrink-0"
                        >
                          <span>{platform.isProtectedCandidatePortal ? 'Login Portal' : 'Open'}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                      <p className="text-slate-600 leading-relaxed">{platform.accessNote}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <strong className="text-slate-900 block">Qualification Framework &amp; Calendar</strong>
                <p className="text-slate-600 leading-relaxed">{selectedSystem.qualificationFramework}</p>
                <p className="text-slate-500 leading-relaxed">{selectedSystem.academicCalendarNote}</p>
              </div>
              <div className="space-y-1.5">
                <strong className="text-slate-900 block">Application Procedure</strong>
                <ul className="list-disc list-inside space-y-1 text-slate-600">
                  {selectedSystem.applicationProcedures.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 pt-1">
              <span>{selectedSystem.dataCaveat}</span>
              <span className="font-mono tabular-nums">Last checked: {selectedSystem.lastUpdated}</span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
