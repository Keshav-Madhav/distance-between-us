// Player names: cleaned, checked against a basic abuse list, and reduced to a look-alike skeleton (the uniqueness key).
// Deliberately basic: it stops the obvious; manual moderation (ban) handles the rest.

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '2': 'z', '3': 'e', '4': 'a', '5': 's', '6': 'g', '7': 't', '8': 'b', '9': 'g', '@': 'a', '$': 's', '!': 'i', '|': 'i', '+': 't' }
/** Latin letters that NFKD leaves whole (no base letter + accent to split off), as the letters they read as. Without
 *  these, fold dropped them: 'Nıgger' folded to 'ngger' and passed. A Latin letter in neither table nor NFKD's reach
 *  (IPA, Latin Extended-B oddities) is refused outright by checkName. (Lower case: fold lower-cases first.) */
const LATIN: Record<string, string> = {
  'ø': 'o', 'ı': 'i', 'ł': 'l', 'đ': 'd', 'ð': 'd', 'ß': 'ss', 'æ': 'ae', 'þ': 'th', 'œ': 'oe', 'ŧ': 't', 'ħ': 'h', 'ĸ': 'k',
  'ŋ': 'n', 'ƒ': 'f', 'ɨ': 'i', 'ɑ': 'a', 'ɛ': 'e', 'ɔ': 'o', 'ƀ': 'b', 'ƈ': 'c', 'ɗ': 'd', 'ɠ': 'g', 'ɦ': 'h', 'ƙ': 'k',
  'ƚ': 'l', 'ɱ': 'm', 'ɲ': 'n', 'ƥ': 'p', 'ʠ': 'q', 'ɍ': 'r', 'ʂ': 's', 'ƭ': 't', 'ʉ': 'u', 'ʋ': 'v', 'ⱳ': 'w', 'ƴ': 'y',
  'ƶ': 'z', 'ȥ': 'z', 'ɇ': 'e', 'ȼ': 'c', 'ɉ': 'j', 'ɏ': 'y',
}

/** Lower case, accents stripped, leetspeak and whole Latin letters folded, everything but a-z dropped. */
function fold(s: string): string {
  let out = ''
  for (const ch of s.normalize('NFKD').toLowerCase()) {
    const m = LEET[ch] ?? LATIN[ch] ?? ch
    for (const c of m) if (c >= 'a' && c <= 'z') out += c
  }
  return out
}
/** A word as a pattern that also matches it stretched (fuuuck), each letter at least as often as in the word (so 'boob' never
 *  matches Bob). */
const stretch = (w: string) => w.replace(/(.)\1*/g, (run, c: string) => `${c}{${run.length},}`)

/** Found anywhere in the folded name, spaces ignored (no innocent word contains them). */
const ANYWHERE = ['nigger', 'nigga', 'faggot', 'fuck', 'bullshit', 'shithead', 'shitty', 'whore', 'slut', 'bitch', 'porn', 'penis', 'vagina', 'asshole', 'wanker', 'twat', 'jizz', 'molest', 'retard', 'hitler', 'paedo', 'pedophile', 'heilhitler', 'siegheil', 'tranny', 'dildo', 'blowjob', 'handjob', 'cumshot', 'motherfuck', 'bastard']
/** Only as a whole word (they hide inside innocent ones: cockpit, Dickens, grape, torpedo, therapist, Scunthorpe,
 *  Kshitij, Nazir, swank). */
const WORDS = ['cock', 'dick', 'rape', 'rapist', 'cum', 'fag', 'fags', 'pussy', 'tits', 'spic', 'chink', 'kkk', 'heil', 'pedo', 'coon', 'gook', 'kike', 'wetback', 'nazi', 'nazis', 'sex', 'anal', 'anus', 'arse', 'ass', 'piss', 'boob', 'boobs', 'shit', 'shits', 'cunt', 'cunts', 'wank']
const ANY_RE = new RegExp(ANYWHERE.map(stretch).join('|'))
const WORD_RE = new RegExp(`^(?:${WORDS.map(stretch).join('|')})$`)
/** Names the game itself shows (its drivers and the ghost) or that imply authority. Whole name, folded. */
const RESERVED = new Set(['admin', 'administrator', 'moderator', 'mod', 'official', 'system', 'server', 'dbu', 'developer', 'dev', 'ideal', 'rogue', 'ghost', 'yourbest', 'you', 'null', 'undefined', 'anonymous', 'racingline'])

export type NameCheck = { ok: true; name: string; key: string } | { ok: false; code: 'name_invalid' | 'name_rejected'; message: string }

/** Validates a requested name: trimmed, 2–16 characters (Latin letters, digits, space . _ -), not abusive or reserved. */
export function checkName(raw: unknown): NameCheck {
  if (typeof raw !== 'string') return { ok: false, code: 'name_invalid', message: 'name must be a string' }
  const name = raw.normalize('NFC').replace(/\s+/g, ' ').trim()
  const len = [...name].length
  if (len < 2 || len > 16) return { ok: false, code: 'name_invalid', message: 'name must be 2-16 characters' }
  if (!/^[\p{Script=Latin}0-9 ._-]+$/u.test(name)) return { ok: false, code: 'name_invalid', message: 'letters, digits, space, dot, dash and underscore only' }
  if (!/[\p{Script=Latin}0-9]/u.test(name)) return { ok: false, code: 'name_invalid', message: 'name needs a letter or digit' }
  // Every letter must read as some a-z (so the abuse check sees it): a Latin letter fold can't place is refused.
  for (const ch of name) if (/\p{Script=Latin}/u.test(ch) && !fold(ch)) return { ok: false, code: 'name_invalid', message: 'letters, digits, space, dot, dash and underscore only' }
  const key = nameKey(name)
  if (key.length < 2) return { ok: false, code: 'name_invalid', message: 'name needs at least two letters or digits' }
  if (RESERVED.has(key) || ANY_RE.test(key)) return { ok: false, code: 'name_rejected', message: 'please pick another name' }
  for (const word of name.split(/[\s._-]+/)) if (WORD_RE.test(fold(word))) return { ok: false, code: 'name_rejected', message: 'please pick another name' }
  return { ok: true, name, key }
}

/** The uniqueness key: KESHAV, keshav and K3SHAV share one (so a look-alike gets a #tag). */
export function nameKey(name: string): string {
  return fold(name)
}
