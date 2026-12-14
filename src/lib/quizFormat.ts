import { QuizQuestion } from '../types/admin';

export interface ParsedQuizResult {
  questions: QuizQuestion[];
  parsedCount: number;
  detectedAnswersCount: number;
  incompleteCount: number;
}

const LETTERS = ['A', 'B', 'C', 'D'] as const;

function stripMarkdownWrapper(text: string): string {
  return text
    .replace(/^#{1,6}\s*/, '')
    .replace(/\*\*/g, '')
    .replace(/__/g, '')
    .trim();
}

function letterToIndex(letter: string): number {
  const upper = letter.trim().toUpperCase();
  const idx = LETTERS.indexOf(upper as (typeof LETTERS)[number]);
  return idx >= 0 ? idx : -1;
}

function cleanOptionText(raw: string): { text: string; markedCorrect: boolean } {
  let text = raw.trim();
  let markedCorrect = false;

  // Detect leading or trailing correctness markers
  if (
    /^(?:✓|✔|✅|\[x\]|\(x\)|\*)\s+/i.test(text) ||
    /\s*(?:✓|✔|✅|\(correct(?:\s+answer)?\)|\[correct(?:\s+answer)?\]|\(answer\)|\*)$/i.test(
      text
    )
  ) {
    markedCorrect = true;
    text = text
      .replace(/^(?:✓|✔|✅|\[x\]|\(x\)|\*)\s+/i, '')
      .replace(
        /\s*(?:✓|✔|✅|\(correct(?:\s+answer)?\)|\[correct(?:\s+answer)?\]|\(answer\)|\*)+$/i,
        ''
      )
      .trim();
  }

  return { text, markedCorrect };
}

function splitInlineOptions(line: string): Array<{ idx: number; text: string }> | null {
  // Matches e.g. "A. Light  B. Darkness  C. Stars  D. Sun" or "(A) ... (B) ..."
  const cleaned = stripMarkdownWrapper(line);
  const pattern = /(?:^|\s)\(?([A-Da-d])\)?[.)]\s+/g;
  const matches: Array<{ idx: number; start: number; contentStart: number }> = [];
  let m: RegExpExecArray | null;
  while ((m = pattern.exec(cleaned)) !== null) {
    const idx = letterToIndex(m[1]);
    if (idx !== -1) {
      matches.push({
        idx,
        start: m.index,
        contentStart: m.index + m[0].length,
      });
    }
  }
  if (matches.length < 2) return null;

  return matches.map((item, i) => {
    const end = i + 1 < matches.length ? matches[i + 1].start : cleaned.length;
    return {
      idx: item.idx,
      text: cleaned.slice(item.contentStart, end).trim(),
    };
  });
}

function resolveAnswerValue(
  rawAnswer: string,
  options: [string, string, string, string]
): number | null {
  const cleaned = stripMarkdownWrapper(rawAnswer).trim();
  if (!cleaned) return null;

  // 1. "Option B", "B", "B.", "(B)", "B) text", "B - text", "B: text"
  const letterMatch = cleaned.match(
    /^(?:option\s+)?\(?([A-Da-d])\)?(?:\s*[:.)\-–—]\s*.*|\s+\(.*\))?$/i
  );
  if (letterMatch) {
    const idx = letterToIndex(letterMatch[1]);
    if (idx !== -1) return idx;
  }

  // Starts with letter + separator + rest of answer text e.g. "C. Genesis 1:3"
  const prefixLetter = cleaned.match(/^(?:option\s+)?\(?([A-Da-d])\)?\s*[:.)\-–—]\s+/i);
  if (prefixLetter) {
    const idx = letterToIndex(prefixLetter[1]);
    if (idx !== -1) return idx;
  }

  // 2. Numeric index 1-4 ("Option 2" or "2")
  const numMatch = cleaned.match(/^(?:option\s+)?([1-4])$/i);
  if (numMatch) {
    return Number(numMatch[1]) - 1;
  }

  // 3. Match answer text against option text
  const normalizedAns = cleaned.toLowerCase();
  const exactIdx = options.findIndex(
    (opt) => opt.trim().toLowerCase() === normalizedAns
  );
  if (exactIdx !== -1) return exactIdx;

  const partialIdx = options.findIndex((opt) => {
    const o = opt.trim().toLowerCase();
    return o && (normalizedAns.includes(o) || o.includes(normalizedAns));
  });
  if (partialIdx !== -1) return partialIdx;

  return null;
}

