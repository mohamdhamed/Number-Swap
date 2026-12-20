# Number Swap — Roadmap

خطة استكمال المشروع بعد الانتقال من GameMaker Studio 2 إلى **Web PWA (Vite + TypeScript + HTML5 Canvas)**.

## Phase 0 — التنظيف وتأسيس المعمارية ✅
- [x] حفظ نسخة GameMaker Studio 2 الأصلية على فرع `legacy-gamemaker`
- [x] تنظيف فرع `main` وتحديث `.gitignore` و`.gitattributes` و`README.md`
- [x] إعداد Vite + TypeScript (Strict) + Vitest + PWA Manifest & Icon
- [x] نقل وإصلاح منطق اللعبة الأساسي (`types`, `palette`, `levels`, `rules`, `storage`)
- [x] إصلاح الأخطاء القاتلة التي كانت في النسخة السابقة:
  - توحيد Schema المستويات بـ Discriminated Union (حل Crash المستوى 4 `clear_multiple_colors`)
  - ألوان فريدة لكل رقم `1..9` (حل تكرار `c_lime` بين `2` و`8`) وتسميات ديناميكية للأهداف
  - إعادة توازن أهداف النقاط ومقاس الشبكة (`7×7` / `8×8`)
  - تصحيح حساب `totalStars` عند تحسين عدد النجوم (حل خطأ `|| 0` في GML)
- [x] اختبارات وحدة تغطي القواعد والبيانات الأساسية

## Phase 1 — حلقة اللعب القابلة للعب (Playable Core Loop)
- [ ] محرك رسم Canvas 2D للوحة والأرقام وخط السحب المتصل
- [ ] معالجة موحدة للماوس واللمس عبر Pointer Events مع دعم التراجع للخلف (Backtracking)
- [ ] أنيميشن السقوط وإعادة الملء (`refill`) وحساب الألوان الممسوحة قبل التدمير
- [ ] ربط HUD ديناميكي لكل أنواع الأهداف (`score`, `clear_color`, `clear_multiple_colors`)
- [ ] شاشات الفوز/الخسارة وإعادة المحاولة والانتقال للمستوى التالي
- [ ] شاشة اختيار المستويات المفتوحة مع عرض النجوم وحفظ التقدم في `localStorage`

## Phase 2 — الصقل وتجربة المستخدم (Polish & UX)
- [ ] مؤثرات صوتية إجرائية بـ Web Audio API (بصوت مميز لكل حدث) + سلايدر التحكم بالصوت
- [ ] نصوص النقاط المنبثقة (Score Popups) وتأثيرات الجزيئات (Destruction & Victory Particles)
- [ ] اهتزاز كاميرا متزن عند الحركات القوية أو غير الصحيحة (بدون انحراف تراكمي)
- [ ] كشف انعدام الحركات الممكنة (Deadlock Detection) وإعادة خلط تلقائية (Auto-Shuffle)
- [ ] قائمة Pause واستجابة كاملة لمقاسات شاشات الموبايل المختلفة
- [ ] إضافة Service Worker لتشغيل اللعبة Offline بالكامل (PWA)

## Phase 3 — العمق والمحتوى (Depth & Content)
- [ ] القطع الخاصة عند السلاسل الطويلة (`line_clear`, `bomb`, `rainbow`)
- [ ] العوائق التفاعلية (`ice`, `stone`) وتفعيلها في المستويات المتقدمة
- [ ] توسيع المحتوى إلى 15–20 مستوى بتدرج صعوبة متوازن
- [ ] شاشة Tutorial سريعة للمستوى 1 توضح فكرة السحب لجمع 10

## Phase 4 — النشر والتغليف (Deployment)
- [ ] إعداد نشر تلقائي مجاني على GitHub Pages أو Cloudflare Pages
- [ ] (اختياري) تغليف نفس الكود كـ Android APK/AAB عبر Capacitor
