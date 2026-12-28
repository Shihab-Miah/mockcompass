/**
 * 100% ORIGINAL, copyright-free full 4-skill MockCompass sample test.
 * Deliberately exercises EVERY IELTS question renderer and edge case:
 *  - Listening Part 1 backed by our real original multi-accent MP3 (mc-demo-01-p1.mp3)
 *  - Listening Parts 2–4: SVG Map/Plan Labelling, Matching, Multi-select MCQ,
 *    input-table, inline <input=EXAMPLE>, pipe-separated answer variants,
 *    and silent reading-break utterance markers.
 *  - Reading Passages 1–3 with NON-UNIFORM / SHIFTED question ranges (P1: Q1–6, P2: Q7–13, P3: Q14–18)
 *    to prove zero hardcoded 1–13 / 14–27 / 28–40 assumptions!
 *  - Writing Tasks 1 & 2 with original inline SVG chart + original sample essay paragraphs.
 *  - Speaking Parts 1, 2 (cue card with intentionally empty audio ''), and 3.
 */
import rawDemoTranscript from './demoListeningTimestamps.json';
import type {
  NormalizedFullTest,
  NormalizedListeningPart,
  NormalizedReadingPart,
  NormalizedSpeakingPart,
  NormalizedWritingTask,
} from '../types/ielts';
import { computeRangeLabel } from './contentAdapter';
import { splitAcceptedVariants } from '../utils/answerNormalizer';

interface RawDemoTurn {
  id: string;
  speaker: string;
  text: string;
  startMs: number;
  endMs: number;
  evidenceFor: number[];
}

const demoAudio = rawDemoTranscript as {
  audioKey: string;
  totalDurationMs: number;
  turns: RawDemoTurn[];
};

