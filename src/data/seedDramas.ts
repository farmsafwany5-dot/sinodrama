import type { Drama, UserComment, UserDramaState, WatchProgress } from '../types'

const SAMPLE_HLS_MUX = 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8'
const SAMPLE_HLS_APPLE =
  'https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8'
const SAMPLE_MP4_SINTEL =
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4'
const SAMPLE_MP4_BBB =
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
const SAMPLE_MP4_TOS =
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4'
const SAMPLE_MP4_ELEPHANT =
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4'
const SAMPLE_MP4_BLAZES =
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4'
const SAMPLE_MP4_ESCAPES =
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4'
const SAMPLE_YT_EMBED =
  'https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ?rel=0&modestbranding=1&playsinline=1&iv_load_policy=3&cc_load_policy=1&cc_lang_pref=ar'

function buildEpisodes(
  dramaId: string,
  count: number,
  introEnd: number,
  primaryType: 'hls' | 'mp4',
  primaryUrl: string,
  altMp4Url: string,
  durationMin: number,
  titlePrefix = 'الحلقة',
) {
  const episodeTitles = [
    'لقاء تحت ضوء القمر',
    'السر الذي أخفته الرياح',
    'عهد في ليلة المطر',
    'ظلال القصر القديم',
    'بداية الرحلة المحظورة',
    'صدى الذكريات المفقودة',
    'سيف القدر',
    'العودة بعد العاصفة',
  ]

  return Array.from({ length: count }, (_, idx) => {
    const num = idx + 1
    const epId = `${dramaId}-ep-${num}`
    return {
      id: epId,
      number: num,
      titleAr: `${titlePrefix} ${num}: ${episodeTitles[idx % episodeTitles.length]}`,
      titleEn: `Episode ${num}`,
      durationMinutes: durationMin,
      introEndSeconds: introEnd,
      servers: [
        {
          id: `${epId}-s1`,
          name: primaryType === 'hls' ? 'سيرفر HLS سريع (متعدد الجودات)' : 'سيرفر MP4 مباشر (HD)',
          url: primaryUrl,
          type: primaryType,
          quality: primaryType === 'hls' ? 'تلقائي / 1080p' : '1080p HD',
        },
        {
          id: `${epId}-s2`,
          name: 'سيرفر احتياطي (MP4)',
          url: altMp4Url,
          type: 'mp4' as const,
          quality: '720p',
        },
        {
          id: `${epId}-s3`,
          name: 'سيرفر خارجي (YouTube)',
          url: SAMPLE_YT_EMBED,
          type: 'youtube' as const,
          quality: '1080p',
        },
      ],
      subtitles: [
        {
          id: `${epId}-sub-vtt`,
          label: 'العربية (VTT)',
          lang: 'ar',
          url: '/subtitles/sample-ep1-ar.vtt',
          format: 'vtt' as const,
          isDefault: true,
        },
        {
          id: `${epId}-sub-srt`,
          label: 'العربية (SRT محوّل)',
          lang: 'ar',
          url: '/subtitles/sample-ep1-ar.srt',
          format: 'srt' as const,
        },
      ],
    }
  })
}

