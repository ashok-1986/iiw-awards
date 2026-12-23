// Categories as listed on inspiringindianwomen.org/awards, plus the Smt Dharma Dubey awards.
// "Most Popular Choice" is decided by voting, so it is not a nomination category.
export const IIW_CATEGORIES = [
  { slug: 'bright-artist-level-1', name: 'Bright Artist, Level 1 (age 3 to 20)', description: 'Art, music, drama, media and creative work. Ages 3 to 20.', displayOrder: 1 },
  { slug: 'bright-artist-level-2', name: 'Bright Artist, Level 2 (age 21 to 40)', description: 'Art, music, drama, media and creative work. Ages 21 to 40.', displayOrder: 2 },
  { slug: 'bright-artist-level-3', name: 'Bright Artist, Level 3 (age 40+)', description: 'Art, music, drama, media and creative work. Age 40 and above.', displayOrder: 3 },
  { slug: 'best-entrepreneur', name: 'Best Entrepreneur', description: 'Women building sustainable enterprises, ventures and livelihoods.', displayOrder: 4 },
  { slug: 'promising-professional', name: 'Promising Professional', description: 'Women excelling in their profession or public service.', displayOrder: 5 },
  { slug: 'remarkable-mentor', name: 'Remarkable Mentor', description: 'Guides and role models who lift other women through mentorship.', displayOrder: 6 },
  { slug: 'rising-star-divyang', name: 'Rising Star (Differently Abled / Special Needs / Divyang)', description: 'Determination, talent and achievement among differently abled women.', displayOrder: 7 },
  { slug: 'educational-role-model', name: 'Outstanding Educational Role Model', description: 'Teachers and academic leaders shaping future generations.', displayOrder: 8 },
  { slug: 'special-mom-homemaker', name: 'Special Mom / Best Home Maker', description: 'Women who nurture their families and communities.', displayOrder: 9 },
  { slug: 'champion-of-the-earth', name: 'Champion of the Earth', description: 'Women acting for the environment and sustainability.', displayOrder: 10 },
  { slug: 'spirited-fighter', name: 'Spirited Fighter (Defied the Odds)', description: 'Courage and resilience in overcoming serious adversity.', displayOrder: 11 },
  { slug: 'community-spirit-level-1', name: 'Community Spirit, Level 1 (age 16 to 35)', description: 'Welfare and social workers aged 16 to 35.', displayOrder: 12 },
  { slug: 'community-spirit-level-2', name: 'Community Spirit, Level 2 (age 35+)', description: 'Welfare and social workers aged 35 and above.', displayOrder: 13 },
  { slug: 'super-special-lgbtq', name: 'Super Special (LGBTQ)', description: 'Courage, visibility and leadership in the LGBTQ community.', displayOrder: 14 },
  { slug: 'simply-special-nani-dadi', name: 'Simply Special Nani / Dadi / Granny', description: 'Grandmothers whose warmth and wisdom anchor their families.', displayOrder: 15 },
  { slug: 'dharma-dubey-special', name: 'Smt Dharma Dubey Special Awards (60+)', description: 'For women aged 60 and above, and women with already recognised exemplary achievement.', displayOrder: 16 },
];

export const DEFAULT_NOMINATIONS_CLOSE_AT = '2027-01-30T23:59:00Z'; // 30 Jan 2027, 23:59 UK time

// Categories that reveal health, disability or sexual orientation (UK GDPR Article 9).
export const SENSITIVE_CATEGORY_SLUGS = ['rising-star-divyang', 'super-special-lgbtq'];