const LISTENING_PARTS: NormalizedListeningPart[] = [
  {
    partNumber: 1,
    title: 'Harbour Marine Centre Volunteer Enquiry',
    audioKey: demoAudio.audioKey,
    durationSec: Math.ceil(demoAudio.totalDurationMs / 1000),
    turns: demoAudio.turns.map((t, idx) => ({
      id: t.id,
      sentenceGid: t.id,
      speaker: t.speaker,
      startMs: t.startMs,
      endMs: t.endMs,
      text: t.text,
      evidenceFor: t.evidenceFor,
      isReadingBreak: idx === 0 ? false : false,
    })),
    groups: [
      {
        id: 'l1-g1',
        partNumber: 1,
        title: 'Questions 1–6 · Form & Note Completion',
        instruction: 'Write NO MORE THAN TWO WORDS AND/OR A NUMBER for each answer.',
        type: 'input-note',
        rangeStart: 1,
        rangeEnd: 6,
        questions: [
          {
            number: 1,
            type: 'input-note',
            partNumber: 1,
            instructionGroup: 'Questions 1–6 · Form & Note Completion',
            prompt: 'Example: Meeting room location: <input=West Pier> · Orientation ends at',
            placeholder: 'e.g. 12:30',
            exampleValue: 'West Pier',
            maxWords: 2,
            acceptedRaw: '12:30 | twelve thirty | 12.30',
            acceptedVariants: splitAcceptedVariants('12:30 | twelve thirty | 12.30'),
            evidenceGid: 'l1-s6',
            explanation: 'Receptionist states: "from nine fifteen until twelve thirty."',
          },
          {
            number: 2,
            type: 'input-note',
            partNumber: 1,
            instructionGroup: 'Questions 1–6 · Form & Note Completion',
            prompt: 'No fee for full-time students bringing a university',
            suffix: '(required at check-in)',
            placeholder: 'One word',
            maxWords: 2,
            acceptedRaw: 'card | id | id card',
            acceptedVariants: splitAcceptedVariants('card | id | id card'),
            evidenceGid: 'l1-s8',
            explanation: '"There is no fee for full-time students if you bring your university card."',
          },
          {
            number: 3,
            type: 'input-note',
            partNumber: 1,
            instructionGroup: 'Questions 1–6 · Form & Note Completion',
            prompt: 'Footwear volunteers are asked to wear: waterproof',
            placeholder: 'One word',
            maxWords: 1,
            acceptedRaw: 'boots',
            acceptedVariants: ['boots'],
            evidenceGid: 'l1-s8',
            explanation: '"we ask everyone to wear waterproof boots because the tide pools get slippery."',
          },
          {
            number: 4,
            type: 'input-note',
            partNumber: 1,
            instructionGroup: 'Questions 1–6 · Form & Note Completion',
            prompt: 'Beginners sort recyclable plastics by',
            placeholder: 'UK or US spelling accepted',
            maxWords: 1,
            acceptedRaw: 'colour | color',
            acceptedVariants: splitAcceptedVariants('colour | color'),
            evidenceGid: 'l1-s10',
            explanation: 'Accepts both British "colour" and American "color".',
          },
          {
            number: 5,
            type: 'input-note',
            partNumber: 1,
            instructionGroup: 'Questions 1–6 · Form & Note Completion',
            prompt: 'Hours needed before joining the kayak survey team:',
            suffix: 'hours',
            placeholder: 'Number or word',
            maxWords: 1,
            acceptedRaw: '30 | thirty',
            acceptedVariants: splitAcceptedVariants('30 | thirty'),
            evidenceGid: 'l1-s10',
            explanation: 'Pipe-separated normalizer accepts either "30" or "thirty".',
          },
          {
            number: 6,
            type: 'input-note',
            partNumber: 1,
            instructionGroup: 'Questions 1–6 · Form & Note Completion',
            prompt: 'Green line bus number from Central Station:',
            placeholder: 'Number',
            maxWords: 2,
            acceptedRaw: '42 | forty-two | forty two',
            acceptedVariants: splitAcceptedVariants('42 | forty-two | forty two'),
            evidenceGid: 'l1-s12',
            explanation: '"Take the green line bus, number forty-two, right outside the east exit."',
          },
        ],
      },
    ],
    questions: [],
  },
  {
    partNumber: 2,
    title: 'West Pier Map & Activity Overview (Interactive Preview)',
    audioKey: '',
    durationSec: 60,
    turns: [
      {
        id: 'l2-s1',
        sentenceGid: 'l2-s1',
        speaker: 'GUIDE',
        startMs: 0,
        endMs: 12000,
        text: 'Welcome to the West Pier campus. Look at the map in front of you while I point out the key buildings. First, note the thirty-second pause to inspect labels A to F.',
        evidenceFor: [],
      },
      {
        id: 'l2-break',
        sentenceGid: 'l2-break',
        speaker: 'PAUSE',
        startMs: 12000,
        endMs: 42000,
        text: 'Silent reading break (30s) — preview Questions 7–10.',
        evidenceFor: [],
        isReadingBreak: true,
      },
      {
        id: 'l2-s2',
        sentenceGid: 'l2-s2',
        speaker: 'GUIDE',
        startMs: 42000,
        endMs: 52000,
        text: 'Right by the main east entrance is the Bike Locker at A, and just north of the central courtyard sits the Gear Shed at C overlooking the jetty.',
        evidenceFor: [7, 8],
      },
      {
        id: 'l2-s3',
        sentenceGid: 'l2-s3',
        speaker: 'GUIDE',
        startMs: 52000,
        endMs: 60000,
        text: 'For safety, every new volunteer chooses two items to bring on day one: a reusable water bottle and a signed consent form.',
        evidenceFor: [9],
      },
    ],
    groups: [
      {
        id: 'l2-g1',
        partNumber: 2,
        title: 'Questions 7–8 · Map Labeling (SVG)',
        instruction: 'Label the map below. Write the correct letter, A–E.',
        type: 'map-labeling',
        rangeStart: 7,
        rangeEnd: 8,
        mapVariant: 'harbour-camp',
        mapLabels: [
          { label: 'A', x: 76, y: 145 },
          { label: 'B', x: 185, y: 145 },
          { label: 'C', x: 265, y: 72 },
          { label: 'D', x: 96, y: 58 },
          { label: 'E', x: 326, y: 145 },
        ],
        wordBank: [
          { value: 'A', label: 'A' },
          { value: 'B', label: 'B' },
          { value: 'C', label: 'C' },
          { value: 'D', label: 'D' },
          { value: 'E', label: 'E' },
        ],
        questions: [
          {
            number: 7,
            type: 'map-labeling',
            partNumber: 2,
            instructionGroup: 'Questions 7–8 · Map Labeling (SVG)',
            prompt: 'Bike Locker',
            options: ['A', 'B', 'C', 'D', 'E'].map((v) => ({ value: v, label: v })),
            acceptedRaw: 'A',
            acceptedVariants: ['A'],
            evidenceGid: 'l2-s2',
            explanation: 'Transcript preview places the Bike Locker at A by the entrance.',
          },
          {
            number: 8,
            type: 'map-labeling',
            partNumber: 2,
            instructionGroup: 'Questions 7–8 · Map Labeling (SVG)',
            prompt: 'Gear Shed',
            options: ['A', 'B', 'C', 'D', 'E'].map((v) => ({ value: v, label: v })),
            acceptedRaw: 'C',
            acceptedVariants: ['C'],
            evidenceGid: 'l2-s2',
            explanation: 'Transcript preview places the Gear Shed at C overlooking the jetty.',
          },
        ],
      },
      {
        id: 'l2-g2',
        partNumber: 2,
        title: 'Question 9 · Multiple Choice (Choose TWO)',
        instruction: 'Choose TWO letters, A–D.',
        type: 'mcq-multi',
        rangeStart: 9,
        rangeEnd: 9,
        questions: [
          {
            number: 9,
            type: 'mcq-multi',
            partNumber: 2,
            instructionGroup: 'Question 9 · Multiple Choice (Choose TWO)',
            prompt: 'Which TWO items should volunteers bring on day one?',
            chooseCount: 2,
            options: [
              { value: 'A', label: 'A. Reusable water bottle' },
              { value: 'B', label: 'B. Personal kayak paddle' },
              { value: 'C', label: 'C. Signed consent form' },
              { value: 'D', label: 'D. Printed tide almanac' },
            ],
            acceptedRaw: 'A,C',
            acceptedVariants: ['A,C'],
            evidenceGid: 'l2-s3',
            explanation: 'Unordered multi-select matcher accepts A,C or C,A identically.',
          },
        ],
      },
    ],
    questions: [],
  },
];

