import type { AnswerRule } from '../utils/answerNormalizer';

export interface MiniDictEntry {
  pos: string;
  definition: string;
  bn: string;
  hi: string;
  ur: string;
}

export interface SentenceBlock {
  gid: string;
  text: string;
  evidenceFor?: number[];
}

export interface ReadingQuestion {
  number: number;
  prompt: string;
  type: 'note' | 'tfng' | 'mcq';
  options?: string[];
  placeholder?: string;
  instructionGroup: string;
  rule: AnswerRule;
  evidenceSentenceGid: string;
  explanation: string;
}

export interface ListeningQuestion {
  number: number;
  prompt: string;
  placeholder?: string;
  suffix?: string;
  type: 'note' | 'mcq';
  options?: string[];
  rule: AnswerRule;
  evidenceTurnId: string;
  explanation: string;
}

/**
 * 100% ORIGINAL multilingual mini-dictionary for token-level click lookup
 * targeting Bangladeshi (bn), Indian (hi), and Pakistani (ur) students.
 */
export const MINI_DICTIONARY: Record<string, MiniDictEntry> = {
  mangrove: {
    pos: 'noun',
    definition: 'A tropical coastal tree or shrub whose roots grow in salty tidal water.',
    bn: 'ম্যানগ্রোভ / শ্বাসমূলীয় বন',
    hi: 'मैंग्रोव / कच्छ वनस्पति',
    ur: 'مینگروو / ساحلی درخت',
  },
  mangroves: {
    pos: 'noun (pl.)',
    definition: 'Tropical coastal trees whose intertwined roots protect shorelines from waves.',
    bn: 'ম্যানগ্রোভ বনরাজি',
    hi: 'मैंग्रोव वन',
    ur: 'مینگروو کے جنگلات',
  },
  sediment: {
    pos: 'noun',
    definition: 'Fine soil, sand, or organic matter carried by water and settled on the ground.',
    bn: 'পলি / তলানি',
    hi: 'तलछट / गाद',
    ur: 'تلچھٹ / گاد',
  },
  dissipate: {
    pos: 'verb',
    definition: 'To scatter, weaken, or reduce energy or force until it fades away.',
    bn: 'হ্রাস করা / ছড়িয়ে দেওয়া',
    hi: 'कम करना / बिखेरना',
    ur: 'کم کرنا / بکھیر دینا',
  },
  estuaries: {
    pos: 'noun (pl.)',
    definition: 'Wide river mouths where fresh river water meets the salty tide of the sea.',
    bn: 'মোহনা',
    hi: 'मुहाना',
    ur: 'دریا کا دہانہ',
  },
  resilient: {
    pos: 'adjective',
    definition: 'Able to recover quickly from storms, shocks, or difficult conditions.',
    bn: 'সহনশীল / দ্রুত ঘুরে দাঁড়াতে সক্ষম',
    hi: 'लचीला / सहनशील',
    ur: 'لچکدار / مضبوط',
  },
  buffer: {
    pos: 'noun',
    definition: 'A protective barrier that softens the impact between two forces.',
    bn: 'সুরক্ষা বলয় / বাফার',
    hi: 'सुरक्षा कवच / अवरोधक',
    ur: 'حفاظتی ڈھال',
  },
  aquaculture: {
    pos: 'noun',
    definition: 'The controlled farming of fish, shrimp, or shellfish in ponds or coastal water.',
    bn: 'মৎস্য ও চিংড়ি চাষ',
    hi: 'जलीय कृषि / मछली पालन',
    ur: 'آبی زراعت / مچھلی فارمنگ',
  },
  salinity: {
    pos: 'noun',
    definition: 'The concentration or level of dissolved salt present in water or soil.',
    bn: 'লবণাক্ততা',
    hi: 'लवणता / खारापन',
    ur: 'نمکینیت / کھاراپن',
  },
  volunteer: {
    pos: 'noun / verb',
    definition: 'A person who freely offers time to help a community or project without pay.',
    bn: 'স্বেচ্ছাসেবক',
    hi: 'स्वयंसेवक',
    ur: 'رضاکار',
  },
  orientation: {
    pos: 'noun',
    definition: 'An introductory session giving new members essential rules and information.',
    bn: 'পরিচিতি পর্ব',
    hi: 'परिचय सत्र',
    ur: 'تعارفی سیشن',
  },
  waterproof: {
    pos: 'adjective',
    definition: 'Designed to prevent water from passing through.',
    bn: 'পানি-নিরোধক',
    hi: 'जलरोधी / वॉटरप्रूफ',
    ur: 'واٹر پروف / پانی سے محفوظ',
  },
  recyclable: {
    pos: 'adjective',
    definition: 'Able to be processed and converted into reusable material.',
    bn: 'পুনর্ব্যবহারযোগ্য',
    hi: 'पुनर्चक्रण योग्य',
    ur: 'دوبارہ قابل استعمال',
  },
  boardwalk: {
    pos: 'noun',
    definition: 'A raised wooden walkway built along a beach, marsh, or coastline.',
    bn: 'কাঠের হাঁটাপথ',
    hi: 'लकड़ी का पैदल मार्ग',
    ur: 'لکڑی کی پگڈنڈی',
  },
  erosion: {
    pos: 'noun',
    definition: 'The gradual wearing away of soil, rocks, or coastline by wind or water.',
    bn: 'ক্ষয় / ভাঙন',
    hi: 'कटाव / क्षरण',
    ur: 'کٹاؤ',
  },
  subsidy: {
    pos: 'noun',
    definition: 'Financial support provided by a government or institution to reduce costs.',
    bn: 'ভর্তুকি',
    hi: 'सब्सिडी / आर्थिक सहायता',
    ur: 'سبسڈی / مالی امداد',
  },
  survey: {
    pos: 'noun / verb',
    definition: 'A careful observation, measurement, or systematic collection of data.',
    bn: 'জরিপ',
    hi: 'सर्वेक्षण',
    ur: 'سروے / جائزہ',
  },
};