export const SEED_DRAMAS: Drama[] = [
  {
    id: 'shadow-blue-moon',
    titleAr: 'ظل القمر الأزرق',
    titleEn: 'Shadow of the Blue Moon',
    originalTitle: '蓝月之影',
    year: 2025,
    totalEpisodes: 36,
    status: 'ongoing',
    genres: ['فانتازيا (Xianxia)', 'رومانسي', 'أكشن'],
    platform: 'iQIYI',
    rating: 96,
    likesCount: 4820,
    viewsCount: 184500,
    poster: '/images/blue-moon.jpg',
    backdrop: '/images/blue-moon.jpg',
    synopsis:
      'في عالم المزارعين الروحيين المعلّق فوق السحاب، تلتقي حارسة المعبد السماوي «لينغ شياو» بمحارب غامض فقد ذكرياته إثر معركة القمر الأزرق. يجمع بينهما ختم قديم يهدد بتدمير العوالم الثلاثة، فيخوضان رحلة محفوفة بالأسرار، الخيانات، والحب الذي يتحدى قانون السماء.',
    cast: [
      { nameAr: 'شياو تشان', nameEn: 'Xiao Zhan', role: 'شين يانغ' },
      { nameAr: 'باي لو', nameEn: 'Bai Lu', role: 'لينغ شياو' },
      { nameAr: 'تشانغ لينغ هي', nameEn: 'Zhang Linghe', role: 'سيد السحاب' },
    ],
    featured: true,
    introEndSeconds: 20,
    episodes: buildEpisodes('shadow-blue-moon', 6, 20, 'hls', SAMPLE_HLS_MUX, SAMPLE_MP4_SINTEL, 45),
    createdAt: '2026-12-20T12:00:00Z',
  },
  {
    id: 'wings-wind-blade',
    titleAr: 'أجنحة الرياح والسيف',
    titleEn: 'Wings of Wind & Blade',
    originalTitle: '风刃之翼',
    year: 2024,
    totalEpisodes: 40,
    status: 'completed',
    genres: ['فنون قتالية (Wuxia)', 'تاريخي', 'أكشن'],
    platform: 'Youku',
    rating: 93,
    likesCount: 4190,
    viewsCount: 162300,
    poster: '/images/wind-blade.jpg',
    backdrop: '/images/wind-blade.jpg',
    synopsis:
      'بعد سقوط طائفة الخيزران المرموقة، يجوب السياف الوحيد «مو لين» طرقات العالم القتالي بحثاً عن نصل اليشم المسروق ومكشفاً خيوط مؤامرة هزّت أركان الإمبراطورية. ملحمة قتالية بصرية مشوقة عن الشرف، الوفاء، والانتقام الهادئ.',
    cast: [
      { nameAr: 'تشنغ يي', nameEn: 'Cheng Yi', role: 'مو لين' },
      { nameAr: 'تشاو لوسي', nameEn: 'Zhao Lusi', role: 'سو يوان' },
      { nameAr: 'وانغ شينغ يوي', nameEn: 'Wang Xingyue', role: 'الجنرال لي' },
    ],
    featured: true,
    introEndSeconds: 18,
    episodes: buildEpisodes('wings-wind-blade', 6, 18, 'mp4', SAMPLE_MP4_SINTEL, SAMPLE_MP4_TOS, 48),
    createdAt: '2026-11-15T10:00:00Z',
  },
  {
    id: 'shanghai-express-love',
    titleAr: 'حب في قطار شنغهاي',
    titleEn: 'Love on the Shanghai Express',
    originalTitle: '上海夜车之恋',
    year: 2025,
    totalEpisodes: 28,
    status: 'completed',
    genres: ['رومانسي', 'معاصر'],
    platform: 'WeTV',
    rating: 91,
    likesCount: 3890,
    viewsCount: 141200,
    poster: '/images/shanghai-express.jpg',
    backdrop: '/images/shanghai-express.jpg',
    synopsis:
      'في رحلة قطار ليلية ممطرة متجهة إلى شنغهاي، يلتقي مهندس معماري صامت بمراسلة صحفية طموحة بعد فراق دام سبع سنوات. بين أضواء المدينة المنعكسة على الزجاج المبلل، تنكشف أسباب الرحيل وتولد فرصة ثانية للقلب.',
    cast: [
      { nameAr: 'يانغ يانغ', nameEn: 'Yang Yang', role: 'تشو مينغ' },
      { nameAr: 'ديلرابا دلمورات', nameEn: 'Dilraba Dilmurat', role: 'آن تشي' },
      { nameAr: 'شو كاي', nameEn: 'Xu Kai', role: 'لو جين' },
    ],
    featured: true,
    introEndSeconds: 15,
    episodes: buildEpisodes('shanghai-express-love', 5, 15, 'mp4', SAMPLE_MP4_BBB, SAMPLE_MP4_TOS, 42),
    createdAt: '2026-12-05T15:30:00Z',
  },
  {
    id: 'empress-golden-dawn',
    titleAr: 'إمبراطورة الفجر الذهبي',
    titleEn: 'Empress of the Golden Dawn',
    originalTitle: '金晓皇后',
    year: 2024,
    totalEpisodes: 42,
    status: 'completed',
    genres: ['تاريخي', 'قصور ملكية', 'رومانسي'],
    platform: 'MangoTV',
    rating: 94,
    likesCount: 4460,
    viewsCount: 198400,
    poster: '/images/golden-empress.jpg',
    backdrop: '/images/golden-empress.jpg',
    synopsis:
      'تدخل «شين وان» أروقة القصر الإمبراطوري كوصيفة متواضعة لتبرئة اسم عائلتها، فتجد نفسها وسط لعبة شطرنج سياسية شرسة بين الوزراء والمحظيات. بذكائها الحاد وثباتها، تشق طريقها نحو تاج العنقاء الذهبي.',
    cast: [
      { nameAr: 'تشاو لي ينغ', nameEn: 'Zhao Liying', role: 'شين وان' },
      { nameAr: 'ليو يو نينغ', nameEn: 'Liu Yuning', role: 'الإمبراطور شياو' },
      { nameAr: 'تشن دو لينغ', nameEn: 'Chen Duling', role: 'الأميرة لان' },
    ],
    introEndSeconds: 22,
    episodes: buildEpisodes('empress-golden-dawn', 6, 22, 'hls', SAMPLE_HLS_APPLE, SAMPLE_MP4_SINTEL, 46),
    createdAt: '2026-10-12T08:00:00Z',
  },
  {
    id: 'whispers-rain-beijing',
    titleAr: 'همس المطر في بكين',
    titleEn: 'Whispers of Rain in Beijing',
    originalTitle: '北京雨声',
    year: 2026,
    totalEpisodes: 24,
    status: 'ongoing',
    genres: ['رومانسي', 'معاصر', 'كوميديا'],
    platform: 'iQIYI',
    rating: 89,
    likesCount: 2940,
    viewsCount: 98500,
    poster: '/images/beijing-rain.jpg',
    backdrop: '/images/beijing-rain.jpg',
    synopsis:
      'في أحد أزقة بكين القديمة الدافئة، يدير موسيقار سابق مقهى صغيراً يفتح أبوابه فقط عندما تهطل الأمطار. تبدأ حياته بالتغير حين تلجأ إليه مصممة رسوم متحركة هرباً من ضجيج المدينة، لتنسج الأيام بينهما قصة هادئة دافئة.',
    cast: [
      { nameAr: 'وو لي', nameEn: 'Wu Lei', role: 'غو تشن' },
      { nameAr: 'يو شوشين', nameEn: 'Esther Yu', role: 'تانغ مي' },
    ],
    introEndSeconds: 12,
    episodes: buildEpisodes('whispers-rain-beijing', 4, 12, 'mp4', SAMPLE_MP4_ELEPHANT, SAMPLE_MP4_BBB, 40),
    createdAt: '2026-12-28T09:00:00Z',
  },
  {
    id: 'fake-billionaire-contract',
    titleAr: 'عقد المليونير المزيف',
    titleEn: 'The Fake Billionaire Contract',
    originalTitle: '假亿万契约',
    year: 2025,
    totalEpisodes: 20,
    status: 'completed',
    genres: ['دراما قصيرة', 'رومانسي', 'كوميديا'],
    platform: 'Douyin',
    rating: 86,
    likesCount: 3320,
    viewsCount: 152000,
    poster: '/images/fake-billionaire.jpg',
    backdrop: '/images/fake-billionaire.jpg',
    synopsis:
      'دراما قصيرة سريعة الإيقاع وممتعة: توافق مصممة الأزياء الموهوبة «سو نا» على توقيع عقد زواج صوري لمدة مئة يوم مع وريث مجموعة فندقية فاخرة، لكن الخطط المدروسة تنهار عندما يتحول التمثيل إلى مشاعر حقيقية مليئة بالمواقف الطريفة.',
    cast: [
      { nameAr: 'تشانغ بو تشي', nameEn: 'Zhang Binbin', role: 'هان جيه' },
      { nameAr: 'وانغ تشو ران', nameEn: 'Wang Churan', role: 'سو نا' },
    ],
    isShortDrama: true,
    introEndSeconds: 8,
    episodes: buildEpisodes(
      'fake-billionaire-contract',
      6,
      8,
      'mp4',
      SAMPLE_MP4_BLAZES,
      SAMPLE_MP4_ESCAPES,
      14,
      'فصل',
    ),
    createdAt: '2026-12-18T18:00:00Z',
  },
  {
    id: 'guardian-ninth-sky',
    titleAr: 'حارس السماء التاسعة',
    titleEn: 'Guardian of the Ninth Sky',
    originalTitle: '九天守卫',
    year: 2026,
    totalEpisodes: 38,
    status: 'upcoming',
    genres: ['فانتازيا (Xianxia)', 'فنون قتالية (Wuxia)', 'أكشن'],
    platform: 'Youku',
    rating: 92,
    likesCount: 2560,
    viewsCount: 74100,
    poster: '/images/ninth-sky.jpg',
    backdrop: '/images/ninth-sky.jpg',
    synopsis:
      'عندما تتشقق بوابات السماء التاسعة وينبعث التنين الذهبي القديم من سباته، يُختار جندي شاب بلا قوى سحرية لحمل الرمح السماوي والدفاع عن آخر حصن للبشرية. إنتاج ضخم ينتظره عشاق الفانتازيا الصينية.',
    cast: [
      { nameAr: 'وانغ ييبو', nameEn: 'Wang Yibo', role: 'تيان لينغ' },
      { nameAr: 'منغ زي يي', nameEn: 'Meng Ziyi', role: 'الأميرة يو' },
    ],
    introEndSeconds: 20,
    episodes: buildEpisodes('guardian-ninth-sky', 2, 20, 'hls', SAMPLE_HLS_MUX, SAMPLE_MP4_TOS, 50, 'إعلان'),
    createdAt: '2026-12-30T14:00:00Z',
  },
  {
    id: 'season-falling-leaves',
    titleAr: 'زمن الأوراق الساقطة',
    titleEn: 'Season of Falling Leaves',
    originalTitle: '落叶时节',
    year: 2023,
    totalEpisodes: 32,
    status: 'completed',
    genres: ['تاريخي', 'غموض', 'رومانسي'],
    platform: 'WeTV',
    rating: 90,
    likesCount: 3110,
    viewsCount: 118900,
    poster: '/images/falling-leaves.svg',
    backdrop: '/images/falling-leaves.svg',
    synopsis:
      'في بلدة جبلية تكسوها أوراق القيقب الحمراء، يتعاون قاضٍ ذكي ومخطوطاتية غامضة لفك رموز سلسلة جرائم مرتبطة بقصر مهجور يعود لسلالة مندثرة. حبكة بوليسية شاعرية تجمع التشويق بجمال الصورة التاريخية.',
    cast: [
      { nameAr: 'باي جينغ تينغ', nameEn: 'Bai Jingting', role: 'القاضي شين' },
      { nameAr: 'سونغ يي', nameEn: 'Song Yi', role: 'مي لين' },
    ],
    introEndSeconds: 16,
    episodes: buildEpisodes('season-falling-leaves', 4, 16, 'mp4', SAMPLE_MP4_TOS, SAMPLE_MP4_SINTEL, 44),
    createdAt: '2026-09-25T11:00:00Z',
  },
]

