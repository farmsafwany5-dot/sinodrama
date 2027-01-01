# سينو دراما (SinoDrama) — منصة مشاهدة الدراما الصينية

تطبيق ويب متكامل وعصري لمشاهدة الدراما الصينية (**C-Drama**) بواجهة عربية كاملة من اليمين إلى اليسار (**RTL**)، مبني بتقنيات **React + Vite + TypeScript + Tailwind CSS** مع دعم كامل لتطبيقات الويب التقدمية (**PWA**) وجاهزية تامة لتحويله إلى تطبيق **Android APK** عبر **Capacitor**.

---

## أبرز المميزات

- **هوية بصرية ليلية عصرية (Dark Mode):** خلفية `#0b0b0f`، بطاقات `#15151d`، لون مميز قرمزي `#e50914` وذهبي دافئ `#f5b301` مع خط `Cairo` من Google Fonts.
- **تصميم متجاوب Mobile-First + RTL:** شريط تنقل سفلي ثابت على الهواتف، وشريط علوي شفاف يتحول إلى خلفية ضبابية داكنة عند التمرير.
- **مشغل فيديو احترافي متعدد المصادر:**
  - دعم روابط `MP4` و`WebM` وبث `HLS (.m3u8)` عبر `hls.js`.
  - دعم تضمين `iframe` وروابط `YouTube`.
  - مبدّل سيرفرات فوري (Multi-Server Switcher) لكل حلقة.
  - تقديم وترجيع 10 ثوانٍ بالأزرار أو النقر المزدوج على جانبي الشاشة.
  - اختيار الجودة (تلقائي، 1080p، 720p، 480p، 360p) وسرعة التشغيل (`0.5x` إلى `2x`).
  - وضع صورة داخل صورة (**PiP**) وملء الشاشة (**Fullscreen**).
  - **الترجمة العربية:** تحميل ملفات `.vtt` و`.srt`، تحويل تلقائي من `.srt` إلى `.vtt` بترميز سليم (UTF-8 مع دعم fallback لـ Windows-1256)، رفع ملف ترجمة من جهاز المستخدم، وتخصيص حجم الخط واللون وشفافية الخلفية والموقع.
  - حفظ ثانية التوقف تلقائياً في `localStorage`، تحديد الحلقة كمُشاهدة تلقائياً عند تجاوز 90%، زر **تخطي المقدمة**، والعد التنازلي للتشغيل التلقائي للحلقة التالية.
- **الصفحات المتكاملة:**
  1. **الرئيسية:** Hero Slider، قسم «أكمل المشاهدة»، وأقسام أفقية (أحدث الإضافات، الأكثر مشاهدة، تاريخي وفانتازيا، رومانسي، دراما قصيرة، مكتملة).
  2. **التصنيفات والبحث:** بحث فوري بالاسم العربي/الإنجليزي/الممثل/السنة، سجل بحث، وفلاتر متقدمة مع ترتيب النتائج.
  3. **تفاصيل المسلسل:** غلاف وبوستر، شبكة/قائمة الحلقات، حالة المتابعة، تقييم رقمي من **1 إلى 100**، إعجاب ومشاركة، تعليقات وملاحظات، ومسلسلات مشابهة.
  4. **توب التقييمات:** منصة تتويج (Podium) للمراكز الثلاثة الأولى وقائمة مرتبة تنازلياً.
  5. **مفضلاتي وسجل المشاهدة:** 5 تبويبات منظمة (قائمة المشاهدة، أتابع حالياً، مكتمل، الإعجابات، سجل المشاهدة).
  6. **الإعدادات وإدارة المحتوى:** إضافة/تعديل/حذف المسلسلات والحلقات والسيرفرات والترجمات، تصدير واستيراد `JSON` / `CSV`، مفتاح `TMDB API` اختياري مع ذاكرة مؤقتة IndexedDB، وإعدادات التشغيل التلقائي.

---

## هيكلية المجلدات

