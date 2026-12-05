// Verbs that commonly head phrasal verbs and verb expressions. Words that are mostly nouns or
// adjectives (interest, lump, spare, damp, hand, head) are left out on purpose: "interest rate" or
// "spare time" must not be grouped as verb expressions. "be" is left out too: a "be" group
// ("be made redundant", "be sacked") says nothing useful. A phrasal-verb shape with an unknown
// first word ("rifle through", "hard up") is reported as ambiguous instead.
export const BASE_VERBS: ReadonlySet<string> = new Set([
  'act', 'add', 'ask', 'back', 'bear', 'beat', 'blow', 'boil', 'break', 'bring',
  'brush', 'bubble', 'build', 'burn', 'burst', 'buy', 'call', 'calm', 'carry', 'catch', 'cheer',
  'chill', 'chip', 'clean', 'clear', 'climb', 'close', 'come', 'cool', 'cost', 'count', 'cover',
  'crack', 'cross', 'cry', 'cut', 'deal', 'die', 'dig', 'do', 'drag', 'draw', 'dress', 'drift',
  'drink', 'drive', 'drop', 'dry', 'eat', 'end', 'fall', 'feel', 'fight', 'figure',
  'fill', 'find', 'fit', 'fix', 'follow', 'freak', 'get', 'give', 'go', 'grow', 'hang',
  'have', 'hear', 'help', 'hit', 'hold', 'hurry', 'keep', 'kick', 'knock', 'know',
  'laugh', 'lay', 'lead', 'leave', 'let', 'lie', 'lift', 'live', 'lock', 'log', 'look',
  'lose', 'make', 'mess', 'miss', 'mix', 'move', 'muster', 'open', 'own', 'pass', 'pay', 'pick',
  'pile', 'play', 'pop', 'pull', 'push', 'put', 'reach', 'read', 'rip', 'rule',
  'run', 'rush', 'say', 'scoop', 'see', 'sell', 'send', 'set', 'settle', 'shake', 'show', 'shut',
  'sign', 'sit', 'sleep', 'slow', 'sort', 'speak', 'spend', 'split', 'stand', 'stay', 'step',
  'stick', 'stop', 'sum', 'switch', 'take', 'talk', 'tear', 'tell', 'think', 'throw', 'tidy',
  'tie', 'tighten', 'touch', 'try', 'turn', 'use', 'wait', 'wake', 'walk', 'warm',
  'wash', 'watch', 'wear', 'wind', 'wipe', 'work', 'wrap', 'write',
])

export const IRREGULAR_VERB_FORMS: ReadonlyMap<string, string> = new Map([
  ['has', 'have'], ['had', 'have'], ['does', 'do'], ['did', 'do'], ['done', 'do'],
  ['got', 'get'], ['gotten', 'get'], ['went', 'go'], ['gone', 'go'], ['goes', 'go'],
  ['took', 'take'], ['taken', 'take'], ['made', 'make'], ['gave', 'give'], ['given', 'give'],
  ['came', 'come'], ['ran', 'run'], ['broke', 'break'], ['broken', 'break'],
  ['brought', 'bring'], ['caught', 'catch'], ['kept', 'keep'], ['left', 'leave'],
  ['fell', 'fall'], ['fallen', 'fall'], ['felt', 'feel'], ['held', 'hold'], ['told', 'tell'],
  ['said', 'say'], ['saw', 'see'], ['seen', 'see'], ['stood', 'stand'], ['stuck', 'stick'],
  ['threw', 'throw'], ['thrown', 'throw'], ['drew', 'draw'], ['drawn', 'draw'],
  ['wore', 'wear'], ['worn', 'wear'], ['sold', 'sell'], ['sent', 'send'], ['spent', 'spend'],
  ['found', 'find'], ['fought', 'fight'], ['thought', 'think'], ['bought', 'buy'],
  ['built', 'build'], ['shook', 'shake'], ['woke', 'wake'], ['hung', 'hang'], ['led', 'lead'],
  ['laid', 'lay'], ['lost', 'lose'], ['paid', 'pay'], ['knew', 'know'],
  ['blew', 'blow'], ['grew', 'grow'], ['tore', 'tear'], ['wrote', 'write'], ['written', 'write'],
  ['spoke', 'speak'], ['slept', 'sleep'], ['sat', 'sit'], ['heard', 'hear'],
])

export const PARTICLES: ReadonlySet<string> = new Set([
  'about', 'across', 'after', 'ahead', 'along', 'apart', 'around', 'as', 'aside', 'at', 'away',
  'back', 'behind', 'by', 'down', 'for', 'forward', 'from', 'in', 'into', 'of', 'off', 'on',
  'onto', 'out', 'over', 'round', 'through', 'to', 'together', 'up', 'upon', 'with', 'without',
])

// Object slots and pronouns inside a phrasal verb: "talk sb into it", "have it out with someone"
export const PLACEHOLDERS: ReadonlySet<string> = new Set([
  'sb', 'sth', 'someone', 'somebody', 'something', 'oneself', 'one\'s',
  'me', 'you', 'him', 'her', 'it', 'us', 'them',
])

// An expression that starts with one of these is not verb-led: "a soft touch", "I'm off"
export const NON_VERB_HEADS: ReadonlySet<string> = new Set([
  'a', 'an', 'the', 'this', 'that', 'i', 'i\'m', 'i\'ve', 'i\'d', 'i\'ll', 'he', 'she', 'we',
  'they', 'it\'s', 'you\'re', 'there',
])

// Fixed phrases that start with a verb form but work as a conjunction or discourse marker.
// Matched only as the whole expression, so "let off" or "talk into" are not affected.
export const NOT_VERB_LED_EXPRESSIONS: ReadonlySet<string> = new Set([
  'let alone', 'given that', 'having said that', 'seeing that', 'seeing as', 'speaking of',
  'talking of',
])

// Dropped from the start of an expression before looking for the verb: "to get by", "not lift a finger"
export const LEADING_FILLER_WORDS: ReadonlySet<string> = new Set(['to', 'not'])

/** Words too common to be useful as a keyword filter; object slots (PLACEHOLDERS) are left out as well. */
export const KEYWORD_STOP_WORDS: ReadonlySet<string> = new Set([
  'a', 'an', 'the', 'and', 'or',
  'i', 'i\'m', 'i\'ve', 'i\'d', 'i\'ll', 'my', 'your', 'yourself', 'his', 'its', 'our', 'their', 'one',
])

// Register labels the learner writes in brackets in the translation, matched by word start
export const FORMAL_MARKERS: readonly string[] = [
  'формальн', 'официальн', 'офиц', 'книжн', 'литературн', 'formal',
]
export const INFORMAL_MARKERS: readonly string[] = [
  'разг', 'сленг', 'жарг', 'неформ', 'простореч', 'фамильярн', 'informal', 'slang', 'colloquial',
]
