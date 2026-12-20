# Number Swap — Roadmap

خطة استكمال المشروع على **Web PWA (Vite + TypeScript + HTML5 Canvas)**.
راجع [`GAME_DESIGN.md`](./GAME_DESIGN.md) لمواصفات **V3 Multi-Theorem Edition**.

## Phase 0 — التنظيف وتأسيس المعمارية ✅
- [x] حفظ نسخة GameMaker Studio 2 الأصلية على فرع `legacy-gamemaker`
- [x] إعداد Vite + TypeScript (Strict) + Vitest + PWA Manifest & Icon

## Phase 1 — النسخة القابلة للعب + النشر الأولي ✅
- [x] محرك لوحة نقي + **4-way Snake Path** + **Loop Burst** + **Tactical Swap** + **Jewel on Slate** Canvas 2D
- [x] صوتيات **Web Audio API** إجرائية + **Haptics** + نشر تلقائي على **GitHub Pages**

## Phase 2 — V2 التخطيط والعمق الاستراتيجي ✅
- [x] أرقام `1..6` + **Golden Cells** + **Drop Keys** + **Countdown Tiles** + **No-Refill Chess Clear** + **Endless Target Queue**

## Phase 3 — V3 نظريات الأعداد والعمليات الأربع (`+ − × ÷`) ✅
- [x] محرك نظريات نقي (`src/core/theorems.ts`): **Prime Multiples**، **Fibonacci**، **Perfect Squares**، و**Prime Numbers**
- [x] عمليات تتابعية على البلاط (`+` افتراضي، مع `−` و`×` و`÷` صحيحة بدون باقي) بسقف `20–30%` للعمليات غير الجمع
- [x] **4 فصول × 3 مستويات متدرجة = 12 مستوى Journey** مع شرح النظرية قبل كل مرحلة وزر `ℹ`
- [x] ضمان وجود حلول كافية (`>= 3` عند الإنشاء، `>= 2` بعد الـ Shuffle) عبر مولّد ومحقن حلول واعي بالنظرية
- [x] اختيار النظرية في **Endless Mode** (`Target Queue`, `Fibonacci`, `Squares`, `Primes ≥ 11`)

## Phase 4 — الصقل والعمل بدون إنترنت (Polish & Offline PWA)
- [ ] إضافة Service Worker لتشغيل اللعبة Offline بالكامل (PWA Installable)
- [ ] تحدي يومي ثابت بـ Seed موحد + حفظ أعلى سكور لكل نظرية في Endless
- [ ] (اختياري) تغليف نفس الكود كـ Android APK/AAB عبر Capacitor
