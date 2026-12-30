import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAnswerRule,
  calculateOverallBand,
  gradeAnswer,
  listeningRawToBand,
  normalizeMultiSelect,
  splitAcceptedVariants,
} from '../src/utils/answerNormalizer.ts';
import {
  adaptListeningPayload,
  adaptReadingPartPayload,
  adaptSpeakingPayload,
  adaptWritingPayload,
  buildAnswerLookup,
  computeRangeLabel,
  parseInlineTokens,
} from '../src/data/contentAdapter.ts';
import { resolveListeningAudioUrl } from '../src/config/buildMeta.ts';

test('splitAcceptedVariants handles pipe-separated answers', () => {
  assert.deepEqual(splitAcceptedVariants('10 | ten'), ['10', 'ten']);
  assert.deepEqual(
    splitAcceptedVariants('13 January | 13th January | 13.01 | 13.1'),
    ['13 January', '13th January', '13.01', '13.1']
  );
});

test('gradeAnswer normalizes pipe variants, dates, codes, UK/US spelling, and word limits', () => {
  assert.equal(gradeAnswer('ten', buildAnswerRule('10 | ten', { maxWords: 1 })).isCorrect, true);
  assert.equal(gradeAnswer('road system', buildAnswerRule('roads | road system', { maxWords: 2 })).isCorrect, true);
  assert.equal(gradeAnswer('13.01', buildAnswerRule('13 January | 13th January | 13.01 | 13.1')).isCorrect, true);
  assert.equal(gradeAnswer('13th jan', buildAnswerRule('13 January')).isCorrect, true);
  assert.equal(gradeAnswer('kn2656t', buildAnswerRule('KN26 56T')).isCorrect, true);
  assert.equal(gradeAnswer('color', buildAnswerRule('colour')).isCorrect, true);
  assert.equal(gradeAnswer('62%', buildAnswerRule('62 percent')).isCorrect, true);
  assert.equal(gradeAnswer('23rd March', buildAnswerRule('23rd (of) March')).isCorrect, true);
  assert.equal(gradeAnswer('one two three', buildAnswerRule('one', { maxWords: 1 })).status, 'over-limit');
  assert.equal(gradeAnswer('', buildAnswerRule('fish')).status, 'unanswered');
});

test('multi-select unordered MCQ matching works across formatting styles', () => {
  assert.equal(normalizeMultiSelect('c & a'), 'A,C');
  assert.equal(normalizeMultiSelect('AC'), 'A,C');
  const rule = buildAnswerRule('A,C', { isMultiSelect: true });
  assert.equal(gradeAnswer('C, A', rule).isCorrect, true);
  assert.equal(gradeAnswer('A B', rule).isCorrect, false);
});

test('official IELTS rounding rules match standard thresholds', () => {
  assert.equal(listeningRawToBand(30), 7.0);
  assert.equal(listeningRawToBand(26), 6.5);
  assert.equal(calculateOverallBand(6.5, 6.5, 6.0, 6.0), 6.5); // 6.25 -> 6.5
  assert.equal(calculateOverallBand(6.5, 7.0, 7.0, 6.5), 7.0); // 6.75 -> 7.0
});

test('parseInlineTokens converts <input=EXAMPLE> to read-only example tokens', () => {
  const segs = parseInlineTokens('Category: <input=I (heavenly)> · Answer <input=12>');
  assert.equal(segs[1].kind, 'example');
  assert.equal(segs[1].value, 'I (heavenly)');
  assert.equal(segs[3].kind, 'input');
  assert.equal(segs[3].questionNumber, 12);
});

test('adaptListeningPayload reads wrapped questions.test_question and sentence timings', () => {
  const parts = adaptListeningPayload([
    {
      part: 1,
      transcript: {
        test_text: {
          title: 'Synthetic Part 1',
          audioscript: [
            { sentence_gid: 's1', speaker: 'HOST', start_time: 0, end_time: 4.5, text: 'Hello world.' },
          ],
        },
      },
      questions: {
        test_question: [
          {
            title: 'Q1–1',
            type: 'input-note',
            items: [
              { type: 'example', body: '<input=DEMO>' },
              { number: 1, prompt: 'City name:' },
            ],
          },
        ],
      },
      answer_key: [{ question_number: 1, correct_answer: 'Dhaka | Dacca' }],
    },
  ]);

  assert.equal(parts.length, 1);
  assert.equal(parts[0].turns[0].startMs, 0);
  assert.equal(parts[0].turns[0].endMs, 4500);
  assert.equal(parts[0].questions.length, 1); // example row excluded!
  assert.deepEqual(parts[0].questions[0].acceptedVariants, ['Dhaka', 'Dacca']);
});

