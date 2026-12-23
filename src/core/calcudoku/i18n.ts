import type {
  Cage,
  Difficulty,
  Lang,
  Operator,
  TheoryRule,
} from './types';
import {
  evaluateCageValues,
  formatCageLabel,
  getOperatorSymbol,
  getTheoryShortLabel,
  matchesTheoryRule,
} from './theorems';

export interface Translations {
  appName: string;
  taglineLine1: string;
  taglineLine2: string;
  starsLabel: string;
  streakLabel: string;
  quickWinsLabel: string;
  dailyEyebrow: string;
  dailySolved: string;
  dailyPlay: string;
  dailySubSuffix: string;
  modeZen: string;
  modeChallenge: string;
  playJourney: string;
  quickPlayBtn: string;
  tutorialBtn: string;
  settingsBtn: string;
  howToTitle: string;
  howToBody: string;
  backBtn: string;
  journeyTitle: string;
  quickPlayTitle: string;
  settingsTitle: string;
  pauseBtn: string;
  pausedTitle: string;
  resumeBtn: string;
  restartBtn: string;
  levelsBtn: string;
  homeBtn: string;
  gridSizeLabel: string;
  boxesToggleLabel: string;
  difficultyLabel: string;
  operatorsLabel: string;
  theoryCagesLabel: string;
  autoLabel: string;
  generateBtn: string;
  onLabel: string;
  offLabel: string;
  feedbackModeSetting: string;
  modeChallengeShort: string;
  modeZenShort: string;
  autoCleanNotes: string;
  showTimer: string;
  soundVolume: string;
  languageSetting: string;
  resetProgressBtn: string;
  resetConfirmBtn: string;
  resetDoneToast: string;
  replayTutorialBtn: string;
  undoBtn: string;
  eraseBtn: string;
  notesBtn: string;
  notesOnBtn: string;
  hintBtn: string;
  fillBtn: string;
  leftSuffix: string;
  zenBadge: string;
  startPuzzleBtn: string;
  calcudokuRulesTitle: string;
  opsPrefix: string;
  subDivRule: string;
  solvedTitle: string;
  nextLevelBtn: string;
  newPuzzleBtn: string;
  playAgainBtn: string;
  outOfHeartsTitle: string;
  outOfHeartsDesc: (max: number) => string;
  retryBtn: string;
  continueZenBtn: string;
  switchedZenToast: string;
  timeLabel: string;
  mistakesLabel: string;
  hintsLabel: string;
  mistakeMsg: (cur: number, max: number) => string;
  filledMsg: (val: number) => string;
  tapFillSuffix: string;
  notesOnHint: string;
  tapCellHint: string;
  classicRuleLabel: (ops: string, hasBoxes: boolean) => string;
  tutorialEyebrow: string;
  tutorialSkip: string;
  tutorialDoneTitle: string;
  tutorialDoneDesc: string;
  tutorialStartL1: string;
  tutorialStepLabel: (step: number, total: number) => string;
  tutorialWrongDigit: (expected: number) => string;
  tutorialTapCellFirst: string;
  tutorialGreat: string;
  chapterPrefix: (id: number) => string;
  levelShort: (id: number) => string;
  quickEyebrow: (hasBoxes: boolean) => string;
  difficultyText: (d: Difficulty) => string;
  dailyLabel: (day: number) => string;
  chapterText: (id: 1 | 2 | 3 | 4) => { title: string; subtitle: string; summary: string };
  levelName: (id: number, fallback: string) => string;
  theoryText: (rule: TheoryRule) => { title: string; summary: string; examples: string };
  rowColIntro: (size: number, hasBoxes: boolean) => string;
  valuesPrefix: (short: string, examples: string) => string;
  hintConflict: (r: number, c: number, sol: number) => string;
  hintLastCage: (label: string, sol: number) => string;
  hintLastRow: (r: number, sol: number) => string;
  hintLastCol: (c: number, sol: number) => string;
  hintOnlyFits: (r: number, c: number, sol: number, label: string | null) => string;
  hintFocusCage: (label: string | null, sol: number) => string;
  cageClue: (v: number, target: number) => string;
  cageEmpty: (label: string, count: number) => string;
  cageNow: (expr: string, target: string) => string;
  cageNotExact: (sym: string) => string;
}

