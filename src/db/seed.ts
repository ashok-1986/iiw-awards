import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  categories,
  eventSettings,
  juryMembers,
  juryScores,
  nominations,
  publicVotes,
  winnerInvites,
} from './schema.ts';

let seedPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeedIfNeeded().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

async function runSeedIfNeeded(): Promise<void> {
  const existingSettings = await db.select().from(eventSettings).limit(1);
  if (existingSettings.length > 0 && existingSettings[0].seeded) {
    return;
  }

  await db.transaction(async (tx) => {
    const check = await tx.select().from(eventSettings).limit(1);
    if (check.length > 0 && check[0].seeded) {
      return;
    }

    if (check.length === 0) {
      await tx.insert(eventSettings).values({
        title: 'Aurelia Leadership Awards',
        subtitle: 'Annual Honors for Corporate & Executive Excellence',
        ceremonyDate: 'Thursday, November 19, 2026 · 7:00 PM PST',
        venueName: 'The Conservatory at Fairmont Nob Hill',
        venueAddress: '950 Mason Street, San Francisco, California',
        dressCode: 'Black Tie Optional · Evening Attire',
        votingOpen: true,
        nominationsOpen: true,
        showcasePublished: true,
        seeded: true,
      });
    } else {
      await tx
        .update(eventSettings)
        .set({ seeded: true })
        .where(eq(eventSettings.id, check[0].id));
    }

    const existingCats = await tx.select().from(categories);
    let insertedCats = existingCats;
    if (existingCats.length === 0) {
      insertedCats = await tx
        .insert(categories)
        .values([
          {
            slug: 'executive-leadership',
            name: 'Executive Leadership',
            description:
              'Recognizing Chief Executives and Managing Directors who delivered enduring enterprise value with principled clarity.',
            displayOrder: 1,
            isActive: true,
          },
          {
            slug: 'operational-transformation',
            name: 'Operational Transformation',
            description:
              'Honoring leaders who re-architected global supply chains, digital infrastructure, or operating resilience at scale.',
            displayOrder: 2,
            isActive: true,
          },
          {
            slug: 'board-governance',
            name: 'Board & Governance Excellence',
            description:
              'Celebrating chairs and directors advancing transparent stewardship, capital discipline, and stakeholder trust.',
            displayOrder: 3,
            isActive: true,
          },
          {
            slug: 'sustainable-enterprise',
            name: 'Sustainable Enterprise',
            description:
              'Awarded to executives embedding measurable decarbonization and circular economics into core business performance.',
            displayOrder: 4,
            isActive: true,
          },
          {
            slug: 'people-culture',
            name: 'People & Culture Champion',
            description:
              'Spotlighting leaders who elevated talent retention, executive mobility, and high-trust organizational culture.',
            displayOrder: 5,
            isActive: true,
          },
          {
            slug: 'emerging-leader',
            name: 'Emerging Corporate Leader',
            description:
              'Recognizing rising vice presidents and division heads driving breakout commercial and strategic outcomes.',
            displayOrder: 6,
            isActive: true,
          },
        ])
        .returning();
    }

    const catBySlug = new Map(insertedCats.map((c) => [c.slug, c]));

    const existingNominations = await tx.select().from(nominations).limit(1);
    if (existingNominations.length === 0) {
      const seededNoms = await tx
        .insert(nominations)
        .values([
          {
            referenceCode: 'AUR-2026-1001',
            categoryId: catBySlug.get('executive-leadership')!.id,
            nominationType: 'other',
            nomineeName: 'Elena Rostova',
            nomineeTitle: 'Chief Executive Officer',
            nomineeOrg: 'Helios Meridian Holdings',
            nomineeEmail: 'elena.rostova@heliosmeridian.example',
            nomineePhone: '+1 (415) 555-0142',
            nomineeLinkedin: 'https://linkedin.com/in/elena-rostova',
            nominatorName: 'David Thorne',
            nominatorEmail: 'd.thorne@heliosmeridian.example',
            nominatorPhone: '+1 (415) 555-0190',
            nominatorRelation: 'Board Member',
            impactSummary:
              'Led a three-year multi-market turnaround across 14 operating subsidiaries, expanding operating margins by 640 basis points while eliminating zero-growth legacy debt.',
            keyAchievements:
              '• Grew recurring enterprise revenue from $1.4B to $2.3B in 36 months\n• Established an independent Capital Allocation Committee\n• Maintained 96% executive leadership retention during global restructuring',
            portraitUrl: '/src/assets/images/nominee_elena_rostova_1797452232956.jpg',
            status: 'winner',
          },
          {
            referenceCode: 'AUR-2026-1002',
            categoryId: catBySlug.get('operational-transformation')!.id,
            nominationType: 'other',
            nomineeName: 'Marcus Vance',
            nomineeTitle: 'Chief Operating Officer',
            nomineeOrg: 'Kestrel Global Logistics',
            nomineeEmail: 'm.vance@kestrellogistics.example',
            nomineePhone: '+1 (312) 555-0174',
            nomineeLinkedin: 'https://linkedin.com/in/marcus-vance',
            nominatorName: 'Sophia Lin',
            nominatorEmail: 's.lin@kestrellogistics.example',
            nominatorPhone: '+1 (312) 555-0118',
            nominatorRelation: 'Colleague',
            impactSummary:
              'Unified 42 regional freight hubs onto a single real-time routing fabric, cutting cross-border fulfillment cycle times by 38% across North America and EMEA.',
            keyAchievements:
              '• Reduced port-to-warehouse variance by 41% year-over-year\n• Saved $118M in annualized inventory carrying costs\n• Trained 2,400 frontline supervisors on predictive dispatch tooling',
            portraitUrl: '/src/assets/images/nominee_marcus_vance_1797452234611.jpg',
            status: 'finalist',
          },
          {
            referenceCode: 'AUR-2026-1003',
            categoryId: catBySlug.get('board-governance')!.id,
            nominationType: 'self',
            nomineeName: 'Priya Sharma',
            nomineeTitle: 'Independent Chairwoman',
            nomineeOrg: 'Veridian Financial Group',
            nomineeEmail: 'priya.sharma@veridianfg.example',
            nomineePhone: '+1 (212) 555-0188',
            nomineeLinkedin: 'https://linkedin.com/in/priya-sharma',
            nominatorName: 'Priya Sharma',
            nominatorEmail: 'priya.sharma@veridianfg.example',
            nominatorPhone: '+1 (212) 555-0188',
            nominatorRelation: 'Self',
            impactSummary:
              'Overhauled board risk oversight and cyber-resilience auditing across a $48B asset portfolio, setting an industry benchmark for institutional disclosure.',
            keyAchievements:
              '• Authored the Veridian Board Accountability Charter adopted by 12 peer boards\n• Linked 35% of long-term executive equity directly to verified risk-reduction milestones\n• Zero material audit findings over four consecutive fiscal cycles',
            portraitUrl: '/src/assets/images/nominee_priya_sharma_1797452235459.jpg',
            status: 'finalist',
          },
          {
            referenceCode: 'AUR-2026-1004',
            categoryId: catBySlug.get('sustainable-enterprise')!.id,
            nominationType: 'other',
            nomineeName: 'Kenji Takahashi',
            nomineeTitle: 'SVP, Decarbonization & Infrastructure',
            nomineeOrg: 'Pacific Grid Materials',
            nomineeEmail: 'k.takahashi@pacificgrid.example',
            nomineePhone: '+1 (206) 555-0163',
            nomineeLinkedin: 'https://linkedin.com/in/kenji-takahashi',
            nominatorName: 'Hannah Sato',
            nominatorEmail: 'h.sato@pacificgrid.example',
            nominatorPhone: '+1 (206) 555-0122',
            nominatorRelation: 'Executive Sponsor',
            impactSummary:
              'Transitioned three energy-intensive manufacturing plants to closed-loop heat recovery and green power purchase agreements while improving unit gross margin.',
            keyAchievements:
              '• Cut Scope 1 & 2 emissions by 54% ahead of 2028 target\n• Unlocked $420M in low-carbon municipal infrastructure contracts\n• Reclaimed 88% of industrial process water across primary kilns',
            portraitUrl: '/src/assets/images/nominee_kenji_takahashi_1797452234725.jpg',
            status: 'approved',
          },
          {
            referenceCode: 'AUR-2026-1005',
            categoryId: catBySlug.get('people-culture')!.id,
            nominationType: 'other',
            nomineeName: 'Claire Dubois',
            nomineeTitle: 'Chief People & Culture Officer',
            nomineeOrg: 'Aethelgard BioSystems',
            nomineeEmail: 'c.dubois@aethelgard.example',
            nomineePhone: '+1 (617) 555-0155',
            nomineeLinkedin: 'https://linkedin.com/in/claire-dubois',
            nominatorName: 'Dr. Julian Mercer',
            nominatorEmail: 'j.mercer@aethelgard.example',
            nominatorPhone: '+1 (617) 555-0131',
            nominatorRelation: 'Executive Sponsor',
            impactSummary:
              'Redesigned scientific and commercial career pathways across 11 countries, reducing voluntary attrition among senior researchers from 17% to 5.4%.',
            keyAchievements:
              '• Launched the Dual-Track Principal Fellow Fellowship for 600+ scientists\n• Achieved pay-equity parity verified by independent third-party audit\n• Doubled internal promotion velocity for underrepresented leadership cohorts',
            portraitUrl: '/src/assets/images/nominee_claire_dubois_1797452235228.jpg',
            status: 'approved',
          },
          {
            referenceCode: 'AUR-2026-1006',
            categoryId: catBySlug.get('emerging-leader')!.id,
            nominationType: 'other',
            nomineeName: 'Julian Alvarez',
            nomineeTitle: 'VP, Enterprise Cloud Platforms',
            nomineeOrg: 'Northstar Systems Corp',
            nomineeEmail: 'j.alvarez@northstarsys.example',
            nomineePhone: '+1 (512) 555-0149',
            nomineeLinkedin: 'https://linkedin.com/in/julian-alvarez',
            nominatorName: 'Rachel Kim',
            nominatorEmail: 'r.kim@northstarsys.example',
            nominatorPhone: '+1 (512) 555-0177',
            nominatorRelation: 'Colleague',
            impactSummary:
              'Built Northstar’s regulated-industry cloud division from a 12-person incubation unit into a $290M ARR business serving 85 Tier-1 institutions.',
            keyAchievements:
              '• Delivered 99.995% SLA compliance across financial and healthcare tenants\n• Shortened enterprise security onboarding from 11 weeks to 9 days\n• Mentored 18 first-time engineering directors into P&L ownership',
            portraitUrl: 'monogram:JA',
            status: 'approved',
          },
        ])
        .returning();

      const elena = seededNoms.find((n) => n.referenceCode === 'AUR-2026-1001')!;
      const marcus = seededNoms.find((n) => n.referenceCode === 'AUR-2026-1002')!;
      const priya = seededNoms.find((n) => n.referenceCode === 'AUR-2026-1003')!;

      await tx.insert(winnerInvites).values({
        nominationId: elena.id,
        inviteCode: 'AUR-GALA-2026',
        honoreeName: elena.nomineeName,
        honoreeTitle: elena.nomineeTitle,
        honoreeOrg: elena.nomineeOrg,
        categoryName: 'Executive Leadership',
        tableNumber: 'Honoree Table I',
        rsvpStatus: 'pending',
      });

      await tx.insert(juryMembers).values([
        {
          email: 'verma.86ashok@gmail.com',
          name: 'Ashok Verma',
          title: 'Awards Chair & Managing Partner',
          organization: 'Aurelia Executive Council',
          isActive: true,
        },
        {
          email: 'c.hester@meridianboard.example',
          name: 'Catherine Hester',
          title: 'Former CEO & Lead Juror',
          organization: 'Meridian Governance Institute',
          isActive: true,
        },
      ]);

      await tx.insert(juryScores).values([
        {
          nominationId: elena.id,
          jurorUid: 'seed-juror-1',
          jurorEmail: 'c.hester@meridianboard.example',
          jurorName: 'Catherine Hester',
          visionScore: 10,
          impactScore: 9,
          executionScore: 9,
          governanceScore: 10,
          weightedScoreX100: 945,
          comments:
            'Exemplary capital discipline paired with rare executive steadiness through a multi-subsidiary turnaround.',
        },
        {
          nominationId: marcus.id,
          jurorUid: 'seed-juror-1',
          jurorEmail: 'c.hester@meridianboard.example',
          jurorName: 'Catherine Hester',
          visionScore: 9,
          impactScore: 9,
          executionScore: 10,
          governanceScore: 8,
          weightedScoreX100: 905,
          comments:
            'Measurable operational compression across 42 freight hubs with compelling bottom-line savings.',
        },
        {
          nominationId: priya.id,
          jurorUid: 'seed-juror-1',
          jurorEmail: 'c.hester@meridianboard.example',
          jurorName: 'Catherine Hester',
          visionScore: 9,
          impactScore: 8,
          executionScore: 9,
          governanceScore: 10,
          weightedScoreX100: 885,
          comments:
            'Set an industry-wide standard for board-level cyber and risk accountability.',
        },
      ]);

      await tx.insert(publicVotes).values([
        { categoryId: elena.categoryId, nominationId: elena.id, voterToken: 'seed-voter-01' },
        { categoryId: elena.categoryId, nominationId: elena.id, voterToken: 'seed-voter-02' },
        { categoryId: elena.categoryId, nominationId: elena.id, voterToken: 'seed-voter-03' },
        { categoryId: marcus.categoryId, nominationId: marcus.id, voterToken: 'seed-voter-01' },
        { categoryId: marcus.categoryId, nominationId: marcus.id, voterToken: 'seed-voter-02' },
        { categoryId: priya.categoryId, nominationId: priya.id, voterToken: 'seed-voter-01' },
      ]);
    }
  });
}
