# Number Swap — Roadmap

خطة استكمال المشروع على **Web PWA (Vite + TypeScript + HTML5 Canvas)**.
راجع [`GAME_DESIGN.md`](./GAME_DESIGN.md) لمواصفات **V2 Strategic Edition**.

## Phase 0 — التنظيف وتأسيس المعمارية ✅
- [x] حفظ نسخة GameMaker Studio 2 الأصلية على فرع `legacy-gamemaker`
- [x] إعداد Vite + TypeScript (Strict) + Vitest + PWA Manifest & Icon
- [x] اختبارات وحدة للقواعد الأساسية

## Phase 1 — النسخة القابلة للعب + النشر الأولي ✅
- [x] محرك لوحة نقي (`src/core/board.ts`) + سحب **4-way Snake Path** + **Loop Burst** + **Tactical Swap**
- [x] محرك رسم **Canvas 2D** بستايل *Jewel on Slate* مع جاذبية متسارعة، Squash & Stretch، Neon Ribbon، Hit-Stop، وMicro-Shake
- [x] صوتيات **Web Audio API** إجرائية + دعم **Haptics** + حفظ في `localStorage`
- [x] نشر تلقائي على **GitHub Pages** (`https://mohamdhamed.github.io/Number-Swap/`)

## Phase 2 — V2 التخطيط والعمق الاستراتيجي ✅
- [x] تضييق الأرقام إلى **`1..6`** لإلغاء الأزواج المجانية وفرض سلاسل من 3–5 قطع
- [x] أهداف مكانية وتهديدات حقيقية: **Golden Cells**، **Drop Keys** (قابلة للـ Swap ومحصنة ضد الانفجار)، و**Countdown Tiles** (`-2` حركات إذا انفجرت)
- [x] مستويات ألغاز **Clear-the-Board** بدون إعادة ملء (`noRefill`) مضمونة الحل بـ `seed`
- [x] 8 مستويات Journey متدرجة وموزونة بشارات (`GOLDEN`, `PUZZLE`, `KEYS`, `BOMB`, `VAULT`)
- [x] **Endless Target Queue** (طابور من 3 أهداف متغيرة من `9..15` مع تصاعد ضغط الـ Countdowns)

## Phase 3 — الصقل والعمل بدون إنترنت (Polish & Offline PWA)
- [ ] إضافة Service Worker لتشغيل اللعبة Offline بالكامل (PWA Installable)
- [ ] شاشة Tutorial تفاعلية مصغرة للمستويات الجديدة (Golden, Puzzle, Keys, Countdown)
- [ ] توسيع المستويات إلى 16–24 مستوى مع تحدي يومي ثابت (Daily Seed Puzzle)

## Phase 4 — النشر والتغليف (Packaging)
- [ ] (اختياري) تغليف نفس الكود كـ Android APK/AAB عبر Capacitor