function tryParseJsonQuiz(
  raw: string,
  defaultReference: string
): ParsedQuizResult | null {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('[') && !trimmed.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(trimmed);
    const arr = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.questions)
        ? parsed.questions
        : null;
    if (!arr || !arr.length) return null;

    let detectedAnswersCount = 0;
    const questions: QuizQuestion[] = arr.slice(0, 20).map((item: any) => {
      const rawOpts = Array.isArray(item?.options) ? item.options : [];
      const opts: [string, string, string, string] = [
        String(rawOpts[0] || '').trim(),
        String(rawOpts[1] || '').trim(),
        String(rawOpts[2] || '').trim(),
        String(rawOpts[3] || '').trim(),
      ];

      let correct = 0;
      if (
        item?.correct !== undefined &&
        [0, 1, 2, 3].includes(Number(item.correct))
      ) {
        correct = Number(item.correct);
        detectedAnswersCount++;
      } else if (typeof item?.answer === 'string' || typeof item?.correct === 'string') {
        const resolved = resolveAnswerValue(
          String(item.answer ?? item.correct),
          opts
        );
        if (resolved !== null) {
          correct = resolved;
          detectedAnswersCount++;
        }
      }

      return {
        question: String(item?.question || item?.prompt || '').trim(),
        options: opts,
        correct,
        explanation: String(item?.explanation || '').trim(),
        reference: String(item?.reference || defaultReference).trim(),
      };
    });

    const incompleteCount = questions.filter(
      (q) =>
        !q.question ||
        q.options.some((o) => !o) ||
        new Set(q.options).size !== 4
    ).length;

    return {
      questions,
      parsedCount: questions.length,
      detectedAnswersCount,
      incompleteCount,
    };
  } catch {
    return null;
  }
}

