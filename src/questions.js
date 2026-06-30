'use strict';

/**
 * THE 17-QUESTION DIAGNOSTIC MATRIX (Prakriti baseline intake).
 * Each option maps to a dosha: V = Vatham, P = Pitham, K = Kapham.
 * This is the single source of truth consumed by the seeding script.
 */

const QUESTIONS = [
  {
    order: 1,
    title: 'Body Frame & Skeletal Structure',
    title_ta: 'உடல் அமைப்பு',
    v: 'Lean, tall, or very short; prominent joints; hard to gain weight.',
    p: 'Medium, athletic build; well-proportioned; easy to maintain muscle.',
    k: 'Broad, large-boned, stocky frame; gains weight easily; hard to lose it.',
  },
  {
    order: 2,
    title: 'Skin Texture & Temperature',
    title_ta: 'சருமம்',
    v: 'Dry, rough, cold to the touch; cracks easily in winters.',
    p: 'Warm, soft, oily t-zone; reddish hues; prone to freckles or rashes.',
    k: 'Smooth, thick, cool, oily; hydrated, radiant, and fair complexion.',
  },
  {
    order: 3,
    title: 'Hair Characteristics',
    title_ta: 'கூந்தல் வகை',
    v: 'Dry, frizzy, brittle, coarse; grows slowly.',
    p: 'Fine, thin, silk-like; early graying or receding hairline.',
    k: 'Thick, abundant, dark, wavy, deeply lustrous and strong roots.',
  },
  {
    order: 4,
    title: 'Eye Presentation & Movement',
    title_ta: 'கண்கள்',
    v: 'Small, dry, active/shifting; blinks frequently; dull luster.',
    p: 'Medium, sharp, piercing gaze; highly sensitive to light; easily bloodshot.',
    k: 'Large, wide, calm; long thick eyelashes; clear white sclera.',
  },
  {
    order: 5,
    title: 'Appetite & Digestive Stability',
    title_ta: 'பசி & செரிமானம்',
    v: 'Irregular, unpredictable; varies day-to-day; prone to gas and bloating.',
    p: 'Intensely strong; cannot tolerate delayed meals; prone to hyperacidity.',
    k: 'Slow but constant; can skip meals comfortably; heavy digestion.',
  },
  {
    order: 6,
    title: 'Sleep Architecture',
    title_ta: 'உறக்கம்',
    v: 'Light, easily interrupted; prone to insomnia; restless dreaming (flying/moving).',
    p: 'Moderate, sound sleep; wakes up feeling hot; intense dreams (conflict/fire).',
    k: 'Deep, heavy, prolonged sleep; hard to wake up; peaceful dreams (water/nature).',
  },
  {
    order: 7,
    title: 'Speech Pattern & Vocal Depth',
    title_ta: 'பேச்சுத்திறன்',
    v: 'Fast, highly talkative; high-pitched or wandering; prone to stammering when nervous.',
    p: 'Sharp, clear, articulate; authoritative or argumentative tone.',
    k: 'Slow, deliberate, calm; deep, melodious, and steady voice.',
  },
  {
    order: 8,
    title: 'Cognitive Style & Mental Speed',
    title_ta: 'சிந்தனை வேகம்',
    v: 'Grasps concepts rapidly but forgets quickly; highly creative, out-of-the-box thinker.',
    p: 'Highly intellectual, logical, structured analyzer; sharp focus.',
    k: 'Slow to understand but possesses flawless permanent memory; calm and steady.',
  },
  {
    order: 9,
    title: 'Stress Response & Emotional Tendency',
    title_ta: 'மனநிலை மாற்றம்',
    v: 'Overthinks instantly; prone to anxiety, fear, and panic attacks.',
    p: 'Prone to impatience, anger, irritability, and critical judgment.',
    k: 'Deeply patient, grounded, calm; can slide into stubbornness or complacency.',
  },
  {
    order: 10,
    title: 'Physical Movement & Gait',
    title_ta: 'உடல் வேகம்',
    v: 'Hyperactive; walks very fast; constantly shifting hands or legs.',
    p: 'Purposeful, targeted movements; medium speed; competitive athletic drive.',
    k: 'Slow, graceful, steady movements; relaxed demeanor; prefers minimal exertion.',
  },
  {
    order: 11,
    title: 'Climatic Preference & Adaptation',
    title_ta: 'காலநிலை உகந்தன்மை',
    v: 'Intolerant to cold, dry, and windy weather; thrives in comforting warmth.',
    p: 'Intolerant to extreme heat, direct sun, and humidity; loves cool environments.',
    k: 'Intolerant to cold, damp, rainy weather; thrives in dry, sunny climates.',
  },
  {
    order: 12,
    title: 'Bowel Function & Elimination',
    title_ta: 'மலக்கழிவுகள்',
    v: 'Hard, dry, irregular; consistent tendency toward constipation.',
    p: 'Soft, loose, regular; frequent bowel movements throughout the day.',
    k: 'Heavy, solid, consistent, well-formed; slow but steady cycles.',
  },
  {
    order: 13,
    title: 'Sweating & Body Odor',
    title_ta: 'வியர்வை உற்பத்தி',
    v: 'Scant or minimal sweat; little to no distinct body odor.',
    p: 'Profuse, heavy sweating; highly pungent or sour body odor.',
    k: 'Moderate, steady sweat; sweet, clean, or pleasant body odor.',
  },
  {
    order: 14,
    title: 'Financial and Resource Management',
    title_ta: 'பணப்பரிவர்த்தனை',
    v: 'Spends money impulsively on short-term desires; erratic saver.',
    p: 'Spends strategically on high-quality, luxury, or status items; precise budgeter.',
    k: 'Saves money consistently; loves accumulating wealth; deeply dislikes spending.',
  },
  {
    order: 15,
    title: 'Stamina, Endurance & Energy Recovery',
    title_ta: 'உடல் ஆற்றல்',
    v: 'High energy bursts but tires quickly; low physical endurance thresholds.',
    p: 'Moderate stamina; highly driven by willpower; pushes limits aggressively.',
    k: 'High natural stamina and resistance; steady energy distribution; slow recovery.',
  },
  {
    order: 16,
    title: 'Taste Preferences',
    title_ta: 'சுவை விருப்பங்கள்',
    v: 'Craves warm, sweet, sour, and salty foods.',
    p: 'Craves cold, sweet, bitter, and astringent profiles.',
    k: 'Craves warm, pungent, bitter, and astringent flavor configurations.',
  },
  {
    order: 17,
    title: 'Pulse Tendency (Naadi Nadai — Subjective Feel)',
    title_ta: 'நாடி நடை',
    v: 'Fast, thin, irregular (Snake-like movement feel).',
    p: 'High amplitude, bounding, jumpy (Frog-like leap feel).',
    k: 'Slow, heavy, smooth, gliding (Swan-like motion feel).',
  },
];

module.exports = { QUESTIONS, TOTAL_QUESTIONS: QUESTIONS.length };
