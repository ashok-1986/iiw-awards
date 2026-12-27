export type AppView = 'showcase' | 'nominate' | 'vote' | 'jury' | 'rsvp' | 'admin' | 'privacy';

export type NominationStatus =
  | 'pending'
  | 'approved'
  | 'finalist'
  | 'winner'
  | 'archived';

export interface EventSettings {
  id: number;
  title: string;
  subtitle: string;
  ceremonyDate: string;
  venueName: string;
  venueAddress: string;
  dressCode: string;
  votingOpen: boolean;
  nominationsOpen: boolean;
  nominationsCloseAt?: string | null;
  showcasePublished: boolean;
  seeded: boolean;
}

export interface Category {
  id: number;
  slug: string;
  name: string;
  description: string;
  displayOrder: number;
  isActive: boolean;
}

export interface PublicNominee {
  id: number;
  referenceCode: string;
  categoryId: number;
  categoryName: string;
  nominationType: 'self' | 'other';
  nomineeName: string;
  nomineeTitle: string;
  nomineeOrg: string;
  nomineeLinkedin: string | null;
  nominatorName: string;
  nominatorRelation: string;
  impactSummary: string;
  keyAchievements: string;
  portraitUrl: string;
  status: NominationStatus;
  voteCount: number;
  createdAt: string;
}

export interface JuryScoreRecord {
  id: number;
  nominationId: number;
  jurorUid: string;
  jurorEmail: string;
  jurorName: string;
  visionScore: number;
  impactScore: number;
  executionScore: number;
  governanceScore: number;
  xFactorScore: number | null;
  isDraft: boolean;
  weightedScoreX100: number;
  comments: string;
  updatedAt: string;
}

export interface EvidenceItem {
  id: number;
  kind: 'file' | 'link';
  name: string;
  mime: string | null;
  size: number;
}

export interface JuryWorkspaceNominee {
  id: number;
  referenceCode: string;
  categoryId: number;
  categoryName: string;
  nominationType: string;
  nomineeName: string;
  nomineeTitle: string;
  nomineeOrg: string;
  nomineeLinkedin: string | null;
  nominatorName: string;
  nominatorRelation: string;
  impactSummary: string;
  keyAchievements: string;
  portraitUrl: string;
  status: NominationStatus;
  evidence: EvidenceItem[];
  panelCount: number;
  panelAverage: number | null;
  myScore: JuryScoreRecord | null;
}

export interface JuryMember {
  id: number;
  email: string;
  name: string;
  title: string;
  organization: string;
  isActive: boolean;
  hasAccessCode?: boolean;
}

export interface WinnerInvite {
  id: number;
  nominationId: number;
  inviteCode: string;
  honoreeName: string;
  honoreeTitle: string;
  honoreeOrg: string;
  categoryName: string;
  tableNumber: string;
  rsvpStatus: 'pending' | 'attending' | 'attending_with_guest' | 'declined';
  guestName: string | null;
  guestName2: string | null;
  isMinor?: boolean;
  dietaryNotes: string | null;
  specialRequests: string | null;
  respondedAt: string | null;
}

export interface DuplicateMatch {
  id: number;
  referenceCode: string;
  nomineeName: string;
  categoryName: string;
  status: NominationStatus;
  reasons: ('same_email_same_category' | 'same_email_other_category' | 'same_name_same_category' | 'same_name_other_category' | 'same_phone')[];
}

export interface AdminNomination extends PublicNominee {
  nomineeEmail: string;
  nomineePhone: string | null;
  nominatorEmail: string;
  nominatorPhone: string | null;
  evidence: EvidenceItem[];
  isMinor: boolean;
  guardianName: string | null;
  guardianEmail: string | null;
  juryCount: number;
  juryAverage: number | null;
  juryScores: JuryScoreRecord[];
  winnerInvite: WinnerInvite | null;
  duplicateMatches?: DuplicateMatch[];
}

export interface UserSession {
  uid: string;
  email: string;
  displayName: string | null;
  role: 'admin' | 'jury' | 'member';
  isAdmin: boolean;
  isJury: boolean;
  authMethod?: 'google' | 'access_code';
}