/**
 * 100% ORIGINAL Academic Reading Passage 1
 * Topic: Mangrove Bio-Shields Along the Bay of Bengal
 */
export const ORIGINAL_READING_TEST = {
  id: 'mc-acad-demo-01-r1',
  seriesLabel: 'MockCompass Original · Sample 01',
  partLabel: 'PASSAGE 1',
  title: 'Living Walls Along the Bay of Bengal',
  subtitle: 'How coastal mangrove restoration combines engineering and village livelihoods to reduce cyclone damage',
  durationMinutes: 20,
  paragraphs: [
    [
      {
        gid: 'r1-s1',
        text: 'For decades, coastal engineers along the northern Bay of Bengal relied almost exclusively on concrete embankments to protect low-lying farmland from seasonal cyclones.',
      },
      {
        gid: 'r1-s2',
        text: 'While concrete walls initially blocked ordinary high tides, severe storms repeatedly cracked the slabs and required costly repairs every four to five years.',
        evidenceFor: [1],
      },
      {
        gid: 'r1-s3',
        text: 'Between 2018 and 2024, researchers from two regional universities partnered with fishing cooperatives to test a hybrid alternative: planting a dense belt of mangroves directly in front of existing earth dykes.',
        evidenceFor: [2],
      },
    ],
    [
      {
        gid: 'r1-s4',
        text: 'A mangrove stand works less like a rigid dam and more like a flexible buffer.',
      },
      {
        gid: 'r1-s5',
        text: 'During field measurements in three tidal estuaries, a 100-metre-wide strip of mature trees was found to dissipate up to 62 percent of incoming wave energy before water reached the embankment behind it.',
        evidenceFor: [3, 6],
      },
      {
        gid: 'r1-s6',
        text: 'In addition, their tangled root systems trap suspended river sediment, gradually raising shoreline elevation by nearly 1.5 centimetres each year—a natural defence against steady erosion and rising sea levels.',
        evidenceFor: [4],
      },
    ],
    [
      {
        gid: 'r1-s7',
        text: 'Early planting trials did not succeed everywhere.',
      },
      {
        gid: 'r1-s8',
        text: 'When saplings were placed solely on exposed mudflats without temporary bamboo fences, strong monsoon currents washed away almost half the young trees within three months.',
        evidenceFor: [5, 7],
      },
      {
        gid: 'r1-s9',
        text: 'Local women’s groups solved that bottleneck by weaving low bamboo wave-breaks that calmed the water long enough for roots to anchor into the silt.',
        evidenceFor: [7],
      },
    ],
    [
      {
        gid: 'r1-s10',
        text: 'Economic incentives proved just as crucial as ecology.',
      },
      {
        gid: 'r1-s11',
        text: 'In previous decades, many households cleared shoreline trees to expand shallow aquaculture ponds because shrimp exports offered fast seasonal income.',
      },
      {
        gid: 'r1-s12',
        text: 'Under the new community programme, families receive a small annual subsidy and training in integrated crab and honey harvesting, making intact mangroves more profitable than cleared mudflats.',
        evidenceFor: [8, 9],
      },
      {
        gid: 'r1-s13',
        text: 'Independent satellite surveys confirm that villages adopting the hybrid model experienced lower soil salinity after the 2023 cyclone season, though researchers caution that long-term monitoring over at least fifteen years is still necessary.',
        evidenceFor: [10],
      },
    ],
  ] as SentenceBlock[][],
  questions: [
    {
      number: 1,
      type: 'note',
      instructionGroup: 'Questions 1–5 · Complete the notes (NO MORE THAN TWO WORDS AND/OR A NUMBER)',
      prompt: 'Older concrete embankments needed expensive repairs roughly every ___ years.',
      placeholder: 'e.g. 4 to 5',
      rule: { accepted: ['4 to 5', 'four to five', '4-5', 'four-to-five'], maxWords: 3 },
      evidenceSentenceGid: 'r1-s2',
      explanation: 'Paragraph 1 states severe storms required "costly repairs every four to five years." Notice our normalizer accepts both digits and words.',
    },
    {
      number: 2,
      type: 'note',
      instructionGroup: 'Questions 1–5 · Complete the notes (NO MORE THAN TWO WORDS AND/OR A NUMBER)',
      prompt: 'Researchers collaborated with local fishing ___ to plant mangroves in front of earth dykes.',
      placeholder: 'One word',
      rule: { accepted: ['cooperatives', 'cooperative', 'co-operatives'], maxWords: 2 },
      evidenceSentenceGid: 'r1-s3',
      explanation: 'The text directly names "fishing cooperatives" as the community partners.',
    },
    {
      number: 3,
      type: 'note',
      instructionGroup: 'Questions 1–5 · Complete the notes (NO MORE THAN TWO WORDS AND/OR A NUMBER)',
      prompt: 'A 100-metre strip of mangroves can reduce incoming wave energy by up to ___.',
      placeholder: 'Number + %',
      rule: { accepted: ['62%', '62 percent', '62 per cent'], maxWords: 3 },
      evidenceSentenceGid: 'r1-s5',
      explanation: 'Paragraph 2 reports "up to 62 percent of incoming wave energy." Our normalizer accepts "62%", "62 percent", or "62 per cent".',
    },
    {
      number: 4,
      type: 'note',
      instructionGroup: 'Questions 1–5 · Complete the notes (NO MORE THAN TWO WORDS AND/OR A NUMBER)',
      prompt: 'Tangled roots trap river ___ and slowly lift the level of the coast.',
      placeholder: 'One word',
      rule: { accepted: ['sediment'], maxWords: 2 },
      evidenceSentenceGid: 'r1-s6',
      explanation: 'Sentence r1-s6 says "their tangled root systems trap suspended river sediment."',
    },
    {
      number: 5,
      type: 'note',
      instructionGroup: 'Questions 1–5 · Complete the notes (NO MORE THAN TWO WORDS AND/OR A NUMBER)',
      prompt: 'Without fences, monsoon currents removed nearly half the saplings in ___ months.',
      placeholder: 'Number or word',
      rule: { accepted: ['three', '3'], maxWords: 1 },
      evidenceSentenceGid: 'r1-s8',
      explanation: 'Accepts either "three" or "3" automatically via number-word equivalence.',
    },
    {
      number: 6,
      type: 'tfng',
      instructionGroup: 'Questions 6–10 · Do the following statements agree with the passage?',
      prompt: 'Field measurements took place in three coastal estuaries.',
      options: ['TRUE', 'FALSE', 'NOT GIVEN'],
      rule: { accepted: ['TRUE'] },
      evidenceSentenceGid: 'r1-s5',
      explanation: 'Paragraph 2 explicitly cites "field measurements in three tidal estuaries."',
    },
    {
      number: 7,
      type: 'tfng',
      instructionGroup: 'Questions 6–10 · Do the following statements agree with the passage?',
      prompt: 'Only government engineers designed and wove the temporary bamboo wave-breaks.',
      options: ['TRUE', 'FALSE', 'NOT GIVEN'],
      rule: { accepted: ['FALSE'] },
      evidenceSentenceGid: 'r1-s9',
      explanation: 'Contradicts the passage: "Local women’s groups solved that bottleneck by weaving low bamboo wave-breaks."',
    },
    {
      number: 8,
      type: 'tfng',
      instructionGroup: 'Questions 6–10 · Do the following statements agree with the passage?',
      prompt: 'Families in the programme can earn income from crab and honey harvesting.',
      options: ['TRUE', 'FALSE', 'NOT GIVEN'],
      rule: { accepted: ['TRUE'] },
      evidenceSentenceGid: 'r1-s12',
      explanation: 'Matches "training in integrated crab and honey harvesting."',
    },
    {
      number: 9,
      type: 'tfng',
      instructionGroup: 'Questions 6–10 · Do the following statements agree with the passage?',
      prompt: 'All participating villages doubled their household income within two years.',
      options: ['TRUE', 'FALSE', 'NOT GIVEN'],
      rule: { accepted: ['NOT GIVEN'] },
      evidenceSentenceGid: 'r1-s12',
      explanation: 'The passage says intact mangroves became "more profitable", but never mentions doubling income in two years.',
    },
    {
      number: 10,
      type: 'mcq',
      instructionGroup: 'Questions 6–10 · Do the following statements agree with the passage?',
      prompt: 'What do researchers say is still required for the hybrid model?',
      options: [
        'A. Replacing all earth dykes with steel walls',
        'B. Monitoring the sites for at least fifteen years',
        'C. Stopping all fishing near river mouths',
      ],
      rule: { accepted: ['B', 'B. Monitoring the sites for at least fifteen years'] },
      evidenceSentenceGid: 'r1-s13',
      explanation: 'Final sentence: "long-term monitoring over at least fifteen years is still necessary."',
    },
  ] as ReadingQuestion[],
};