const AR: Translations = {
  appName: 'تبديل الأرقام',
  taglineLine1: 'سودوكو حسابي × نظريات الأعداد',
  taglineLine2: 'ألغاز منطقية 4×4 إلى 6×6 بحل وحيد مضمون وعمليات + − × ÷',
  starsLabel: 'النجوم',
  streakLabel: 'السلسلة',
  quickWinsLabel: 'ألعاب حرة',
  dailyEyebrow: 'لغز اليوم',
  dailySolved: 'تم الحل ✓',
  dailyPlay: 'العب',
  dailySubSuffix: 'حل وحيد مضمون',
  modeZen: 'مريح · بدون ضغط',
  modeChallenge: 'تحدي · 3 قلوب',
  playJourney: 'رحلة المراحل (4 فصول)',
  quickPlayBtn: 'توليد لغز سريع',
  tutorialBtn: '🎓 جولة تعليمية (دقيقة واحدة)',
  settingsBtn: 'الإعدادات',
  howToTitle: 'الفكرة ببساطة:',
  howToBody:
    'املأ كل صف وعمود بالأرقام <strong dir="ltr">1..N</strong> بدون تكرار. كل مجموعة داخل إطار أبيض تحقق الرقم اللي فوقها — والمجموعات الملوّنة بتطلب نوع الرقم (<strong dir="ltr">×3</strong>، <strong dir="ltr">FIB</strong>، <strong dir="ltr">n²</strong>، <strong dir="ltr">PRIME</strong>). كل لغز ليه <strong>حل وحيد</strong> من غير تخمين!',
  backBtn: 'رجوع',
  journeyTitle: 'رحلة المراحل',
  quickPlayTitle: 'لغز سريع',
  settingsTitle: 'الإعدادات',
  pauseBtn: 'إيقاف',
  pausedTitle: 'استراحة',
  resumeBtn: 'كمّل اللعب',
  restartBtn: 'إعادة اللغز',
  levelsBtn: 'المراحل',
  homeBtn: 'الرئيسية',
  gridSizeLabel: 'حجم الشبكة',
  boxesToggleLabel: 'بلوكات سودوكو 2×3',
  difficultyLabel: 'الصعوبة',
  operatorsLabel: 'العمليات الحسابية',
  theoryCagesLabel: 'مجموعات النظريات',
  autoLabel: 'تلقائي',
  generateBtn: 'ابدأ اللغز',
  onLabel: 'مفعّل',
  offLabel: 'مقفول',
  feedbackModeSetting: 'نظام الأخطاء',
  modeChallengeShort: 'تحدي (3♥)',
  modeZenShort: 'مريح (مفتوح)',
  autoCleanNotes: 'مسح الملاحظات تلقائياً',
  showTimer: 'إظهار المؤقت',
  soundVolume: 'مستوى الصوت',
  languageSetting: 'اللغة',
  resetProgressBtn: 'مسح كل التقدم',
  resetConfirmBtn: 'اضغط تاني لتأكيد المسح',
  resetDoneToast: 'تم مسح التقدم',
  replayTutorialBtn: 'إعادة الجولة التعليمية',
  undoBtn: 'تراجع',
  eraseBtn: 'مسح',
  notesBtn: 'ملاحظات',
  notesOnBtn: 'ملاحظات ✓',
  hintBtn: 'تلميح',
  fillBtn: 'ضع الرقم',
  leftSuffix: 'باقي',
  zenBadge: 'مريح',
  startPuzzleBtn: 'ابدأ اللغز',
  calcudokuRulesTitle: 'قواعد اللغز',
  opsPrefix: 'العمليات:',
  subDivRule: 'الطرح (−) والقسمة (÷) دايماً بين مربعين فقط (الكبير مع الصغير). كل لغز ليه حل وحيد.',
  solvedTitle: 'ممتاز! حلّيت اللغز',
  nextLevelBtn: 'المرحلة التالية',
  newPuzzleBtn: 'لغز جديد',
  playAgainBtn: 'العب تاني',
  outOfHeartsTitle: 'خلصت القلوب',
  outOfHeartsDesc: (max) => `عملت ${max} أخطاء. تقدر تعيد اللغز أو تكمل براحتك في الوضع المريح!`,
  retryBtn: 'إعادة المحاولة',
  continueZenBtn: 'كمّل في الوضع المريح',
  switchedZenToast: 'اتحوّلت للوضع المريح — كمّل!',
  timeLabel: 'الوقت',
  mistakesLabel: 'الأخطاء',
  hintsLabel: 'التلميحات',
  mistakeMsg: (cur, max) => `خطأ (${cur}/${max}) — جرّب رقم تاني!`,
  filledMsg: (val) => `تمام! اتحط الرقم ${val}`,
  tapFillSuffix: '(اضغط "ضع الرقم" لتعبئته)',
  notesOnHint: 'وضع الملاحظات شغّال — اضغط الأرقام عشان تكتب احتمالات صغيرة',
  tapCellHint: 'اضغط على أي مربع وبعدها اختار رقم',
  classicRuleLabel: (ops, hasBoxes) =>
    `بدون تكرار في الصف والعمود${hasBoxes ? ' وبلوكات 2×3' : ''} · ${ops}`,
  tutorialEyebrow: 'جولة تعليمية',
  tutorialSkip: 'تخطّي',
  tutorialDoneTitle: 'أنت كده فهمت اللعبة تمام! 🎉',
  tutorialDoneDesc: 'عرفت قاعدة عدم التكرار، الجمع والطرح جوه المجموعات، والمجموعات الملوّنة بتاعة النظريات. جاهز تبدأ؟',
  tutorialStartL1: 'ابدأ المرحلة الأولى',
  tutorialStepLabel: (step, total) => `خطوة ${step} من ${total}`,
  tutorialWrongDigit: (expected) => `قرّبت! هنا الرقم الصح هو ${expected} — اضغط على ${expected} 👇`,
  tutorialTapCellFirst: 'اضغط على المربع اللي بينوّر بالأصفر الأول!',
  tutorialGreat: 'عاش! ممتاز 👏',
  chapterPrefix: (id) => `الفصل ${id}`,
  levelShort: (id) => `م${id}`,
  quickEyebrow: (hasBoxes) => (hasBoxes ? 'لغز سريع · بلوكات 2×3' : 'لغز سريع'),
  difficultyText: (d) => (d === 'easy' ? 'سهل' : d === 'medium' ? 'متوسط' : 'صعب'),
  dailyLabel: (day) => {
    switch (day) {
      case 1: return '4×4 · مضاعفات 3';
      case 2: return '5×5 · فيبوناتشي';
      case 3: return '5×5 · المربعات الكاملة';
      case 4: return '5×5 · الأعداد الأولية';
      case 5: return '6×6 · فيبوناتشي';
      case 6: return '6×6 بلوكات · المربعات';
      default: return '6×6 بلوكات · خبير الأولية';
    }
  },
  chapterText: (id) => {
    switch (id) {
      case 1:
        return {
          title: 'الأساسيات',
          subtitle: 'شبكة 4×4 · مضاعفات 3',
          summary: 'كل صف وعمود فيه 1–4 بدون تكرار. نبدأ بالجمع ثم الطرح ثم مجموعات ×3.',
        };
      case 2:
        return {
          title: 'مجموعات فيبوناتشي',
          subtitle: 'شبكة 5×5 · ضرب وقسمة',
          summary: 'هنا بيدخل الضرب (×) والقسمة الدقيقة (÷) ومجموعات FIB (5، 8، 13…).',
        };
      case 3:
        return {
          title: 'المربعات الكاملة',
          subtitle: 'شبكة 5×5 إلى 6×6',
          summary: 'مجموعات n² لازم ناتجها يكون مربع كامل (4، 9، 16، 25، 36…).',
        };
      case 4:
        return {
          title: 'خزنة الأعداد الأولية',
          subtitle: 'شبكة 6×6 · بلوكات 2×3',
          summary: 'التحدي الأكبر! بلوكات 2×3 أيضاً بدون تكرار + مجموعات PRIME (5، 7، 11، 13…).',
        };
    }
  },
  levelName: (id, fallback) => {
    const map: Record<number, string> = {
      1: 'الخطوات الأولى',
      2: 'فن الطرح',
      3: 'قاعدة الثلاثة',
      4: 'بوابة المضاعفات',
      5: 'خمسة في خمسة',
      6: 'القسمة الدقيقة',
      7: 'الدوامة الذهبية',
      8: 'قفل فيبوناتشي',
      9: 'الجذور التربيعية',
      10: 'النقلة السداسية',
      11: 'الشبكة التربيعية',
      12: 'الزاوية والتربيع',
      13: 'استنتاج البلوكات',
      14: 'مصفاة الأولية',
      15: 'حصار العوامل',
      16: 'الخزنة الكبرى',
    };
    return map[id] ?? fallback;
  },
  theoryText: (rule) => {
    switch (rule.kind) {
      case 'multiples': {
        const b = rule.base;
        return {
          title: `مضاعفات العدد ${b}`,
          summary: `أي مجموعة ملوّنة مكتوب عليها ×${b} لازم ناتجها يقبل القسمة على ${b}.`,
          examples: `${b} · ${b * 2} · ${b * 3} · ${b * 4}…`,
        };
      }
      case 'fibonacci':
        return {
          title: 'متتالية فيبوناتشي',
          summary: 'كل رقم يساوي مجموع اللي قبليه. المجموعات الملوّنة لازم تطلع رقم فيبوناتشي.',
          examples: rule.minVal <= 5 ? '5 · 8 · 13 · 21 · 34…' : '8 · 13 · 21 · 34…',
        };
      case 'squares':
        return {
          title: 'المربعات الكاملة',
          summary: 'المجموعات الملوّنة لازم ناتجها يكون مربع كامل (رقم × نفسه).',
          examples: rule.minVal <= 4 ? '4 · 9 · 16 · 25 · 36…' : '9 · 16 · 25 · 36…',
        };
      case 'primes':
        return {
          title: rule.minVal <= 5 ? 'الأعداد الأولية' : `الأعداد الأولية ≥ ${rule.minVal}`,
          summary: 'العدد الأولي يقبل القسمة على نفسه و1 فقط. حلّ المجموعة عشان تطلع عدد أولي!',
          examples:
            rule.minVal <= 5
              ? '2 · 3 · 5 · 7 · 11 · 13…'
              : rule.minVal <= 7
                ? '7 · 11 · 13 · 17 · 19…'
                : '11 · 13 · 17 · 19 · 23…',
        };
    }
  },
  rowColIntro: (size, hasBoxes) =>
    `املأ كل صف وعمود${hasBoxes ? ' وكل بلوك 2×3' : ''} بالأرقام <strong>1–${size}</strong> مرة واحدة فقط.`,
  valuesPrefix: (short, examples) => `قيم ${short} المسموحة: ${examples}`,
  hintConflict: (r, c, sol) => `صف ${r} عمود ${c} فيه تعارض — الصح هنا ${sol}.`,
  hintLastCage: (label, sol) => `آخر خانة فاضية في مجموعة \u2066${label}\u2069 — الحل ${sol}!`,
  hintLastRow: (r, sol) => `الصف ${r} ناقصه رقم واحد بس: ${sol}!`,
  hintLastCol: (c, sol) => `العمود ${c} ناقصه رقم واحد بس: ${sol}!`,
  hintOnlyFits: (r, c, sol, label) =>
    `الرقم ${sol} بس اللي ينفع في صف ${r} عمود ${c}${label ? ` (\u2066${label}\u2069)` : ''}.`,
  hintFocusCage: (label, sol) =>
    label ? `ركّز على مجموعة \u2066${label}\u2069 — الخانة دي لازم تكون ${sol}.` : `الخانة دي لازم تكون ${sol}.`,
  cageClue: (v, target) => (v > 0 ? `رقم ثابت: ${v}` : `جاهز: ${target}`),
  cageEmpty: (label, count) => `مجموعة \u2066${label}\u2069 · ${count} مربعات`,
  cageNow: (expr, target) => `دلوقتي: \u2066${expr}\u2069  ←  الهدف: \u2066${target}\u2069`,
  cageNotExact: (sym) => `القسمة/الطرح مش عدد صحيح \u2066${sym}\u2069 ✗`,
};

