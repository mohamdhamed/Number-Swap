# Number Swap

لعبة ألغاز موبايل سريعة (**Swipe-to-Sum-10**) مبنية كـ **Web PWA** باستخدام **Vite + TypeScript + HTML5 Canvas**.

اسحب في خط مستقيم (أفقي، رأسي، أو قطري) على رقمين أو أكثر بحيث يكون مجموعهم من مضاعفات **10**، وحقق هدف كل مستوى قبل نفاد الحركات.

> **ملاحظة:** نسخة GameMaker Studio 2 الأولية محفوظة بالكامل كما هي على فرع [`legacy-gamemaker`](../../tree/legacy-gamemaker) بدون أي تعديل.

## هيكل المشروع

```text
├── public/
│   ├── icon.svg                 # أيقونة التطبيق
│   └── manifest.webmanifest     # إعدادات التثبيت كـ PWA
├── src/
│   ├── core/                    # منطق اللعبة النقي (بدون أي اعتماد على DOM)
│   │   ├── types.ts             # الأنواع والواجهات (Discriminated Unions للأهداف)
│   │   ├── palette.ts           # ألوان فريدة لكل رقم 1..9 وتسميات ديناميكية
│   │   ├── levels.ts            # تعريف المستويات (1..5) بعد إصلاح التوازن والإحداثيات
│   │   └── rules.ts             # قواعد السحب، التحقق، النقاط، النجوم، والأهداف
│   ├── storage/
│   │   └── progress.ts          # حفظ واسترجاع التقدم والصوت عبر localStorage
│   ├── render/                  # محرك الرسم Canvas 2D (المرحلة 1)
│   ├── input/                   # معالجة Pointer Events واللمس (المرحلة 1)
│   ├── audio/                   # مؤثرات Web Audio API الإجرائية (المرحلة 2)
│   ├── main.ts                  # نقطة الدخول
│   └── style.css                # التصميم المتجاوب للموبايل
├── tests/
│   └── rules.test.ts            # اختبارات الوحدة (Vitest)
├── ROADMAP.md                   # خطة التطوير المرحلية
├── index.html
├── tsconfig.json
└── vite.config.ts
```

## التشغيل محليًا

```bash
npm install
npm run dev        # تشغيل خادم التطوير مع Hot Reload
npm run typecheck  # فحص TypeScript الصارم
npm test           # تشغيل اختبارات الوحدة
npm run build      # بناء النسخة الإنتاجية في dist/
npm run preview    # معاينة نسخة الإنتاج محليًا
```
