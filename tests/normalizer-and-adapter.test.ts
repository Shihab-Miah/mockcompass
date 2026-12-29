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
  computeRangeLabel,
  parseInlineTokens,
} from '../src/data/contentAdapter.ts';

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

test('adaptSpeakingPayload preserves blank Part 2 audio entries safely', () => {
  const speaking = adaptSpeakingPayload([
    {
      part: 2,
      topics: [{ title: 'Cue Card', items: ['point 1'], local_audio_files: [''] }],
    },
  ]);
  assert.equal(speaking[0].topics[0].isCueCard, true);
  assert.equal(speaking[0].topics[0].audioKeys[0], '');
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