const EN: Translations = {
  appName: 'Number Swap',
  taglineLine1: 'Calcudoku × Number Theory',
  taglineLine2: 'Unique-solution 4×4–6×6 logic puzzles with + − × ÷ and Theory Cages.',
  starsLabel: 'Stars',
  streakLabel: 'Streak',
  quickWinsLabel: 'Quick Wins',
  dailyEyebrow: 'Daily Puzzle',
  dailySolved: 'Solved ✓',
  dailyPlay: 'Play',
  dailySubSuffix: 'Unique solution',
  modeZen: 'Zen · No Pressure',
  modeChallenge: 'Challenge · 3 Hearts',
  playJourney: 'Play Journey (4 Chapters)',
  quickPlayBtn: 'Quick Play Generator',
  tutorialBtn: '🎓 Guided Tutorial (1 min)',
  settingsBtn: 'Settings',
  howToTitle: 'How to play:',
  howToBody:
    'Fill each row &amp; column with <strong>1–N</strong> once. Every cage matches its label — including special <strong>Theory Cages</strong> (<strong>×3</strong>, <strong>FIB</strong>, <strong>n²</strong>, <strong>PRIME</strong>). Zero guessing: every puzzle has <strong>1 unique solution</strong>.',
  backBtn: '← Back',
  journeyTitle: 'Journey',
  quickPlayTitle: 'Quick Play',
  settingsTitle: 'Settings',
  pauseBtn: '☰ Pause',
  pausedTitle: 'Paused',
  resumeBtn: 'Resume',
  restartBtn: 'Restart Puzzle',
  levelsBtn: 'Levels',
  homeBtn: 'Home',
  gridSizeLabel: 'Grid Size',
  boxesToggleLabel: '2×3 Sudoku Boxes',
  difficultyLabel: 'Difficulty',
  operatorsLabel: 'Operators',
  theoryCagesLabel: 'Theory Cages',
  autoLabel: 'Auto',
  generateBtn: 'Generate Unique Puzzle',
  onLabel: 'ON',
  offLabel: 'OFF',
  feedbackModeSetting: 'Feedback Mode',
  modeChallengeShort: 'Challenge (3♥)',
  modeZenShort: 'Zen (Open)',
  autoCleanNotes: 'Auto-clean Notes',
  showTimer: 'Show Timer',
  soundVolume: 'Sound Volume',
  languageSetting: 'Language',
  resetProgressBtn: 'Reset All Progress',
  resetConfirmBtn: 'Tap again to confirm reset',
  resetDoneToast: 'Progress reset',
  replayTutorialBtn: 'Replay Guided Tutorial',
  undoBtn: 'Undo',
  eraseBtn: 'Erase',
  notesBtn: 'Notes',
  notesOnBtn: 'Notes ON',
  hintBtn: 'Hint',
  fillBtn: 'Fill',
  leftSuffix: 'left',
  zenBadge: 'ZEN',
  startPuzzleBtn: 'Start Puzzle',
  calcudokuRulesTitle: 'Calcudoku Rules',
  opsPrefix: 'Operators:',
  subDivRule: '− and ÷ always use 2 cells (larger op smaller). Every puzzle has 1 unique solution.',
  solvedTitle: 'Solved!',
  nextLevelBtn: 'Next Level',
  newPuzzleBtn: 'New Puzzle',
  playAgainBtn: 'Play Again',
  outOfHeartsTitle: 'Out of Hearts',
  outOfHeartsDesc: (max) => `You hit ${max} mistakes. Retry or switch to relaxing Zen mode!`,
  retryBtn: 'Retry Puzzle',
  continueZenBtn: 'Continue in Zen Mode',
  switchedZenToast: 'Switched to Zen mode — keep solving!',
  timeLabel: 'Time',
  mistakesLabel: 'Mistakes',
  hintsLabel: 'Hints',
  mistakeMsg: (cur, max) => `Mistake (${cur}/${max}) — try another digit!`,
  filledMsg: (val) => `Filled ${val} — keep going!`,
  tapFillSuffix: '(Tap Fill to place)',
  notesOnHint: 'Notes mode ON — tap digits to mark candidates',
  tapCellHint: 'Tap any cell and choose a digit',
  classicRuleLabel: (ops, hasBoxes) =>
    `Classic Latin Square · ${ops}${hasBoxes ? ' · 2×3 Boxes' : ''}`,
  tutorialEyebrow: 'Tutorial',
  tutorialSkip: 'Skip',
  tutorialDoneTitle: 'You got it! 🎉',
  tutorialDoneDesc: 'You learned unique rows/columns, +/− cages, and colored Theory Cages. Ready for Level 1?',
  tutorialStartL1: 'Start Level 1',
  tutorialStepLabel: (step, total) => `Step ${step} of ${total}`,
  tutorialWrongDigit: (expected) => `Almost! The right digit here is ${expected} — tap ${expected} 👇`,
  tutorialTapCellFirst: 'Tap the glowing amber cell first!',
  tutorialGreat: 'Nice! 👏',
  chapterPrefix: (id) => `Ch ${id}`,
  levelShort: (id) => `L${id}`,
  quickEyebrow: (hasBoxes) => (hasBoxes ? 'Quick · 2×3 Boxes' : 'Quick Play'),
  difficultyText: (d) => `${d[0]!.toUpperCase()}${d.slice(1)}`,
  dailyLabel: (day) => {
    switch (day) {
      case 1: return '4×4 · Multiples of 3';
      case 2: return '5×5 · Fibonacci';
      case 3: return '5×5 · Squares';
      case 4: return '5×5 · Primes';
      case 5: return '6×6 · Fibonacci';
      case 6: return '6×6 Box · Squares';
      default: return '6×6 Box · Prime Master';
    }
  },
  chapterText: (id) => {
    switch (id) {
      case 1: return { title: 'Foundations', subtitle: '4×4 Latin Squares · Multiples of 3', summary: 'Every row and column holds 1–4 once. Start with +, then −, then ×3 cages.' };
      case 2: return { title: 'Fibonacci Cages', subtitle: '5×5 Grids · Factors & Division', summary: '× and exact ÷ enter the board with FIB cages (5, 8, 13…).' };
      case 3: return { title: 'Perfect Squares', subtitle: '5×5 → 6×6 · Square Logic', summary: 'n² cages must evaluate to an exact integer square (4, 9, 16, 25…).' };
      case 4: return { title: 'Prime Vault', subtitle: '6×6 · 2×3 Boxes & Primes', summary: 'Master level with 2×3 Sudoku boxes and PRIME cages (5, 7, 11, 13…).' };
    }
  },
  levelName: (_id, fallback) => fallback,
  theoryText: (rule) => {
    switch (rule.kind) {
      case 'multiples': {
        const b = rule.base;
        return { title: `Multiples of ${b}`, summary: `Any ×${b} cage must evaluate to a positive multiple of ${b}.`, examples: `${b} · ${b * 2} · ${b * 3} · ${b * 4}…` };
      }
      case 'fibonacci':
        return { title: 'Fibonacci Sequence', summary: 'Each number is the sum of the two before it. Theory cages must hit a Fibonacci value.', examples: rule.minVal <= 5 ? '5 · 8 · 13 · 21 · 34…' : '8 · 13 · 21 · 34…' };
      case 'squares':
        return { title: 'Perfect Squares', summary: 'Theory cages must evaluate to an exact integer square (n × n).', examples: rule.minVal <= 4 ? '4 · 9 · 16 · 25 · 36…' : '9 · 16 · 25 · 36…' };
      case 'primes':
        return {
          title: rule.minVal <= 5 ? 'Prime Numbers' : `Primes ≥ ${rule.minVal}`,
          summary: 'Primes are only divisible by 1 and themselves. Solve the cage to produce a prime!',
          examples: rule.minVal <= 5 ? '2 · 3 · 5 · 7 · 11 · 13…' : rule.minVal <= 7 ? '7 · 11 · 13 · 17 · 19…' : '11 · 13 · 17 · 19 · 23…',
        };
    }
  },
  rowColIntro: (size, hasBoxes) =>
    `Fill each row &amp; column${hasBoxes ? ' &amp; 2×3 box' : ''} with <strong>1–${size}</strong> exactly once.`,
  valuesPrefix: (short, examples) => `${short} values: ${examples}`,
  hintConflict: (r, c, sol) => `Row ${r}, Col ${c} has a conflict — try ${sol}.`,
  hintLastCage: (label, sol) => `Last empty cell in cage ${label} — only ${sol} completes it!`,
  hintLastRow: (r, sol) => `Row ${r} is only missing ${sol}!`,
  hintLastCol: (c, sol) => `Column ${c} is only missing ${sol}!`,
  hintOnlyFits: (r, c, sol, label) =>
    `Only ${sol} fits Row ${r}, Col ${c}${label ? ` (${label})` : ''}.`,
  hintFocusCage: (label, sol) =>
    label ? `Focus on cage ${label} — this cell must be ${sol}.` : `This cell must be ${sol}.`,
  cageClue: (v, target) => (v > 0 ? `Clue: ${v}` : `Given: ${target}`),
  cageEmpty: (label, count) => `Cage ${label} · ${count} cells`,
  cageNow: (expr, target) => `Now: ${expr}  →  ${target}`,
  cageNotExact: (sym) => `Not exact integer ${sym} ✗`,
};

