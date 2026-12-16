import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Download,
  Lock,
  Plus,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type {
  AdminNomination,
  Category,
  EventSettings,
  JuryMember,
  NominationStatus,
  UserSession,
  WinnerInvite,
} from '../types.ts';
import { PortraitFrame } from './PortraitFrame.tsx';

interface AdminDashboardViewProps {
  session: UserSession | null;
  authReady: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onDataChanged: () => void;
  onOpenRsvpCode: (code: string) => void;
}

type AdminTab = 'submissions' | 'results' | 'invites' | 'categories' | 'settings';

export function AdminDashboardView({
  session,
  authReady,
  onSignIn,
  onSignOut,
  onDataChanged,
  onOpenRsvpCode,
}: AdminDashboardViewProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('submissions');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [settings, setSettings] = useState<EventSettings | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [nominations, setNominations] = useState<AdminNomination[]>([]);
  const [juryMembers, setJuryMembers] = useState<JuryMember[]>([]);
  const [winnerInvites, setWinnerInvites] = useState<WinnerInvite[]>([]);

  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [inspectItem, setInspectItem] = useState<AdminNomination | null>(null);
  const [copiedInviteCode, setCopiedInviteCode] = useState<string | null>(null);

  // New Category form
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');

  // New Jury form
  const [newJurorName, setNewJurorName] = useState('');
  const [newJurorEmail, setNewJurorEmail] = useState('');
  const [newJurorTitle, setNewJurorTitle] = useState('');
  const [newJurorOrg, setNewJurorOrg] = useState('');

  // Settings draft
  const [settingsDraft, setSettingsDraft] = useState<Partial<EventSettings>>({});
  const [settingsSaved, setSettingsSaved] = useState(false);

  const loadDashboard = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/admin/dashboard');
      const data = (await res.json()) as {
        error?: string;
        settings?: EventSettings | null;
        categories?: Category[];
        nominations?: AdminNomination[];
        juryMembers?: JuryMember[];
        winnerInvites?: WinnerInvite[];
      };
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load admin dashboard.');
      }
      setSettings(data.settings ?? null);
      if (data.settings) setSettingsDraft(data.settings);
      setCategories(data.categories ?? []);
      setNominations(data.nominations ?? []);
      setJuryMembers(data.juryMembers ?? []);
      setWinnerInvites(data.winnerInvites ?? []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load admin dashboard.',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (authReady && session?.isAdmin) {
      void loadDashboard();
    }
  }, [authReady, session?.uid, session?.isAdmin]);

  const filteredNominations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return nominations.filter((n) => {
      if (statusFilter !== 'all' && n.status !== statusFilter) return false;
      if (!q) return true;
      return (
        n.nomineeName.toLowerCase().includes(q) ||
        n.nomineeOrg.toLowerCase().includes(q) ||
        n.categoryName.toLowerCase().includes(q) ||
        n.referenceCode.toLowerCase().includes(q)
      );
    });
  }, [nominations, statusFilter, searchQuery]);

  const leaderboard = useMemo(() => {
    return [...nominations]
      .filter((n) => n.status !== 'archived')
      .sort((a, b) => {
        const scoreDiff = (b.juryAverage ?? 0) - (a.juryAverage ?? 0);
        if (scoreDiff !== 0) return scoreDiff;
        return b.voteCount - a.voteCount;
      });
  }, [nominations]);

  const handleStatusChange = async (
    nominationId: number,
    status: NominationStatus,
  ) => {
    setError(null);
    try {
      const res = await authFetch(`/api/admin/nominations/${nominationId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(payload.error || 'Failed to update status.');
      await loadDashboard();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  const handleDeleteNomination = async (nominationId: number) => {
    setError(null);
    try {
      const res = await authFetch(`/api/admin/nominations/${nominationId}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Failed to delete nomination.');
      if (inspectItem?.id === nominationId) setInspectItem(null);
      await loadDashboard();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete nomination.');
    }
  };

  const handleGenerateInvite = async (nominationId: number) => {
    setError(null);
    try {
      const res = await authFetch('/api/admin/winner-invites', {
        method: 'POST',
        body: JSON.stringify({ nominationId }),
      });
      if (!res.ok) throw new Error('Failed to create invite.');
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to issue invite.');
    }
  };

  const handleCopyInviteLink = async (inviteCode: string) => {
    const url = `${window.location.origin}${window.location.pathname}#rsvp?code=${inviteCode}`;
    await navigator.clipboard.writeText(url);
    setCopiedInviteCode(inviteCode);
    window.setTimeout(() => setCopiedInviteCode(null), 2000);
  };

  const handleCreateCategory = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await authFetch('/api/admin/categories', {
        method: 'POST',
        body: JSON.stringify({ name: newCatName, description: newCatDesc }),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(payload.error || 'Failed to add category.');
      setNewCatName('');
      setNewCatDesc('');
      await loadDashboard();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add category.');
    }
  };

  const handleToggleCategory = async (cat: Category) => {
    try {
      await authFetch(`/api/admin/categories/${cat.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !cat.isActive }),
      });
      await loadDashboard();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to toggle category.');
    }
  };

  const handleAddJuror = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await authFetch('/api/admin/jury', {
        method: 'POST',
        body: JSON.stringify({
          name: newJurorName,
          email: newJurorEmail,
          title: newJurorTitle,
          organization: newJurorOrg,
        }),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(payload.error || 'Failed to add juror.');
      setNewJurorName('');
      setNewJurorEmail('');
      setNewJurorTitle('');
      setNewJurorOrg('');
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add juror.');
    }
  };

  const handleRemoveJuror = async (id: number) => {
    await authFetch(`/api/admin/jury/${id}`, { method: 'DELETE' });
    await loadDashboard();
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSettingsSaved(false);
    setError(null);
    try {
      const res = await authFetch('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify(settingsDraft),
      });
      if (!res.ok) throw new Error('Failed to save settings.');
      setSettingsSaved(true);
      await loadDashboard();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings.');
    }
  };

  const handleExportCsv = () => {
    const header = [
      'Reference',
      'Nominee',
      'Title',
      'Organization',
      'Category',
      'Status',
      'Jury Average',
      'Jury Count',
      'Popular Votes',
      'Nominee Email',
      'Nominator Name',
      'Nominator Email',
    ];
    const rows = nominations.map((n) => [
      n.referenceCode,
      n.nomineeName,
      n.nomineeTitle,
      n.nomineeOrg,
      n.categoryName,
      n.status,
      n.juryAverage !== null ? n.juryAverage.toFixed(2) : '',
      String(n.juryCount),
      String(n.voteCount),
      n.nomineeEmail,
      n.nominatorName,
      n.nominatorEmail,
    ]);
    const csv = [header, ...rows]
      .map((row) =>
        row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','),
      )
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'iiw-she-inspires-awards-results.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (!authReady) {
    return (
      <div className="mx-auto max-w-[1100px] px-6 py-16 text-center text-sm text-[#A8A298]">
        Verifying administrator session...
      </div>
    );
  }

  if (!session) {
    return (
      <div className="mx-auto max-w-[760px] px-6 py-16">
        <div className="border border-[#D4AF37]/30 bg-[#111115] p-10 text-center">
          <Lock className="mx-auto h-9 w-9 text-[#D4AF37]" aria-hidden="true" />
          <p className="mt-4 text-xs tracking-widest text-[#D4AF37] uppercase">
            Administrator Access
          </p>
          <h1 className="font-editorial mt-2 text-4xl font-semibold text-[#F5F2EB]">
            Awards Command Console
          </h1>
          <p className="mx-auto mt-3 max-w-md text-sm text-[#A8A298]">
            Sign in with your administrator Google account to manage nominations,
            jury panel authorization, results, and winner RSVPs.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="mt-7 bg-[#D4AF37] px-6 py-3 text-sm font-semibold text-[#0B0B0D] hover:bg-[#E5C158] cursor-pointer"
          >
            Sign In with Google
          </button>
        </div>
      </div>
    );
  }

  if (!session.isAdmin) {
    return (
      <div className="mx-auto max-w-[760px] px-6 py-16">
        <div className="border border-white/15 bg-[#111115] p-10 text-center">
          <ShieldAlert
            className="mx-auto h-9 w-9 text-[#F59E0B]"
            aria-hidden="true"
          />
          <h1 className="font-editorial mt-4 text-3xl font-semibold text-[#F5F2EB]">
            Administrator Privileges Required
          </h1>
          <p className="mx-auto mt-3 max-w-lg text-sm text-[#A8A298]">
            Signed in as <span className="text-[#F5F2EB]">{session.email}</span> (role:{' '}
            <span className="capitalize text-[#D4AF37]">{session.role}</span>). Only
            designated Awards Administrators may access this dashboard.
          </p>
          <button
            type="button"
            onClick={onSignOut}
            className="mt-6 border border-white/15 px-5 py-2.5 text-xs font-medium text-[#F5F2EB] hover:border-[#D4AF37] cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1320px] px-6 py-10">
      {/* Header */}
      <div className="flex flex-col gap-5 border-b border-white/10 pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs tracking-[0.16em] text-[#D4AF37] uppercase">
            Executive Operations Console
          </p>
          <h1 className="font-editorial mt-2 text-4xl font-semibold text-[#F5F2EB]">
            Awards Admin Dashboard
          </h1>
          <p className="mt-1 text-xs text-[#A8A298]">
            Signed in as {session.email}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 border border-white/15 bg-[#111115] px-4 py-2 text-xs font-medium text-[#F5F2EB] hover:border-[#D4AF37] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden="true" />
            <span>Export Results CSV</span>
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="border border-white/15 px-4 py-2 text-xs font-medium text-[#A8A298] hover:text-[#F5F2EB] cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="mt-6 grid grid-cols-2 border border-white/10 bg-[#111115] md:grid-cols-4">
        <div className="border-b border-r border-white/10 p-5 md:border-b-0">
          <p className="text-xs text-[#A8A298]">Total Submissions</p>
          <p className="font-mono tabular-nums mt-1 text-2xl font-medium text-[#F5F2EB]">
            {nominations.length}
          </p>
        </div>
        <div className="border-b border-white/10 p-5 md:border-b-0 md:border-r">
          <p className="text-xs text-[#A8A298]">Pending Review</p>
          <p className="font-mono tabular-nums mt-1 text-2xl font-medium text-[#F59E0B]">
            {nominations.filter((n) => n.status === 'pending').length}
          </p>
        </div>
        <div className="border-r border-white/10 p-5">
          <p className="text-xs text-[#A8A298]">Total Public Votes</p>
          <p className="font-mono tabular-nums mt-1 text-2xl font-medium text-[#D4AF37]">
            {nominations.reduce((s, n) => s + n.voteCount, 0)}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[#A8A298]">Winner RSVPs Confirmed</p>
          <p className="font-mono tabular-nums mt-1 text-2xl font-medium text-[#10B981]">
            {
              winnerInvites.filter(
                (i) =>
                  i.rsvpStatus === 'attending' ||
                  i.rsvpStatus === 'attending_with_guest',
              ).length
            }{' '}
            / {winnerInvites.length}
          </p>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="mt-8 flex flex-wrap gap-2 border-b border-white/10 pb-4">
        {(
          [
            ['submissions', 'Submissions & Pipeline'],
            ['results', 'Results Leaderboard'],
            ['invites', 'Winner Invites & RSVPs'],
            ['categories', 'Categories & Jury Roster'],
            ['settings', 'Ceremony Settings'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === id
                ? 'bg-[#D4AF37] text-[#0B0B0D]'
                : 'border border-white/15 bg-[#111115] text-[#A8A298] hover:text-[#F5F2EB]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <div
          role="alert"
          className="mt-6 border border-[#EF4444]/50 bg-[#EF4444]/10 px-4 py-3 text-sm text-[#FCA5A5]"
        >
          {error}
        </div>
      )}

      {loading && nominations.length === 0 ? (
        <div className="mt-8 border border-white/10 bg-[#111115] p-12 text-center text-sm text-[#A8A298]">
          Loading administrative records...
        </div>
      ) : (
        <div className="mt-8">
          {/* TAB 1: SUBMISSIONS */}
          {activeTab === 'submissions' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search nominee, organization, category, or code..."
                  className="min-w-[260px] flex-1 border border-white/15 bg-[#111115] px-4 py-2.5 text-xs text-[#F5F2EB] focus:border-[#D4AF37] focus:outline-none"
                />
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      'all',
                      'pending',
                      'approved',
                      'finalist',
                      'winner',
                      'archived',
                    ] as const
                  ).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`px-3 py-2 text-xs capitalize cursor-pointer ${
                        statusFilter === st
                          ? 'bg-[#D4AF37] text-[#0B0B0D] font-semibold'
                          : 'border border-white/15 bg-[#111115] text-[#A8A298]'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto border border-white/10 bg-[#111115]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-[#A8A298]">
                      <th className="px-4 py-3 font-medium">Nominee</th>
                      <th className="px-4 py-3 font-medium">Category</th>
                      <th className="px-4 py-3 font-medium">Type</th>
                      <th className="px-4 py-3 font-medium text-right">Jury Avg</th>
                      <th className="px-4 py-3 font-medium text-right">Votes</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredNominations.map((nom) => (
                      <tr
                        key={nom.id}
                        className="border-b border-white/5 hover:bg-[#16161B]"
                      >
                        <td className="px-4 py-3.5">
                          <p className="font-medium text-[#F5F2EB]">
                            {nom.nomineeName}
                          </p>
                          <p className="text-[#A8A298]">
                            {nom.nomineeTitle} · {nom.nomineeOrg}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-[#D6D1C7]">
                          {nom.categoryName}
                        </td>
                        <td className="px-4 py-3.5 capitalize text-[#A8A298]">
                          {nom.nominationType}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#D4AF37]">
                          {nom.juryAverage !== null
                            ? `${nom.juryAverage.toFixed(2)} (${nom.juryCount})`
                            : '—'}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#F5F2EB]">
                          {nom.voteCount}
                        </td>
                        <td className="px-4 py-3.5">
                          <select
                            aria-label={`Status for ${nom.nomineeName}`}
                            value={nom.status}
                            onChange={(e) =>
                              handleStatusChange(
                                nom.id,
                                e.target.value as NominationStatus,
                              )
                            }
                            className="border border-white/15 bg-[#0B0B0D] px-2.5 py-1.5 text-xs capitalize text-[#F5F2EB] focus:border-[#D4AF37] focus:outline-none"
                          >
                            <option value="pending">Pending</option>
                            <option value="approved">Approved</option>
                            <option value="finalist">Finalist</option>
                            <option value="winner">Winner</option>
                            <option value="archived">Archived</option>
                          </select>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <div className="inline-flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => setInspectItem(nom)}
                              className="text-[#D4AF37] hover:text-[#E5C158] cursor-pointer"
                            >
                              Inspect
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete ${nom.nomineeName}`}
                              onClick={() => handleDeleteNomination(nom.id)}
                              className="text-[#A8A298] hover:text-[#EF4444] cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 2: RESULTS LEADERBOARD */}
          {activeTab === 'results' && (
            <div className="overflow-x-auto border border-white/10 bg-[#111115]">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-[#A8A298]">
                    <th className="px-4 py-3 font-medium">Rank</th>
                    <th className="px-4 py-3 font-medium">Nominee</th>
                    <th className="px-4 py-3 font-medium">Category</th>
                    <th className="px-4 py-3 font-medium text-right">
                      Jury Weighted Avg
                    </th>
                    <th className="px-4 py-3 font-medium text-right">
                      Panel Judges
                    </th>
                    <th className="px-4 py-3 font-medium text-right">
                      Popular Choice Votes
                    </th>
                    <th className="px-4 py-3 font-medium text-right">Outcome</th>
                  </tr>
                </thead>
                <tbody>
                  {leaderboard.map((nom, idx) => (
                    <tr
                      key={nom.id}
                      className="border-b border-white/5 hover:bg-[#16161B]"
                    >
                      <td className="px-4 py-3.5 font-mono tabular-nums text-[#A8A298]">
                        {String(idx + 1).padStart(2, '0')}
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-medium text-[#F5F2EB]">
                          {nom.nomineeName}
                        </p>
                        <p className="text-[#A8A298]">{nom.nomineeOrg}</p>
                      </td>
                      <td className="px-4 py-3.5 text-[#D6D1C7]">
                        {nom.categoryName}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#D4AF37]">
                        {nom.juryAverage !== null
                          ? `${nom.juryAverage.toFixed(2)} / 10`
                          : 'Unscored'}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#F5F2EB]">
                        {nom.juryCount}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#F5F2EB]">
                        {nom.voteCount}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        {nom.status === 'winner' ? (
                          <span className="font-semibold text-[#D4AF37]">
                            Winner Crowned
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(nom.id, 'winner')}
                            className="border border-[#D4AF37]/40 px-3 py-1 text-xs font-medium text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#0B0B0D] cursor-pointer"
                          >
                            Crown Winner
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* TAB 3: WINNER INVITES & RSVPS */}
          {activeTab === 'invites' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <p className="text-xs text-[#A8A298]">
                  Crowning a nominee as Winner automatically generates a personalized
                  black-tie RSVP link. You can also issue an invitation for any
                  finalist below.
                </p>
              </div>

              <div className="overflow-x-auto border border-white/10 bg-[#111115]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-[#A8A298]">
                      <th className="px-4 py-3 font-medium">Honoree</th>
                      <th className="px-4 py-3 font-medium">Category</th>
                      <th className="px-4 py-3 font-medium">Invite Code</th>
                      <th className="px-4 py-3 font-medium">Table</th>
                      <th className="px-4 py-3 font-medium">RSVP Status</th>
                      <th className="px-4 py-3 font-medium">Guest &amp; Dietary</th>
                      <th className="px-4 py-3 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {winnerInvites.map((inv) => (
                      <tr
                        key={inv.id}
                        className="border-b border-white/5 hover:bg-[#16161B]"
                      >
                        <td className="px-4 py-3.5">
                          <p className="font-medium text-[#F5F2EB]">
                            {inv.honoreeName}
                          </p>
                          <p className="text-[#A8A298]">{inv.honoreeOrg}</p>
                        </td>
                        <td className="px-4 py-3.5 text-[#D6D1C7]">
                          {inv.categoryName}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-[#D4AF37]">
                          {inv.inviteCode}
                        </td>
                        <td className="px-4 py-3.5 text-[#F5F2EB]">
                          {inv.tableNumber}
                        </td>
                        <td className="px-4 py-3.5 capitalize">
                          <span
                            className={
                              inv.rsvpStatus === 'declined'
                                ? 'text-[#EF4444]'
                                : inv.rsvpStatus === 'pending'
                                  ? 'text-[#F59E0B]'
                                  : 'text-[#10B981]'
                            }
                          >
                            {inv.rsvpStatus.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-[#A8A298]">
                          {inv.guestName ? `Guest: ${inv.guestName}` : 'No guest'}
                          {inv.dietaryNotes ? ` · ${inv.dietaryNotes}` : ''}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <div className="inline-flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => handleCopyInviteLink(inv.inviteCode)}
                              className="inline-flex items-center gap-1 text-[#D4AF37] hover:text-[#E5C158] cursor-pointer"
                            >
                              {copiedInviteCode === inv.inviteCode ? (
                                <>
                                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Copy Link</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenRsvpCode(inv.inviteCode)}
                              className="text-[#F5F2EB] hover:text-[#D4AF37] cursor-pointer"
                            >
                              Open Pass
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {nominations.some((n) => !n.winnerInvite && n.status !== 'archived') && (
                <div className="border border-white/10 bg-[#111115] p-5">
                  <h3 className="text-xs font-semibold text-[#F5F2EB] uppercase">
                    Issue Additional Honoree Invitations
                  </h3>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {nominations
                      .filter((n) => !n.winnerInvite && n.status !== 'archived')
                      .map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => handleGenerateInvite(n.id)}
                          className="inline-flex items-center gap-1.5 border border-white/15 bg-[#16161B] px-3 py-1.5 text-xs text-[#F5F2EB] hover:border-[#D4AF37] cursor-pointer"
                        >
                          <Plus className="h-3 w-3 text-[#D4AF37]" aria-hidden="true" />
                          <span>{n.nomineeName}</span>
                        </button>
                      ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: CATEGORIES & JURY */}
          {activeTab === 'categories' && (
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
              <section className="border border-white/10 bg-[#111115] p-6">
                <h2 className="font-editorial text-2xl font-medium text-[#F5F2EB]">
                  Award Categories
                </h2>

                <div className="mt-4 space-y-3">
                  {categories.map((cat) => (
                    <div
                      key={cat.id}
                      className="flex items-start justify-between gap-4 border border-white/10 bg-[#16161B] p-4"
                    >
                      <div>
                        <p className="text-sm font-medium text-[#F5F2EB]">
                          {cat.name}
                        </p>
                        <p className="mt-1 text-xs text-[#A8A298]">
                          {cat.description}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleCategory(cat)}
                        className={`px-3 py-1 text-xs font-medium shrink-0 cursor-pointer ${
                          cat.isActive
                            ? 'border border-[#10B981]/50 text-[#10B981]'
                            : 'border border-white/15 text-[#A8A298]'
                        }`}
                      >
                        {cat.isActive ? 'Active' : 'Hidden'}
                      </button>
                    </div>
                  ))}
                </div>

                <form onSubmit={handleCreateCategory} className="mt-6 space-y-3 border-t border-white/10 pt-5">
                  <h3 className="text-xs font-semibold text-[#D4AF37] uppercase">
                    Add New Category
                  </h3>
                  <input
                    type="text"
                    required
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="Category title"
                    className="w-full border border-white/15 bg-[#0B0B0D] px-3 py-2 text-xs text-[#F5F2EB]"
                  />
                  <textarea
                    required
                    rows={2}
                    value={newCatDesc}
                    onChange={(e) => setNewCatDesc(e.target.value)}
                    placeholder="Judging criteria & description"
                    className="w-full border border-white/15 bg-[#0B0B0D] px-3 py-2 text-xs text-[#F5F2EB]"
                  />
                  <button
                    type="submit"
                    className="bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#0B0B0D] cursor-pointer"
                  >
                    Create Category
                  </button>
                </form>
              </section>

              <section className="border border-white/10 bg-[#111115] p-6">
                <h2 className="font-editorial text-2xl font-medium text-[#F5F2EB]">
                  Authorized Jury Panel
                </h2>

                <div className="mt-4 space-y-3">
                  {juryMembers.map((member) => (
                    <div
                      key={member.id}
                      className="flex items-center justify-between gap-4 border border-white/10 bg-[#16161B] p-4"
                    >
                      <div>
                        <p className="text-sm font-medium text-[#F5F2EB]">
                          {member.name}
                        </p>
                        <p className="text-xs text-[#A8A298]">
                          {member.title} · {member.organization}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-[#D4AF37]">
                          {member.email}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove ${member.name}`}
                        onClick={() => handleRemoveJuror(member.id)}
                        className="text-[#A8A298] hover:text-[#EF4444] cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>

                <form onSubmit={handleAddJuror} className="mt-6 space-y-3 border-t border-white/10 pt-5">
                  <h3 className="text-xs font-semibold text-[#D4AF37] uppercase">
                    Authorize Jury Member
                  </h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <input
                      type="text"
                      required
                      value={newJurorName}
                      onChange={(e) => setNewJurorName(e.target.value)}
                      placeholder="Full name"
                      className="border border-white/15 bg-[#0B0B0D] px-3 py-2 text-xs text-[#F5F2EB]"
                    />
                    <input
                      type="email"
                      required
                      value={newJurorEmail}
                      onChange={(e) => setNewJurorEmail(e.target.value)}
                      placeholder="Google email address"
                      className="border border-white/15 bg-[#0B0B0D] px-3 py-2 text-xs text-[#F5F2EB]"
                    />
                    <input
                      type="text"
                      required
                      value={newJurorTitle}
                      onChange={(e) => setNewJurorTitle(e.target.value)}
                      placeholder="Executive title"
                      className="border border-white/15 bg-[#0B0B0D] px-3 py-2 text-xs text-[#F5F2EB]"
                    />
                    <input
                      type="text"
                      required
                      value={newJurorOrg}
                      onChange={(e) => setNewJurorOrg(e.target.value)}
                      placeholder="Organization"
                      className="border border-white/15 bg-[#0B0B0D] px-3 py-2 text-xs text-[#F5F2EB]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#0B0B0D] cursor-pointer"
                  >
                    Authorize Juror
                  </button>
                </form>
              </section>
            </div>
          )}

          {/* TAB 5: CEREMONY SETTINGS */}
          {activeTab === 'settings' && settings && (
            <form
              onSubmit={handleSaveSettings}
              className="max-w-3xl space-y-5 border border-white/10 bg-[#111115] p-6 md:p-8"
            >
              <h2 className="font-editorial text-2xl font-medium text-[#F5F2EB]">
                Ceremony &amp; Portal Controls
              </h2>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs text-[#A8A298]">Event Title</label>
                  <input
                    type="text"
                    value={settingsDraft.title ?? ''}
                    onChange={(e) =>
                      setSettingsDraft((s) => ({ ...s, title: e.target.value }))
                    }
                    className="mt-1.5 w-full border border-white/15 bg-[#0B0B0D] px-3 py-2 text-sm text-[#F5F2EB]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A8A298]">
                    Ceremony Date &amp; Time
                  </label>
                  <input
                    type="text"
                    value={settingsDraft.ceremonyDate ?? ''}
                    onChange={(e) =>
                      setSettingsDraft((s) => ({
                        ...s,
                        ceremonyDate: e.target.value,
                      }))
                    }
                    className="mt-1.5 w-full border border-white/15 bg-[#0B0B0D] px-3 py-2 text-sm text-[#F5F2EB]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A8A298]">Gala Venue</label>
                  <input
                    type="text"
                    value={settingsDraft.venueName ?? ''}
                    onChange={(e) =>
                      setSettingsDraft((s) => ({ ...s, venueName: e.target.value }))
                    }
                    className="mt-1.5 w-full border border-white/15 bg-[#0B0B0D] px-3 py-2 text-sm text-[#F5F2EB]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A8A298]">Dress Code</label>
                  <input
                    type="text"
                    value={settingsDraft.dressCode ?? ''}
                    onChange={(e) =>
                      setSettingsDraft((s) => ({ ...s, dressCode: e.target.value }))
                    }
                    className="mt-1.5 w-full border border-white/15 bg-[#0B0B0D] px-3 py-2 text-sm text-[#F5F2EB]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#A8A298]">Venue Address</label>
                <input
                  type="text"
                  value={settingsDraft.venueAddress ?? ''}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({
                      ...s,
                      venueAddress: e.target.value,
                    }))
                  }
                  className="mt-1.5 w-full border border-white/15 bg-[#0B0B0D] px-3 py-2 text-sm text-[#F5F2EB]"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 border-t border-white/10 pt-5 sm:grid-cols-3">
                <label className="flex items-center gap-2.5 text-xs text-[#F5F2EB]">
                  <input
                    type="checkbox"
                    checked={Boolean(settingsDraft.nominationsOpen)}
                    onChange={(e) =>
                      setSettingsDraft((s) => ({
                        ...s,
                        nominationsOpen: e.target.checked,
                      }))
                    }
                    className="accent-[#D4AF37]"
                  />
                  <span>Nominations Open</span>
                </label>
                <label className="flex items-center gap-2.5 text-xs text-[#F5F2EB]">
                  <input
                    type="checkbox"
                    checked={Boolean(settingsDraft.votingOpen)}
                    onChange={(e) =>
                      setSettingsDraft((s) => ({
                        ...s,
                        votingOpen: e.target.checked,
                      }))
                    }
                    className="accent-[#D4AF37]"
                  />
                  <span>Public Voting Open</span>
                </label>
                <label className="flex items-center gap-2.5 text-xs text-[#F5F2EB]">
                  <input
                    type="checkbox"
                    checked={Boolean(settingsDraft.showcasePublished)}
                    onChange={(e) =>
                      setSettingsDraft((s) => ({
                        ...s,
                        showcasePublished: e.target.checked,
                      }))
                    }
                    className="accent-[#D4AF37]"
                  />
                  <span>Showcase Published</span>
                </label>
              </div>

              {settingsSaved && (
                <p className="text-xs font-medium text-[#10B981]">
                  Ceremony settings saved.
                </p>
              )}

              <button
                type="submit"
                className="bg-[#D4AF37] px-6 py-2.5 text-xs font-semibold text-[#0B0B0D] hover:bg-[#E5C158] cursor-pointer"
              >
                Save Settings
              </button>
            </form>
          )}
        </div>
      )}

      {/* Inspect Submission & Jury Breakdown Modal */}
      {inspectItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Admin dossier for ${inspectItem.nomineeName}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div className="relative max-h-[90vh] w-full max-w-4xl overflow-y-auto border border-[#D4AF37]/30 bg-[#111115] p-6 md:p-8">
            <button
              type="button"
              onClick={() => setInspectItem(null)}
              aria-label="Close submission detail"
              className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center border border-white/15 text-[#A8A298] hover:text-[#F5F2EB] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
              <div className="md:col-span-4">
                <PortraitFrame
                  src={inspectItem.portraitUrl}
                  name={inspectItem.nomineeName}
                />
              </div>

              <div className="space-y-4 md:col-span-8">
                <div>
                  <p className="font-mono text-xs text-[#D4AF37]">
                    {inspectItem.referenceCode} · {inspectItem.categoryName}
                  </p>
                  <h2 className="font-editorial mt-1 text-3xl font-semibold text-[#F5F2EB]">
                    {inspectItem.nomineeName}
                  </h2>
                  <p className="text-sm text-[#D6D1C7]">
                    {inspectItem.nomineeTitle} · {inspectItem.nomineeOrg}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 border-y border-white/10 py-4 text-xs sm:grid-cols-2">
                  <div>
                    <p className="text-[#A8A298]">Nominee Contact (Private)</p>
                    <p className="mt-1 text-[#F5F2EB]">{inspectItem.nomineeEmail}</p>
                    {inspectItem.nomineePhone && (
                      <p className="text-[#A8A298]">{inspectItem.nomineePhone}</p>
                    )}
                  </div>
                  <div>
                    <p className="text-[#A8A298]">
                      Nominator ({inspectItem.nominatorRelation})
                    </p>
                    <p className="mt-1 text-[#F5F2EB]">{inspectItem.nominatorName}</p>
                    <p className="text-[#A8A298]">{inspectItem.nominatorEmail}</p>
                  </div>
                </div>

                <div>
                  <p className="text-xs text-[#A8A298] uppercase">Impact Summary</p>
                  <p className="mt-1 text-sm text-[#F5F2EB]">
                    {inspectItem.impactSummary}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-[#A8A298] uppercase">Key Achievements</p>
                  <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-[#D6D1C7]">
                    {inspectItem.keyAchievements}
                  </p>
                </div>

                <div className="border-t border-white/10 pt-4">
                  <p className="text-xs font-semibold text-[#D4AF37] uppercase">
                    Jury Evaluations ({inspectItem.juryScores.length})
                  </p>
                  {inspectItem.juryScores.length === 0 ? (
                    <p className="mt-2 text-xs text-[#A8A298]">
                      No jury evaluations recorded yet.
                    </p>
                  ) : (
                    <div className="mt-2 space-y-2">
                      {inspectItem.juryScores.map((s) => (
                        <div
                          key={s.id}
                          className="border border-white/10 bg-[#16161B] p-3 text-xs"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-medium text-[#F5F2EB]">
                              {s.jurorName}
                            </span>
                            <span className="font-mono tabular-nums text-[#D4AF37]">
                              {(s.weightedScoreX100 / 100).toFixed(2)} / 10
                            </span>
                          </div>
                          <p className="mt-1 text-[#A8A298]">{s.comments}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