test('adaptReadingPartPayload reads unwrapped questions array and computes shifted ranges dynamically', () => {
  const part1 = adaptReadingPartPayload({
    part: 1,
    test_text: {
      title: 'Passage A',
      article: {
        sections: [{ label: 'A', items: [{ sentence_gid: 'a1', text: 'Sample sentence.', question_number: 12, explain: 'Check sentence A.' }] }],
      },
    },
    questions: [
      {
        title: 'Q1–12',
        type: 'tfng',
        items: [{ number: 1 }, { number: 12 }],
      },
    ],
    answer_key: [
      { question_number: 1, correct_answer: 'TRUE' },
      { question_number: 12, correct_answer: 'FALSE' },
    ],
  });

  assert.equal(part1.rangeLabel, 'Q1–12'); // NOT hardcoded 1–13!
  assert.equal(computeRangeLabel(part1.questions), 'Q1–12');
  assert.equal(part1.questions[1].explanation, 'Check sentence A.');
});

test('adaptSpeakingPayload preserves blank Part 2 audio entries safely and collapses (0,3,0) cue cards', () => {
  const speaking = adaptSpeakingPayload([
    {
      part: 2,
      topics: [{ title: 'Cue Card', items: ['point 1'], local_audio_files: [''] }],
    },
  ]);
  assert.equal(speaking[0].topics[0].isCueCard, true);
  assert.equal(speaking[0].topics[0].audioKeys[0], '');

  const realBook21 = adaptSpeakingPayload([
    {
      part: 2,
      title: 'A time when you used information for tourists',
      topics: [
        { title: 'Describe a time when you used information for tourists.', items: [], local_audio_files: [] },
        { title: 'You should say:', items: ['where you got it', 'what place it was', 'what you learned'], local_audio_files: ['', '', ''] },
        { title: 'and explain whether this information was very helpful.', items: [], local_audio_files: [] },
      ],
    },
  ]);
  assert.equal(realBook21[0].topics.length, 1);
  assert.equal(realBook21[0].topics[0].title, 'Describe a time when you used information for tourists.');
  assert.deepEqual(realBook21[0].topics[0].items, [
    'where you got it',
    'what place it was',
    'what you learned',
    'and explain whether this information was very helpful.',
  ]);
  assert.deepEqual(realBook21[0].topics[0].audioKeys, ['', '', '', '']);
});

test('adaptWritingPayload leaves Task 2 imageUrl null and strips blocked Jumpinto hotlinks', () => {
  const tasks = adaptWritingPayload(
    [
      { task: 1, title: 'T1', requirement: ['req'], local_image: 'https://oss.jumpinto.com/foo.jpg', sample: ['p1'] },
      { task: 2, title: 'T2', requirement: ['req'], local_image: null, sample: ['p2'] },
    ],
    't1'
  );
  assert.equal(tasks[0].imageUrl, null); // blocked hotlink stripped!
  assert.equal(tasks[1].imageUrl, null);
});

test('normalizeQuestionGroups resolves grp.image and grp.desc.image .webp diagram fallbacks cleanly', () => {
  const parts = adaptListeningPayload([
    {
      part: 2,
      transcript: { test_text: { title: 'Map Part', audioscript: [] } },
      questions: {
        test_question: [
          {
            title: 'Q11–12',
            type: 'map-labeling',
            image: 'images/a21/a21t2l2.webp',
            items: [{ number: 11, prompt: 'Cafe' }],
          },
          {
            title: 'Q13–14',
            type: 'map-labeling',
            local_image: '',
            desc: { image: 'images/a21/a21t2l2.webp' },
            items: [{ number: 13, prompt: 'Library' }],
          },
          {
            title: 'Q15',
            type: 'input-note',
            desc: 'plain string desc should not crash',
            image: '/resource/exam/ielts/image/a21/a21t2l2.webp',
            items: [{ number: 15, prompt: 'Gate' }],
          },
          {
            title: 'Q16',
            type: 'map-labeling',
            desc: { image: 'https://oss.jumpinto.com/a21t2l2.webp' },
            items: [{ number: 16, prompt: 'Pier' }],
          },
        ],
      },
      answer_key: [
        { question_number: 11, correct_answer: 'A' },
        { question_number: 13, correct_answer: 'B' },
        { question_number: 15, correct_answer: 'North' },
        { question_number: 16, correct_answer: 'C' },
      ],
    },
  ]);

  assert.equal(parts[0].groups[0].imageUrl, '/images/a21/a21t2l2.webp');
  assert.equal(parts[0].groups[1].imageUrl, '/images/a21/a21t2l2.webp');
  // Without VITE_IMAGE_CDN_BASE_URL / VITE_DATA_BASE_URL, /resource/exam/ielts/image/... safely resolves empty (no local 404)
  assert.equal(parts[0].groups[2].imageUrl, undefined);
  assert.equal(parts[0].groups[3].imageUrl, undefined);
});

