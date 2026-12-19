/**
 * Tamil script → Polyglot romanisation.
 *
 * Same convention as Kannada: long vowels carry a macron (ā ī ū ē ō),
 * retroflex consonants are capitals (T D N L), everything else is lower case.
 * Tamil adds zh for ழ (the sound in "tamizh").
 *
 * Tamil script writes one letter for k/g, ch/s/j, T/D, t/d and p/b, and the
 * sound depends on where the letter falls. These rules follow how the words
 * are said:
 *   - doubled (க்க, ட்ட …): voiceless: kk, TT, tt, pp; ச்ச is chch
 *   - after a nasal (ங்க, ஞ்ச, ண்ட, ந்த, ம்ப): voiced: ng, nj, ND, nd, mb
 *   - between vowels: voiced: g, s, D, d, b
 *   - at the start of a word: k, s, T, t, p
 * ற is r, but ற்ற is said tt and ன்ற ndr (nandri, "thank you").
 *
 * English words written in Tamil (bas, bil) keep their own b, d and g, so the
 * check compares voicing loosely (see normaliseRomanTa): it is there to catch
 * typos, not to argue about b and p.
 */

const VIRAMA = "்";
const AYTHAM = "ஃ";

const VOWEL_SIGNS: Record<string, string> = {
  "ா": "ā", "ி": "i", "ீ": "ī", "ு": "u", "ூ": "ū",
  "ெ": "e", "ே": "ē", "ை": "ai", "ொ": "o", "ோ": "ō", "ௌ": "au",
};

const INDEPENDENT_VOWELS: Record<string, string> = {
  "அ": "a", "ஆ": "ā", "இ": "i", "ஈ": "ī", "உ": "u", "ஊ": "ū",
  "எ": "e", "ஏ": "ē", "ஐ": "ai", "ஒ": "o", "ஓ": "ō", "ஔ": "au",
};

/** Letters whose sound never changes. */
const FIXED: Record<string, string> = {
  "ங": "n", "ண": "N", "ந": "n", "ம": "m", "ன": "n",
  "ய": "y", "ர": "r", "ல": "l", "வ": "v", "ழ": "zh", "ள": "L",
  "ஜ": "j", "ஷ": "sh", "ஸ": "s", "ஹ": "h", "ஶ": "sh",
};

/** Letters said differently by position: [start/after a consonant, between vowels, after a nasal, doubled]. */
const SHIFTING: Record<string, [string, string, string, string]> = {
  "க": ["k", "g", "g", "kk"],
  "ச": ["s", "s", "j", "chch"],
  "ட": ["T", "D", "D", "TT"],
  "த": ["t", "d", "d", "tt"],
  "ப": ["p", "b", "b", "pp"],
};

const NASALS = new Set(["ங", "ஞ", "ண", "ந", "ம", "ன"]);

/** True for any character in the Tamil Unicode block. */
export function isTamilChar(char: string): boolean {
  const code = char.codePointAt(0) ?? 0;
  return code >= 0x0b80 && code <= 0x0bff;
}

type Syllable = { consonant: string | null; vowel: string | null; dead: boolean; raw: string };

/** Splits script into consonant + vowel units, keeping everything else as raw text. */
function syllables(script: string): Syllable[] {
  const chars = Array.from(script.normalize("NFC"));
  const out: Syllable[] = [];
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    const next = chars[i + 1];
    if (c in FIXED || c in SHIFTING || c === "ஞ" || c === "ற") {
      if (next === VIRAMA) {
        out.push({ consonant: c, vowel: null, dead: true, raw: c + next });
        i++;
      } else if (next !== undefined && next in VOWEL_SIGNS) {
        out.push({ consonant: c, vowel: VOWEL_SIGNS[next], dead: false, raw: c + next });
        i++;
      } else {
        out.push({ consonant: c, vowel: "a", dead: false, raw: c });
      }
    } else if (c in INDEPENDENT_VOWELS) {
      out.push({ consonant: null, vowel: INDEPENDENT_VOWELS[c], dead: false, raw: c });
    } else if (c === AYTHAM) {
      out.push({ consonant: AYTHAM, vowel: null, dead: true, raw: c });
    } else if (isTamilChar(c)) {
      throw new Error(`No romanisation for "${c}" (U+${c.codePointAt(0)!.toString(16).toUpperCase()})`);
    } else {
      out.push({ consonant: null, vowel: null, dead: false, raw: c });
    }
  }
  return out;
}

const isLetter = (s: Syllable | undefined) => Boolean(s && (s.consonant || s.vowel));

export function romaniseTa(script: string): string {
  const units = syllables(script);
  let out = "";
  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    const prev = units[i - 1];
    const next = units[i + 1];
    if (!u.consonant && !u.vowel) {
      out += u.raw; // spaces and punctuation pass through
      continue;
    }
    if (!u.consonant) {
      out += u.vowel;
      continue;
    }

    const c = u.consonant;
    const prevLetter = isLetter(prev) ? prev : undefined;
    const doubled = prevLetter?.dead && prevLetter.consonant === c;
    let sound: string;

    if (c === AYTHAM) {
      sound = ""; // ஃப = f, handled at ப
    } else if (c === "ஞ") {
      sound = next?.consonant === "ச" ? "n" : "ny";
    } else if (c === "ற") {
      if (u.dead && next?.consonant === "ற") sound = "t";
      else if (doubled) sound = "t";
      else if (prevLetter?.dead && prevLetter.consonant === "ன") sound = "dr";
      else sound = "r";
    } else if (c === "ன" && u.dead && next?.consonant === "ற") {
      sound = "n";
    } else if (c in SHIFTING) {
      const [plain, between, afterNasal, twice] = SHIFTING[c];
      if (u.dead && next?.consonant === c) {
        sound = ""; // the pair is written once, at the second letter
      } else if (doubled) {
        sound = twice;
      } else if (c === "ப" && prevLetter?.consonant === AYTHAM) {
        sound = "f";
      } else if (u.dead) {
        sound = plain; // before another consonant (சாப்டு, sāpTu)
      } else if (prevLetter?.dead && NASALS.has(prevLetter.consonant!)) {
        sound = afterNasal;
      } else if (prevLetter && !prevLetter.dead && prevLetter.vowel) {
        sound = between;
      } else {
        sound = plain; // start of a word, or after another consonant
      }
    } else {
      sound = FIXED[c];
    }

    out += sound + (u.dead ? "" : (u.vowel ?? ""));
  }
  return out;
}

/**
 * Loose form for comparing English-letter Tamil with the script: voicing and
 * the ch/s/j letter are folded (Tamil script does not mark them), so a typo
 * in vowels or consonants is still caught.
 */
export function normaliseRomanTa(text: string): string {
  return text
    .normalize("NFC")
    .replace(/[?!.,;:'"“”‘’()]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/chch/g, "ss")
    .replace(/ch|sh|j/g, "s")
    .replace(/ph|f/g, "p")
    .replace(/b/g, "p")
    .replace(/g/g, "k")
    .replace(/d/g, "t")
    .replace(/D/g, "T");
}
