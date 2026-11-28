import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';

export const RankingsView: React.FC = () => {
  const { publicInstitutions, openInstitutionProfile } = useApp();
  const [sector, setSector] = useState<'all' | 'federal' | 'state' | 'private' | 'polytechnic'>('all');
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const rankedInstitutions = useMemo(() => {
    return publicInstitutions
      .filter((i) => {
        if (sector === 'federal') return i.level === 'federal_university';
        if (sector === 'state') return i.level === 'state_university';
        if (sector === 'private') return i.level === 'private_university';
        if (sector === 'polytechnic') return i.level === 'polytechnic';
        return true;
      })
      .sort((a, b) => (a.nationalRanking || 999) - (b.nationalRanking || 999));
  }, [publicInstitutions, sector]);

  const totalPages = Math.max(1, Math.ceil(rankedInstitutions.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return rankedInstitutions.slice(start, start + pageSize);
  }, [rankedInstitutions, safePage]);

  return (
    <div className="view-shell">
      <div className="app-container view-stack">
        {/* Header Hero */}
        <div className="hero-card-centered">
          <div className="flex items-center justify-center flex-wrap gap-2 text-xs font-semibold uppercase tracking-wider text-teal-400">
            <span>Verified Institutional Metrics</span>
            <span>·</span>
            <span>Research Output &amp; Governance Standing</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight">
            Institutional Rankings &amp; Academic Recognition
          </h1>
          <p className="text-sm text-slate-300 max-w-2xl mx-auto leading-relaxed">
            Benchmarking Nigerian educational institutions across research output, faculty citations, graduate employability, and continuous academic calendar compliance.
          </p>
        </div>

        {/* Sector Filter Tabs */}
        <div className="flex flex-wrap items-center justify-center gap-2 pb-1 text-xs">
          {[
            { id: 'all', label: 'All Higher Institutions' },
            { id: 'federal', label: 'Federal Universities' },
            { id: 'state', label: 'State Universities' },
            { id: 'private', label: 'Private Universities' },
            { id: 'polytechnic', label: 'Polytechnics' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => {
                setSector(tab.id as any);
                setPage(1);
              }}
              className={`px-3.5 py-2 rounded-lg font-semibold whitespace-nowrap transition-colors ${
                sector === tab.id
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Rankings Table */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold">
                <tr>
                  <th className="py-3 px-4">Standing</th>
                  <th className="py-3 px-4">Institution Name</th>
                  <th className="py-3 px-3">Sector</th>
                  <th className="py-3 px-3">Location</th>
                  <th className="py-3 px-3">Staff Strength</th>
                  <th className="py-3 px-3">Accreditation</th>
                  <th className="py-3 px-4 text-right">Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginated.map((inst, idx) => {
                  const globalIdx = (safePage - 1) * pageSize + idx;
                  return (
                    <tr key={inst.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">
                        <span
                          className={`inline-flex items-center justify-center w-8 h-7 rounded-md text-xs ${
                            globalIdx === 0
                              ? 'bg-amber-100 text-amber-900 font-bold'
                              : globalIdx === 1
                                ? 'bg-slate-200 text-slate-800'
                                : globalIdx === 2
                                  ? 'bg-orange-100 text-orange-900'
                                  : 'bg-slate-50 text-slate-600'
                          }`}
                        >
                          #{inst.nationalRanking || globalIdx + 1}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-900">
                        <button
                          onClick={() => openInstitutionProfile(inst.id)}
                          className="hover:text-teal-700 text-left"
                        >
                          {inst.name}
                        </button>
                        {inst.acronym && (
                          <span className="text-slate-400 block font-normal text-[11px]">{inst.acronym}</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-slate-600 capitalize">
                        {inst.ownership} {inst.level.replace(/_/g, ' ')}
                      </td>
                      <td className="py-3 px-3 text-slate-600">
                        {inst.city}, {inst.state}
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-slate-700">
                        {inst.academicStaffCount ? `${inst.academicStaffCount}+ staff` : 'Charter verified'}
                      </td>
                      <td className="py-3 px-3 text-emerald-700 font-medium">{inst.accreditationBody}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => openInstitutionProfile(inst.id)}
                          className="px-2.5 py-1 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-700 hover:text-white rounded transition-colors"
                        >
                          Inspect
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {paginated.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-10 px-4 text-center text-xs text-slate-500">
                      No institutions found for this institutional sector.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="p-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
              <span>
                Showing {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, rankedInstitutions.length)} of{' '}
                <strong className="text-slate-900">{rankedInstitutions.length}</strong> ranked institutions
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
      </div>
    </div>
  );
};