test('real-shape Series 1-21 adapters handle question_id, <input> vs <input=VAL>, checkbox qty=2, Reading inline image, bare body.img, >1000s timestamps & audio branches', () => {
  // 1. question_id string answer_key lookup
  const lk = buildAnswerLookup([
    { question_id: '11', correct_answer: 'B' },
    { question_id: '12', correct_answer: 'E' },
    { question_id: '15', correct_answer: 'F' },
  ]);
  assert.equal(lk.get(11)?.correct_answer, 'B');
  assert.equal(lk.get(15)?.correct_answer, 'F');

  // 2. Listening real shape: >1000s seconds timestamp, checkbox qty=2, bare body.img -> images/a21/a21t2l2.webp
  const lParts = adaptListeningPayload(
    [
      {
        part: 2,
        transcript: {
          test_text: {
            audio_src: '/resource/exam/ielts/audio/a21/a21t2l2.mp3',
            title: 'Coastal Walks',
            audioscript: [
              { sentence_gid: 's1', speaker: 'GUIDE', start_time: 1025.4, end_time: 1031.9, text: 'Welcome.' },
            ],
          },
        },
        questions: {
          test_question: [
            {
              start: 11,
              end: 12,
              type: 'checkbox',
              desc: { optionRange: ['A', 'E'], quantity: 2 },
              body: {
                title: 'Which TWO pieces of advice?',
                options: ['A opt', 'B opt', 'C opt', 'D opt', 'E opt'],
              },
            },
            {
              start: 15,
              end: 16,
              type: 'select-given-diagram',
              desc: { text: ['Label the map below.'], optionRange: ['A', 'I'] },
              body: {
                img: 'a21t2l2.webp',
                headline: 'Melby Coal Mine',
                items: ['Exhibition <input>', 'Baths <input>'],
              },
            },
          ],
        },
        answer_key: [
          { question_id: '11', correct_answer: 'B' },
          { question_id: '12', correct_answer: 'E' },
          { question_id: '15', correct_answer: 'F' },
          { question_id: '16', correct_answer: 'B' },
        ],
      },
    ],
    {
      series: 21,
      test: 2,
      imageBaseUrl: 'https://raw.githubusercontent.com/Shihab-Miah/mockcompass/data-listening',
    }
  );
  assert.equal(lParts[0].turns[0].startMs, 1_025_400); // NOT misread as ms!
  assert.equal(lParts[0].turns[0].endMs, 1_031_900);
  assert.equal(lParts[0].groups[0].isCheckboxGroup, true);
  assert.equal(lParts[0].groups[0].checkboxQuantity, 2);
  assert.deepEqual(lParts[0].groups[0].checkboxQNums, [11, 12]);
  assert.deepEqual(lParts[0].groups[0].questions[0].acceptedVariants, ['B', 'E']);
  assert.equal(
    lParts[0].groups[1].imageUrl,
    'https://raw.githubusercontent.com/Shihab-Miah/mockcompass/data-listening/images/a21/a21t2l2.webp'
  );
  assert.equal(lParts[0].groups[1].questions[0].number, 15);
  assert.equal(lParts[0].groups[1].questions[1].number, 16);

  // 3. Reading real shape: inline type='image', sequential <input> vs <input=J> example skip, orphan_explain_map
  const rPart = adaptReadingPartPayload(
    {
      part: 2,
      test_text: {
        title: 'Migrating Bees',
        orphan_explain_map: { '13': 'Q13: Set off means depart.' },
        article: {
          sections: [
            {
              items: [
                { type: 'image', items: ['a1t2r2.webp'], title: '', src_items: ['/resource/exam/ielts/image/a1/a1t2r2.webp'] },
                {
                  type: 'introduction',
                  items: [
                    {
                      items: [
                        { sentence_gid: 'a1t2r2_0-1-0-0', sentence_raw: 'Commercial beekeepers migrate each spring.' },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
      },
      questions: [
        {
          start: 13,
          end: 15,
          type: 'select-flowchart-given-list',
          desc: { optionRange: ['A', 'D'] },
          body: {
            list: ['smoke  ', 'set off', 'full   ', 'pollinate'],
            items: [
              { type: 'example', items: 'In February, bees help <input=D> almond trees.' },
              '↓',
              'In March, beekeepers <input> at night when hives are <input>.',
              '↓',
              'A little <input> keeps them calm.',
            ],
          },
        },
      ],
      answer_key: [
        { question_id: '13', correct_answer: 'B' },
        { question_id: '14', correct_answer: 'C' },
        { question_id: '15', correct_answer: 'A' },
      ],
    },
    {
      series: 1,
      test: 2,
      imageBaseUrl: 'https://raw.githubusercontent.com/Shihab-Miah/mockcompass/data-reading',
    }
  );
  assert.equal(
    rPart.paragraphs[0].sentences[0].imageUrl,
    'https://raw.githubusercontent.com/Shihab-Miah/mockcompass/data-reading/images/a1/a1t2r2.webp'
  );
  assert.equal(rPart.paragraphs[1].sentences[0].text, 'Commercial beekeepers migrate each spring.');
  assert.deepEqual(rPart.questions.map((q) => q.number), [13, 14, 15]); // <input=D> skipped!
  assert.equal(rPart.questions[0].acceptedRaw, 'B');
  assert.equal(rPart.questions[0].explanation, 'Q13: Set off means depart.');

  // 3b. Reading paragraph splitting preserves single-section multi-paragraph & multi-section E labels
  const multiParaPart = adaptReadingPartPayload({
    part: 1,
    test_text: {
      title: 'Paragraph Split Check',
      article: {
        sections: [
          {
            title: '',
            items: [
              { type: '', items: [{ items: [{ sentence_gid: 'p1-s1', sentence_raw: 'First paragraph.' }] }] },
              { type: '', items: [{ items: [{ sentence_gid: 'p2-s1', sentence_raw: 'Second paragraph.' }] }] },
            ],
          },
          {
            title: 'E',
            items: [
              { type: '', items: [{ items: [{ sentence_gid: 'e1-s1', sentence_raw: 'Section E para 1.' }] }] },
              { type: '', items: [{ items: [{ sentence_gid: 'e2-s1', sentence_raw: 'Section E para 2.' }] }] },
            ],
          },
        ],
      },
    },
    questions: [],
    answer_key: [],
  });
  assert.equal(multiParaPart.paragraphs.length, 4);
  assert.equal(multiParaPart.paragraphs[0].label, undefined);
  assert.equal(multiParaPart.paragraphs[0].sentences[0].text, 'First paragraph.');
  assert.equal(multiParaPart.paragraphs[1].sentences[0].text, 'Second paragraph.');
  assert.equal(multiParaPart.paragraphs[2].label, 'E');
  assert.equal(multiParaPart.paragraphs[3].label, undefined);

  // 4. Deterministic audio branch routing: Books 1–14 -> part-1, Books 15–21 -> part-2
  const bases = {
    part1: 'https://raw.githubusercontent.com/Shihab-Miah/mockcompass/audio-part-1',
    part2: 'https://raw.githubusercontent.com/Shihab-Miah/mockcompass/audio-part-2',
  };
  assert.equal(
    resolveListeningAudioUrl(1, 1, 1, bases),
    'https://raw.githubusercontent.com/Shihab-Miah/mockcompass/audio-part-1/Academic_IELTS_01/Academic%20IELTS%201%20-%20Test%201%20-%20Part%201.mp3'
  );
  assert.equal(
    resolveListeningAudioUrl(14, 4, 4, bases),
    'https://raw.githubusercontent.com/Shihab-Miah/mockcompass/audio-part-1/Academic_IELTS_14/Academic%20IELTS%2014%20-%20Test%204%20-%20Part%204.mp3'
  );
  assert.equal(
    resolveListeningAudioUrl(15, 1, 1, bases),
    'https://raw.githubusercontent.com/Shihab-Miah/mockcompass/audio-part-2/Academic_IELTS_15/Academic%20IELTS%2015%20-%20Test%201%20-%20Part%201.mp3'
  );
  assert.equal(
    resolveListeningAudioUrl(21, 2, 2, bases),
    'https://raw.githubusercontent.com/Shihab-Miah/mockcompass/audio-part-2/Academic_IELTS_21/Academic%20IELTS%2021%20-%20Test%202%20-%20Part%202.mp3'
  );
});

test('real-shape adapters collapse <input[]> pairs & <input[3]> groups and parse <input> inside prefix', () => {
  const parts = adaptListeningPayload(
    [
      {
        part: 4,
        transcript: { test_text: { title: 'Orientation', audioscript: [] } },
        questions: {
          test_question: [
            {
              start: 34,
              end: 36,
              type: 'input-note',
              body: {
                items: [
                  {
                    prefix: 'Focus on <input[]> and <input[]>.',
                    items: ['Watch <input> closely.', 'Track <input> weekly.'],
                  },
                ],
              },
            },
            {
              start: 21,
              end: 21,
              type: 'input-form',
              body: {
                items: [['Dimensions:', 'Width <input[3]> & Length <input[3]> & Depth <input[3]>']],
              },
            },
          ],
        },
        answer_key: [
          { question_id: '34', correct_answer: 'history & economics' },
          { question_id: '35', correct_answer: 'deadlines' },
          { question_id: '36', correct_answer: 'attendance' },
          { question_id: '21', correct_answer: '10 & 20 & 30' },
        ],
      },
    ],
    { series: 1, test: 1 }
  );
  const g1 = parts[0].groups[0];
  assert.deepEqual(g1.questions.map((q) => q.number), [34, 35, 36]);
  assert.equal(g1.questions[0].acceptedRaw, 'history & economics');
  assert.equal(g1.questions[1].acceptedRaw, 'deadlines');
  assert.equal(g1.questions[2].acceptedRaw, 'attendance');
  const g2 = parts[0].groups[1];
  assert.deepEqual(g2.questions.map((q) => q.number), [21]);
  assert.equal(g2.questions[0].acceptedRaw, '10 & 20 & 30');
});

test('gradeAnswer accepts unordered & pairs, trailing decimal zeros, currency signs, and pipe variants', () => {
  assert.equal(gradeAnswer('history & economics', { accepted: ['history & economics'], maxWords: 2 }).isCorrect, true);
  assert.equal(gradeAnswer('economics and history', { accepted: ['history & economics'], maxWords: 2 }).isCorrect, true);
  assert.equal(gradeAnswer('history and economics', { accepted: ['history & economics'] }).isCorrect, true);
  assert.equal(gradeAnswer('67.5', { accepted: ['67.50', 'sixty-seven fifty'] }).isCorrect, true);
  assert.equal(gradeAnswer('£67.50', { accepted: ['67.50', 'sixty-seven fifty'] }).isCorrect, true);
  assert.equal(gradeAnswer('give a small talk', { accepted: ['talk', 'give a talk', 'give a small talk'], maxWords: 2 }).isCorrect, true);
  assert.equal(gradeAnswer('13.1', { accepted: ['13 January', '13th of January', '13.01'] }).isCorrect, true);
  assert.equal(gradeAnswer('wrong answer', { accepted: ['history & economics'] }).isCorrect, false);
});

test('adaptReadingPartPayload strips trailing ____ from select-section prompts and keeps bare letter ranges', () => {
  const part = adaptReadingPartPayload({
    part: 2,
    test_text: {
      title: 'Noise Study',
      article: { sections: [{ title: 'A', items: [{ sentence_gid: 's1', sentence_raw: 'Sample.' }] }] },
    },
    questions: [
      {
        start: 14,
        end: 15,
        type: 'select-section',
        desc: { sectionRange: ['A', 'C'] },
        body: {
          items: [
            'examples of strategies to reduce noise <input>',
            'data showing the scale of the issue <input>',
          ],
        },
      },
    ],
    answer_key: [
      { question_id: '14', correct_answer: 'A' },
      { question_id: '15', correct_answer: 'B' },
    ],
  });
  assert.equal(part.questions[0].prompt, 'examples of strategies to reduce noise');
  assert.equal(part.questions[1].prompt, 'data showing the scale of the issue');
  assert.deepEqual(part.groups[0].wordBank?.map((o) => o.label), ['A', 'B', 'C']);
});
