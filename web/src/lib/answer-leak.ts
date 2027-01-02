/** Detect and neutralize answer leaks in multiple-choice questions. */

const PATRONYMIC_RE = /(ович|евич|овна|евна|ична|инична)$/i;

export function stripPatronymic(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 3) return fullName.trim();
  const middle = parts[1];
  if (!PATRONYMIC_RE.test(middle)) return fullName.trim();
  return [parts[0], ...parts.slice(2)].join(" ");
}

function patronymicStem(token: string): string | null {
  const lower = token.toLowerCase();
  if (lower.endsWith("ович") || lower.endsWith("евич")) return lower.slice(0, -4);
  if (lower.endsWith("овна") || lower.endsWith("евна")) return lower.slice(0, -4);
  if (lower.endsWith("ична")) return lower.slice(0, -4);
  return null;
}

function promptMentionsStem(prompt: string, stem: string): boolean {
  if (stem.length < 3) return false;
  const hay = prompt.toLowerCase();
  // Match the father's name in common inflections: Донат / Доната / Донатом.
  return hay.includes(stem) || hay.includes(`${stem}а`) || hay.includes(`${stem}ом`);
}

export function optionsLeakPatronymic(prompt: string, options: string[]): boolean {
  const stems = options
    .map((opt) => {
      const parts = opt.trim().split(/\s+/);
      if (parts.length < 3) return null;
      return patronymicStem(parts[1]);
    })
    .filter((stem): stem is string => Boolean(stem));

  const leaking = stems.filter((stem) => promptMentionsStem(prompt, stem));
  return leaking.length === 1;
}

export function sanitizeChoiceOptions(prompt: string, options: string[] | undefined): string[] | undefined {
  if (!options || options.length === 0) return options;
  if (!optionsLeakPatronymic(prompt, options)) return options;
  const stripped = options.map(stripPatronymic);
  const unique = new Set(stripped.map((s) => s.toLowerCase()));
  if (unique.size !== stripped.length) return options;
  return stripped;
}

export function correctOptionMuchLonger(options: string[], correctIndex: number): boolean {
  if (options.length < 2 || correctIndex < 0 || correctIndex >= options.length) return false;
  const lengths = options.map((o) => o.trim().length);
  const correct = lengths[correctIndex];
  const others = lengths.filter((_, i) => i !== correctIndex);
  const median = [...others].sort((a, b) => a - b)[Math.floor(others.length / 2)] ?? 0;
  return median > 0 && correct >= median * 1.8 && correct - median >= 18;
}