export function getText(lang: Lang): Translations {
  return lang === 'ar' ? AR : EN;
}

/** Localized live status readout for a cage. */
export function describeCageLiveStateLocalized(
  values: readonly number[],
  cage: Cage,
  lang: Lang,
): string {
  const t = getText(lang);
  const { constraint } = cage;
  if (constraint.kind === 'single') {
    return t.cageClue(values[0] ?? 0, constraint.target);
  }

  const filled = values.filter((v) => v > 0);
  const sym = getOperatorSymbol(constraint.operator);
  const targetLabel =
    constraint.kind === 'exact' ? String(constraint.target) : getTheoryShortLabel(constraint.rule);

  if (filled.length === 0) {
    return t.cageEmpty(formatCageLabel(constraint), cage.cells.length);
  }

  if (filled.length < cage.cells.length) {
    if (constraint.operator === '+') {
      const s = filled.reduce((a, b) => a + b, 0);
      return t.cageNow(`${filled.join(' + ')} = ${s}`, targetLabel);
    }
    if (constraint.operator === '*') {
      const p = filled.reduce((a, b) => a * b, 1);
      return t.cageNow(`${filled.join(' × ')} = ${p}`, targetLabel);
    }
    return t.cageNow(`${filled[0]} ${sym} ?`, targetLabel);
  }

  const res = evaluateCageValues(filled, constraint.operator);
  if (res === null) {
    return t.cageNotExact(sym);
  }
  const ok =
    constraint.kind === 'exact'
      ? res === constraint.target
      : matchesTheoryRule(res, constraint.rule);

  const ordered =
    constraint.operator === '-' || constraint.operator === '/'
      ? [...filled].sort((a, b) => b - a)
      : filled;
  return `${ordered.join(` ${sym} `)} = ${res}  ${ok ? '✓' : '✗'}`;
}

/** Build a localized, beginner-friendly Smart Hint sentence from board state. */
export function buildLocalizedHintReason(
  hintCellIdx: number,
  sol: number,
  cage: Cage | undefined,
  kind: 'conflict' | 'last_cage' | 'last_row' | 'last_col' | 'only_fits' | 'focus',
  size: number,
  lang: Lang,
): string {
  const t = getText(lang);
  const r = Math.floor(hintCellIdx / size) + 1;
  const c = (hintCellIdx % size) + 1;
  const label = cage ? formatCageLabel(cage.constraint) : null;

  switch (kind) {
    case 'conflict': return t.hintConflict(r, c, sol);
    case 'last_cage': return t.hintLastCage(label ?? '', sol);
    case 'last_row': return t.hintLastRow(r, sol);
    case 'last_col': return t.hintLastCol(c, sol);
    case 'only_fits': return t.hintOnlyFits(r, c, sol, label);
    case 'focus': return t.hintFocusCage(label, sol);
  }
}

export function formatOperatorsDisplay(ops: readonly Operator[]): string {
  return ops.map((op) => getOperatorSymbol(op)).join(' ');
}