export const ORIGINAL_LISTENING_QUESTIONS: ListeningQuestion[] = [
  {
    number: 1,
    type: 'note',
    prompt: 'Orientation session runs from 9:15 until',
    placeholder: 'e.g. 12:30',
    rule: { accepted: ['12:30', 'twelve thirty', '12.30'], maxWords: 2 },
    evidenceTurnId: 'l1-s6',
    explanation: 'The receptionist says: "from nine fifteen until twelve thirty."',
  },
  {
    number: 2,
    type: 'note',
    prompt: 'Fee for full-time students showing a university',
    placeholder: 'One word',
    suffix: '(no fee required)',
    rule: { accepted: ['card', 'id', 'id card'], maxWords: 2 },
    evidenceTurnId: 'l1-s8',
    explanation: '"There is no fee for full-time students if you bring your university card."',
  },
  {
    number: 3,
    type: 'note',
    prompt: 'Volunteers are asked to wear waterproof',
    placeholder: 'One word',
    rule: { accepted: ['boots'], maxWords: 1 },
    evidenceTurnId: 'l1-s8',
    explanation: '"we ask everyone to wear waterproof boots because the tide pools get slippery."',
  },
  {
    number: 4,
    type: 'note',
    prompt: 'Beginners help sort recyclable plastics by',
    placeholder: 'One word (UK or US)',
    rule: { accepted: ['colour', 'color'], maxWords: 1 },
    evidenceTurnId: 'l1-s10',
    explanation: 'Accepts both UK "colour" and US "color" automatically.',
  },
  {
    number: 5,
    type: 'note',
    prompt: 'Hours needed before joining the kayak survey team:',
    placeholder: 'Number or word',
    suffix: 'hours',
    rule: { accepted: ['30', 'thirty'], maxWords: 1 },
    evidenceTurnId: 'l1-s10',
    explanation: 'Accepts both "30" and "thirty".',
  },
  {
    number: 6,
    type: 'note',
    prompt: 'Green line bus number from Central Station:',
    placeholder: 'Number',
    rule: { accepted: ['42', 'forty-two', 'forty two'], maxWords: 2 },
    evidenceTurnId: 'l1-s12',
    explanation: '"Take the green line bus, number forty-two, right outside the east exit."',
  },
];

export const ORIGINAL_WRITING_TASKS = {
  task1: {
    id: 'mc-acad-demo-01-w1',
    label: 'Task 1 · Academic',
    minutes: 20,
    minWords: 150,
    prompt:
      'The chart below shows the percentage of international university applicants from three South Asian countries choosing Computer Science, Business, Engineering, or Health Sciences in 2026. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.',
    chartData: [
      { field: 'Computer Sci', bd: 38, in: 44, pk: 35 },
      { field: 'Business', bd: 27, in: 22, pk: 29 },
      { field: 'Engineering', bd: 21, in: 23, pk: 24 },
      { field: 'Health Sci', bd: 14, in: 11, pk: 12 },
    ],
  },
  task2: {
    id: 'mc-acad-demo-01-w2',
    label: 'Task 2 · Essay',
    minutes: 40,
    minWords: 250,
    prompt:
      'Some educators argue that free AI feedback tools will replace traditional classroom language teachers, while others believe human mentors remain essential for mastering fluency and academic writing. Discuss both views and give your own opinion.',
  },
};