export const SEED_USER_STATES: Record<string, UserDramaState> = {
  'shadow-blue-moon': {
    status: 'watching',
    liked: true,
    userRating: 96,
    watchedEpisodeIds: ['shadow-blue-moon-ep-1'],
    updatedAt: '2026-12-31T10:00:00Z',
  },
  'empress-golden-dawn': {
    status: 'completed',
    liked: true,
    userRating: 94,
    watchedEpisodeIds: ['empress-golden-dawn-ep-1', 'empress-golden-dawn-ep-2'],
    updatedAt: '2026-12-27T18:00:00Z',
  },
  'wings-wind-blade': {
    status: 'watchlist',
    liked: false,
    watchedEpisodeIds: [],
    updatedAt: '2026-12-29T12:00:00Z',
  },
}

export const SEED_WATCH_PROGRESS: Record<string, WatchProgress> = {
  'shadow-blue-moon': {
    dramaId: 'shadow-blue-moon',
    episodeId: 'shadow-blue-moon-ep-2',
    episodeNumber: 2,
    currentTime: 248,
    duration: 634,
    percentage: 39,
    updatedAt: '2026-12-31T16:30:00Z',
  },
  'shanghai-express-love': {
    dramaId: 'shanghai-express-love',
    episodeId: 'shanghai-express-love-ep-1',
    episodeNumber: 1,
    currentTime: 382,
    duration: 596,
    percentage: 64,
    updatedAt: '2026-12-30T21:15:00Z',
  },
}

export const SEED_COMMENTS: UserComment[] = [
  {
    id: 'c-1',
    dramaId: 'shadow-blue-moon',
    author: 'سارة المهدي',
    text: 'التصوير والموسيقى التصويرية في قمة الإبداع! الحلقة الثانية حبست أنفاسي من بدايتها حتى المشهد الأخير.',
    rating: 97,
    createdAt: '2026-12-29T20:15:00Z',
  },
  {
    id: 'c-2',
    dramaId: 'shadow-blue-moon',
    author: 'أحمد العلي',
    text: 'أفضل دراما Xianxia شاهدتها هذا العام، الكيمياء بين البطلين رائعة والإنتاج يضاهي الأفلام السينمائية.',
    rating: 94,
    createdAt: '2026-12-30T14:40:00Z',
  },
  {
    id: 'c-3',
    dramaId: 'empress-golden-dawn',
    author: 'منى الحسن',
    text: 'الأزياء التاريخية والحبكة السياسية مذهلة جداً، أنصح بها كل محبي قصص القصور الإمبراطورية.',
    rating: 95,
    createdAt: '2026-12-25T11:20:00Z',
  },
]