// Populate flat questions list on each Listening part
for (const part of LISTENING_PARTS) {
  part.questions = part.groups.flatMap((g) => g.questions).sort((a, b) => a.number - b.number);
}

/**
 * 100% ORIGINAL 3-Passage Reading Set with deliberately non-uniform ranges:
 *   Passage 1: Q1–6   (6 Qs: Note completion + Inline Example + TFNG)
 *   Passage 2: Q7–13  (7 Qs: Table completion + Matching Headings + Summary Word Bank)
 *   Passage 3: Q14–18 (5 Qs: YNNG + Single MCQ + Multi-Select MCQ)
 * Total: 18 Qs — exercises dynamic range & palette computation!
 */
const READING_PARTS: NormalizedReadingPart[] = [
  {
    partNumber: 1,
    label: 'PASSAGE 1',
    title: 'Living Walls Along the Bay of Bengal',
    subtitle: 'How coastal mangrove restoration combines engineering and village livelihoods to reduce cyclone damage',
    paragraphs: [
      {
        label: 'A',
        sentences: [
          { gid: 'r1-s1', text: 'For decades, coastal engineers along the northern Bay of Bengal relied almost exclusively on concrete embankments to protect low-lying farmland from seasonal cyclones.' },
          { gid: 'r1-s2', text: 'While concrete walls initially blocked ordinary high tides, severe storms repeatedly cracked the slabs and required costly repairs every four to five years.', evidenceFor: [1], explain: 'Directly states "costly repairs every four to five years."' },
          { gid: 'r1-s3', text: 'Between 2018 and 2024, researchers from two regional universities partnered with fishing cooperatives to test a hybrid alternative: planting a dense belt of mangroves directly in front of existing earth dykes.', evidenceFor: [2] },
        ],
      },
      {
        label: 'B',
        sentences: [
          { gid: 'r1-s4', text: 'A mangrove stand works less like a rigid dam and more like a flexible buffer.' },
          { gid: 'r1-s5', text: 'During field measurements in three tidal estuaries, a 100-metre-wide strip of mature trees was found to dissipate up to 62 percent of incoming wave energy before water reached the embankment behind it.', evidenceFor: [3, 5] },
          { gid: 'r1-s6', text: 'In addition, their tangled root systems trap suspended river sediment, gradually raising shoreline elevation by nearly 1.5 centimetres each year—a natural defence against steady erosion and rising sea levels.', evidenceFor: [4] },
        ],
      },
      {
        label: 'C',
        sentences: [
          { gid: 'r1-s7', text: 'Early planting trials did not succeed everywhere.' },
          { gid: 'r1-s8', text: 'When saplings were placed solely on exposed mudflats without temporary bamboo fences, strong monsoon currents washed away almost half the young trees within three months.' },
          { gid: 'r1-s9', text: 'Local women’s groups solved that bottleneck by weaving low bamboo wave-breaks that calmed the water long enough for roots to anchor into the silt.', evidenceFor: [6] },
        ],
      },
    ],
    groups: [
      {
        id: 'r1-g1',
        partNumber: 1,
        title: 'Questions 1–4 · Note Completion',
        instruction: 'Choose NO MORE THAN THREE WORDS AND/OR A NUMBER from the passage.',
        type: 'input-note',
        rangeStart: 1,
        rangeEnd: 4,
        questions: [
          {
            number: 1,
            type: 'input-note',
            partNumber: 1,
            instructionGroup: 'Questions 1–4 · Note Completion',
            prompt: 'Example: Primary hazard: <input=cyclones> · Older walls needed repairs every ___ years.',
            exampleValue: 'cyclones',
            placeholder: 'e.g. 4 to 5',
            maxWords: 3,
            acceptedRaw: '4 to 5 | four to five | 4-5',
            acceptedVariants: splitAcceptedVariants('4 to 5 | four to five | 4-5'),
            evidenceGid: 'r1-s2',
            explanation: 'Paragraph A notes costly repairs every "four to five years".',
          },
          {
            number: 2,
            type: 'input-note',
            partNumber: 1,
            instructionGroup: 'Questions 1–4 · Note Completion',
            prompt: 'Universities partnered with fishing ___ on the hybrid mangrove trial.',
            placeholder: 'One word',
            maxWords: 2,
            acceptedRaw: 'cooperatives | cooperative | co-operatives',
            acceptedVariants: splitAcceptedVariants('cooperatives | cooperative | co-operatives'),
            evidenceGid: 'r1-s3',
            explanation: 'Paragraph A names "fishing cooperatives" directly.',
          },
          {
            number: 3,
            type: 'input-note',
            partNumber: 1,
            instructionGroup: 'Questions 1–4 · Note Completion',
            prompt: 'A 100-metre strip cuts incoming wave energy by up to',
            placeholder: 'e.g. 62%',
            maxWords: 3,
            acceptedRaw: '62% | 62 percent | 62 per cent',
            acceptedVariants: splitAcceptedVariants('62% | 62 percent | 62 per cent'),
            evidenceGid: 'r1-s5',
            explanation: 'Paragraph B reports up to "62 percent" wave attenuation.',
          },
          {
            number: 4,
            type: 'input-note',
            partNumber: 1,
            instructionGroup: 'Questions 1–4 · Note Completion',
            prompt: 'Tangled roots trap river ___ and lift shoreline height yearly.',
            placeholder: 'One word',
            maxWords: 2,
            acceptedRaw: 'sediment',
            acceptedVariants: ['sediment'],
            evidenceGid: 'r1-s6',
            explanation: 'Paragraph B states the root systems trap "suspended river sediment".',
          },
        ],
      },
      {
        id: 'r1-g2',
        partNumber: 1,
        title: 'Questions 5–6 · True / False / Not Given',
        instruction: 'Do the statements agree with the information given in Passage 1?',
        type: 'tfng',
        rangeStart: 5,
        rangeEnd: 6,
        questions: [
          {
            number: 5,
            type: 'tfng',
            partNumber: 1,
            instructionGroup: 'Questions 5–6 · True / False / Not Given',
            prompt: 'Field measurements took place in three tidal estuaries.',
            options: ['TRUE', 'FALSE', 'NOT GIVEN'].map((v) => ({ value: v, label: v })),
            acceptedRaw: 'TRUE',
            acceptedVariants: ['TRUE'],
            evidenceGid: 'r1-s5',
            explanation: 'Confirmed directly in Paragraph B.',
          },
          {
            number: 6,
            type: 'tfng',
            partNumber: 1,
            instructionGroup: 'Questions 5–6 · True / False / Not Given',
            prompt: 'Only government engineers wove the bamboo wave-breaks.',
            options: ['TRUE', 'FALSE', 'NOT GIVEN'].map((v) => ({ value: v, label: v })),
            acceptedRaw: 'FALSE',
            acceptedVariants: ['FALSE'],
            evidenceGid: 'r1-s9',
            explanation: 'Paragraph C explicitly credits local women’s groups.',
          },
        ],
      },
    ],
    questions: [],
    rangeLabel: '',
  },
  {
    partNumber: 2,
    label: 'PASSAGE 2',
    title: 'Night Markets & Urban Cooling in South Asia',
    subtitle: 'Why shaded bazaars and evaporative courtyards stay measurably cooler than glass plazas',
    paragraphs: [
      {
        label: 'A',
        sentences: [
          { gid: 'r2-s1', text: 'Urban planners studying summer heatwaves in Dhaka, Kolkata, and Lahore observed a surprising thermal gap between traditional covered bazaars and modern glass-fronted shopping squares.' },
          { gid: 'r2-s2', text: 'Measured at three in the afternoon, narrow timber-and-canvas lanes stayed up to 4.2 degrees cooler than unshaded asphalt plazas less than a kilometre away.', evidenceFor: [7, 8] },
        ],
      },
      {
        label: 'B',
        sentences: [
          { gid: 'r2-s3', text: 'Two physical mechanisms explain the difference: high solar reflectance from lime-washed walls and steady cross-ventilation drawn through tall courtyard vents.', evidenceFor: [9, 10] },
          { gid: 'r2-s4', text: 'In addition, shallow ceramic water basins placed near tea stalls promote gentle evaporative cooling without requiring grid electricity.', evidenceFor: [11] },
        ],
      },
      {
        label: 'C',
        sentences: [
          { gid: 'r2-s5', text: 'Critics note that heritage bazaars face fire-safety and drainage hurdles, yet pilot renovations show retrofitting permeable brick paving cuts peak puddle depth by half during monsoon bursts.', evidenceFor: [12, 13] },
        ],
      },
    ],
    groups: [
      {
        id: 'r2-g1',
        partNumber: 2,
        title: 'Questions 7–9 · Table Completion (with inline example)',
        instruction: 'Complete the comparison table using NO MORE THAN TWO WORDS AND/OR A NUMBER.',
        type: 'input-table',
        rangeStart: 7,
        rangeEnd: 9,
        headers: ['Feature', 'Traditional Bazaar', 'Measured Result'],
        tableRows: [
          [
            { kind: 'text', text: 'Measurement time' },
            { kind: 'example', text: '3:00 pm (afternoon)' },
            { kind: 'text', text: 'Peak solar load' },
          ],
          [
            { kind: 'text', text: 'Lane surface cover' },
            { kind: 'input', questionNumber: 7, placeholder: 'One word' },
            { kind: 'text', text: 'Timber and canvas canopy' },
          ],
          [
            { kind: 'text', text: 'Temperature drop' },
            { kind: 'text', text: 'vs. asphalt plaza' },
            { kind: 'input', questionNumber: 8, placeholder: 'e.g. 4.2 degrees' },
          ],
          [
            { kind: 'text', text: 'Passive wall finish' },
            { kind: 'input', questionNumber: 9, placeholder: 'e.g. lime-washed' },
            { kind: 'text', text: 'High solar reflectance' },
          ],
        ],
        questions: [
          {
            number: 7,
            type: 'input-table',
            partNumber: 2,
            instructionGroup: 'Questions 7–9 · Table Completion (with inline example)',
            prompt: 'Narrow shaded ___ stay cooler than asphalt plazas.',
            maxWords: 2,
            acceptedRaw: 'lanes | lane',
            acceptedVariants: ['lanes', 'lane'],
            evidenceGid: 'r2-s2',
            explanation: 'Paragraph A refers to "narrow timber-and-canvas lanes".',
          },
          {
            number: 8,
            type: 'input-table',
            partNumber: 2,
            instructionGroup: 'Questions 7–9 · Table Completion (with inline example)',
            prompt: 'Cooling difference vs. asphalt plaza',
            maxWords: 3,
            acceptedRaw: '4.2 | 4.2 degrees | 4.2°C',
            acceptedVariants: splitAcceptedVariants('4.2 | 4.2 degrees | 4.2°C'),
            evidenceGid: 'r2-s2',
            explanation: '"stayed up to 4.2 degrees cooler".',
          },
          {
            number: 9,
            type: 'input-table',
            partNumber: 2,
            instructionGroup: 'Questions 7–9 · Table Completion (with inline example)',
            prompt: 'Wall finish boosting solar reflectance',
            maxWords: 2,
            acceptedRaw: 'lime-washed | lime washed',
            acceptedVariants: splitAcceptedVariants('lime-washed | lime washed'),
            evidenceGid: 'r2-s3',
            explanation: 'Paragraph B cites "lime-washed walls".',
          },
        ],
      },
      {
        id: 'r2-g2',
        partNumber: 2,
        title: 'Questions 10–11 · Matching Headings (Select Given List)',
        instruction: 'Choose the correct heading (i–iii) for Paragraphs B and C.',
        type: 'select-given-list',
        rangeStart: 10,
        rangeEnd: 11,
        wordBank: [
          { value: 'i', label: 'i. Drainage upgrades and practical constraints' },
          { value: 'ii', label: 'ii. Passive airflow and water-based cooling' },
          { value: 'iii', label: 'iii. High electricity tariffs in glass towers' },
        ],
        questions: [
          {
            number: 10,
            type: 'select-given-list',
            partNumber: 2,
            instructionGroup: 'Questions 10–11 · Matching Headings (Select Given List)',
            prompt: 'Paragraph B',
            options: [
              { value: 'i', label: 'i. Drainage upgrades and practical constraints' },
              { value: 'ii', label: 'ii. Passive airflow and water-based cooling' },
              { value: 'iii', label: 'iii. High electricity tariffs in glass towers' },
            ],
            acceptedRaw: 'ii',
            acceptedVariants: ['ii'],
            evidenceGid: 'r2-s3',
            explanation: 'Paragraph B explains cross-ventilation and evaporative ceramic basins.',
          },
          {
            number: 11,
            type: 'select-given-list',
            partNumber: 2,
            instructionGroup: 'Questions 10–11 · Matching Headings (Select Given List)',
            prompt: 'Paragraph C',
            options: [
              { value: 'i', label: 'i. Drainage upgrades and practical constraints' },
              { value: 'ii', label: 'ii. Passive airflow and water-based cooling' },
              { value: 'iii', label: 'iii. High electricity tariffs in glass towers' },
            ],
            acceptedRaw: 'i',
            acceptedVariants: ['i'],
            evidenceGid: 'r2-s5',
            explanation: 'Paragraph C addresses fire-safety, drainage hurdles, and permeable brick paving.',
          },
        ],
      },
      {
        id: 'r2-g3',
        partNumber: 2,
        title: 'Questions 12–13 · Summary Completion (Word Bank)',
        instruction: 'Complete the summary using letters A–D from the word bank.',
        type: 'select-summary-given-list',
        rangeStart: 12,
        rangeEnd: 13,
        wordBank: [
          { value: 'A', label: 'A. electricity' },
          { value: 'B', label: 'B. half' },
          { value: 'C', label: 'C. asphalt' },
          { value: 'D', label: 'D. monsoon' },
        ],
        questions: [
          {
            number: 12,
            type: 'select-summary-given-list',
            partNumber: 2,
            instructionGroup: 'Questions 12–13 · Summary Completion (Word Bank)',
            prompt: 'Water basins cool the air passively without using grid',
            options: [
              { value: 'A', label: 'A. electricity' },
              { value: 'B', label: 'B. half' },
              { value: 'C', label: 'C. asphalt' },
              { value: 'D', label: 'D. monsoon' },
            ],
            acceptedRaw: 'A',
            acceptedVariants: ['A'],
            evidenceGid: 'r2-s4',
            explanation: '"without requiring grid electricity".',
          },
          {
            number: 13,
            type: 'select-summary-given-list',
            partNumber: 2,
            instructionGroup: 'Questions 12–13 · Summary Completion (Word Bank)',
            prompt: 'Permeable brick paving reduces peak puddle depth by',
            options: [
              { value: 'A', label: 'A. electricity' },
              { value: 'B', label: 'B. half' },
              { value: 'C', label: 'C. asphalt' },
              { value: 'D', label: 'D. monsoon' },
            ],
            acceptedRaw: 'B',
            acceptedVariants: ['B'],
            evidenceGid: 'r2-s5',
            explanation: '"cuts peak puddle depth by half".',
          },
        ],
      },
    ],
    questions: [],
    rangeLabel: '',
  },
  {
    partNumber: 3,
    label: 'PASSAGE 3',
    title: 'Memory, Rhythm & Second-Language Listening',
    subtitle: 'Evaluating how sentence-level captions affect learner confidence versus exam transfer',
    paragraphs: [
      {
        label: 'A',
        sentences: [
          { gid: 'r3-s1', text: 'Sentence-level captions help intermediate learners parse fast connected speech during early practice, particularly when unfamiliar accents blur word boundaries.' },
          { gid: 'r3-s2', text: 'However, educators argue that leaving captions permanently enabled encourages reading rather than auditory prediction, which can leave candidates underprepared for audio-only exam halls.', evidenceFor: [14, 15, 16] },
          { gid: 'r3-s3', text: 'A balanced rehearsal cycle pairs one blind timed attempt with a guided transcript replay on the date of review, such as 13 January or a week before the real sitting.', evidenceFor: [17, 18] },
        ],
      },
    ],
    groups: [
      {
        id: 'r3-g1',
        partNumber: 3,
        title: 'Questions 14–15 · Yes / No / Not Given',
        instruction: 'Do the statements agree with the views of the writer?',
        type: 'ynng',
        rangeStart: 14,
        rangeEnd: 15,
        questions: [
          {
            number: 14,
            type: 'ynng',
            partNumber: 3,
            instructionGroup: 'Questions 14–15 · Yes / No / Not Given',
            prompt: 'Leaving captions on permanently may weaken audio-only exam readiness.',
            options: ['YES', 'NO', 'NOT GIVEN'].map((v) => ({ value: v, label: v })),
            acceptedRaw: 'YES',
            acceptedVariants: ['YES'],
            evidenceGid: 'r3-s2',
            explanation: 'Directly mirrors "can leave candidates underprepared for audio-only exam halls."',
          },
          {
            number: 15,
            type: 'ynng',
            partNumber: 3,
            instructionGroup: 'Questions 14–15 · Yes / No / Not Given',
            prompt: 'All learners should stop using subtitles from their very first study day.',
            options: ['YES', 'NO', 'NOT GIVEN'].map((v) => ({ value: v, label: v })),
            acceptedRaw: 'NO',
            acceptedVariants: ['NO'],
            evidenceGid: 'r3-s1',
            explanation: 'Contradicts sentence 1: captions help intermediate learners parse fast speech in early practice.',
          },
        ],
      },
      {
        id: 'r3-g2',
        partNumber: 3,
        title: 'Questions 16–18 · Mixed Review (MCQ, Multi-Select & Date Normalization)',
        instruction: 'Answer each question carefully.',
        type: 'mcq-single',
        rangeStart: 16,
        rangeEnd: 18,
        questions: [
          {
            number: 16,
            type: 'mcq-single',
            partNumber: 3,
            instructionGroup: 'Questions 16–18 · Mixed Review (MCQ, Multi-Select & Date Normalization)',
            prompt: 'Why can permanent captions reduce exam transfer?',
            options: [
              { value: 'A', label: 'A. They slow audio playback speed automatically' },
              { value: 'B', label: 'B. They shift effort toward reading rather than listening prediction' },
              { value: 'C', label: 'C. They remove unfamiliar accents entirely' },
            ],
            acceptedRaw: 'B',
            acceptedVariants: ['B'],
            evidenceGid: 'r3-s2',
            explanation: 'Sentence 2 warns captions encourage reading instead of auditory prediction.',
          },
          {
            number: 17,
            type: 'mcq-multi',
            partNumber: 3,
            instructionGroup: 'Questions 16–18 · Mixed Review (MCQ, Multi-Select & Date Normalization)',
            prompt: 'Which TWO steps form the balanced rehearsal cycle?',
            chooseCount: 2,
            options: [
              { value: 'A', label: 'A. One blind timed attempt' },
              { value: 'B', label: 'B. Memorising transcripts without audio' },
              { value: 'C', label: 'C. Guided transcript replay during review' },
              { value: 'D', label: 'D. Skipping exam mode entirely' },
            ],
            acceptedRaw: 'A,C',
            acceptedVariants: ['A,C'],
            evidenceGid: 'r3-s3',
            explanation: 'Sentence 3 pairs one blind timed attempt with a guided transcript replay.',
          },
          {
            number: 18,
            type: 'input-sentence',
            partNumber: 3,
            instructionGroup: 'Questions 16–18 · Mixed Review (MCQ, Multi-Select & Date Normalization)',
            prompt: 'Example review date mentioned in the passage (try typing 13.01 or 13th January):',
            placeholder: 'e.g. 13 January',
            maxWords: 2,
            acceptedRaw: '13 January | 13th January | 13.01 | 13.1',
            acceptedVariants: splitAcceptedVariants('13 January | 13th January | 13.01 | 13.1'),
            evidenceGid: 'r3-s3',
            explanation: 'Demonstrates pipe-separated date variant matching.',
          },
        ],
      },
    ],
    questions: [],
    rangeLabel: '',
  },
];

