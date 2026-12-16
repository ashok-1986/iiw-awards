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

export function resetSeedCache(): void {
  seedPromise = null;
}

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
        title: 'IIW She Inspires Awards',
        subtitle:
          'Inspiring Indian Women · International Women’s Day at the Houses of Parliament',
        ceremonyDate: 'March 2027 · International Women’s Day Celebration',
        venueName: 'Historic Grand Hall, Palace of Westminster (Houses of Parliament)',
        venueAddress: 'Westminster, London SW1A 0AA, United Kingdom',
        dressCode: 'Formal Evening or Traditional Indian Silk Attire',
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
            slug: 'best-entrepreneur',
            name: 'Best Entrepreneur',
            description:
              'Honoring trailblazing Indian women building sustainable enterprises, ventures, and livelihoods in the UK and globally.',
            displayOrder: 1,
            isActive: true,
          },
          {
            slug: 'promising-professional',
            name: 'Promising Professional',
            description:
              'Recognizing women excelling across medicine, law, finance, technology, academia, and public service.',
            displayOrder: 2,
            isActive: true,
          },
          {
            slug: 'remarkable-mentor',
            name: 'Remarkable Mentor',
            description:
              'Celebrating guides and role models lifting the next generation of women through mentorship and advocacy.',
            displayOrder: 3,
            isActive: true,
          },
          {
            slug: 'bright-artist',
            name: 'Bright Artist (Art, Music, Drama & Media)',
            description:
              'Honoring creative excellence across visual arts, classical and contemporary music, theatre, literature, and media.',
            displayOrder: 4,
            isActive: true,
          },
          {
            slug: 'community-spirit',
            name: 'Community Spirit (Social & Welfare Champion)',
            description:
              'Recognizing selfless welfare workers, charity founders, and grassroots organizers strengthening communities.',
            displayOrder: 5,
            isActive: true,
          },
          {
            slug: 'spirited-fighter',
            name: 'Spirited Fighter (Defied the Odds)',
            description:
              'Celebrating extraordinary courage and resilience in overcoming profound personal, health, or systemic adversity.',
            displayOrder: 6,
            isActive: true,
          },
          {
            slug: 'champion-of-the-earth',
            name: 'Champion of the Earth',
            description:
              'Honoring environmental stewards driving sustainability, conservation, and climate action in everyday life.',
            displayOrder: 7,
            isActive: true,
          },
          {
            slug: 'educational-role-model',
            name: 'Outstanding Educational Role Model',
            description:
              'Recognizing dedicated teachers, principals, and academic pioneers shaping confident future generations.',
            displayOrder: 8,
            isActive: true,
          },
          {
            slug: 'rising-star-divyang',
            name: 'Rising Star (Differently Abled / Divyang)',
            description:
              'Celebrating determination, talent, and inspiring achievement among differently-abled women.',
            displayOrder: 9,
            isActive: true,
          },
          {
            slug: 'special-mom-homemaker',
            name: 'Special Mom / Best Homemaker',
            description:
              'Honoring the unsung pillars of families who nurture thriving households alongside selfless community care.',
            displayOrder: 10,
            isActive: true,
          },
          {
            slug: 'dharma-dubey-special',
            name: 'Smt. Dharma Dubey Special Awards (60+)',
            description:
              'Distinguished parliamentary honour dedicated to women aged 60+ and luminaries with pre-recognized exemplary service.',
            displayOrder: 11,
            isActive: true,
          },
          {
            slug: 'simply-special-nani-dadi',
            name: 'Simply Special Nani / Dadi / Granny',
            description:
              'Celebrating cherished grandmothers whose warmth, wisdom, and heritage anchor multi-generational families.',
            displayOrder: 12,
            isActive: true,
          },
          {
            slug: 'super-special-lgbtq',
            name: 'Super Special (LGBTQ+)',
            description:
              'Honoring courage, visibility, and positive community leadership within the LGBTQ+ community.',
            displayOrder: 13,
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
            referenceCode: 'IIW-2026-1001',
            categoryId: catBySlug.get('best-entrepreneur')!.id,
            nominationType: 'other',
            nomineeName: 'Ananya Deshmukh',
            nomineeTitle: 'Founder & Managing Director',
            nomineeOrg: 'Saffron Loom Artisans UK',
            nomineeEmail: 'ananya@saffronloom.example',
            nomineePhone: '+44 20 7946 0142',
            nomineeLinkedin: 'https://inspiringindianwomen.org/awards/',
            nominatorName: 'Rohan Deshmukh',
            nominatorEmail: 'rohan@saffronloom.example',
            nominatorPhone: '+44 20 7946 0190',
            nominatorRelation: 'Colleague',
            impactSummary:
              'Built a UK-India ethical handloom collective empowering 320 women weavers across Gujarat and West Bengal while supplying bespoke heritage textiles to London retailers.',
            keyAchievements:
              '• Created steady livelihoods for 320 rural women artisans\n• Opened flagship sustainable textile studio in Harrow, London\n• Donated 15% of annual profits to girls’ vocational scholarships',
            portraitUrl: '/src/assets/images/iiw_nominee_ananya_1797453414190.jpg',
            status: 'winner',
          },
          {
            referenceCode: 'IIW-2026-1002',
            categoryId: catBySlug.get('promising-professional')!.id,
            nominationType: 'self',
            nomineeName: 'Priya Sharma',
            nomineeTitle: 'Director of Institutional Risk & Governance',
            nomineeOrg: 'Thames Clearing Group, London',
            nomineeEmail: 'priya.sharma@thamesclearing.example',
            nomineePhone: '+44 20 7946 0188',
            nomineeLinkedin: 'https://inspiringindianwomen.org/awards/',
            nominatorName: 'Priya Sharma',
            nominatorEmail: 'priya.sharma@thamesclearing.example',
            nominatorPhone: '+44 20 7946 0188',
            nominatorRelation: 'Self',
            impactSummary:
              'Rose from graduate analyst to executive committee leadership in the City of London while founding a cross-firm sponsorship circle for South Asian women in finance.',
            keyAchievements:
              '• Mentored 85 British-Indian women graduates into senior VP roles\n• Led enterprise governance reform across £18B clearing operations\n• Regular speaker on inclusive leadership at Westminster roundtables',
            portraitUrl: '/src/assets/images/nominee_priya_sharma_1797452235459.jpg',
            status: 'finalist',
          },
          {
            referenceCode: 'IIW-2026-1003',
            categoryId: catBySlug.get('remarkable-mentor')!.id,
            nominationType: 'other',
            nomineeName: 'Dr. Meera Patel',
            nomineeTitle: 'Consultant Physician & Clinical Mentor',
            nomineeOrg: 'Northwick Park NHS Trust',
            nomineeEmail: 'meera.patel@nhs-trust.example',
            nomineePhone: '+44 20 7946 0174',
            nomineeLinkedin: 'https://inspiringindianwomen.org/awards/',
            nominatorName: 'Dr. Neha Kapoor',
            nominatorEmail: 'neha.kapoor@nhs-trust.example',
            nominatorPhone: '+44 20 7946 0118',
            nominatorRelation: 'Colleague',
            impactSummary:
              'Dedicated 18 years to guiding international medical graduates and women clinicians through NHS fellowships, maternal health outreach, and community clinics.',
            keyAchievements:
              '• Guided over 140 women doctors through UK specialist accreditation\n• Established weekend South Asian women’s preventative health workshops in Brent\n• Awarded Clinical Educator Excellence Citation across North West London',
            portraitUrl: '/src/assets/images/iiw_nominee_meera_1797453414111.jpg',
            status: 'finalist',
          },
          {
            referenceCode: 'IIW-2026-1004',
            categoryId: catBySlug.get('dharma-dubey-special')!.id,
            nominationType: 'other',
            nomineeName: 'Kavita Iyer',
            nomineeTitle: 'Founder & Lifetime Community Patron',
            nomineeOrg: 'Seva Heritage & Elder Care Trust',
            nomineeEmail: 'kavita.iyer@sevaheritage.example',
            nomineePhone: '+44 20 7946 0163',
            nomineeLinkedin: 'https://inspiringindianwomen.org/awards/',
            nominatorName: 'Anjali Verma',
            nominatorEmail: 'anjali.verma@sevaheritage.example',
            nominatorPhone: '+44 20 7946 0122',
            nominatorRelation: 'Executive Sponsor',
            impactSummary:
              'At 67, continues to run daily hot-meal kitchens, befriending circles for isolated elders, and bilingual advocacy clinics across Greater London and Leicester.',
            keyAchievements:
              '• Delivered more than 90,000 hot vegetarian meals to seniors since 2018\n• Built a network of 110 volunteer women drivers and community befrienders\n• Recognized for 35 years of quiet grassroots humanitarian service',
            portraitUrl: '/src/assets/images/iiw_nominee_kavita_1797453415605.jpg',
            status: 'approved',
          },
          {
            referenceCode: 'IIW-2026-1005',
            categoryId: catBySlug.get('bright-artist')!.id,
            nominationType: 'other',
            nomineeName: 'Rekha Nair',
            nomineeTitle: 'Classical Kathak Artist & Cultural Educator',
            nomineeOrg: 'Natya London Conservatory',
            nomineeEmail: 'rekha.nair@natyalondon.example',
            nomineePhone: '+44 20 7946 0155',
            nomineeLinkedin: 'https://inspiringindianwomen.org/awards/',
            nominatorName: 'Shalini Rao',
            nominatorEmail: 'shalini.rao@natyalondon.example',
            nominatorPhone: '+44 20 7946 0131',
            nominatorRelation: 'Client / Partner',
            impactSummary:
              'Preserves Indian classical dance and music for British-born youth while using stage productions to raise vital funds for domestic abuse survivors.',
            keyAchievements:
              '• Trained 450 young dancers across community centres in Surrey and London\n• Produced annual charity classical concerts supporting women’s refuges\n• Curated South Asian Heritage Month showcases across UK schools',
            portraitUrl: '/src/assets/images/iiw_nominee_rekha_1797453415676.jpg',
            status: 'approved',
          },
          {
            referenceCode: 'IIW-2026-1006',
            categoryId: catBySlug.get('community-spirit')!.id,
            nominationType: 'other',
            nomineeName: 'Sunita Banerjee',
            nomineeTitle: 'Community Welfare Coordinator',
            nomineeOrg: 'Harrow Women’s Support Circle',
            nomineeEmail: 'sunita.b@harrowcircle.example',
            nomineePhone: '+44 20 7946 0149',
            nomineeLinkedin: 'https://inspiringindianwomen.org/awards/',
            nominatorName: 'Deepa Joshi',
            nominatorEmail: 'deepa.joshi@harrowcircle.example',
            nominatorPhone: '+44 20 7946 0177',
            nominatorRelation: 'Colleague',
            impactSummary:
              'Works tirelessly behind the scenes helping newly arrived families navigate housing, English literacy, mental wellbeing, and employment readiness.',
            keyAchievements:
              '• Assisted 600+ women with free legal aid signposting and language coaching\n• Organized annual International Women’s Day health & career fairs\n• Mobilized emergency winter relief parcels across North London',
            portraitUrl: 'monogram:SB',
            status: 'approved',
          },
        ])
        .returning();

      const ananya = seededNoms.find((n) => n.referenceCode === 'IIW-2026-1001')!;
      const priya = seededNoms.find((n) => n.referenceCode === 'IIW-2026-1002')!;
      const meera = seededNoms.find((n) => n.referenceCode === 'IIW-2026-1003')!;

      await tx.insert(winnerInvites).values({
        nominationId: ananya.id,
        inviteCode: 'IIW-GALA-2027',
        honoreeName: ananya.nomineeName,
        honoreeTitle: ananya.nomineeTitle,
        honoreeOrg: ananya.nomineeOrg,
        categoryName: 'Best Entrepreneur',
        tableNumber: 'Parliamentary Table I',
        rsvpStatus: 'pending',
      });

      await tx.insert(juryMembers).values([
        {
          email: 'verma.86ashok@gmail.com',
          name: 'Ashok Verma',
          title: 'Awards Chair & Steering Committee',
          organization: 'IIW She Inspires Awards',
          isActive: true,
        },
        {
          email: 'rashmi.mishra@inspiringindianwomen.example',
          name: 'Rashmi Mishra',
          title: 'Founder & Director',
          organization: 'Inspiring Indian Women (IIW)',
          isActive: true,
        },
      ]);

      await tx.insert(juryScores).values([
        {
          nominationId: ananya.id,
          jurorUid: 'seed-juror-1',
          jurorEmail: 'rashmi.mishra@inspiringindianwomen.example',
          jurorName: 'Rashmi Mishra',
          visionScore: 10,
          impactScore: 10,
          executionScore: 9,
          governanceScore: 9,
          weightedScoreX100: 960,
          comments:
            'Extraordinary grassroots impact bridging UK ethical enterprise with rural women artisans in India.',
        },
        {
          nominationId: priya.id,
          jurorUid: 'seed-juror-1',
          jurorEmail: 'rashmi.mishra@inspiringindianwomen.example',
          jurorName: 'Rashmi Mishra',
          visionScore: 9,
          impactScore: 9,
          executionScore: 9,
          governanceScore: 10,
          weightedScoreX100: 920,
          comments:
            'Inspiring trailblazer in financial governance who actively opens doors for emerging British-Indian women.',
        },
        {
          nominationId: meera.id,
          jurorUid: 'seed-juror-1',
          jurorEmail: 'rashmi.mishra@inspiringindianwomen.example',
          jurorName: 'Rashmi Mishra',
          visionScore: 9,
          impactScore: 9,
          executionScore: 10,
          governanceScore: 9,
          weightedScoreX100: 920,
          comments:
            'Decades of selfless NHS mentorship and community preventative healthcare outreach.',
        },
      ]);

      await tx.insert(publicVotes).values([
        { categoryId: ananya.categoryId, nominationId: ananya.id, voterToken: 'seed-voter-01' },
        { categoryId: ananya.categoryId, nominationId: ananya.id, voterToken: 'seed-voter-02' },
        { categoryId: ananya.categoryId, nominationId: ananya.id, voterToken: 'seed-voter-03' },
        { categoryId: priya.categoryId, nominationId: priya.id, voterToken: 'seed-voter-01' },
        { categoryId: priya.categoryId, nominationId: priya.id, voterToken: 'seed-voter-02' },
        { categoryId: meera.categoryId, nominationId: meera.id, voterToken: 'seed-voter-01' },
      ]);
    }
  });
}
