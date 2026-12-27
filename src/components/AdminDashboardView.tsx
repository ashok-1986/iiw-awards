import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Archive,
  Check,
  Copy,
  Download,
  KeyRound,
  Lock,
  Plus,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { EvidenceList } from './EvidenceList.tsx';
import type {
  AdminNomination,
  Category,
  DuplicateMatch,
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

const DUPLICATE_REASON_LABEL: Record<DuplicateMatch['reasons'][number], string> = {
  same_email_same_category: 'Same email & category',
  same_email_other_category: 'Same email (other category)',
  same_name_same_category: 'Same name & category',
  same_name_other_category: 'Same name (other category)',
  same_phone: 'Same phone number',
};

// Public text must never run as a spreadsheet formula.
function csvCell(value: unknown): string {
  const text = String(value);
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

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

  // New Jury form & Bulk Email / Non-Google Access Code state
  const [newJurorName, setNewJurorName] = useState('');
  const [newJurorEmail, setNewJurorEmail] = useState('');
  const [newJurorTitle, setNewJurorTitle] = useState('');
  const [newJurorOrg, setNewJurorOrg] = useState('');
  const [bulkEmails, setBulkEmails] = useState('');
  const [bulkResult, setBulkResult] = useState<string | null>(null);
  const [issuedCode, setIssuedCode] = useState<{
    email: string;
    name: string;
    accessCode: string;
  } | null>(null);
  const [copiedAccessCode, setCopiedAccessCode] = useState(false);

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

  const duplicateFlaggedCount = useMemo(
    () =>
      nominations.filter(
        (n) =>
          n.status !== 'archived' && (n.duplicateMatches?.length ?? 0) > 0,
      ).length,
    [nominations],
  );

  const filteredNominations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return nominations.filter((n) => {
      if (statusFilter === 'duplicates') {
        if (
          n.status === 'archived' ||
          (n.duplicateMatches?.length ?? 0) === 0
        ) {
          return false;
        }
      } else if (statusFilter !== 'all' && n.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        n.nomineeName.toLowerCase().includes(q) ||
        n.nomineeOrg.toLowerCase().includes(q) ||
        n.categoryName.toLowerCase().includes(q) ||
        n.referenceCode.toLowerCase().includes(q) ||
        n.nomineeEmail.toLowerCase().includes(q)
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
      if (inspectItem?.id === nominationId && status === 'archived') {
        setInspectItem(null);
      }
      await loadDashboard();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  const handleDeleteNomination = async (nominationId: number) => {
    if (!window.confirm('Delete this nomination for good? This cannot be undone. To only hide it, set its status to Archived.')) return;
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
    if (!window.confirm('Remove this jury member? They will no longer be able to sign in.')) return;
    await authFetch(`/api/admin/jury/${id}`, { method: 'DELETE' });
    await loadDashboard();
  };

  const handleBulkAuthorizeJurors = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBulkResult(null);
    try {
      const res = await authFetch('/api/admin/jury/bulk', {
        method: 'POST',
        body: JSON.stringify({ emails: bulkEmails }),
      });
      const payload = (await res.json()) as {
        error?: string;
        addedCount?: number;
      };
      if (!res.ok) throw new Error(payload.error || 'Failed to add email list.');
      setBulkResult(`Authorized ${payload.addedCount ?? 0} email address(es) on the Jury roster.`);
      setBulkEmails('');
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bulk authorization failed.');
    }
  };

  const handleGenerateAccessCode = async (member: JuryMember) => {
    setError(null);
    setCopiedAccessCode(false);
    try {
      const res = await authFetch(`/api/admin/jury/${member.id}/generate-code`, {
        method: 'POST',
      });
      const payload = (await res.json()) as {
        error?: string;
        accessCode?: string;
        email?: string;
        name?: string;
      };
      if (!res.ok || !payload.accessCode) {
        throw new Error(payload.error || 'Failed to generate access code.');
      }
      setIssuedCode({
        accessCode: payload.accessCode,
        email: payload.email ?? member.email,
        name: payload.name ?? member.name,
      });
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate access code.');
    }
  };

  const handleCopyAccessCode = async () => {
    if (!issuedCode) return;
    await navigator.clipboard.writeText(issuedCode.accessCode);
    setCopiedAccessCode(true);
    window.setTimeout(() => setCopiedAccessCode(false), 2000);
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
      'Duplicate Matches',
      'Jury Average',
      'Jury Count',
      'Popular Votes',
      'Nominee Email',
      'Nominator Name',
      'Nominator Email',
      'Nominee Phone',
      'Nominator Phone',
      'Relationship',
      'Link',
      'Impact Summary',
      'Achievements',
      'Submitted',
      'Under 18',
      'Guardian Name',
      'Guardian Email',
      'Evidence',
    ];
    const rows = nominations.map((n) => [
      n.referenceCode,
      n.nomineeName,
      n.nomineeTitle,
      n.nomineeOrg,
      n.categoryName,
      n.status,
      (n.duplicateMatches ?? []).map((m) => m.referenceCode).join('; '),
      n.juryAverage !== null ? n.juryAverage.toFixed(2) : '',
      String(n.juryCount),
      String(n.voteCount),
      n.nomineeEmail,
      n.nominatorName,
      n.nominatorEmail,
      n.nomineePhone ?? '',
      n.nominatorPhone ?? '',
      n.nominatorRelation,
      n.nomineeLinkedin ?? '',
      n.impactSummary,
      n.keyAchievements,
      n.createdAt,
      n.isMinor ? 'Yes' : 'No',
      n.guardianName ?? '',
      n.guardianEmail ?? '',
      n.evidence.map((e) => e.name).join('; '),
    ]);
    const csv = [header, ...rows]
      .map((row) =>
        row.map(csvCell).join(','),
      )
      .join('\n');
    // The byte order mark makes Excel read accents and Indian scripts correctly.
    const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'iiw-she-inspires-awards-results.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // The same entries the jury sees: everything except archived ones.
  const reviewableNominations = nominations.filter((n) =>
    ['pending', 'approved', 'finalist', 'winner'].includes(n.status),
  );
  const scoredBy = (email: string) =>
    reviewableNominations.filter((n) =>
      n.juryScores.some((s) => s.jurorEmail.toLowerCase() === email.toLowerCase()),
    ).length;

  if (!authReady) {
    return (
      <div className="mx-auto max-w-[1100px] px-6 py-16 text-center text-sm text-[#6E6164]">
        Verifying administrator session...
      </div>
    );
  }

  if (!session) {
    return (
      <div className="mx-auto max-w-[760px] px-6 py-16">
        <div className="border border-[#C59B27]/50 bg-[#FFFDFA] p-10 text-center shadow-[0_8px_32px_rgba(74,14,27,0.06)]">
          <Lock className="mx-auto h-9 w-9 text-[#7A1426]" aria-hidden="true" />
          <p className="mt-4 text-xs font-semibold tracking-widest text-[#8C6A12] uppercase">
            Administrator Access
          </p>
          <h1 className="font-editorial mt-2 text-4xl font-semibold text-[#1E1619]">
            Awards Command Console
          </h1>
          <p className="mx-auto mt-3 max-w-md text-sm text-[#4A3F42]">
            Sign in with your administrator Google account to manage nominations,
            duplicate reviews, jury authorization, results, and winner RSVPs.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="mt-7 bg-[#7A1426] px-6 py-3 text-sm font-semibold text-[#FBF8F3] hover:bg-[#5D0F1D] cursor-pointer"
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
        <div className="border border-[#E0D4C1] bg-[#FFFDFA] p-10 text-center shadow-[0_8px_32px_rgba(74,14,27,0.06)]">
          <ShieldAlert
            className="mx-auto h-9 w-9 text-[#92400E]"
            aria-hidden="true"
          />
          <h1 className="font-editorial mt-4 text-3xl font-semibold text-[#1E1619]">
            Administrator Privileges Required
          </h1>
          <p className="mx-auto mt-3 max-w-lg text-sm text-[#4A3F42]">
            Signed in as <span className="font-medium text-[#1E1619]">{session.email}</span> (role:{' '}
            <span className="capitalize text-[#7A1426]">{session.role}</span>). Only
            designated Awards Administrators may access this dashboard.
          </p>
          <button
            type="button"
            onClick={onSignOut}
            className="mt-6 border border-[#D4C5AE] px-5 py-2.5 text-xs font-semibold text-[#1E1619] hover:border-[#7A1426] cursor-pointer"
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
      <div className="flex flex-col gap-5 border-b border-[#C59B27]/40 pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-[0.16em] text-[#8C6A12] uppercase">
            Executive Operations Console
          </p>
          <h1 className="font-editorial mt-2 text-4xl font-semibold text-[#1E1619]">
            Awards Admin Dashboard
          </h1>
          <p className="mt-1 text-xs text-[#6E6164]">
            Signed in as {session.email}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 border border-[#D4C5AE] bg-[#FFFDFA] px-4 py-2 text-xs font-semibold text-[#1E1619] hover:border-[#7A1426] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#8C6A12]" aria-hidden="true" />
            <span>Export Results CSV</span>
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="border border-[#D4C5AE] px-4 py-2 text-xs font-semibold text-[#6E6164] hover:text-[#1E1619] cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="mt-6 grid grid-cols-2 border border-[#E0D4C1] bg-[#FFFDFA] shadow-[0_2px_12px_rgba(74,14,27,0.04)] md:grid-cols-5">
        <div className="border-b border-r border-[#E0D4C1] p-5 md:border-b-0">
          <p className="text-xs text-[#6E6164]">Total Submissions</p>
          <p className="font-mono tabular-nums mt-1 text-2xl font-semibold text-[#1E1619]">
            {nominations.length}
          </p>
        </div>
        <div className="border-b border-[#E0D4C1] p-5 md:border-b-0 md:border-r">
          <p className="text-xs text-[#6E6164]">Pending Review</p>
          <p className="font-mono tabular-nums mt-1 text-2xl font-semibold text-[#92400E]">
            {nominations.filter((n) => n.status === 'pending').length}
          </p>
        </div>
        <div className="border-b border-r border-[#E0D4C1] p-5 md:border-b-0">
          <p className="text-xs text-[#6E6164]">Possible Duplicates</p>
          <p className="font-mono tabular-nums mt-1 text-2xl font-semibold text-[#991B1B]">
            {duplicateFlaggedCount}
          </p>
        </div>
        <div className="border-r border-[#E0D4C1] p-5">
          <p className="text-xs text-[#6E6164]">Total Public Votes</p>
          <p className="font-mono tabular-nums mt-1 text-2xl font-semibold text-[#7A1426]">
            {nominations.reduce((s, n) => s + n.voteCount, 0)}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[#6E6164]">Winner RSVPs</p>
          <p className="font-mono tabular-nums mt-1 text-2xl font-semibold text-[#166534]">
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
      <div className="mt-8 flex flex-wrap gap-2 border-b border-[#E0D4C1] pb-4">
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
                ? 'bg-[#7A1426] text-[#FBF8F3]'
                : 'border border-[#D4C5AE] bg-[#FFFDFA] text-[#4A3F42] hover:border-[#7A1426] hover:text-[#1E1619]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <div
          role="alert"
          className="mt-6 border border-[#991B1B]/40 bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]"
        >
          {error}
        </div>
      )}

      {loading && nominations.length === 0 ? (
        <div className="mt-8 border border-[#E0D4C1] bg-[#FFFDFA] p-12 text-center text-sm text-[#6E6164]">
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
                  placeholder="Search nominee, email, organization, category, or code..."
                  className="min-w-[260px] flex-1 border border-[#D4C5AE] bg-[#FFFDFA] px-4 py-2.5 text-xs text-[#1E1619] placeholder:text-[#6E6164]/60 focus:border-[#7A1426] focus:outline-none"
                />
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['all', 'All'],
                      ['pending', 'Pending'],
                      ['duplicates', `Duplicates (${duplicateFlaggedCount})`],
                      ['approved', 'Approved'],
                      ['finalist', 'Finalist'],
                      ['winner', 'Winner'],
                      ['archived', 'Archived'],
                    ] as const
                  ).map(([st, label]) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`px-3 py-2 text-xs font-medium cursor-pointer ${
                        statusFilter === st
                          ? 'bg-[#7A1426] text-[#FBF8F3] font-semibold'
                          : st === 'duplicates' && duplicateFlaggedCount > 0
                            ? 'border border-[#B45309]/50 bg-[#FFFBEB] text-[#92400E]'
                            : 'border border-[#D4C5AE] bg-[#FFFDFA] text-[#4A3F42] hover:border-[#7A1426]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto border border-[#E0D4C1] bg-[#FFFDFA] shadow-[0_2px_12px_rgba(74,14,27,0.04)]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E0D4C1] bg-[#F1EAE0] text-[#4A3F42]">
                      <th className="px-4 py-3 font-semibold">Nominee</th>
                      <th className="px-4 py-3 font-semibold">Category</th>
                      <th className="px-4 py-3 font-semibold">Type</th>
                      <th className="px-4 py-3 font-semibold text-right">Jury Avg</th>
                      <th className="px-4 py-3 font-semibold text-right">Votes</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredNominations.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="px-4 py-10 text-center text-[#6E6164]"
                        >
                          {statusFilter === 'duplicates'
                            ? 'No duplicate nominations detected among active entries.'
                            : 'No submissions match your current filter.'}
                        </td>
                      </tr>
                    ) : (
                      filteredNominations.map((nom) => {
                        const matchCount = nom.duplicateMatches?.length ?? 0;
                        return (
                          <tr
                            key={nom.id}
                            className="border-b border-[#EFE7DA] hover:bg-[#FAF6EE]"
                          >
                            <td className="px-4 py-3.5">
                              <p className="font-semibold text-[#1E1619]">
                                {nom.nomineeName}
                              </p>
                              <p className="text-[#6E6164]">
                                {nom.nomineeTitle} · {nom.nomineeOrg}
                              </p>
                              {nom.isMinor && (
                                <p className="mt-1 font-semibold text-[#7A1426]">Under 18</p>
                              )}
                              {nom.status !== 'archived' && matchCount > 0 && (
                                <p className="mt-1 inline-flex items-center gap-1 font-medium text-[#92400E]">
                                  <AlertTriangle
                                    className="h-3 w-3 shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span>
                                    {matchCount} possible duplicate
                                    {matchCount > 1 ? 's' : ''} (
                                    {nom.duplicateMatches!
                                      .map((m) => m.referenceCode)
                                      .join(', ')}
                                    )
                                  </span>
                                </p>
                              )}
                            </td>
                            <td className="px-4 py-3.5 text-[#4A3F42]">
                              {nom.categoryName}
                            </td>
                            <td className="px-4 py-3.5 capitalize text-[#6E6164]">
                              {nom.nominationType}
                            </td>
                            <td className="px-4 py-3.5 text-right font-mono tabular-nums font-medium text-[#7A1426]">
                              {nom.juryAverage !== null
                                ? `${nom.juryAverage.toFixed(2)} (${nom.juryCount})`
                                : '—'}
                            </td>
                            <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#1E1619]">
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
                                className="border border-[#D4C5AE] bg-[#FFFDFA] px-2.5 py-1.5 text-xs capitalize text-[#1E1619] focus:border-[#7A1426] focus:outline-none"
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
                                  className="font-semibold text-[#7A1426] hover:text-[#8C6A12] cursor-pointer"
                                >
                                  Inspect
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Delete ${nom.nomineeName}`}
                                  onClick={() => handleDeleteNomination(nom.id)}
                                  className="text-[#6E6164] hover:text-[#991B1B] cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 2: RESULTS LEADERBOARD */}
          {activeTab === 'results' && (
            <div className="overflow-x-auto border border-[#E0D4C1] bg-[#FFFDFA] shadow-[0_2px_12px_rgba(74,14,27,0.04)]">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E0D4C1] bg-[#F1EAE0] text-[#4A3F42]">
                    <th className="px-4 py-3 font-semibold">Rank</th>
                    <th className="px-4 py-3 font-semibold">Nominee</th>
                    <th className="px-4 py-3 font-semibold">Category</th>
                    <th className="px-4 py-3 font-semibold text-right">
                      Jury Weighted Avg
                    </th>
                    <th className="px-4 py-3 font-semibold text-right">
                      Panel Judges
                    </th>
                    <th className="px-4 py-3 font-semibold text-right">
                      Popular Choice Votes
                    </th>
                    <th className="px-4 py-3 font-semibold text-right">Outcome</th>
                  </tr>
                </thead>
                <tbody>
                  {leaderboard.map((nom, idx) => (
                    <tr
                      key={nom.id}
                      className="border-b border-[#EFE7DA] hover:bg-[#FAF6EE]"
                    >
                      <td className="px-4 py-3.5 font-mono tabular-nums text-[#6E6164]">
                        {String(idx + 1).padStart(2, '0')}
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-[#1E1619]">
                          {nom.nomineeName}
                        </p>
                        <p className="text-[#6E6164]">{nom.nomineeOrg}</p>
                      </td>
                      <td className="px-4 py-3.5 text-[#4A3F42]">
                        {nom.categoryName}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums font-medium text-[#7A1426]">
                        {nom.juryAverage !== null
                          ? `${nom.juryAverage.toFixed(2)} / 100`
                          : 'Unscored'}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#1E1619]">
                        {nom.juryCount}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#1E1619]">
                        {nom.voteCount}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        {nom.status === 'winner' ? (
                          <span className="font-semibold text-[#8C6A12]">
                            Winner Crowned
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(nom.id, 'winner')}
                            className="border border-[#C59B27] px-3 py-1 text-xs font-semibold text-[#7A1426] hover:bg-[#7A1426] hover:text-[#FBF8F3] cursor-pointer"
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
                <p className="text-xs text-[#4A3F42]">
                  Crowning a nominee as Winner automatically generates a personalized
                  Palace of Westminster RSVP link. You can also issue an invitation
                  for any finalist below.
                </p>
              </div>

              <div className="overflow-x-auto border border-[#E0D4C1] bg-[#FFFDFA] shadow-[0_2px_12px_rgba(74,14,27,0.04)]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E0D4C1] bg-[#F1EAE0] text-[#4A3F42]">
                      <th className="px-4 py-3 font-semibold">Honoree</th>
                      <th className="px-4 py-3 font-semibold">Category</th>
                      <th className="px-4 py-3 font-semibold">Invite Code</th>
                      <th className="px-4 py-3 font-semibold">Table</th>
                      <th className="px-4 py-3 font-semibold">RSVP Status</th>
                      <th className="px-4 py-3 font-semibold">Guest &amp; Dietary</th>
                      <th className="px-4 py-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {winnerInvites.map((inv) => (
                      <tr
                        key={inv.id}
                        className="border-b border-[#EFE7DA] hover:bg-[#FAF6EE]"
                      >
                        <td className="px-4 py-3.5">
                          <p className="font-semibold text-[#1E1619]">
                            {inv.honoreeName}
                          </p>
                          <p className="text-[#6E6164]">{inv.honoreeOrg}</p>
                        </td>
                        <td className="px-4 py-3.5 text-[#4A3F42]">
                          {inv.categoryName}
                        </td>
                        <td className="px-4 py-3.5 font-mono font-medium text-[#7A1426]">
                          {inv.inviteCode}
                        </td>
                        <td className="px-4 py-3.5 text-[#1E1619]">
                          {inv.tableNumber}
                        </td>
                        <td className="px-4 py-3.5 capitalize font-medium">
                          <span
                            className={
                              inv.rsvpStatus === 'declined'
                                ? 'text-[#991B1B]'
                                : inv.rsvpStatus === 'pending'
                                  ? 'text-[#92400E]'
                                  : 'text-[#166534]'
                            }
                          >
                            {inv.rsvpStatus.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-[#6E6164]">
                          {inv.guestName ? `Guests: ${[inv.guestName, inv.guestName2].filter(Boolean).join(', ')}` : 'No guest'}
                          {inv.dietaryNotes ? ` · ${inv.dietaryNotes}` : ''}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <div className="inline-flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => handleCopyInviteLink(inv.inviteCode)}
                              className="inline-flex items-center gap-1 font-semibold text-[#7A1426] hover:text-[#8C6A12] cursor-pointer"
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
                              className="font-medium text-[#1E1619] hover:text-[#7A1426] cursor-pointer"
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
                <div className="border border-[#E0D4C1] bg-[#FFFDFA] p-5">
                  <h3 className="text-xs font-semibold text-[#1E1619] uppercase">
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
                          className="inline-flex items-center gap-1.5 border border-[#D4C5AE] bg-[#FAF6EE] px-3 py-1.5 text-xs font-medium text-[#1E1619] hover:border-[#7A1426] cursor-pointer"
                        >
                          <Plus className="h-3 w-3 text-[#7A1426]" aria-hidden="true" />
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
              <section className="border border-[#E0D4C1] bg-[#FFFDFA] p-6 shadow-[0_2px_12px_rgba(74,14,27,0.04)]">
                <h2 className="font-editorial text-2xl font-semibold text-[#1E1619]">
                  Award Categories
                </h2>

                <div className="mt-4 space-y-3">
                  {categories.map((cat) => (
                    <div
                      key={cat.id}
                      className="flex items-start justify-between gap-4 border border-[#E0D4C1] bg-[#F8F4EC] p-4"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#1E1619]">
                          {cat.name}
                        </p>
                        <p className="mt-1 text-xs text-[#6E6164]">
                          {cat.description}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleCategory(cat)}
                        className={`px-3 py-1 text-xs font-semibold shrink-0 cursor-pointer ${
                          cat.isActive
                            ? 'border border-[#166534]/40 bg-[#ECFDF5] text-[#166534]'
                            : 'border border-[#D4C5AE] text-[#6E6164]'
                        }`}
                      >
                        {cat.isActive ? 'Active' : 'Hidden'}
                      </button>
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={handleCreateCategory}
                  className="mt-6 space-y-3 border-t border-[#E0D4C1] pt-5"
                >
                  <h3 className="text-xs font-semibold text-[#7A1426] uppercase">
                    Add New Category
                  </h3>
                  <input
                    type="text"
                    required
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="Category title"
                    className="w-full border border-[#D4C5AE] bg-[#FFFDFA] px-3 py-2 text-xs text-[#1E1619]"
                  />
                  <textarea
                    required
                    rows={2}
                    value={newCatDesc}
                    onChange={(e) => setNewCatDesc(e.target.value)}
                    placeholder="Judging criteria & description"
                    className="w-full border border-[#D4C5AE] bg-[#FFFDFA] px-3 py-2 text-xs text-[#1E1619]"
                  />
                  <button
                    type="submit"
                    className="bg-[#7A1426] px-4 py-2 text-xs font-semibold text-[#FBF8F3] hover:bg-[#5D0F1D] cursor-pointer"
                  >
                    Create Category
                  </button>
                </form>
              </section>

              <section className="royal-gloss-card border border-[#E0D4C1] p-6">
                <h2 className="font-editorial text-2xl font-semibold text-[#1E1619]">
                  Authorized Jury Panel
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#6E6164]">
                  Google / GSuite jurors sign in with Google directly. For non-Google
                  jurors (Outlook, Yahoo, iCloud, Microsoft 365), click{' '}
                  <strong className="text-[#1E1619]">Access Code</strong> to issue a
                  personal sign-in code.
                </p>

                {issuedCode && (
                  <div
                    role="status"
                    className="mt-4 border border-[#C59B27]/60 bg-[#FAF6EE] p-4 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-[#7A1426]">
                          One-Time Access Code for {issuedCode.name}
                        </p>
                        <p className="mt-0.5 text-[#4A3F42]">{issuedCode.email}</p>
                      </div>
                      <button
                        type="button"
                        aria-label="Dismiss access code banner"
                        onClick={() => setIssuedCode(null)}
                        className="text-[#6E6164] hover:text-[#1E1619] cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <code className="border border-[#D4C5AE] bg-[#FFFDFA] px-3 py-1.5 font-mono text-sm font-semibold tracking-wider text-[#1E1619]">
                        {issuedCode.accessCode}
                      </code>
                      <button
                        type="button"
                        onClick={handleCopyAccessCode}
                        className="inline-flex items-center gap-1.5 bg-[#7A1426] px-3 py-1.5 font-semibold text-[#FBF8F3] hover:bg-[#5D0F1D] cursor-pointer"
                      >
                        {copiedAccessCode ? (
                          <>
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Copy Code</span>
                          </>
                        )}
                      </button>
                    </div>
                    <p className="mt-2 text-[11px] text-[#6E6164]">
                      Save or send this code securely to the juror — for security, it is
                      shown only once.
                    </p>
                  </div>
                )}

                <div className="mt-4 max-h-[380px] space-y-3 overflow-y-auto pr-1">
                  {juryMembers.map((member) => (
                    <div
                      key={member.id}
                      className="flex flex-wrap items-center justify-between gap-3 border border-[#E0D4C1] bg-[#F8F4EC] p-4"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-[#1E1619]">
                          {member.name}
                        </p>
                        <p className="text-xs text-[#6E6164]">
                          {member.title} · {member.organization}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-[#7A1426] break-all">
                          {member.email}
                        </p>
                        <p className="mt-1 text-[11px] text-[#4A3F42]">
                          {member.hasAccessCode
                            ? 'Access Code set (non-Google ready)'
                            : 'Google sign-in only (no code yet)'}
                        </p>
                        <p className="mt-1 text-[11px] font-semibold text-[#1E1619]">
                          Scored {scoredBy(member.email)} of {reviewableNominations.length}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleGenerateAccessCode(member)}
                          className="inline-flex items-center gap-1 border border-[#C59B27] bg-[#FFFDFA] px-2.5 py-1.5 text-[11px] font-semibold text-[#7A1426] hover:bg-[#FAF6EE] cursor-pointer"
                        >
                          <KeyRound className="h-3 w-3" aria-hidden="true" />
                          <span>{member.hasAccessCode ? 'Reset Code' : 'Access Code'}</span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove ${member.name}`}
                          onClick={() => handleRemoveJuror(member.id)}
                          className="p-1.5 text-[#6E6164] hover:text-[#991B1B] cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Bulk Email Authorization */}
                <form
                  onSubmit={handleBulkAuthorizeJurors}
                  className="mt-6 space-y-3 border-t border-[#E0D4C1] pt-5"
                >
                  <h3 className="text-xs font-semibold text-[#7A1426] uppercase">
                    Bulk Authorize Jury Emails
                  </h3>
                  <textarea
                    rows={3}
                    value={bulkEmails}
                    onChange={(e) => setBulkEmails(e.target.value)}
                    placeholder="Paste comma, semicolon, or line-separated emails:&#10;judge1@gmail.com, judge2@outlook.com"
                    className="w-full border border-[#D4C5AE] bg-[#FFFDFA] px-3 py-2 text-xs text-[#1E1619]"
                  />
                  {bulkResult && (
                    <p className="text-xs font-semibold text-[#166534]">{bulkResult}</p>
                  )}
                  <button
                    type="submit"
                    className="royal-gloss-btn-gold px-4 py-2 text-xs font-semibold text-[#1E1619] cursor-pointer"
                  >
                    Authorize Email List
                  </button>
                </form>

                <form
                  onSubmit={handleAddJuror}
                  className="mt-6 space-y-3 border-t border-[#E0D4C1] pt-5"
                >
                  <h3 className="text-xs font-semibold text-[#7A1426] uppercase">
                    Add Individual Jury Member
                  </h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <input
                      type="text"
                      required
                      value={newJurorName}
                      onChange={(e) => setNewJurorName(e.target.value)}
                      placeholder="Full name"
                      className="border border-[#D4C5AE] bg-[#FFFDFA] px-3 py-2 text-xs text-[#1E1619]"
                    />
                    <input
                      type="email"
                      required
                      value={newJurorEmail}
                      onChange={(e) => setNewJurorEmail(e.target.value)}
                      placeholder="Email address (Google or non-Google)"
                      className="border border-[#D4C5AE] bg-[#FFFDFA] px-3 py-2 text-xs text-[#1E1619]"
                    />
                    <input
                      type="text"
                      required
                      value={newJurorTitle}
                      onChange={(e) => setNewJurorTitle(e.target.value)}
                      placeholder="Role / Title"
                      className="border border-[#D4C5AE] bg-[#FFFDFA] px-3 py-2 text-xs text-[#1E1619]"
                    />
                    <input
                      type="text"
                      required
                      value={newJurorOrg}
                      onChange={(e) => setNewJurorOrg(e.target.value)}
                      placeholder="Organization"
                      className="border border-[#D4C5AE] bg-[#FFFDFA] px-3 py-2 text-xs text-[#1E1619]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="royal-gloss-btn-crimson px-4 py-2 text-xs font-semibold text-[#FBF8F3] cursor-pointer"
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
              className="max-w-3xl space-y-5 border border-[#E0D4C1] bg-[#FFFDFA] p-6 md:p-8 shadow-[0_2px_12px_rgba(74,14,27,0.04)]"
            >
              <h2 className="font-editorial text-2xl font-semibold text-[#1E1619]">
                Ceremony &amp; Portal Controls
              </h2>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#4A3F42]">
                    Event Title
                  </label>
                  <input
                    type="text"
                    value={settingsDraft.title ?? ''}
                    onChange={(e) =>
                      setSettingsDraft((s) => ({ ...s, title: e.target.value }))
                    }
                    className="mt-1.5 w-full border border-[#D4C5AE] bg-[#FFFDFA] px-3 py-2 text-sm text-[#1E1619]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4A3F42]">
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
                    className="mt-1.5 w-full border border-[#D4C5AE] bg-[#FFFDFA] px-3 py-2 text-sm text-[#1E1619]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4A3F42]">
                    Gala Venue
                  </label>
                  <input
                    type="text"
                    value={settingsDraft.venueName ?? ''}
                    onChange={(e) =>
                      setSettingsDraft((s) => ({ ...s, venueName: e.target.value }))
                    }
                    className="mt-1.5 w-full border border-[#D4C5AE] bg-[#FFFDFA] px-3 py-2 text-sm text-[#1E1619]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4A3F42]">
                    Dress Code
                  </label>
                  <input
                    type="text"
                    value={settingsDraft.dressCode ?? ''}
                    onChange={(e) =>
                      setSettingsDraft((s) => ({ ...s, dressCode: e.target.value }))
                    }
                    className="mt-1.5 w-full border border-[#D4C5AE] bg-[#FFFDFA] px-3 py-2 text-sm text-[#1E1619]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A3F42]">
                  Venue Address
                </label>
                <input
                  type="text"
                  value={settingsDraft.venueAddress ?? ''}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({
                      ...s,
                      venueAddress: e.target.value,
                    }))
                  }
                  className="mt-1.5 w-full border border-[#D4C5AE] bg-[#FFFDFA] px-3 py-2 text-sm text-[#1E1619]"
                />
              </div>

              <div className="border-t border-[#E0D4C1] pt-5">
                <label
                  htmlFor="nominations-close-at"
                  className="block text-xs font-semibold text-[#7A1426]"
                >
                  Nomination Closing Date &amp; Time (Auto-Close)
                </label>
                <p className="mt-1 text-xs text-[#6E6164]">
                  Public nominations remain open until this timestamp, then close
                  automatically and unlock candidate dossiers strictly for the authorized
                  Jury Panel. Leave blank to control open/close manually below.
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <input
                    id="nominations-close-at"
                    type="datetime-local"
                    value={(() => {
                      const raw = settingsDraft.nominationsCloseAt;
                      if (!raw) return '';
                      const d = new Date(raw);
                      if (Number.isNaN(d.getTime())) return '';
                      const pad = (n: number) => String(n).padStart(2, '0');
                      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
                    })()}
                    onChange={(e) =>
                      setSettingsDraft((s) => ({
                        ...s,
                        nominationsCloseAt: e.target.value
                          ? new Date(e.target.value).toISOString()
                          : null,
                      }))
                    }
                    className="border border-[#D4C5AE] bg-[#FFFDFA] px-3 py-2 text-sm text-[#1E1619]"
                  />
                  {settingsDraft.nominationsCloseAt && (
                    <button
                      type="button"
                      onClick={() =>
                        setSettingsDraft((s) => ({
                          ...s,
                          nominationsCloseAt: null,
                        }))
                      }
                      className="text-xs font-medium text-[#7A1426] underline cursor-pointer"
                    >
                      Clear Deadline
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 border-t border-[#E0D4C1] pt-5 sm:grid-cols-3">
                <label className="flex items-center gap-2.5 text-xs font-medium text-[#1E1619]">
                  <input
                    type="checkbox"
                    checked={Boolean(settingsDraft.nominationsOpen)}
                    onChange={(e) =>
                      setSettingsDraft((s) => ({
                        ...s,
                        nominationsOpen: e.target.checked,
                      }))
                    }
                    className="accent-[#7A1426]"
                  />
                  <span>Nominations Open</span>
                </label>
                <label className="flex items-center gap-2.5 text-xs font-medium text-[#1E1619]">
                  <input
                    type="checkbox"
                    checked={Boolean(settingsDraft.votingOpen)}
                    onChange={(e) =>
                      setSettingsDraft((s) => ({
                        ...s,
                        votingOpen: e.target.checked,
                      }))
                    }
                    className="accent-[#7A1426]"
                  />
                  <span>Jury Voting Open</span>
                </label>
                <label className="flex items-center gap-2.5 text-xs font-medium text-[#1E1619]">
                  <input
                    type="checkbox"
                    checked={Boolean(settingsDraft.showcasePublished)}
                    onChange={(e) =>
                      setSettingsDraft((s) => ({
                        ...s,
                        showcasePublished: e.target.checked,
                      }))
                    }
                    className="accent-[#7A1426]"
                  />
                  <span>Showcase Published</span>
                </label>
              </div>

              {settingsSaved && (
                <p className="text-xs font-semibold text-[#166534]">
                  Ceremony settings saved.
                </p>
              )}

              <button
                type="submit"
                className="royal-gloss-btn-crimson px-6 py-2.5 text-xs font-semibold text-[#FBF8F3] cursor-pointer"
              >
                Save Settings
              </button>
            </form>
          )}
        </div>
      )}

      {/* Inspect Submission, Duplicate Review & Jury Breakdown Modal */}
      {inspectItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Admin dossier for ${inspectItem.nomineeName}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#2A0910]/65 p-4 backdrop-blur-sm"
        >
          <div className="relative max-h-[90vh] w-full max-w-4xl overflow-y-auto border border-[#C59B27]/60 bg-[#FFFDFA] p-6 md:p-8 shadow-2xl">
            <button
              type="button"
              onClick={() => setInspectItem(null)}
              aria-label="Close submission detail"
              className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center border border-[#D4C5AE] text-[#4A3F42] hover:text-[#1E1619] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
              <div className="space-y-3 md:col-span-4">
                <PortraitFrame
                  src={inspectItem.portraitUrl}
                  name={inspectItem.nomineeName}
                />
                <p className="text-[11px] leading-relaxed text-[#6E6164]">
                  Review check: confirm the photo shows only one person clearly
                  before moving status to Approved.
                </p>
              </div>

              <div className="space-y-4 md:col-span-8">
                <div>
                  <p className="font-mono text-xs font-medium text-[#8C6A12]">
                    {inspectItem.referenceCode} · {inspectItem.categoryName}
                  </p>
                  <h2 className="font-editorial mt-1 text-3xl font-semibold text-[#1E1619]">
                    {inspectItem.nomineeName}
                  </h2>
                  <p className="text-sm text-[#4A3F42]">
                    {inspectItem.nomineeTitle} · {inspectItem.nomineeOrg}
                  </p>
                  {inspectItem.isMinor && (
                    <p className="mt-1 text-sm font-semibold text-[#7A1426]">
                      Under 18. Parent or guardian: {inspectItem.guardianName} ({inspectItem.guardianEmail})
                    </p>
                  )}
                </div>

                {(inspectItem.duplicateMatches?.length ?? 0) > 0 &&
                  inspectItem.status !== 'archived' && (
                    <div className="border border-[#B45309]/40 bg-[#FFFBEB] p-4 text-xs text-[#92400E]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-semibold">
                          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                          Potential Duplicate Match(es) Found
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleStatusChange(inspectItem.id, 'archived')
                          }
                          className="inline-flex items-center gap-1 bg-[#7A1426] px-3 py-1.5 text-[11px] font-semibold text-[#FBF8F3] hover:bg-[#5D0F1D] cursor-pointer"
                        >
                          <Archive className="h-3 w-3" aria-hidden="true" />
                          <span>Archive This Entry</span>
                        </button>
                      </div>
                      <ul className="mt-2 space-y-1">
                        {inspectItem.duplicateMatches!.map((m) => (
                          <li key={m.id}>
                            <span className="font-mono font-medium">
                              {m.referenceCode}
                            </span>{' '}
                            · {m.nomineeName} ({m.categoryName},{' '}
                            <span className="capitalize">{m.status}</span>) —{' '}
                            {m.reasons
                              .map((r) => DUPLICATE_REASON_LABEL[r])
                              .join(', ')}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                <div className="grid grid-cols-1 gap-3 border-y border-[#E0D4C1] py-4 text-xs sm:grid-cols-2">
                  <div>
                    <p className="text-[#6E6164]">Nominee Contact (Private)</p>
                    <p className="mt-1 font-medium text-[#1E1619]">
                      {inspectItem.nomineeEmail}
                    </p>
                    {inspectItem.nomineePhone && (
                      <p className="text-[#4A3F42]">{inspectItem.nomineePhone}</p>
                    )}
                  </div>
                  <div>
                    <p className="text-[#6E6164]">
                      Nominator ({inspectItem.nominatorRelation})
                    </p>
                    <p className="mt-1 font-medium text-[#1E1619]">
                      {inspectItem.nominatorName}
                    </p>
                    <p className="text-[#4A3F42]">{inspectItem.nominatorEmail}</p>
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-[#7A1426] uppercase">
                    Impact Summary
                  </p>
                  <p className="mt-1 text-sm text-[#1E1619]">
                    {inspectItem.impactSummary}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-semibold text-[#7A1426] uppercase">
                    Key Achievements
                  </p>
                  <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-[#4A3F42]">
                    {inspectItem.keyAchievements}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-semibold text-[#7A1426] uppercase">Supporting Evidence</p>
                  <EvidenceList key={inspectItem.id} items={inspectItem.evidence} />
                </div>

                <div className="border-t border-[#E0D4C1] pt-4">
                  <p className="text-xs font-semibold text-[#8C6A12] uppercase">
                    Jury Evaluations ({inspectItem.juryScores.length})
                  </p>
                  {inspectItem.juryScores.length === 0 ? (
                    <p className="mt-2 text-xs text-[#6E6164]">
                      No jury evaluations recorded yet.
                    </p>
                  ) : (
                    <div className="mt-2 space-y-2">
                      {inspectItem.juryScores.map((s) => (
                        <div
                          key={s.id}
                          className="border border-[#E0D4C1] bg-[#F8F4EC] p-3 text-xs"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-[#1E1619]">
                              {s.jurorName}
                            </span>
                            <span className="font-mono tabular-nums font-semibold text-[#7A1426]">
                              {s.weightedScoreX100 / 100} / 100
                            </span>
                          </div>
                          <dl className="mt-2 grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2">
                            {(
                              [
                                ['Inspiration & Trailblazing Spirit', s.visionScore],
                                ['Community & Societal Impact', s.impactScore],
                                ['Resilience & Dedicational Grit', s.executionScore],
                                ['Evidence & Authenticity', s.governanceScore],
                                ['X-Factor', s.xFactorScore],
                              ] as const
                            ).map(([label, score]) => (
                              <div key={label} className="flex justify-between gap-2">
                                <dt className="text-[#6E6164]">{label}</dt>
                                <dd className="font-mono tabular-nums font-medium text-[#1E1619]">
                                  {score ?? '–'} / 5
                                </dd>
                              </div>
                            ))}
                          </dl>
                          <p className="mt-2 text-[#4A3F42]">{s.comments}</p>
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