// Dynamically compute questions[] and rangeLabel (never hardcoded!)
for (const part of READING_PARTS) {
  part.questions = part.groups.flatMap((g) => g.questions).sort((a, b) => a.number - b.number);
  part.rangeLabel = computeRangeLabel(part.questions);
}

const WRITING_TASKS: NormalizedWritingTask[] = [
  {
    task: 1,
    id: 'mc-orig-01-w1',
    label: 'Task 1 · Academic',
    title: 'International Applicant Subject Preferences (2026)',
    minutes: 20,
    minWords: 150,
    requirements: [
      'The chart below shows the percentage of international university applicants from three South Asian countries choosing Computer Science, Business, Engineering, or Health Sciences in 2026.',
      'Summarise the information by selecting and reporting the main features, and make comparisons where relevant.',
      'Write at least 150 words.',
    ],
    svgChart: 'applicants-2026',
    sampleParagraphs: [
      'The bar chart compares the proportion of international university applicants from Bangladesh, India, and Pakistan across four academic disciplines in 2026.',
      'Overall, Computer Science was the most popular subject in all three countries, whereas Health Sciences consistently attracted the smallest share of applicants. India recorded the highest concentration in Computer Science, while Pakistan showed slightly stronger interest in Business and Engineering.',
      'Specifically, 44% of Indian applicants selected Computer Science, ahead of 38% in Bangladesh and 35% in Pakistan. By contrast, Business drew 29% in Pakistan and 27% in Bangladesh, compared with 22% in India. Engineering figures clustered tightly between 21% and 24% across the trio.',
      'Health Sciences remained a minority choice throughout, ranging from just 11% in India to 14% in Bangladesh, confirming a pronounced tilt toward technology and commerce degrees.',
    ],
  },
  {
    task: 2,
    id: 'mc-orig-01-w2',
    label: 'Task 2 · Essay',
    title: 'AI Feedback Tools vs. Human Language Mentors',
    minutes: 40,
    minWords: 250,
    requirements: [
      'Some educators argue that free AI feedback tools will replace traditional classroom language teachers, while others believe human mentors remain essential for mastering fluency and academic writing.',
      'Discuss both views and give your own opinion.',
      'Write at least 250 words.',
    ],
    sampleParagraphs: [
      'Rapid advances in automated language feedback have sparked debate over whether software can eventually displace classroom instructors. Although instant digital evaluation dramatically expands access to practice, I believe human teachers remain irreplaceable for developing nuanced communication.',
      'Proponents of AI tools emphasize affordability, speed, and consistency. Students preparing for high-stakes exams in regions with crowded classrooms can receive immediate diagnostic feedback on grammar, word limits, and structure at virtually no cost. This constant loop encourages independent revision and removes the anxiety many learners feel when speaking in front of peers.',
      'Nevertheless, human mentors contribute dimensions that algorithms still approximate poorly. Real fluency requires reading tone, cultural context, and conversational intent, all of which emerge through authentic dialogue. Moreover, experienced educators recognize emotional fatigue and tailor motivation to a student’s personal goals rather than merely optimizing rubric scores.',
      'In conclusion, AI assessment is best treated as an equity-boosting practice partner rather than a replacement for human instruction. Blending automated drills with periodic human coaching delivers faster, deeper, and more lasting progress.',
    ],
  },
];