```text
sinodrama/
├── index.html                  # إعداد RTL والخطوط العربية ووسوم PWA
├── vite.config.ts              # إعداد Vite + Tailwind v4 + VitePWA
├── capacitor.config.ts         # إعداد Capacitor الجاهز لبناء Android APK
├── public/
│   ├── favicon.svg
│   ├── pwa-192x192.png
│   ├── pwa-512x512.png
│   ├── apple-touch-icon.png
│   ├── images/                 # بوسترات المسلسلات التجريبية
│   └── subtitles/              # ملفات ترجمة عربية تجريبية (.vtt / .srt)
└── src/
    ├── types/index.ts          # تعريفات TypeScript والثوابت
    ├── data/seedDramas.ts      # 8 مسلسلات دراما صينية تجريبية جاهزة
    ├── services/
    │   ├── storage.ts          # طبقة التخزين (localStorage + IndexedDB)
    │   ├── subtitleUtils.ts    # تحويل SRT إلى VTT وفك الترميز العربي
    │   ├── tmdb.ts             # ربط اختياري مع TMDB API مع Cache
    │   └── exportImport.ts     # تصدير واستيراد JSON / CSV
    ├── context/AppContext.tsx  # إدارة الحالة والتوجيه (Hash Routing)
    ├── components/
    │   ├── layout/             # Navbar, BottomNav, Footer
    │   ├── common/             # SmartImage, DramaCard, DramaCarousel, Skeletons, Toast
    │   ├── home/               # HeroSlider
    │   ├── player/             # VideoPlayer الاحترافي
    │   └── admin/              # DramaFormModal لإدارة المحتوى
    └── pages/                  # Home, Explore, DramaDetails, TopRanking, Library, SettingsAdmin
```

---

## التشغيل المحلي والبناء

```bash
# تثبيت الاعتماديات
npm install

# تشغيل خادم التطوير
npm run dev

# فحص TypeScript وبناء نسخة الإنتاج (PWA)
npm run build

# معاينة نسخة الإنتاج محلياً
npm run preview
```

---

## إضافة مسلسلات وحلقات جديدة

يمكنك الإضافة بطريقتين:
1. **من واجهة التطبيق:** افتح تبويب **الإعدادات ← إدارة المسلسلات والحلقات ← إضافة مسلسل**. يمكنك إدخال أكثر من سيرفر لكل حلقة (`HLS .m3u8`، `MP4`، `WebM`، `YouTube`، `iframe`) ورابط الترجمة العربية (`.vtt` أو `.srt`) أو جلب البيانات تلقائياً عبر مفتاح **TMDB API**.
2. **عبر الاستيراد الجماعي:** يمكنك تصدير واستيراد ملف `JSON` كامل أو جدول `CSV` من صفحة الإعدادات.
3. **من الكود:** عدّل ملف `src/data/seedDramas.ts` لإضافة أعمال افتراضية جديدة.

> **ملاحظة:** طبقة البيانات مفصولة بالكامل داخل `src/services/storage.ts` مما يتيح استبدال `localStorage` مستقبلاً بـ **Firebase Firestore** أو **Supabase** دون إعادة كتابة مكونات الواجهة.

---

## إعداد PWA والتثبيت على الهاتف

يستخدم المشروع `vite-plugin-pwa` مع Manifest عربي (`dir: "rtl"`, `lang: "ar"`) وتخزين مؤقت ذكي عبر Workbox:
- عند نشر مجلد `dist/` على استضافة HTTPS (مثل Vercel أو Netlify أو Cloud Run)، سيظهر خيار **«تثبيت التطبيق / Add to Home Screen»** تلقائياً في Chrome وEdge وSafari.

---

## تحويل المشروع إلى Android APK عبر Capacitor

ملف `capacitor.config.ts` مُعد وجاهز مسبقاً، ويستخدم التطبيق **Hash Routing** لضمان عمل جميع الصفحات بسلاسة داخل WebView. نفّذ الأوامر التالية:

```bash
# 1. تثبيت حزم Capacitor
npm install @capacitor/core @capacitor/status-bar @capacitor/splash-screen
npm install -D @capacitor/cli @capacitor/android

# 2. بناء نسخة الإنتاج من React + Vite
npm run build

# 3. إضافة منصة أندرويد (أول مرة فقط)
npx cap add android

# 4. مزامنة الملفات مع مشروع أندرويد
npx cap sync android

# 5. فتح المشروع في Android Studio لبناء APK
npx cap open android
```

من داخل **Android Studio**:
- اختر **Build → Build Bundle(s) / APK(s) → Build APK(s)** للحصول على ملف `.apk` جاهز للتثبيت.
- لبناء نسخة متجر Google Play، اختر **Generate Signed Bundle / APK** واتبع خطوات إنشاء الـ Keystore.
