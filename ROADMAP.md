# Number Swap — Roadmap

خطة استكمال المشروع بعد الانتقال من GameMaker Studio 2 إلى **Web PWA (Vite + TypeScript + HTML5 Canvas)**.
راجع [`GAME_DESIGN.md`](./GAME_DESIGN.md) لمواصفات التصميم والفيزياء المعتمدة.

## Phase 0 — التنظيف وتأسيس المعمارية ✅
- [x] حفظ نسخة GameMaker Studio 2 الأصلية على فرع `legacy-gamemaker`
- [x] تنظيف فرع `main` وتحديث `.gitignore` و`.gitattributes` و`README.md`
- [x] إعداد Vite + TypeScript (Strict) + Vitest + PWA Manifest & Icon
- [x] نقل وإصلاح منطق اللعبة الأساسي (`types`, `palette`, `levels`, `rules`, `storage`)
- [x] اختبارات وحدة تغطي القواعد والبيانات الأساسية

## Phase 1 — النسخة القابلة للعب + الفيزياء والإحساس (Playable Core + Game Feel) ✅
- [x] توثيق تصميم اللعبة والفيزياء في `GAME_DESIGN.md`
- [x] تطوير القواعد: **4-directional Snake Path** + **Backtracking** + **Closed Loop Burst**
- [x] سلم مكافآت **Rule-of-10 Escalator** (`pair`, `precision`, `double_ten`, `overdrive`, `loop_burst`)
- [x] محرك لوحة نقي (`src/core/board.ts`): Smart RNG، Special Pieces (`line_clear`, `bomb`)، Chain Detonation، Obstacles (`ice`, `stone`)، Deadlock Detection + Auto-Shuffle
- [x] **Tactical Swap** بشحنات قابلة لإعادة التعبئة
- [x] مؤثرات صوتية إجرائية بـ **Web Audio API** (سلم خماسي تصاعدي) + دعم **Haptics**
- [x] محرك رسم **Canvas 2D** بستايل *Jewel on Slate* مع جاذبية متسارعة، Squash & Stretch، Elastic Neon Ribbon، Hit-Stop، Micro-Shake، جزيئات وموجات صدمة
- [x] معالجة موحدة للماوس واللمس عبر **Pointer Events**
- [x] واجهة كاملة: Home، Level Select (Levels 1–6)، Play (Journey & Endless)، Pause/Victory/Defeat Modals، Settings مع حفظ في `localStorage`
- [x] اختبارات وحدة شاملة للقواعد ومحرك اللوحة

## Phase 2 — الصقل والعمل بدون إنترنت (Polish & Offline PWA)
- [ ] إضافة Service Worker لتشغيل اللعبة Offline بالكامل (PWA Installable)
- [ ] شاشة Tutorial تفاعلية سريعة للمستوى 1 (توضيح السحب لجمع 10 والـ Swap والـ Loop)
- [ ] تحسين أنيميشن الشلال ورسوم Loop Preview وتأثيرات الإنجازات
- [ ] إضافة إحصائيات متقدمة (أطول سلسلة، عدد الـ Loops، عدد الـ Overdrives)

## Phase 3 — التوسع والمحتوى (Content Expansion)
- [ ] توسيع Journey إلى 15–20 مستوى بتدرج فصول متكامل
- [ ] إضافة عائق `Countdown Tile` (قطعة بعدّاد حركات)
- [ ] إضافة قطعة `Rainbow` خاصة (أو توسيع التفاعلات بين Bomb × Line Clear)
- [ ] دعم لوحة متصدرين محلية لأعلى جولات Endless

## Phase 4 — النشر والتغليف (Deployment)
- [ ] إعداد نشر تلقائي مجاني على GitHub Pages أو Cloudflare Pages
- [ ] (اختياري) تغليف نفس الكود كـ Android APK/AAB عبر Capacitor
