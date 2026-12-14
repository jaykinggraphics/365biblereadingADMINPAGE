export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (char) => {
    const map: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return map[char] || char;
  });
}

export function formatStudyInlineHtml(value: unknown): string {
  let html = escapeHtml(value ?? '');
  html = html.replace(
    /\[\[color:(#[0-9a-fA-F]{6})\]\]([\s\S]*?)\[\[\/color\]\]/g,
    '<span style="color:$1">$2</span>'
  );
  html = html.replace(/\*\*([\s\S]+?)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '<em>$1</em>');
  return html.replace(/\n/g, '<br>');
}

export function formatStudyListItems(value: string): string[] {
  return String(value || '')
    .split('\n')
    .map((x) => x.trim().replace(/^\d+[.)]\s*/, ''))
    .filter(Boolean);
}

export interface ParsedStudySections {
  introduction?: string;
  background?: string;
  keyVerse?: string;
  reflection?: string;
  questions?: string;
  application?: string;
  prayer?: string;
}

const SECTION_ALIASES: Record<string, keyof ParsedStudySections> = {
  INTRODUCTION: 'introduction',
  'BIBLICAL BACKGROUND': 'background',
  BACKGROUND: 'background',
  'KEY VERSE': 'keyVerse',
  'KEY VERSES': 'keyVerse',
  'STUDY REFLECTION': 'reflection',
  'QUESTIONS FOR REFLECTION': 'questions',
  'QUESTION FOR REFLECTION': 'questions',
  'REFLECTION QUESTIONS': 'questions',
  'PRACTICAL APPLICATION': 'application',
  APPLICATION: 'application',
  'PRAYER POINT': 'prayer',
  'PRAYER POINTS': 'prayer',
};

function normaliseHeading(value: string): string {
  return String(value || '')
    .replace(/^#{1,6}\s*/, '')
    .replace(/^\s*(?:\d+[).:-]\s*)/, '')
    .replace(/\*\*/g, '')
    .replace(/__/g, '')
    .replace(/^\*|\*$/g, '')
    .replace(/[:：]$/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

export function parsePastedStudy(raw: string): ParsedStudySections {
  const sections: Record<string, string[]> = {};
  const lines = String(raw || '').replace(/\r/g, '').split('\n');
  let current: keyof ParsedStudySections | null = null;
  const headings = Object.keys(SECTION_ALIASES).sort((a, b) => b.length - a.length);

  for (const original of lines) {
    const line = original.trim();
    if (!line) {
      if (current) sections[current].push('');
      continue;
    }
    let key: keyof ParsedStudySections | undefined = SECTION_ALIASES[normaliseHeading(line)];
    let remainder = '';
    if (!key) {
      const candidate = line
        .replace(/^#{1,6}\s*/, '')
        .replace(/^\s*(?:\d+[).:-]\s*)/, '')
        .replace(/^\*\*?/, '')
        .replace(/\*\*?$/, '')
        .trim();
      for (const heading of headings) {
        const match = candidate.match(
          new RegExp(`^${heading}(?:\\s*[:：—–-]\\s*|\\s{2,})(.*)$`, 'i')
        );
        if (match) {
          key = SECTION_ALIASES[heading];
          remainder = match[1] || '';
          break;
        }
      }
    }
    if (key) {
      current = key;
      if (!sections[current]) sections[current] = [];
      if (remainder) sections[current].push(remainder);
      continue;
    }
    if (current) sections[current].push(original);
  }

  const result: ParsedStudySections = {};
  (Object.keys(sections) as Array<keyof ParsedStudySections>).forEach((k) => {
    result[k] = sections[k].join('\n').trim();
  });
  return result;
}

export function cleanPastedList(value: string): string {
  return String(value || '')
    .split('\n')
    .map((line) =>
      line
        .trim()
        .replace(/^[-•*]\s*/, '')
        .replace(/^\d+[.)]\s*/, '')
    )
    .filter(Boolean)
    .join('\n');
}