export function parsePastedQuizQuestions(
  raw: string,
  defaultReference: string
): ParsedQuizResult {
  const jsonResult = tryParseJsonQuiz(raw, defaultReference);
  if (jsonResult) return jsonResult;

  const lines = String(raw || '').replace(/\r/g, '').split('\n');

  interface DraftQuestion {
    number?: number;
    questionLines: string[];
    options: [string, string, string, string];
    hasAnyOption: boolean;
    rawAnswer: string;
    correct: number | null;
    reference: string;
    explanationLines: string[];
    mode: 'prompt' | 'options' | 'explanation';
  }

  const makeDraft = (num?: number): DraftQuestion => ({
    number: num,
    questionLines: [],
    options: ['', '', '', ''],
    hasAnyOption: false,
    rawAnswer: '',
    correct: null,
    reference: '',
    explanationLines: [],
    mode: 'prompt',
  });

  const drafts: DraftQuestion[] = [];
  const answerKeyMap = new Map<number, string>();
  let current: DraftQuestion | null = null;
  let inAnswerKeySection = false;

  const commitCurrent = () => {
    if (!current) return;
    if (current.questionLines.length > 0 || current.hasAnyOption) {
      drafts.push(current);
    }
    current = null;
  };

  for (const original of lines) {
    const trimmed = original.trim();
    if (!trimmed) {
      if (current && current.mode === 'explanation' && current.explanationLines.length) {
        current.mode = 'options';
      }
      continue;
    }

    const normalized = stripMarkdownWrapper(trimmed);

    // Check for standalone Answer Key section header
    if (
      /^(?:answer\s*key|answers|correct\s*answers|solutions)\s*:?$/i.test(
        normalized
      )
    ) {
      commitCurrent();
      inAnswerKeySection = true;
      continue;
    }

    if (inAnswerKeySection) {
      // Parse inline or single-line key entries like "1. A, 2. B" or "1) Option C"
      const pairRegex =
        /(?:^|[,;|\s])(?:Q(?:uestion)?\s*)?(\d{1,2})\s*[.):\-–—]\s*(?:option\s+)?\(?([A-Da-d])\)?\b/gi;
      let pairMatch: RegExpExecArray | null;
      let matchedAny = false;
      while ((pairMatch = pairRegex.exec(normalized)) !== null) {
        answerKeyMap.set(Number(pairMatch[1]), pairMatch[2].toUpperCase());
        matchedAny = true;
      }
      if (matchedAny) continue;
    }

    // Check metadata lines inside a question (Answer / Reference / Explanation)
    const answerLine = normalized.match(
      /^(?:correct\s*answer|correct\s*option|answer|correct|ans|key)\s*[:：\-–—]\s*(.+)$/i
    );
    if (answerLine && current) {
      current.rawAnswer = answerLine[1].trim();
      current.mode = 'options';
      continue;
    }

    const refLine = normalized.match(
      /^(?:bible\s*reference|scripture\s*reference|reference|scripture|verse|ref)\s*[:：\-–—]\s*(.+)$/i
    );
    if (refLine && current) {
      current.reference = refLine[1].trim();
      current.mode = 'options';
      continue;
    }

    const expLine = normalized.match(
      /^(?:explanation|reason|note)\s*[:：\-–—]\s*(.+)$/i
    );
    if (expLine && current) {
      current.explanationLines.push(expLine[1].trim());
      current.mode = 'explanation';
      continue;
    }

    // Check for multiple options on the same line (e.g. "A. Foo  B. Bar  C. Baz  D. Qux")
    const inlineOpts = splitInlineOptions(trimmed);
    if (inlineOpts) {
      if (!current) current = makeDraft(drafts.length + 1);
      for (const item of inlineOpts) {
        const cleaned = cleanOptionText(item.text);
        current.options[item.idx] = cleaned.text;
        current.hasAnyOption = true;
        if (cleaned.markedCorrect) current.correct = item.idx;
      }
      current.mode = 'options';
      continue;
    }

    // Check for single option line: "A. ...", "A) ...", "(A) ...", "- A. ..."
    const singleOpt = normalized.match(
      /^(?:[-•*]\s*)?(?:option\s+)?\(?([A-Da-d])\)?\s*[.):\-–—]\s+(.+)$/i
    );
    if (singleOpt) {
      const optIdx = letterToIndex(singleOpt[1]);
      if (optIdx !== -1) {
        if (!current) current = makeDraft(drafts.length + 1);
        const cleaned = cleanOptionText(singleOpt[2]);
        current.options[optIdx] = cleaned.text;
        current.hasAnyOption = true;
        if (cleaned.markedCorrect) current.correct = optIdx;
        current.mode = 'options';
        continue;
      }
    }

    // Check for explicit numbered/prefixed question header
    const qHeaderWithPrefix = normalized.match(
      /^(?:question|q)\s*#?\s*(\d{1,2})\s*(?:[.):\-–—]\s*(.*)|$)/i
    );
    const qHeaderNumeric = normalized.match(/^(\d{1,2})\s*[.)]\s+(.+)$/);

    if (qHeaderWithPrefix) {
      commitCurrent();
      inAnswerKeySection = false;
      current = makeDraft(Number(qHeaderWithPrefix[1]));
      const text = (qHeaderWithPrefix[2] || '').trim();
      if (text) current.questionLines.push(text);
      continue;
    }

    if (qHeaderNumeric) {
      commitCurrent();
      inAnswerKeySection = false;
      current = makeDraft(Number(qHeaderNumeric[1]));
      current.questionLines.push(qHeaderNumeric[2].trim());
      continue;
    }

    // If we already finished options/answer for a question and hit a brand-new sentence, start next question
    if (
      current &&
      current.hasAnyOption &&
      (current.rawAnswer ||
        current.correct !== null ||
        current.options.every((o) => Boolean(o))) &&
      current.mode !== 'explanation'
    ) {
      commitCurrent();
      current = makeDraft(drafts.length + 1);
      current.questionLines.push(normalized);
      continue;
    }

    // Continuation line
    if (!current) {
      current = makeDraft(drafts.length + 1);
    }

    if (current.mode === 'explanation') {
      current.explanationLines.push(normalized);
    } else if (current.mode === 'prompt') {
      current.questionLines.push(normalized);
    }
  }

  commitCurrent();

  let detectedAnswersCount = 0;

  const questions: QuizQuestion[] = drafts.slice(0, 20).map((draft, idx) => {
    const qNum = draft.number || idx + 1;
    let resolvedCorrect = draft.correct;

    if (resolvedCorrect === null && draft.rawAnswer) {
      resolvedCorrect = resolveAnswerValue(draft.rawAnswer, draft.options);
    }
    if (resolvedCorrect === null && answerKeyMap.has(qNum)) {
      const keyLetter = answerKeyMap.get(qNum)!;
      resolvedCorrect = letterToIndex(keyLetter);
    }
    if (resolvedCorrect === null && answerKeyMap.has(idx + 1)) {
      const keyLetter = answerKeyMap.get(idx + 1)!;
      resolvedCorrect = letterToIndex(keyLetter);
    }

    if (resolvedCorrect !== null && resolvedCorrect >= 0 && resolvedCorrect <= 3) {
      detectedAnswersCount++;
    }

    return {
      question: draft.questionLines.join(' ').trim(),
      options: draft.options,
      correct:
        resolvedCorrect !== null && resolvedCorrect >= 0 && resolvedCorrect <= 3
          ? resolvedCorrect
          : 0,
      explanation: draft.explanationLines.join(' ').trim(),
      reference: draft.reference || defaultReference,
    };
  });

  const incompleteCount = questions.filter(
    (q) =>
      !q.question ||
      q.options.some((o) => !o) ||
      new Set(q.options).size !== 4
  ).length;

  return {
    questions,
    parsedCount: questions.length,
    detectedAnswersCount,
    incompleteCount,
  };
}