const SPEAKING_PARTS: NormalizedSpeakingPart[] = [
  {
    partNumber: 1,
    title: 'Introduction & Everyday Topics',
    instruction: 'Answer each warm-up question naturally in 2–4 sentences. Examiner audio keys are optional placeholders until original voice assets are uploaded.',
    topics: [
      {
        title: 'Study & Daily Routine',
        items: [
          'Do you prefer studying early in the morning or late at night? Why?',
          'What kind of environment helps you concentrate best when reading?',
          'Have your study habits changed much over the past two years?',
        ],
        audioKeys: ['', '', ''],
      },
      {
        title: 'Local Markets & Food',
        items: [
          'Do you often visit traditional markets in your hometown?',
          'What makes a street-food stall popular with students?',
        ],
        audioKeys: ['', ''],
      },
    ],
  },
  {
    partNumber: 2,
    title: 'Long Turn (Cue Card)',
    instruction: 'You have 1 minute to prepare notes and up to 2 minutes to speak continuously. Part 2 cue cards intentionally carry empty audio entries.',
    topics: [
      {
        title: 'Describe a useful skill you learned outside school or university.',
        items: [
          'what the skill is',
          'how and where you learned it',
          'what challenges you faced at the beginning',
          'and explain why this skill is valuable to you today.',
        ],
        // Intentionally blank '' — simulator MUST NOT render broken <audio> controls!
        audioKeys: ['', '', '', ''],
        isCueCard: true,
      },
    ],
  },
  {
    partNumber: 3,
    title: 'Two-Way Discussion',
    instruction: 'Expand your answers with reasons, trade-offs, and broader societal examples.',
    topics: [
      {
        title: 'Digital Learning & Community Access',
        items: [
          'In what ways has free online practice changed exam preparation for students outside major cities?',
          'What risks arise when learners rely exclusively on automated feedback tools?',
          'How should universities balance standardized English scores with real-world communication skills?',
        ],
        audioKeys: ['', '', ''],
      },
    ],
  },
];

export const ORIGINAL_FULL_TEST: NormalizedFullTest = {
  id: 'mc-original-demo-01',
  seriesLabel: 'MockCompass Original · Sample 01',
  track: 'academic',
  isOriginalDemo: true,
  listening: LISTENING_PARTS,
  reading: READING_PARTS,
  writing: WRITING_TASKS,
  speaking: SPEAKING_PARTS,
};

export const WRITING_APPLICANTS_CHART_DATA = [
  { field: 'Computer Sci', bd: 38, in: 44, pk: 35 },
  { field: 'Business', bd: 27, in: 22, pk: 29 },
  { field: 'Engineering', bd: 21, in: 23, pk: 24 },
  { field: 'Health Sci', bd: 14, in: 11, pk: 12 },
];
