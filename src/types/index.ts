export type DramaStatus = 'ongoing' | 'completed' | 'upcoming'

export type LibraryStatus = 'none' | 'watchlist' | 'watching' | 'completed'

export type VideoSourceType = 'mp4' | 'webm' | 'hls' | 'iframe' | 'youtube'

export type SortOption = 'latest' | 'rating' | 'likes' | 'views'

export type RankingMode = 'global' | 'arab'

export type LibraryTab = 'watchlist' | 'watching' | 'completed' | 'liked' | 'history'

export type DramaSeason = 'winter' | 'spring' | 'summer' | 'fall'

export type PageRoute =
  | 'home'
  | 'explore'
  | 'details'
  | 'ranking'
  | 'library'
  | 'settings'
  | 'seasons'
  | 'downloads'
  | 'recommendations'
  | 'schedule'
  | 'characters'
  | 'character'

export interface CastMember {
  nameAr: string
  nameEn: string
  role?: string
  profileUrl?: string
}

export interface CharacterSummary {
  id: string
  nameAr: string
  nameEn: string
  role?: string
  profileUrl?: string
  dramaIds: string[]
  seriesIds: string[]
  movieIds: string[]
  baseLikes: number
  samplePoster?: string
}

export interface VideoServer {
  id: string
  name: string
  url: string
  type: VideoSourceType
  quality?: string
}

export interface SubtitleTrack {
  id: string
  label: string
  lang: string
  url: string
  format: 'vtt' | 'srt'
  isDefault?: boolean
}

export interface Episode {
  id: string
  number: number
  titleAr: string
  titleEn?: string
  durationMinutes: number
  thumbnail?: string
  servers: VideoServer[]
  subtitles?: SubtitleTrack[]
  introStartSeconds?: number
  introEndSeconds?: number
}

export interface Drama {
  id: string
  titleAr: string
  titleEn: string
  originalTitle?: string
  year: number
  totalEpisodes: number
  mediaType?: 'series' | 'movie'
  episodeDurationMinutes?: number
  sourceMaterial?: string
  season?: DramaSeason
  releaseDay?: string
  status: DramaStatus
  genres: string[]
  platform: string
  rating: number // 0 - 10 (legacy 0 - 100 auto-normalized on display)
  arabRating?: number
  likesCount: number
  viewsCount: number
  poster: string
  backdrop: string
  synopsis: string
  cast: CastMember[]
  relatedIds?: string[]
  featured?: boolean
  isShortDrama?: boolean
  introStartSeconds?: number
  introEndSeconds: number
  episodes: Episode[]
  createdAt: string
}

export interface WatchProgress {
  dramaId: string
  episodeId: string
  episodeNumber: number
  currentTime: number
  duration: number
  percentage: number
  updatedAt: string
}

export interface UserComment {
  id: string
  dramaId: string
  episodeId?: string
  uid?: string
  author: string
  authorPhoto?: string
  text: string
  rating?: number
  createdAt: string
}

export interface UserDramaState {
  status: LibraryStatus
  liked: boolean
  userRating?: number // 1 - 100
  watchedEpisodeIds: string[]
  updatedAt: string
}

export interface SubtitleStyle {
  fontSize: number // px (14 - 36)
  color: string
  bgOpacity: number // 0 - 1
  bottomOffset: number // px (24 - 120)
}

export interface AppSettings {
  autoPlayNext: boolean
  skipIntroAuto: boolean
  defaultQuality: 'auto' | '1080p' | '720p' | '480p' | '360p'
  tmdbApiKey: string
  subtitleStyle: SubtitleStyle
  userName: string
}

export interface AppDataBackup {
  version: number
  exportedAt: string
  dramas: Drama[]
  userStates: Record<string, UserDramaState>
  watchProgress: Record<string, WatchProgress>
  comments: UserComment[]
  settings: AppSettings
}

export interface PersonalDataBackup {
  type: 'personal'
  version: number
  exportedAt: string
  userStates: Record<string, UserDramaState>
  watchProgress: Record<string, WatchProgress>
  comments: UserComment[]
  preferences: Omit<AppSettings, 'tmdbApiKey'>
}

export interface ToastMessage {
  id: string
  type: 'success' | 'error' | 'info' | 'warning'
  title: string
  description?: string
}

export const GENRE_OPTIONS = [
  'رومانسي',
  'تاريخي',
  'فانتازيا (Xianxia)',
  'فنون قتالية (Wuxia)',
  'دراما قصيرة',
  'غموض',
  'كوميديا',
  'معاصر',
  'أكشن',
  'قصور ملكية',
] as const

export const PLATFORM_OPTIONS = [
  'iQIYI',
  'Youku',
  'WeTV',
  'MangoTV',
  'Netflix',
  'Douyin',
] as const

export const STATUS_LABELS: Record<DramaStatus, string> = {
  ongoing: 'مستمر',
  completed: 'مكتمل',
  upcoming: 'قريباً',
}

export const LIBRARY_STATUS_LABELS: Record<LibraryStatus, string> = {
  none: 'غير مضاف',
  watchlist: 'قائمة المشاهدة',
  watching: 'أتابع حالياً',
  completed: 'مكتمل',
}

export const SEASON_LABELS: Record<DramaSeason, string> = {
  winter: 'شتاء',
  spring: 'ربيع',
  summer: 'صيف',
  fall: 'خريف',
}

export const WEEK_DAYS = [
  'السبت',
  'الأحد',
  'الإثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
] as const
