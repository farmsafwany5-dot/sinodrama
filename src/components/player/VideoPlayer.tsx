import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Hls from 'hls.js'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertTriangle,
  Captions,
  Check,
  ChevronLeft,
  ChevronRight,
  FastForward,
  List,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Scan,
  Server,
  Settings2,
  SkipForward,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { localSubtitleDb, localVideoDb } from '../../services/storage'
import { decodeSubtitleBuffer, loadSubtitleFromUrl, parseSubtitles } from '../../services/subtitleUtils'
import type { SubtitleCue } from '../../services/subtitleUtils'
import {
  buildYoutubeEmbedUrl,
  extractYoutubeId,
  formatYoutubeError,
  loadYouTubeIframeApi,
  YT_PLAYER_STATE,
} from '../../services/youtubeApi'
import type { YTPlayerInstance } from '../../services/youtubeApi'
import type { Drama, Episode, SubtitleTrack, VideoServer } from '../../types'
import { getDisplayTitle } from '../../utils/dramaMeta'

declare global {
  interface Window {
    SinoDramaNative?: {
      setImmersiveMode?: (enabled: boolean) => void
    }
  }
}

interface VideoPlayerProps {
  drama: Drama
  episode: Episode
  onSelectEpisode: (ep: Episode) => void
  onClose?: () => void
}

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2]
const SUB_COLORS = ['#ffffff', '#f5b301', '#7dd3fc', '#86efac']
const SUB_SIZE_PRESETS = [
  { label: 'صغير', size: 15 },
  { label: 'متوسط', size: 20 },
  { label: 'كبير', size: 27 },
] as const
const FIT_MODES = [
  {
    id: 'contain',
    label: 'ملاءمة كاملة',
    shortLabel: 'ملاءمة كاملة',
    toast: 'وضع العرض: ملاءمة كاملة (تظهر الترجمة 100%)',
  },
  {
    id: 'smart',
    label: 'ملء الشاشة (يحفظ الترجمة)',
    shortLabel: 'ملء الشاشة',
    toast: 'وضع العرض: ملء الشاشة (يحفظ الترجمة)',
  },
] as const
const YT_QUALITY_LABELS: Record<string, string> = {
  highres: '4K+',
  hd2160: '2160p',
  hd1440: '1440p',
  hd1080: '1080p',
  hd720: '720p',
  large: '480p',
  medium: '360p',
  small: '240p',
  tiny: '144p',
  auto: 'تلقائي',
  default: 'تلقائي',
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00'
  const total = Math.floor(seconds)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  if (h > 0) {
    return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
  }
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
}

export function VideoPlayer({ drama, episode, onSelectEpisode, onClose }: VideoPlayerProps) {
  const {
    settings,
    watchProgress,
    saveEpisodeProgress,
    updateSubtitleStyle,
    updateSettings,
    notify,
    clearToasts,
    setPlayerOpen,
  } = useApp()

  const displayTitle = getDisplayTitle(drama)
  const containerRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const ytIframeRef = useRef<HTMLIFrameElement>(null)
  const ytPlayerRef = useRef<YTPlayerInstance | null>(null)
  const ytReadyRef = useRef(false)
  const hlsRef = useRef<Hls | null>(null)
  const hideTimerRef = useRef<number | null>(null)
  const lastTapRef = useRef<{ time: number; side: 'left' | 'right' } | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const resumedOnceRef = useRef<string | null>(null)
  const introSkippedRef = useRef<string | null>(null)
  const watchProgressRef = useRef(watchProgress)
  const settingsRef = useRef(settings)

  useEffect(() => {
    watchProgressRef.current = watchProgress
  }, [watchProgress])

  useEffect(() => {
    settingsRef.current = settings
  }, [settings])

  const servers: VideoServer[] = useMemo(() => episode.servers ?? [], [episode.servers])
  const [serverIndex, setServerIndex] = useState(0)
  const [ytRetryKey, setYtRetryKey] = useState(0)
  const activeServer = servers[serverIndex] ?? servers[0]
  const youtubeVideoId = useMemo(
    () => (activeServer ? extractYoutubeId(activeServer.url) : null),
    [activeServer],
  )
  const isYoutubeServer =
    Boolean(activeServer) && (activeServer.type === 'youtube' || Boolean(youtubeVideoId))
  const youtubeEmbedUrl = useMemo(
    () => (youtubeVideoId ? buildYoutubeEmbedUrl(youtubeVideoId) : ''),
    [youtubeVideoId],
  )
  const isExternalIframeMode = activeServer?.type === 'iframe' && !isYoutubeServer

  // Playback states
  const [playing, setPlaying] = useState(false)
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [bufferedEnd, setBufferedEnd] = useState(0)
  const [volume, setVolume] = useState(1)
  const [muted, setMuted] = useState(false)
  const [playbackRate, setPlaybackRate] = useState(1)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [isImmersive, setIsImmersive] = useState(true)
  const isPlayerFullscreen = isFullscreen || isImmersive
  const [videoFitMode, setVideoFitMode] = useState<'contain' | 'smart'>('contain')
  const [controlsVisible, setControlsVisible] = useState(true)
  const [hoverTime, setHoverTime] = useState<number | null>(null)
  const [hoverPercent, setHoverPercent] = useState(0)
  const [doubleTapFeedback, setDoubleTapFeedback] = useState<'left' | 'right' | null>(null)
  const [dismissedNextPrompt, setDismissedNextPrompt] = useState(false)

  // HLS & YouTube quality selector
  const [hlsLevels, setHlsLevels] = useState<Array<{ index: number; label: string; height: number }>>([])
  const [selectedLevel, setSelectedLevel] = useState<number>(-1) // -1 = auto
  const [ytQualities, setYtQualities] = useState<Array<{ id: string; label: string }>>([])
  const [selectedYtQuality, setSelectedYtQuality] = useState<string>('default')

  const volumeRef = useRef(volume)
  const mutedRef = useRef(muted)
  const playbackRateRef = useRef(playbackRate)
  const handleEndedRef = useRef<() => void>(() => {})

  useEffect(() => {
    volumeRef.current = volume
    mutedRef.current = muted
    playbackRateRef.current = playbackRate
  }, [muted, playbackRate, volume])

  // Menus
  const [openMenu, setOpenMenu] = useState<'none' | 'settings' | 'subtitles' | 'episodes'>('none')

  // Subtitles state
  const episodeTracks = useMemo<SubtitleTrack[]>(() => episode.subtitles ?? [], [episode.subtitles])
  const [customTracks, setCustomTracks] = useState<Array<SubtitleTrack & { cues: SubtitleCue[] }>>([])
  const [activeTrackId, setActiveTrackId] = useState<string | null>(() => {
    const def = episode.subtitles?.find((s) => s.isDefault) ?? episode.subtitles?.[0]
    return def?.id ?? null
  })
  const [activeCues, setActiveCues] = useState<SubtitleCue[]>([])
  const [subtitleOffset, setSubtitleOffset] = useState<number>(0) // seconds (+ = earlier, - = later)

  // Next / previous episode helpers
  const epIdx = drama.episodes.findIndex((e) => e.id === episode.id)
  const prevEpisode = epIdx > 0 ? drama.episodes[epIdx - 1] : null
  const nextEpisode = epIdx >= 0 && epIdx < drama.episodes.length - 1 ? drama.episodes[epIdx + 1] : null
  const [nextCountdown, setNextCountdown] = useState<number | null>(null)
  const [seriesEndedNotice, setSeriesEndedNotice] = useState(false)
  const showNearEndNextPrompt =
    Boolean(nextEpisode) &&
    !dismissedNextPrompt &&
    nextCountdown === null &&
    duration > 30 &&
    currentTime >= duration - 25

  const switchToEpisode = useCallback(
    (target: Episode | null, edge: 'prev' | 'next' | 'list' = 'list') => {
      if (!target) {
        notify(
          'info',
          edge === 'next' ? 'هذه آخر حلقة متوفرة في المسلسل' : 'هذه أول حلقة في المسلسل',
        )
        return
      }
      setNextCountdown(null)
      setSeriesEndedNotice(false)
      setDismissedNextPrompt(false)
      setOpenMenu('none')
      // Immediately record the newly opened episode in localStorage so exiting later remembers it
      const existing = watchProgressRef.current[drama.id]
      const preservedTime =
        existing && existing.episodeId === target.id && existing.currentTime > 1
          ? existing.currentTime
          : 1
      const fallbackDuration = Math.max(60, (target.durationMinutes || 45) * 60)
      saveEpisodeProgress({
        dramaId: drama.id,
        episodeId: target.id,
        episodeNumber: target.number,
        currentTime: preservedTime,
        duration: existing && existing.episodeId === target.id && existing.duration > 0 ? existing.duration : fallbackDuration,
      })
      onSelectEpisode(target)
    },
    [drama.id, notify, onSelectEpisode, saveEpisodeProgress],
  )

  const introStartSeconds = Math.max(0, episode.introStartSeconds ?? drama.introStartSeconds ?? 0)
  const introEndSeconds = Math.max(0, episode.introEndSeconds ?? drama.introEndSeconds ?? 90)
  const showSkipIntro =
    !isExternalIframeMode &&
    introEndSeconds > introStartSeconds &&
    currentTime >= introStartSeconds &&
    currentTime < introEndSeconds &&
    (duration <= 0 || duration > introEndSeconds)

  // Reset server & subtitle default when episode changes (preserves fit mode, volume, muted, playbackRate!)
  useEffect(() => {
    setServerIndex(0)
    setErrorMsg(null)
    setCurrentTime(0)
    setDuration(0)
    setBufferedEnd(0)
    setNextCountdown(null)
    setSeriesEndedNotice(false)
    setDismissedNextPrompt(false)
    setSubtitleOffset(0)
    setOpenMenu('none')
    resumedOnceRef.current = null
    introSkippedRef.current = null
    const def = episode.subtitles?.find((s) => s.isDefault) ?? episode.subtitles?.[0]
    setActiveTrackId(def?.id ?? null)
  }, [episode.id, episode.subtitles])

  // Load subtitle cues whenever activeTrackId changes (supports local uploads, IndexedDB, and remote .srt/.vtt URLs)
  useEffect(() => {
    let cancelled = false
    if (!activeTrackId) {
      setActiveCues([])
      return
    }
    const localCustom = customTracks.find((t) => t.id === activeTrackId)
    if (localCustom) {
      setActiveCues(localCustom.cues)
      return
    }
    const track = episodeTracks.find((t) => t.id === activeTrackId)
    if (!track) {
      setActiveCues([])
      return
    }
    if (localSubtitleDb.isLocalSubtitleUrl(track.url)) {
      localSubtitleDb
        .getText(track.url)
        .then((res) => {
          if (cancelled) return
          if (!res) {
            setActiveCues([])
            notify('warning', 'تعذر العثور على ملف الترجمة المحلي في ذاكرة الجهاز')
            return
          }
          setActiveCues(parseSubtitles(res.text))
        })
        .catch(() => {
          if (!cancelled) {
            setActiveCues([])
            notify('warning', 'تعذر قراءة ملف الترجمة المحلي')
          }
        })
      return () => {
        cancelled = true
      }
    }
    loadSubtitleFromUrl(track.url)
      .then((cues) => {
        if (!cancelled) setActiveCues(cues)
      })
      .catch(() => {
        if (!cancelled) {
          setActiveCues([])
          notify('warning', 'تعذر تحميل ملف الترجمة الخارجي')
        }
      })
    return () => {
      cancelled = true
    }
  }, [activeTrackId, customTracks, episodeTracks, notify])

  // Attach HTML5 / HLS / local video source (skipped for YouTube API & external iframe servers)
  useEffect(() => {
    if (isExternalIframeMode || isYoutubeServer || !activeServer) {
      if (isExternalIframeMode) setLoading(false)
      return
    }
    const video = videoRef.current
    if (!video) return

    setLoading(true)
    setErrorMsg(null)
    setHlsLevels([])
    setSelectedLevel(-1)

    if (hlsRef.current) {
      hlsRef.current.destroy()
      hlsRef.current = null
    }

    let revokedObjectUrl: string | null = null
    let cancelled = false

    const isLocalFile = localVideoDb.isLocalVideoUrl(activeServer.url)
    const isHlsUrl =
      !isLocalFile &&
      (activeServer.type === 'hls' || activeServer.url.toLowerCase().includes('.m3u8'))

    if (isLocalFile) {
      localVideoDb
        .getObjectUrl(activeServer.url)
        .then((res) => {
          if (cancelled) {
            if (res?.objectUrl) URL.revokeObjectURL(res.objectUrl)
            return
          }
          if (!res) {
            setLoading(false)
            setErrorMsg(
              'تعذر العثور على هذا الملف المحلي. تأكد أنك تفتحه من نفس الجهاز الذي تم اختيار الفيديو منه.',
            )
            return
          }
          revokedObjectUrl = res.objectUrl
          video.src = res.objectUrl
          video.playbackRate = playbackRate
          setLoading(false)
        })
        .catch(() => {
          if (!cancelled) {
            setLoading(false)
            setErrorMsg('تعذر قراءة ملف الفيديو المحلي من ذاكرة الجهاز.')
          }
        })
    } else if (isHlsUrl && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
      })
      hlsRef.current = hls
      hls.loadSource(activeServer.url)
      hls.attachMedia(video)

      hls.on(Hls.Events.MANIFEST_PARSED, (_, data) => {
        setLoading(false)
        const levels = data.levels
          .map((lvl, idx) => ({
            index: idx,
            height: lvl.height || 0,
            label: lvl.height ? `${lvl.height}p` : `جودة ${idx + 1}`,
          }))
          .sort((a, b) => b.height - a.height)
        setHlsLevels(levels)

        if (settings.defaultQuality !== 'auto' && levels.length > 0) {
          const wanted = Number.parseInt(settings.defaultQuality, 10)
          const match = levels.find((l) => l.height === wanted)
          if (match) {
            hls.currentLevel = match.index
            setSelectedLevel(match.index)
          }
        }
      })

      hls.on(Hls.Events.ERROR, (_, data) => {
        if (data.fatal) {
          setLoading(false)
          setErrorMsg('تعذر تشغيل هذا السيرفر (HLS). جرّب التبديل إلى سيرفر بديل.')
          hls.destroy()
        }
      })
    } else if (isHlsUrl && video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = activeServer.url
    } else {
      video.src = activeServer.url
    }

    video.playbackRate = playbackRate

    return () => {
      cancelled = true
      if (revokedObjectUrl) {
        URL.revokeObjectURL(revokedObjectUrl)
      }
      if (hlsRef.current) {
        hlsRef.current.destroy()
        hlsRef.current = null
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeServer?.id, activeServer?.url, isExternalIframeMode, isYoutubeServer])

  // Keep playbackRate synced for both HTML5 video and YouTube Player API
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackRate
    }
    if (ytReadyRef.current && ytPlayerRef.current) {
      try {
        ytPlayerRef.current.setPlaybackRate(playbackRate)
      } catch {
        // Ignore if rate is unsupported on the current YouTube video
      }
    }
  }, [playbackRate])

  // Attach YouTube IFrame Player API directly to the real youtube-nocookie.com iframe
  useEffect(() => {
    if (!isYoutubeServer) {
      ytReadyRef.current = false
      setYtQualities([])
      return
    }

    if (!youtubeVideoId) {
      ytReadyRef.current = false
      setLoading(false)
      setPlaying(false)
      setErrorMsg('رابط فيديو YouTube غير صالح. تأكد من الرابط أو جرّب سيرفراً بديلاً.')
      return
    }

    let cancelled = false
    ytReadyRef.current = false
    // Never show the app's own loading spinner over YouTube's native UI
    setLoading(false)
    setErrorMsg(null)
    setPlaying(false)
    setCurrentTime(0)
    setDuration(0)
    setBufferedEnd(0)
    setHlsLevels([])
    setYtQualities([])
    setSelectedYtQuality('default')

    const syncYtQualities = (player: YTPlayerInstance) => {
      try {
        const levels = player.getAvailableQualityLevels?.() ?? []
        const mapped = levels
          .filter((lvl) => lvl && lvl !== 'unknown')
          .map((id) => ({
            id,
            label: YT_QUALITY_LABELS[id] ?? id,
          }))
        if (mapped.length > 0 && !cancelled) {
          setYtQualities(mapped)
        }
      } catch {
        // Ignore if YouTube doesn't expose quality levels on this video
      }
    }

    loadYouTubeIframeApi()
      .then((YT) => {
        if (cancelled) return
        const iframeEl = ytIframeRef.current
        if (!iframeEl) return

        const player = new YT.Player(iframeEl, {
          events: {
            onReady: (event) => {
              if (cancelled) return
              ytReadyRef.current = true
              const target = event.target
              try {
                target.setVolume(Math.round(volumeRef.current * 100))
                if (mutedRef.current || volumeRef.current === 0) {
                  target.mute()
                } else {
                  target.unMute()
                }
                target.setPlaybackRate(playbackRateRef.current)
              } catch {
                // Ignore unsupported initial setters
              }

              const dur = target.getDuration?.() || 0
              if (dur > 0) setDuration(dur)
              syncYtQualities(target)

              const saved = watchProgressRef.current[drama.id]
              if (
                saved &&
                saved.episodeId === episode.id &&
                saved.currentTime > 5 &&
                (dur <= 0 || saved.currentTime < dur - 10) &&
                resumedOnceRef.current !== episode.id
              ) {
                resumedOnceRef.current = episode.id
                target.seekTo(saved.currentTime, true)
                setCurrentTime(saved.currentTime)
                notify('info', `تم استئناف المشاهدة من ${formatTime(saved.currentTime)}`)
              }
            },
            onStateChange: (event) => {
              if (cancelled) return
              const target = event.target
              const state = event.data

              if (state === YT_PLAYER_STATE.PLAYING) {
                setPlaying(true)
                setLoading(false)
                setErrorMsg(null)
                const dur = target.getDuration?.() || 0
                if (dur > 0) setDuration(dur)
                syncYtQualities(target)
              } else if (state === YT_PLAYER_STATE.PAUSED) {
                setPlaying(false)
                const nowTime = target.getCurrentTime?.() || 0
                const dur = target.getDuration?.() || 0
                if (dur > 0 && nowTime > 2) {
                  saveEpisodeProgress({
                    dramaId: drama.id,
                    episodeId: episode.id,
                    episodeNumber: episode.number,
                    currentTime: nowTime,
                    duration: dur,
                  })
                }
              } else if (state === YT_PLAYER_STATE.ENDED) {
                handleEndedRef.current()
              }
            },
            onError: (event) => {
              if (cancelled) return
              setLoading(false)
              setPlaying(false)
              setErrorMsg(formatYoutubeError(event.data))
            },
          },
        })

        ytPlayerRef.current = player
      })
      .catch(() => {
        // Keep the native youtube-nocookie iframe fully playable even if JS API script is blocked
        if (!cancelled) {
          ytReadyRef.current = false
        }
      })

    return () => {
      cancelled = true
      ytReadyRef.current = false
      const player = ytPlayerRef.current
      ytPlayerRef.current = null
      if (player) {
        try {
          player.destroy()
        } catch {
          // Ignore teardown errors if iframe was already detached
        }
      }
    }
  }, [
    drama.id,
    episode.id,
    episode.number,
    isYoutubeServer,
    notify,
    saveEpisodeProgress,
    youtubeVideoId,
    ytRetryKey,
  ])

  // Resume saved progress once metadata is loaded
  const handleLoadedMetadata = () => {
    const video = videoRef.current
    if (!video) return
    setDuration(video.duration || 0)
    setLoading(false)

    const saved = watchProgress[drama.id]
    if (
      saved &&
      saved.episodeId === episode.id &&
      saved.currentTime > 5 &&
      saved.currentTime < (video.duration || Infinity) - 10 &&
      resumedOnceRef.current !== episode.id
    ) {
      resumedOnceRef.current = episode.id
      video.currentTime = saved.currentTime
      setCurrentTime(saved.currentTime)
      notify('info', `تم استئناف المشاهدة من ${formatTime(saved.currentTime)}`)
    }
  }

  // Save progress periodically
  const lastSaveRef = useRef(0)

  // Poll YouTube IFrame Player API every 250ms while playing to drive timeline, subtitles & progress
  useEffect(() => {
    if (!isYoutubeServer || !playing) return

    const timer = window.setInterval(() => {
      const player = ytPlayerRef.current
      if (!ytReadyRef.current || !player) return

      const nowTime = player.getCurrentTime?.() ?? 0
      const dur = player.getDuration?.() ?? 0
      const loadedFraction = player.getVideoLoadedFraction?.() ?? 0

      if (Number.isFinite(nowTime)) setCurrentTime(nowTime)
      if (dur > 0) {
        setDuration(dur)
        setBufferedEnd(Math.min(dur, loadedFraction * dur))
      }

      if (
        settingsRef.current.skipIntroAuto &&
        introEndSeconds > introStartSeconds &&
        nowTime >= Math.max(0.5, introStartSeconds) &&
        nowTime < introEndSeconds - 1 &&
        introSkippedRef.current !== episode.id
      ) {
        introSkippedRef.current = episode.id
        player.seekTo(introEndSeconds, true)
        setCurrentTime(introEndSeconds)
        notify('info', 'تم تخطي المقدمة تلقائياً')
      }

      if (dur > 0 && nowTime > 2 && Date.now() - lastSaveRef.current > 4000) {
        lastSaveRef.current = Date.now()
        saveEpisodeProgress({
          dramaId: drama.id,
          episodeId: episode.id,
          episodeNumber: episode.number,
          currentTime: nowTime,
          duration: dur,
        })
      }
    }, 250)

    return () => window.clearInterval(timer)
  }, [drama.id, episode.id, episode.number, introEndSeconds, introStartSeconds, isYoutubeServer, notify, playing, saveEpisodeProgress])

  const handleTimeUpdate = () => {
    const video = videoRef.current
    if (!video) return
    const nowTime = video.currentTime
    const dur = video.duration || 0
    setCurrentTime(nowTime)
    if (dur > 0) setDuration(dur)

    if (video.buffered.length > 0) {
      setBufferedEnd(video.buffered.end(video.buffered.length - 1))
    }

    // Optional auto-skip intro
    if (
      settings.skipIntroAuto &&
      introEndSeconds > introStartSeconds &&
      nowTime >= Math.max(0.5, introStartSeconds) &&
      nowTime < introEndSeconds - 1 &&
      introSkippedRef.current !== episode.id
    ) {
      introSkippedRef.current = episode.id
      video.currentTime = introEndSeconds
      notify('info', 'تم تخطي المقدمة تلقائياً')
    }

    if (dur > 0 && nowTime > 2 && Date.now() - lastSaveRef.current > 4000) {
      lastSaveRef.current = Date.now()
      saveEpisodeProgress({
        dramaId: drama.id,
        episodeId: episode.id,
        episodeNumber: episode.number,
        currentTime: nowTime,
        duration: dur,
      })
    }
  }

  // Handle episode ended -> auto next countdown or end-of-series notice
  const handleEnded = useCallback(() => {
    setPlaying(false)
    const effectiveDuration =
      duration > 0
        ? duration
        : isYoutubeServer && ytReadyRef.current
          ? ytPlayerRef.current?.getDuration?.() || 0
          : 0
    if (effectiveDuration > 0) {
      saveEpisodeProgress({
        dramaId: drama.id,
        episodeId: episode.id,
        episodeNumber: episode.number,
        currentTime: effectiveDuration,
        duration: effectiveDuration,
      })
    }
    if (nextEpisode && settings.autoPlayNext) {
      setNextCountdown(5)
    } else if (!nextEpisode) {
      setSeriesEndedNotice(true)
    }
  }, [drama.id, duration, episode.id, episode.number, isYoutubeServer, nextEpisode, saveEpisodeProgress, settings.autoPlayNext])

  useEffect(() => {
    handleEndedRef.current = handleEnded
  }, [handleEnded])

  useEffect(() => {
    if (nextCountdown === null) return
    if (nextCountdown <= 0) {
      setNextCountdown(null)
      if (nextEpisode) switchToEpisode(nextEpisode, 'next')
      return
    }
    const timer = window.setTimeout(() => setNextCountdown((c) => (c === null ? null : c - 1)), 1000)
    return () => window.clearTimeout(timer)
  }, [nextCountdown, nextEpisode, switchToEpisode])

  // Auto-hide controls after 2.8s (within 2.5–3s) of inactivity during playback
  const wakeControls = useCallback(() => {
    setControlsVisible(true)
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current)
    hideTimerRef.current = window.setTimeout(() => {
      if (playing && openMenu === 'none') {
        setControlsVisible(false)
      }
    }, 2800)
  }, [openMenu, playing])

  useEffect(() => {
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current)
    if (playing && openMenu === 'none') {
      hideTimerRef.current = window.setTimeout(() => {
        setControlsVisible(false)
      }, 2800)
    } else {
      setControlsVisible(true)
    }
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current)
    }
  }, [openMenu, playing])

  const seekToTime = useCallback(
    (targetSeconds: number) => {
      const clamped = Math.max(0, duration > 0 ? Math.min(duration, targetSeconds) : targetSeconds)
      if (isYoutubeServer) {
        if (!ytReadyRef.current || !ytPlayerRef.current) return
        ytPlayerRef.current.seekTo(clamped, true)
        setCurrentTime(clamped)
        wakeControls()
        return
      }
      const video = videoRef.current
      if (!video) return
      video.currentTime = clamped
      setCurrentTime(clamped)
      wakeControls()
    },
    [duration, isYoutubeServer, wakeControls],
  )

  const togglePlay = useCallback(() => {
    if (isExternalIframeMode) return
    if (isYoutubeServer) {
      const player = ytPlayerRef.current
      if (!ytReadyRef.current || !player) return
      const state = player.getPlayerState?.()
      if (state === YT_PLAYER_STATE.PLAYING || state === YT_PLAYER_STATE.BUFFERING) {
        player.pauseVideo()
      } else {
        player.playVideo()
      }
      wakeControls()
      return
    }
    const video = videoRef.current
    if (!video) return
    if (video.paused) {
      video.play().catch(() => {
        setErrorMsg('اضغط زر التشغيل لبدء العرض أو بدّل السيرفر.')
      })
    } else {
      video.pause()
    }
    wakeControls()
  }, [isExternalIframeMode, isYoutubeServer, wakeControls])

  const seekBy = useCallback(
    (delta: number) => {
      if (isYoutubeServer) {
        const player = ytPlayerRef.current
        if (!ytReadyRef.current || !player) return
        const base = player.getCurrentTime?.() ?? currentTime
        const dur = player.getDuration?.() || duration
        const next = Math.max(0, dur > 0 ? Math.min(dur, base + delta) : base + delta)
        player.seekTo(next, true)
        setCurrentTime(next)
        wakeControls()
        return
      }
      const video = videoRef.current
      if (!video || !duration) return
      const next = Math.min(duration, Math.max(0, video.currentTime + delta))
      video.currentTime = next
      setCurrentTime(next)
      wakeControls()
    },
    [currentTime, duration, isYoutubeServer, wakeControls],
  )

  const toggleMute = useCallback(() => {
    const nextMuted = !muted
    if (isYoutubeServer) {
      const player = ytPlayerRef.current
      if (ytReadyRef.current && player) {
        if (nextMuted) player.mute()
        else player.unMute()
      }
      setMuted(nextMuted)
      return
    }
    const video = videoRef.current
    if (!video) return
    video.muted = nextMuted
    setMuted(nextMuted)
  }, [isYoutubeServer, muted])

  const handleVolumeChange = (val: number) => {
    setVolume(val)
    setMuted(val === 0)
    if (isYoutubeServer) {
      const player = ytPlayerRef.current
      if (ytReadyRef.current && player) {
        player.setVolume(Math.round(val * 100))
        if (val === 0) player.mute()
        else player.unMute()
      }
      return
    }
    const video = videoRef.current
    if (!video) return
    video.volume = val
    video.muted = val === 0
  }

  const lockLandscapeSafely = useCallback(() => {
    try {
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (mode: string) => Promise<void>
      }
      void orientation?.lock?.('landscape')?.catch(() => {})
    } catch {
      // Orientation lock is optional and unsupported on desktop browsers
    }
  }, [])

  const unlockOrientationSafely = useCallback(() => {
    try {
      screen.orientation?.unlock?.()
    } catch {
      // Ignore unsupported orientation unlock
    }
  }, [])

  // Auto-enter fullscreen cleanly on mount (falls back seamlessly to full-viewport CSS immersive mode)
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    if (!document.fullscreenElement && typeof el.requestFullscreen === 'function') {
      el.requestFullscreen()
        .then(() => {
          setIsFullscreen(true)
          lockLandscapeSafely()
        })
        .catch(() => {
          // Keep CSS full-viewport immersive mode when browser blocks programmatic fullscreen
          setIsImmersive(true)
        })
    }
    return () => {
      unlockOrientationSafely()
    }
  }, [lockLandscapeSafely, unlockOrientationSafely])

  // Prevent background page scrolling while player occupies the full viewport
  useEffect(() => {
    if (!isPlayerFullscreen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [isPlayerFullscreen])

  // Sync Android native Immersive Mode (hides status bar + gesture bar & extends into cutout)
  useEffect(() => {
    const syncNativeBars = (immersive: boolean) => {
      try {
        window.SinoDramaNative?.setImmersiveMode?.(immersive)
      } catch {
        // Not running inside Android WebView bridge
      }
      import('@capacitor/status-bar')
        .then(({ StatusBar }) => {
          if (immersive) {
            return StatusBar.hide()
          }
          return StatusBar.show()
        })
        .catch(() => {
          // Running in browser or plugin unavailable
        })
    }

    syncNativeBars(isPlayerFullscreen)
    return () => {
      syncNativeBars(false)
    }
  }, [isPlayerFullscreen])

  const toggleFullscreen = useCallback(async () => {
    const el = containerRef.current
    if (isPlayerFullscreen) {
      setIsImmersive(false)
      unlockOrientationSafely()
      if (document.fullscreenElement) {
        try {
          await document.exitFullscreen()
        } catch {
          // Ignore exit error
        }
      }
      return
    }

    setIsImmersive(true)
    if (!el || typeof el.requestFullscreen !== 'function') return
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen()
        lockLandscapeSafely()
      }
    } catch {
      // CSS immersive fullscreen remains active even if native requestFullscreen is blocked
    }
  }, [isPlayerFullscreen, lockLandscapeSafely, unlockOrientationSafely])

  const handleClosePlayer = useCallback(async () => {
    clearToasts()
    setIsImmersive(false)
    unlockOrientationSafely()
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen()
      } catch {
        // Ignore exit error
      }
    }
    onClose?.()
  }, [clearToasts, onClose, unlockOrientationSafely])

  useEffect(() => {
    setPlayerOpen(true)
    return () => {
      setPlayerOpen(false)
      clearToasts()
    }
  }, [clearToasts, setPlayerOpen])

  useEffect(() => {
    const onFs = () => {
      const nativeActive = Boolean(document.fullscreenElement)
      setIsFullscreen(nativeActive)
      if (!nativeActive) {
        unlockOrientationSafely()
      }
    }
    document.addEventListener('fullscreenchange', onFs)
    return () => document.removeEventListener('fullscreenchange', onFs)
  }, [unlockOrientationSafely])

  const togglePiP = async () => {
    if (isYoutubeServer) {
      notify('info', 'وضع صورة داخل صورة (PiP) غير متاح لمشغل YouTube المدمج')
      return
    }
    const video = videoRef.current
    if (!video) return
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture()
      } else if (document.pictureInPictureEnabled) {
        await video.requestPictureInPicture()
      } else {
        notify('warning', 'وضع صورة داخل صورة (PiP) غير مدعوم')
      }
    } catch {
      notify('warning', 'تعذر تفعيل وضع PiP الآن')
    }
  }

  const handleSelectQuality = (levelIndex: number) => {
    setSelectedLevel(levelIndex)
    if (hlsRef.current) {
      hlsRef.current.currentLevel = levelIndex
    }
    notify('info', levelIndex === -1 ? 'الجودة: تلقائي' : 'تم تغيير جودة البث')
  }

  const handleSelectYtQuality = (qualityId: string) => {
    setSelectedYtQuality(qualityId)
    if (ytReadyRef.current && ytPlayerRef.current) {
      try {
        ytPlayerRef.current.setPlaybackQuality(qualityId)
      } catch {
        // Ignore if YT prevents manual quality lock
      }
    }
    notify('info', `جودة YouTube: ${YT_QUALITY_LABELS[qualityId] ?? qualityId}`)
  }

  // Handle local SRT/VTT subtitle file upload
  const handleUploadSubtitle = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const buffer = await file.arrayBuffer()
      const decoded = decodeSubtitleBuffer(buffer)
      const cues = parseSubtitles(decoded)
      if (cues.length === 0) {
        notify('error', 'الملف لا يحتوي على سطور ترجمة صالحة')
        return
      }
      const id = `custom-sub-${Date.now()}`
      const format = file.name.toLowerCase().endsWith('.srt') ? 'srt' : 'vtt'
      setCustomTracks((prev) => [
        ...prev,
        {
          id,
          label: `${file.name.slice(0, 22)} (محلي)`,
          lang: 'ar',
          url: '',
          format,
          cues,
        },
      ])
      setActiveTrackId(id)
      notify('success', `تم تحميل الترجمة العربية (${cues.length} سطر)`)
    } catch {
      notify('error', 'تعذر قراءة ملف الترجمة')
    } finally {
      e.target.value = ''
    }
  }

  // Double-tap left/right gesture handling
  const handleSurfaceClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isExternalIframeMode) return
    const rect = e.currentTarget.getBoundingClientRect()
    const xRatio = (e.clientX - rect.left) / rect.width
    const side: 'left' | 'right' = xRatio < 0.5 ? 'left' : 'right'
    const now = Date.now()
    const prev = lastTapRef.current

    if (prev && prev.side === side && now - prev.time < 300) {
      // Double tap! In standard video timeline left = -10s, right = +10s
      const delta = side === 'right' ? 10 : -10
      seekBy(delta)
      setDoubleTapFeedback(side)
      window.setTimeout(() => setDoubleTapFeedback(null), 550)
      lastTapRef.current = null
    } else {
      lastTapRef.current = { time: now, side }
      togglePlay()
    }
  }

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return
      }
      if (e.key === ' ') {
        e.preventDefault()
        togglePlay()
      } else if (e.key === 'ArrowRight') {
        seekBy(10)
      } else if (e.key === 'ArrowLeft') {
        seekBy(-10)
      } else if (e.key.toLowerCase() === 'm') {
        toggleMute()
      } else if (e.key.toLowerCase() === 'f') {
        toggleFullscreen()
      } else if (e.key === 'Escape' && isImmersive && !document.fullscreenElement) {
        setIsImmersive(false)
        unlockOrientationSafely()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isImmersive, seekBy, toggleFullscreen, toggleMute, togglePlay, unlockOrientationSafely])

  // Active subtitle cue text for currentTime (adjusted by sync offset ±0.5s steps)
  const activeCueText = useMemo(() => {
    if (!activeTrackId || activeCues.length === 0) return ''
    const syncedTime = currentTime + subtitleOffset
    const cue = activeCues.find((c) => syncedTime >= c.start && syncedTime <= c.end)
    return cue?.text ?? ''
  }, [activeCues, activeTrackId, currentTime, subtitleOffset])

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0
  const bufferedPct = duration > 0 ? Math.min(100, (bufferedEnd / duration) * 100) : 0
  const allTracks = useMemo(() => [...episodeTracks, ...customTracks], [customTracks, episodeTracks])

  const currentFitIdx = FIT_MODES.findIndex((m) => m.id === videoFitMode)
  const currentFit = FIT_MODES[currentFitIdx] ?? FIT_MODES[0]
  const nextFit = FIT_MODES[(currentFitIdx + 1) % FIT_MODES.length]

  const renderFitModeButton = (compact = false) => (
    <button
      type="button"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        setVideoFitMode(nextFit.id)
        notify('info', nextFit.toast)
      }}
      className={`flex items-center gap-1 rounded-full font-bold backdrop-blur-md transition ${
        compact ? 'h-7 px-2.5 text-[10px]' : 'h-8 px-2.5 text-[11px]'
      } ${
        videoFitMode === 'contain'
          ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40'
          : 'bg-[#f5b301]/20 text-[#f5b301] ring-1 ring-[#f5b301]/45'
      }`}
      aria-label={`وضع العرض: ${currentFit.label} — اضغط للتبديل إلى ${nextFit.label}`}
      title={`وضع العرض: ${currentFit.label}`}
    >
      <Scan className="h-3.5 w-3.5 shrink-0" />
      <span className="whitespace-nowrap">
        <span className="sm:hidden">{currentFit.shortLabel}</span>
        <span className="hidden sm:inline">{currentFit.label}</span>
      </span>
    </button>
  )

  const stopCloseEvent = (e: React.SyntheticEvent) => {
    e.preventDefault()
    e.stopPropagation()
    e.nativeEvent?.stopImmediatePropagation?.()
  }

  const stopBackdropEvent = (e: React.SyntheticEvent) => {
    e.stopPropagation()
  }

  const handleCloseClick = (e: React.SyntheticEvent) => {
    stopCloseEvent(e)
    void handleClosePlayer()
  }

  return (
    <div
      className="pointer-events-auto w-full max-w-none space-y-3"
      onClick={stopBackdropEvent}
    >
      {/* Multi-server switcher bar (inline mode only; rendered inside top overlay in fullscreen) */}
      {!isPlayerFullscreen && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-y border-white/8 bg-[#15151d] px-3 py-2.5 sm:rounded-2xl sm:border sm:px-4">
          <div className="flex items-center gap-2 text-xs font-bold text-[#a3a3b5]">
            <Server className="h-4 w-4 text-[#e50914]" />
            <span>السيرفرات:</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {servers.map((srv, idx) => (
              <button
                key={srv.id}
                type="button"
                onClick={() => {
                  setServerIndex(idx)
                  setErrorMsg(null)
                  setPlaying(false)
                  setCurrentTime(0)
                  setDuration(0)
                  setBufferedEnd(0)
                }}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  idx === serverIndex
                    ? 'bg-[#e50914] text-white shadow-md shadow-[#e50914]/30'
                    : 'bg-white/6 text-[#d4d4e0] hover:bg-white/12 hover:text-white'
                }`}
              >
                {srv.name}
              </button>
            ))}
          </div>
          {onClose && (
            <button
              type="button"
              onMouseDown={stopCloseEvent}
              onMouseUp={stopCloseEvent}
              onPointerDown={stopCloseEvent}
              onPointerUp={stopCloseEvent}
              onTouchStart={stopCloseEvent}
              onTouchEnd={handleCloseClick}
              onClick={handleCloseClick}
              className="rounded-xl bg-white/6 p-1.5 text-[#a3a3b5] transition hover:bg-white/15 hover:text-white"
              aria-label="إغلاق المشغل"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      )}

      {/* Main video stage (pointer-events-auto captures all events so nothing reaches elements underneath) */}
      <div
        ref={containerRef}
        onClick={stopBackdropEvent}
        onMouseDown={stopBackdropEvent}
        onMouseUp={stopBackdropEvent}
        onPointerDown={stopBackdropEvent}
        onPointerUp={stopBackdropEvent}
        onMouseMove={wakeControls}
        onPointerMove={wakeControls}
        onTouchStart={(e) => {
          e.stopPropagation()
          wakeControls()
        }}
        onTouchEnd={stopBackdropEvent}
        onMouseLeave={() => playing && openMenu === 'none' && setControlsVisible(false)}
        className={`pointer-events-auto overflow-hidden bg-black ${
          isPlayerFullscreen
            ? 'fixed inset-0 z-[9999] m-0 flex h-dvh w-screen max-w-none flex-col justify-center rounded-none p-0'
            : 'relative m-0 w-full max-w-none bg-black p-0 sm:rounded-2xl sm:shadow-2xl sm:shadow-black/70 sm:ring-1 sm:ring-white/10'
        }`}
      >
        {isExternalIframeMode && activeServer ? (
          <div
            dir="ltr"
            className={`relative w-full max-w-none overflow-hidden bg-black ${
              isPlayerFullscreen ? 'h-full flex-1' : 'aspect-video'
            }`}
          >
            <iframe
              title={`${displayTitle} - ${episode.titleAr}`}
              src={activeServer.url}
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                border: 0,
                backgroundColor: '#000',
              }}
              referrerPolicy="strict-origin-when-cross-origin"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
              allowFullScreen
            />
            <div
              dir="rtl"
              onPointerDown={(e) => e.stopPropagation()}
              style={{
                paddingTop: isPlayerFullscreen ? 'max(env(safe-area-inset-top, 0px), 0.5rem)' : '0.5rem',
                paddingLeft: isPlayerFullscreen ? 'max(env(safe-area-inset-left, 0px), 0.75rem)' : '0.75rem',
                paddingRight: isPlayerFullscreen ? 'max(env(safe-area-inset-right, 0px), 0.75rem)' : '0.75rem',
              }}
              className="absolute inset-x-0 top-0 z-30 flex items-center justify-between gap-2 bg-gradient-to-b from-black/90 via-black/60 to-transparent pb-5 text-xs"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span className="h-2 w-2 shrink-0 rounded-full bg-[#e50914]" />
                <span className="truncate font-bold text-white drop-shadow">
                  {displayTitle} · {episode.titleAr}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {isPlayerFullscreen &&
                  servers.map((srv, idx) => (
                    <button
                      key={srv.id}
                      type="button"
                      onClick={() => {
                        setServerIndex(idx)
                        setErrorMsg(null)
                        setPlaying(false)
                        setCurrentTime(0)
                        setDuration(0)
                        setBufferedEnd(0)
                      }}
                      className={`rounded-full px-2.5 py-1 text-[10px] font-bold transition ${
                        idx === serverIndex
                          ? 'bg-[#e50914] text-white'
                          : 'bg-black/55 text-[#d4d4e0] ring-1 ring-white/15 hover:bg-white/20'
                      }`}
                    >
                      {srv.name}
                    </button>
                  ))}
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    void toggleFullscreen()
                  }}
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-black/55 text-white ring-1 ring-white/15 hover:bg-white/20"
                  aria-label={isPlayerFullscreen ? 'إنهاء ملء الشاشة' : 'ملء الشاشة'}
                >
                  {isPlayerFullscreen ? <Minimize className="h-3.5 w-3.5" /> : <Maximize className="h-3.5 w-3.5" />}
                </button>
                {onClose && (
                  <button
                    type="button"
                    onMouseDown={stopCloseEvent}
                    onMouseUp={stopCloseEvent}
                    onPointerDown={stopCloseEvent}
                    onPointerUp={stopCloseEvent}
                    onTouchStart={stopCloseEvent}
                    onTouchEnd={handleCloseClick}
                    onClick={handleCloseClick}
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-black/55 text-white ring-1 ring-white/15 hover:bg-[#e50914]"
                    aria-label="إغلاق المشغل"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div
            dir="ltr"
            className={`relative w-full max-w-none overflow-hidden bg-black ${
              isPlayerFullscreen ? 'h-full flex-1' : 'aspect-video'
            }`}
          >
            {/* Video / YouTube layer fills 100% of solid black container with zero layout shift */}
            {isYoutubeServer ? (
              youtubeVideoId ? (
                <iframe
                  key={`${episode.id}-${youtubeVideoId}-${ytRetryKey}`}
                  ref={ytIframeRef}
                  id={`yt-player-${episode.id}-${ytRetryKey}`}
                  src={youtubeEmbedUrl}
                  title={`${displayTitle} - ${episode.titleAr}`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                  style={{
                    position: 'absolute',
                    inset: 0,
                    display: 'block',
                    width: '100%',
                    height: '100%',
                    border: 0,
                    backgroundColor: '#000',
                    transformOrigin:
                      !isPlayerFullscreen || videoFitMode === 'contain'
                        ? 'center center'
                        : 'center 85%',
                    transform:
                      !isPlayerFullscreen || videoFitMode === 'contain'
                        ? 'none'
                        : 'scale(1.12)',
                  }}
                  className="bg-black transition-transform duration-300"
                />
              ) : null
            ) : (
              <video
                ref={videoRef}
                playsInline
                crossOrigin="anonymous"
                onLoadedMetadata={handleLoadedMetadata}
                onTimeUpdate={handleTimeUpdate}
                onPlay={() => setPlaying(true)}
                onPause={() => {
                  setPlaying(false)
                  if (duration > 0 && currentTime > 2) {
                    saveEpisodeProgress({
                      dramaId: drama.id,
                      episodeId: episode.id,
                      episodeNumber: episode.number,
                      currentTime,
                      duration,
                    })
                  }
                }}
                onWaiting={() => setLoading(true)}
                onCanPlay={() => setLoading(false)}
                onEnded={handleEnded}
                onError={() => {
                  setLoading(false)
                  setErrorMsg('تعذر تحميل الفيديو من هذا السيرفر. يرجى تجربة سيرفر آخر.')
                }}
                style={{
                  objectFit: videoFitMode === 'contain' ? 'contain' : 'cover',
                  objectPosition: videoFitMode === 'contain' ? 'center center' : 'center bottom',
                }}
                className="absolute inset-0 h-full w-full border-0 bg-black"
              />
            )}

            {/* Auto-hiding top overlay bar (floats over top edge so iframe height NEVER jumps or shrinks) */}
            <div
              dir="rtl"
              aria-hidden={!(controlsVisible || errorMsg || openMenu !== 'none')}
              onPointerDown={(e) => e.stopPropagation()}
              style={{
                paddingTop: isPlayerFullscreen ? 'max(env(safe-area-inset-top, 0px), 0.5rem)' : '0.5rem',
                paddingLeft: isPlayerFullscreen ? 'max(env(safe-area-inset-left, 0px), 0.75rem)' : '0.75rem',
                paddingRight: isPlayerFullscreen ? 'max(env(safe-area-inset-right, 0px), 0.75rem)' : '0.75rem',
              }}
              className={`absolute inset-x-0 top-0 z-30 flex flex-col gap-1.5 bg-gradient-to-b from-black/92 via-black/70 to-transparent pb-5 transition-opacity duration-200 ${
                controlsVisible || errorMsg || openMenu !== 'none'
                  ? 'visible opacity-100'
                  : 'invisible pointer-events-none opacity-0'
              }`}
            >
              {/* Row 1: Title (never crushed) + core navigation & player controls + Close (X) */}
              <div className="flex w-full min-w-0 items-center justify-between gap-2">
                <div className="min-w-0 flex-1 text-right">
                  <p className="truncate text-[10px] font-bold text-[#f5b301] drop-shadow sm:text-[11px]">
                    {displayTitle}
                  </p>
                  <p className="truncate text-xs font-extrabold text-white drop-shadow sm:text-sm">
                    {episode.titleAr}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
                  {/* In-player Previous / Next / Episodes Switcher */}
                  <button
                    type="button"
                    aria-disabled={!prevEpisode}
                    onClick={(e) => {
                      e.stopPropagation()
                      switchToEpisode(prevEpisode, 'prev')
                    }}
                    className={`flex h-7 shrink-0 items-center gap-1 rounded-full px-2 text-[10px] font-bold backdrop-blur-md transition ${
                      prevEpisode
                        ? 'bg-black/60 text-white ring-1 ring-white/15 hover:bg-white/20'
                        : 'cursor-not-allowed bg-black/35 text-white/35'
                    }`}
                    title={prevEpisode ? `السابقة: ${prevEpisode.titleAr}` : 'أول حلقة'}
                    aria-label="الحلقة السابقة"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                    <span className="hidden md:inline">السابقة</span>
                  </button>

                  <button
                    type="button"
                    aria-disabled={!nextEpisode}
                    onClick={(e) => {
                      e.stopPropagation()
                      switchToEpisode(nextEpisode, 'next')
                    }}
                    className={`flex h-7 shrink-0 items-center gap-1 rounded-full px-2 text-[10px] font-extrabold transition sm:px-2.5 ${
                      nextEpisode
                        ? 'bg-[#e50914] text-white shadow-sm shadow-[#e50914]/40 hover:bg-[#ff1f2b]'
                        : 'cursor-not-allowed bg-black/35 text-white/35'
                    }`}
                    title={nextEpisode ? `التالية: ${nextEpisode.titleAr}` : 'آخر حلقة متوفرة'}
                    aria-label="الحلقة التالية"
                  >
                    <span className="hidden sm:inline">الحلقة التالية</span>
                    <span className="sm:hidden">التالية</span>
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>

                  {drama.episodes.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        setOpenMenu((m) => (m === 'episodes' ? 'none' : 'episodes'))
                      }}
                      className={`flex h-7 shrink-0 items-center gap-1 rounded-full px-2 text-[10px] font-bold backdrop-blur-md transition ${
                        openMenu === 'episodes'
                          ? 'bg-[#f5b301] text-[#0b0b0f]'
                          : 'bg-black/60 text-white/95 ring-1 ring-white/15 hover:bg-white/20'
                      }`}
                      title="قائمة الحلقات"
                      aria-label="قائمة الحلقات"
                    >
                      <List className="h-3.5 w-3.5" />
                      <span className="hidden md:inline">الحلقات</span>
                    </button>
                  )}

                  {isYoutubeServer && (
                    <>
                      {renderFitModeButton(true)}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          setOpenMenu((m) => (m === 'subtitles' ? 'none' : 'subtitles'))
                        }}
                        className={`flex h-7 shrink-0 items-center gap-1 rounded-full px-2 text-[10px] font-bold backdrop-blur-md transition ${
                          openMenu === 'subtitles' || activeTrackId
                            ? 'bg-[#e50914]/35 text-[#f5b301] ring-1 ring-[#f5b301]/40'
                            : 'bg-black/60 text-white/95 ring-1 ring-white/15 hover:bg-white/20'
                        }`}
                        title="CC / الترجمة"
                        aria-label="CC / الترجمة"
                      >
                        <Captions className="h-3.5 w-3.5 shrink-0" />
                        <span>CC</span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          setOpenMenu((m) => (m === 'settings' ? 'none' : 'settings'))
                        }}
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full backdrop-blur-md transition ${
                          openMenu === 'settings'
                            ? 'bg-[#e50914] text-white'
                            : 'bg-black/60 text-white/95 ring-1 ring-white/15 hover:bg-white/20'
                        }`}
                        aria-label="إعدادات السرعة والجودة"
                        title="السرعة والجودة"
                      >
                        <Settings2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          void toggleFullscreen()
                        }}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-black/60 text-white/95 ring-1 ring-white/15 backdrop-blur-md transition hover:bg-white/20"
                        aria-label={isPlayerFullscreen ? 'إنهاء ملء الشاشة' : 'ملء الشاشة'}
                        title={isPlayerFullscreen ? 'إنهاء ملء الشاشة' : 'ملء الشاشة'}
                      >
                        {isPlayerFullscreen ? (
                          <Minimize className="h-3.5 w-3.5" />
                        ) : (
                          <Maximize className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </>
                  )}

                  {isPlayerFullscreen && onClose && (
                    <button
                      type="button"
                      onMouseDown={stopCloseEvent}
                      onMouseUp={stopCloseEvent}
                      onPointerDown={stopCloseEvent}
                      onPointerUp={stopCloseEvent}
                      onTouchStart={stopCloseEvent}
                      onTouchEnd={handleCloseClick}
                      onClick={handleCloseClick}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-black/70 text-white ring-1 ring-white/25 backdrop-blur-md transition hover:bg-[#e50914] sm:h-8 sm:w-8"
                      aria-label="إغلاق المشغل"
                      title="إغلاق المشغل"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Row 2: Compact fullscreen server chips (never crowds Row 1 controls) */}
              {isPlayerFullscreen && servers.length > 1 && (
                <div className="flex w-full items-center gap-1.5 overflow-x-auto pb-0.5">
                  {servers.map((srv, idx) => (
                    <button
                      key={srv.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        setServerIndex(idx)
                        setErrorMsg(null)
                        setPlaying(false)
                        setCurrentTime(0)
                        setDuration(0)
                        setBufferedEnd(0)
                      }}
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold backdrop-blur-md transition ${
                        idx === serverIndex
                          ? 'bg-[#e50914] text-white'
                          : 'bg-black/55 text-white/85 ring-1 ring-white/15 hover:bg-white/20 hover:text-white'
                      }`}
                    >
                      {srv.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Click / double-tap interaction layer (HTML5/HLS only so YouTube native clicks work cleanly) */}
            {!isYoutubeServer && (
              <div
                onClick={handleSurfaceClick}
                className="absolute inset-0 z-10 cursor-pointer select-none"
                aria-label="منطقة التحكم بالمشغل"
              />
            )}

            {/* Loading spinner (HTML5/HLS only — never overlap YouTube native spinner) */}
            {!isYoutubeServer && loading && !errorMsg && (
              <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-black/35">
                <div className="h-12 w-12 animate-spin rounded-full border-4 border-white/20 border-t-[#e50914]" />
              </div>
            )}

            {/* Double-tap seek feedback (HTML5/HLS only) */}
            {!isYoutubeServer && (
              <AnimatePresence>
                {doubleTapFeedback && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.7 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 1.2 }}
                    className={`pointer-events-none absolute top-1/2 z-20 flex -translate-y-1/2 flex-col items-center gap-1 rounded-full bg-black/65 px-5 py-3 text-white backdrop-blur-md ${
                      doubleTapFeedback === 'right' ? 'right-8' : 'left-8'
                    }`}
                  >
                    {doubleTapFeedback === 'right' ? (
                      <RotateCw className="h-6 w-6 text-[#f5b301]" />
                    ) : (
                      <RotateCcw className="h-6 w-6 text-[#f5b301]" />
                    )}
                    <span className="text-xs font-bold">
                      {doubleTapFeedback === 'right' ? '+10 ث' : '-10 ث'}
                    </span>
                  </motion.div>
                )}
              </AnimatePresence>
            )}

            {/* Big center play indicator (HTML5/HLS only — never overlap YouTube native play button) */}
            {!isYoutubeServer && !playing && !loading && !errorMsg && (
              <button
                type="button"
                onClick={togglePlay}
                aria-label="تشغيل الفيديو"
                className="absolute left-1/2 top-1/2 z-20 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[#e50914]/90 text-white shadow-2xl shadow-[#e50914]/50 backdrop-blur-md transition hover:scale-110"
              >
                <Play className="h-7 w-7 fill-white mr-[-3px]" />
              </button>
            )}

            {/* Customizable Arabic Subtitle Overlay (RTL, inside safe-area, above controls bar) */}
            {activeCueText && !errorMsg && (
              <div
                className="pointer-events-none absolute inset-x-0 z-20 flex justify-center transition-all duration-200"
                style={{
                  paddingLeft: 'max(env(safe-area-inset-left, 0px), 1rem)',
                  paddingRight: 'max(env(safe-area-inset-right, 0px), 1rem)',
                  bottom: isYoutubeServer
                    ? `calc(max(env(safe-area-inset-bottom, 0px), 0.5rem) + ${Math.max(58, settings.subtitleStyle.bottomOffset)}px)`
                    : controlsVisible
                      ? `calc(max(env(safe-area-inset-bottom, 0px), 0.5rem) + ${Math.max(88, settings.subtitleStyle.bottomOffset + 20)}px)`
                      : `calc(max(env(safe-area-inset-bottom, 0px), 0.5rem) + ${Math.max(12, settings.subtitleStyle.bottomOffset - 28)}px)`,
                }}
              >
                <p
                  dir="rtl"
                  className="max-w-[92%] whitespace-pre-line rounded-xl px-4 py-1.5 text-center font-bold leading-relaxed shadow-xl"
                  style={{
                    fontSize: `${settings.subtitleStyle.fontSize}px`,
                    color: settings.subtitleStyle.color,
                    backgroundColor: `rgba(8, 8, 12, ${settings.subtitleStyle.bgOpacity})`,
                    textShadow:
                      '0 2px 6px rgba(0,0,0,0.95), 0 0 2px rgba(0,0,0,0.95)',
                  }}
                >
                  {activeCueText}
                </p>
              </div>
            )}

            {/* Floating Skip Intro Button (upper-left corner so it NEVER overlaps bottom Arabic subtitles) */}
            <AnimatePresence>
              {showSkipIntro && !errorMsg && (
                <motion.button
                  type="button"
                  initial={{ opacity: 0, x: -16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -16 }}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    seekToTime(introEndSeconds)
                  }}
                  style={{
                    top:
                      controlsVisible || errorMsg || openMenu !== 'none'
                        ? `calc(max(env(safe-area-inset-top, 0px), 0.5rem) + ${
                            isPlayerFullscreen && servers.length > 1 ? '5.5rem' : '3.5rem'
                          })`
                        : 'max(env(safe-area-inset-top, 0px), 0.75rem)',
                    left: 'max(env(safe-area-inset-left, 0px), 0.75rem)',
                  }}
                  className="absolute z-40 flex items-center gap-2 rounded-xl border border-white/30 bg-black/80 px-3.5 py-2 text-xs font-extrabold text-white shadow-2xl backdrop-blur-md transition-[top,background-color,border-color] duration-200 hover:border-[#f5b301] hover:bg-[#e50914] sm:text-sm"
                >
                  <FastForward className="h-4 w-4 shrink-0 text-[#f5b301]" />
                  <span>تخطي المقدمة</span>
                </motion.button>
              )}
            </AnimatePresence>

            {/* Floating Next Episode prompt when approaching end of episode */}
            <AnimatePresence>
              {showNearEndNextPrompt && nextEpisode && !errorMsg && (
                <motion.div
                  dir="rtl"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 12 }}
                  style={{
                    bottom: isYoutubeServer
                      ? 'calc(max(env(safe-area-inset-bottom, 0px), 0.5rem) + 4.75rem)'
                      : 'calc(max(env(safe-area-inset-bottom, 0px), 0.5rem) + 5.5rem)',
                    left: 'max(env(safe-area-inset-left, 0px), 0.75rem)',
                  }}
                  className="absolute z-40 flex items-center gap-2 rounded-2xl border border-white/20 bg-black/85 px-3 py-2 shadow-2xl backdrop-blur-md"
                >
                  <button
                    type="button"
                    onClick={() => switchToEpisode(nextEpisode, 'next')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#e50914] px-3 py-1.5 text-xs font-extrabold text-white transition hover:bg-[#ff1f2b]"
                  >
                    <SkipForward className="h-3.5 w-3.5" />
                    <span>الحلقة التالية ({nextEpisode.number})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDismissedNextPrompt(true)}
                    aria-label="إخفاء"
                    className="rounded-lg p-1 text-white/60 transition hover:bg-white/10 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* End-of-Series Notice when last episode finishes */}
            <AnimatePresence>
              {seriesEndedNotice && !nextEpisode && (
                <motion.div
                  dir="rtl"
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-black/80 p-6 text-center backdrop-blur-md"
                >
                  <p className="text-xs font-bold text-[#f5b301]">نهاية المسلسل</p>
                  <h4 className="mt-1 text-lg font-extrabold text-white">
                    وصلت إلى آخر حلقة متوفرة
                  </h4>
                  <p className="mt-1.5 text-xs text-[#a3a3b5]">{displayTitle}</p>
                  <div className="mt-5 flex items-center gap-2.5">
                    {drama.episodes.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          setSeriesEndedNotice(false)
                          setOpenMenu('episodes')
                        }}
                        className="rounded-full bg-white/12 px-5 py-2 text-xs font-bold text-white hover:bg-white/20"
                      >
                        عرض الحلقات
                      </button>
                    )}
                    {onClose && (
                      <button
                        type="button"
                        onClick={handleCloseClick}
                        className="rounded-full bg-[#e50914] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#ff1f2b]"
                      >
                        إغلاق المشغل
                      </button>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Next Episode Auto-Play Countdown Overlay */}
            <AnimatePresence>
              {nextCountdown !== null && nextEpisode && (
                <motion.div
                  dir="rtl"
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-black/80 p-6 text-center backdrop-blur-md"
                >
                  <p className="text-xs font-bold text-[#f5b301]">التشغيل التلقائي</p>
                  <h4 className="mt-1 text-lg font-extrabold text-white">
                    {nextEpisode.titleAr}
                  </h4>
                  <p className="mt-2 text-sm text-[#a3a3b5]">
                    ستبدأ الحلقة التالية خلال{' '}
                    <span className="font-black text-[#e50914] tabular-nums">{nextCountdown}</span>{' '}
                    ثوانٍ
                  </p>
                  <div className="mt-5 flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => switchToEpisode(nextEpisode, 'next')}
                      className="inline-flex items-center gap-2 rounded-full bg-[#e50914] px-5 py-2.5 text-xs font-extrabold text-white hover:bg-[#ff1f2b]"
                    >
                      <Play className="h-4 w-4 fill-white" />
                      <span>تشغيل الآن</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setNextCountdown(null)}
                      className="rounded-full bg-white/12 px-5 py-2.5 text-xs font-bold text-white hover:bg-white/20"
                    >
                      إلغاء
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Error state overlay */}
            {errorMsg && (
              <div dir="rtl" className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#0b0b0f]/95 p-6 text-center">
                <span className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-[#e50914]/15 text-[#e50914]">
                  <AlertTriangle className="h-7 w-7" />
                </span>
                <p className="max-w-md text-sm font-bold text-white">{errorMsg}</p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null)
                      setServerIndex((prev) => (prev + 1) % Math.max(1, servers.length))
                    }}
                    className="inline-flex items-center gap-2 rounded-full bg-[#e50914] px-4 py-2 text-xs font-bold text-white hover:bg-[#ff1f2b]"
                  >
                    <Server className="h-3.5 w-3.5" />
                    <span>تجربة السيرفر التالي</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null)
                      if (isYoutubeServer) {
                        setYtRetryKey((k) => k + 1)
                      } else {
                        videoRef.current?.load()
                      }
                    }}
                    className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/20"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>إعادة المحاولة</span>
                  </button>
                </div>
              </div>
            )}

            {/* Quick Episodes Picker Popover inside player */}
            {openMenu === 'episodes' && (
              <div
                dir="rtl"
                onPointerDown={(e) => e.stopPropagation()}
                style={{
                  top: `calc(max(env(safe-area-inset-top, 0px), 0.5rem) + ${isPlayerFullscreen && servers.length > 1 ? '5.5rem' : '3.5rem'})`,
                  left: 'max(env(safe-area-inset-left, 0px), 0.75rem)',
                }}
                className="absolute z-[10010] max-h-[65vh] w-64 overflow-y-auto rounded-2xl border border-white/15 bg-[#15151d]/98 p-3 text-right shadow-2xl backdrop-blur-xl"
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-extrabold text-white">
                    حلقات المسلسل ({drama.episodes.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setOpenMenu('none')}
                    className="rounded-lg p-1 text-white/60 hover:bg-white/10 hover:text-white"
                    aria-label="إغلاق قائمة الحلقات"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="space-y-1">
                  {drama.episodes.map((ep) => {
                    const isCurrent = ep.id === episode.id
                    return (
                      <button
                        key={ep.id}
                        type="button"
                        onClick={() => switchToEpisode(ep, 'list')}
                        className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-bold transition ${
                          isCurrent
                            ? 'bg-[#e50914] text-white'
                            : 'bg-white/5 text-[#d4d4e0] hover:bg-white/12 hover:text-white'
                        }`}
                      >
                        <span className="truncate">{ep.titleAr}</span>
                        <span className="shrink-0 text-[10px] opacity-80 tabular-nums">
                          #{ep.number}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Subtle wake button for YouTube when separated header auto-hides */}
            {isYoutubeServer && !controlsVisible && !errorMsg && openMenu === 'none' && (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  wakeControls()
                }}
                style={{
                  top: 'max(env(safe-area-inset-top, 0px), 0.5rem)',
                  right: 'max(env(safe-area-inset-right, 0px), 0.5rem)',
                }}
                className="absolute z-[10000] flex h-8 items-center gap-1.5 rounded-full border border-white/15 bg-black/60 px-3 text-[11px] font-bold text-white/95 backdrop-blur-md transition hover:bg-black/85"
                aria-label="إظهار أدوات المشغل"
              >
                <Settings2 className="h-3.5 w-3.5 text-[#f5b301]" />
                <span>أدوات</span>
              </button>
            )}

            {/* Bottom controls overlay (HTML5/HLS only — YouTube uses its native bottom controls bar with zero overlap) */}
            {!isYoutubeServer && (
            <div
              dir="rtl"
              aria-hidden={!controlsVisible}
              style={
                controlsVisible
                  ? {
                      paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 0.5rem)',
                      paddingLeft: 'max(env(safe-area-inset-left, 0px), 0.75rem)',
                      paddingRight: 'max(env(safe-area-inset-right, 0px), 0.75rem)',
                    }
                  : { padding: 0 }
              }
              className={`absolute inset-x-0 bottom-0 z-30 bg-gradient-to-t from-black via-black/85 to-transparent transition-opacity duration-300 ${
                controlsVisible
                  ? 'visible pt-10 opacity-100'
                  : 'invisible pointer-events-none pt-0 opacity-0'
              }`}
            >
              {/* Timeline bar (LTR standard) */}
              <div
                className="player-ltr group relative mb-2 flex h-5 cursor-pointer items-center"
                onMouseMove={(e) => {
                  if (!duration) return
                  const rect = e.currentTarget.getBoundingClientRect()
                  const pct = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width))
                  setHoverPercent(pct * 100)
                  setHoverTime(pct * duration)
                }}
                onMouseLeave={() => setHoverTime(null)}
                onClick={(e) => {
                  if (!duration) return
                  const rect = e.currentTarget.getBoundingClientRect()
                  const pct = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width))
                  seekToTime(pct * duration)
                }}
              >
                {hoverTime !== null && (
                  <div
                    className="pointer-events-none absolute -top-7 -translate-x-1/2 rounded-md bg-black/90 px-2 py-0.5 text-[10px] font-bold text-white tabular-nums"
                    style={{ left: `${hoverPercent}%` }}
                  >
                    {formatTime(hoverTime)}
                  </div>
                )}
                <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-white/20 transition-all group-hover:h-2">
                  <div
                    className="absolute inset-y-0 left-0 bg-white/30"
                    style={{ width: `${bufferedPct}%` }}
                  />
                  <div
                    className="absolute inset-y-0 left-0 bg-[#e50914]"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <div
                  className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 rounded-full border-2 border-white bg-[#e50914] shadow-md transition-transform group-hover:scale-125"
                  style={{ left: `${progressPct}%` }}
                />
              </div>

              {/* Control buttons row */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-white">
                {/* Right group (in RTL): play/pause, seek, volume, time */}
                <div className="flex items-center gap-1 sm:gap-2">
                  <button
                    type="button"
                    onClick={togglePlay}
                    aria-label={playing ? 'إيقاف مؤقت' : 'تشغيل'}
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 transition hover:bg-[#e50914]"
                  >
                    {playing ? (
                      <Pause className="h-4 w-4 fill-white" />
                    ) : (
                      <Play className="h-4 w-4 fill-white mr-[-2px]" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => seekBy(10)}
                    aria-label="تقديم 10 ثوان"
                    className="hidden h-8 w-8 items-center justify-center rounded-full text-white/85 transition hover:bg-white/15 hover:text-white sm:flex"
                    title="تقديم 10 ثوانٍ"
                  >
                    <RotateCw className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => seekBy(-10)}
                    aria-label="ترجيع 10 ثوان"
                    className="hidden h-8 w-8 items-center justify-center rounded-full text-white/85 transition hover:bg-white/15 hover:text-white sm:flex"
                    title="ترجيع 10 ثوانٍ"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </button>

                  {/* Volume */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={toggleMute}
                      aria-label={muted ? 'إلغاء الكتم' : 'كتم الصوت'}
                      className="flex h-8 w-8 items-center justify-center rounded-full text-white/85 transition hover:bg-white/15 hover:text-white"
                    >
                      {muted || volume === 0 ? (
                        <VolumeX className="h-4 w-4 text-[#e50914]" />
                      ) : (
                        <Volume2 className="h-4 w-4" />
                      )}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={muted ? 0 : volume}
                      onChange={(e) => handleVolumeChange(Number.parseFloat(e.target.value))}
                      className="sino-range hidden w-16 sm:block"
                      aria-label="مستوى الصوت"
                    />
                  </div>

                  <span className="player-ltr px-1 text-[11px] font-bold text-white/85 tabular-nums sm:text-xs">
                    {formatTime(currentTime)} / {formatTime(duration)}
                  </span>
                </div>

                {/* Left group (in RTL): fit mode, subtitles, settings, PiP, fullscreen */}
                <div className="relative flex items-center gap-1 sm:gap-1.5">
                  {renderFitModeButton(false)}

                  <button
                    type="button"
                    onClick={() => setOpenMenu((m) => (m === 'subtitles' ? 'none' : 'subtitles'))}
                    className={`flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-bold transition ${
                      openMenu === 'subtitles' || activeTrackId
                        ? 'bg-[#e50914]/25 text-[#f5b301]'
                        : 'text-white/85 hover:bg-white/15'
                    }`}
                    title="CC / الترجمة"
                    aria-label="CC / الترجمة"
                  >
                    <Captions className="h-4 w-4 shrink-0" />
                    <span className="whitespace-nowrap">
                      CC<span className="hidden sm:inline"> / الترجمة</span>
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setOpenMenu((m) => (m === 'settings' ? 'none' : 'settings'))}
                    className={`flex h-8 w-8 items-center justify-center rounded-full transition ${
                      openMenu === 'settings'
                        ? 'bg-[#e50914] text-white'
                        : 'text-white/85 hover:bg-white/15'
                    }`}
                    aria-label="إعدادات السرعة والجودة"
                    title="السرعة والجودة"
                  >
                    <Settings2 className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={togglePiP}
                    className="hidden h-8 w-8 items-center justify-center rounded-full text-white/85 transition hover:bg-white/15 sm:flex"
                    aria-label="وضع صورة داخل صورة"
                    title="صورة داخل صورة (PiP)"
                  >
                    <PictureInPicture2 className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => void toggleFullscreen()}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-white/85 transition hover:bg-white/15"
                    aria-label={isPlayerFullscreen ? 'إنهاء ملء الشاشة' : 'ملء الشاشة'}
                    title={isPlayerFullscreen ? 'إنهاء ملء الشاشة' : 'ملء الشاشة'}
                  >
                    {isPlayerFullscreen ? (
                      <Minimize className="h-4 w-4" />
                    ) : (
                      <Maximize className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>
            )}

            {/* Shared Subtitles Menu Popover (positions top-left for YouTube, bottom-left for HTML5/HLS) */}
            {openMenu === 'subtitles' && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                style={{
                  left: 'max(env(safe-area-inset-left, 0px), 0.75rem)',
                  ...(isYoutubeServer
                    ? { top: `calc(max(env(safe-area-inset-top, 0px), 0.5rem) + ${isPlayerFullscreen && servers.length > 1 ? '5.5rem' : '3.5rem'})` }
                    : { bottom: 'calc(max(env(safe-area-inset-bottom, 0px), 0.5rem) + 4.75rem)' }),
                }}
                className="absolute z-[10010] max-h-[65vh] w-72 overflow-y-auto rounded-2xl border border-white/15 bg-[#15151d]/98 p-3.5 text-right shadow-2xl backdrop-blur-xl"
              >
                      <div className="mb-2.5 flex items-center justify-between">
                        <span className="text-xs font-extrabold text-white">CC / الترجمة العربية</span>
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#e50914]/20 px-2 py-1 text-[10px] font-bold text-[#ff7b82] hover:bg-[#e50914]/35"
                        >
                          <Upload className="h-3 w-3" />
                          <span>ملف SRT / VTT</span>
                        </button>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept=".vtt,.srt,text/vtt,application/x-subrip"
                          className="hidden"
                          onChange={handleUploadSubtitle}
                        />
                      </div>

                      <div className="mb-3 space-y-1">
                        <button
                          type="button"
                          onClick={() => setActiveTrackId(null)}
                          className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                            !activeTrackId ? 'bg-white/15 text-white' : 'text-[#a3a3b5] hover:bg-white/5'
                          }`}
                        >
                          <span>إيقاف الترجمة</span>
                          {!activeTrackId && <Check className="h-3.5 w-3.5 text-[#f5b301]" />}
                        </button>
                        {allTracks.map((tr) => (
                          <button
                            key={tr.id}
                            type="button"
                            onClick={() => setActiveTrackId(tr.id)}
                            className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                              activeTrackId === tr.id
                                ? 'bg-[#e50914]/25 text-white'
                                : 'text-[#a3a3b5] hover:bg-white/5'
                            }`}
                          >
                            <span className="truncate">{tr.label}</span>
                            {activeTrackId === tr.id && (
                              <Check className="h-3.5 w-3.5 shrink-0 text-[#f5b301]" />
                            )}
                          </button>
                        ))}
                      </div>

                      <div className="space-y-2.5 border-t border-white/10 pt-2.5 text-[11px]">
                        {/* Font Size Presets (صغير / متوسط / كبير) */}
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[#a3a3b5]">حجم الخط</span>
                            <span className="font-bold text-white tabular-nums">
                              {settings.subtitleStyle.fontSize}px
                            </span>
                          </div>
                          <div className="grid grid-cols-3 gap-1.5">
                            {SUB_SIZE_PRESETS.map((preset) => (
                              <button
                                key={preset.label}
                                type="button"
                                onClick={() => updateSubtitleStyle({ fontSize: preset.size })}
                                className={`rounded-lg py-1 text-[11px] font-bold transition ${
                                  settings.subtitleStyle.fontSize === preset.size
                                    ? 'bg-[#f5b301] text-[#0b0b0f]'
                                    : 'bg-white/6 text-[#d4d4e0] hover:bg-white/12'
                                }`}
                              >
                                {preset.label}
                              </button>
                            ))}
                          </div>
                          <input
                            type="range"
                            min={14}
                            max={34}
                            value={settings.subtitleStyle.fontSize}
                            onChange={(e) =>
                              updateSubtitleStyle({ fontSize: Number.parseInt(e.target.value, 10) })
                            }
                            className="sino-range gold-range w-full"
                          />
                        </div>

                        {/* Sync Offset Adjustment (±0.5s) */}
                        <div className="space-y-1.5 border-t border-white/10 pt-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[#a3a3b5]">تزامن الترجمة</span>
                            <div className="flex items-center gap-1.5">
                              <span
                                dir="ltr"
                                className={`font-bold tabular-nums ${
                                  subtitleOffset === 0 ? 'text-white' : 'text-[#f5b301]'
                                }`}
                              >
                                {subtitleOffset > 0 ? `+${subtitleOffset.toFixed(1)}` : subtitleOffset.toFixed(1)}s
                              </span>
                              {subtitleOffset !== 0 && (
                                <button
                                  type="button"
                                  onClick={() => setSubtitleOffset(0)}
                                  className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-white hover:bg-white/20"
                                >
                                  إعادة
                                </button>
                              )}
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setSubtitleOffset((prev) => Math.round((prev - 0.5) * 10) / 10)
                              }
                              className="rounded-lg bg-white/8 py-1.5 text-[11px] font-bold text-white transition hover:bg-white/15"
                            >
                              تأخير -0.5 ث
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setSubtitleOffset((prev) => Math.round((prev + 0.5) * 10) / 10)
                              }
                              className="rounded-lg bg-white/8 py-1.5 text-[11px] font-bold text-white transition hover:bg-white/15"
                            >
                              تقديم +0.5 ث
                            </button>
                          </div>
                        </div>

                        <div className="flex items-center justify-between">
                          <span className="text-[#a3a3b5]">شفافية الخلفية</span>
                          <span className="font-bold text-white tabular-nums">
                            {Math.round(settings.subtitleStyle.bgOpacity * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={settings.subtitleStyle.bgOpacity}
                          onChange={(e) =>
                            updateSubtitleStyle({ bgOpacity: Number.parseFloat(e.target.value) })
                          }
                          className="sino-range gold-range w-full"
                        />

                        <div className="flex items-center justify-between">
                          <span className="text-[#a3a3b5]">موقع الترجمة</span>
                          <span className="font-bold text-white tabular-nums">
                            {settings.subtitleStyle.bottomOffset}px
                          </span>
                        </div>
                        <input
                          type="range"
                          min={20}
                          max={140}
                          value={settings.subtitleStyle.bottomOffset}
                          onChange={(e) =>
                            updateSubtitleStyle({
                              bottomOffset: Number.parseInt(e.target.value, 10),
                            })
                          }
                          className="sino-range gold-range w-full"
                        />

                        <div className="flex items-center justify-between pt-1">
                          <span className="text-[#a3a3b5]">لون النص</span>
                          <div className="flex items-center gap-1.5">
                            {SUB_COLORS.map((hex) => (
                              <button
                                key={hex}
                                type="button"
                                onClick={() => updateSubtitleStyle({ color: hex })}
                                className={`h-5 w-5 rounded-full border-2 transition ${
                                  settings.subtitleStyle.color === hex
                                    ? 'scale-110 border-[#e50914]'
                                    : 'border-white/30'
                                }`}
                                style={{ backgroundColor: hex }}
                                aria-label={`لون ${hex}`}
                              />
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Settings Menu Popover (Speed + Quality + Autoplay) */}
                  {openMenu === 'settings' && (
                    <div
                      onPointerDown={(e) => e.stopPropagation()}
                      style={{
                        left: 'max(env(safe-area-inset-left, 0px), 0.75rem)',
                        ...(isYoutubeServer
                          ? { top: `calc(max(env(safe-area-inset-top, 0px), 0.5rem) + ${isPlayerFullscreen && servers.length > 1 ? '5.5rem' : '3.5rem'})` }
                          : { bottom: 'calc(max(env(safe-area-inset-bottom, 0px), 0.5rem) + 4.75rem)' }),
                      }}
                      className="absolute z-[10010] w-64 rounded-2xl border border-white/15 bg-[#15151d]/98 p-3.5 text-right shadow-2xl backdrop-blur-xl"
                    >
                      <p className="mb-2 text-xs font-extrabold text-white">سرعة التشغيل</p>
                      <div className="mb-3 grid grid-cols-3 gap-1.5">
                        {SPEED_OPTIONS.map((spd) => (
                          <button
                            key={spd}
                            type="button"
                            onClick={() => setPlaybackRate(spd)}
                            className={`rounded-lg py-1 text-xs font-bold tabular-nums transition ${
                              playbackRate === spd
                                ? 'bg-[#e50914] text-white'
                                : 'bg-white/6 text-[#a3a3b5] hover:bg-white/12 hover:text-white'
                            }`}
                          >
                            {spd}x
                          </button>
                        ))}
                      </div>

                      <p className="mb-2 text-xs font-extrabold text-white">الجودة</p>
                      {hlsLevels.length > 0 ? (
                        <div className="mb-3 flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleSelectQuality(-1)}
                            className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                              selectedLevel === -1
                                ? 'bg-[#f5b301] text-[#0b0b0f]'
                                : 'bg-white/6 text-[#a3a3b5] hover:bg-white/12'
                            }`}
                          >
                            تلقائي
                          </button>
                          {hlsLevels.map((lvl) => (
                            <button
                              key={lvl.index}
                              type="button"
                              onClick={() => handleSelectQuality(lvl.index)}
                              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                                selectedLevel === lvl.index
                                  ? 'bg-[#f5b301] text-[#0b0b0f]'
                                  : 'bg-white/6 text-[#a3a3b5] hover:bg-white/12'
                              }`}
                            >
                              {lvl.label}
                            </button>
                          ))}
                        </div>
                      ) : ytQualities.length > 0 ? (
                        <div className="mb-3 flex flex-wrap gap-1.5">
                          {ytQualities.map((q) => (
                            <button
                              key={q.id}
                              type="button"
                              onClick={() => handleSelectYtQuality(q.id)}
                              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                                selectedYtQuality === q.id
                                  ? 'bg-[#f5b301] text-[#0b0b0f]'
                                  : 'bg-white/6 text-[#a3a3b5] hover:bg-white/12'
                              }`}
                            >
                              {q.label}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <p className="mb-3 text-[11px] text-[#a3a3b5]">
                          {isYoutubeServer
                            ? 'تلقائية عبر YouTube Player API'
                            : activeServer?.quality || 'جودة أصلية مباشرة'}
                        </p>
                      )}

                      <div className="space-y-2 border-t border-white/10 pt-2.5">
                        <label className="flex cursor-pointer items-center justify-between text-xs font-semibold text-[#d4d4e0]">
                          <span>تخطي المقدمة تلقائياً</span>
                          <input
                            type="checkbox"
                            checked={settings.skipIntroAuto}
                            onChange={(e) => updateSettings({ skipIntroAuto: e.target.checked })}
                            className="h-4 w-4 accent-[#f5b301]"
                          />
                        </label>
                        <label className="flex cursor-pointer items-center justify-between text-xs font-semibold text-[#d4d4e0]">
                          <span>تشغيل الحلقة التالية تلقائياً</span>
                          <input
                            type="checkbox"
                            checked={settings.autoPlayNext}
                            onChange={(e) => updateSettings({ autoPlayNext: e.target.checked })}
                            className="h-4 w-4 accent-[#e50914]"
                          />
                        </label>
                      </div>
                    </div>
                  )}
          </div>
        )}
      </div>

      {/* Episode Navigation Footer (inline mode) */}
      {!isPlayerFullscreen && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/8 bg-[#15151d] px-4 py-3">
        <button
          type="button"
          disabled={!prevEpisode}
          onClick={() => switchToEpisode(prevEpisode, 'prev')}
          className="inline-flex items-center gap-1.5 rounded-xl bg-white/6 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-white/12 disabled:cursor-not-allowed disabled:opacity-35"
        >
          <ChevronRight className="h-4 w-4" />
          <span>الحلقة السابقة</span>
        </button>

        <div className="flex items-center gap-2 text-xs font-bold text-[#a3a3b5]">
          <SkipForward className="h-4 w-4 text-[#f5b301]" />
          <span className="text-white">{episode.titleAr}</span>
        </div>

        <button
          type="button"
          disabled={!nextEpisode}
          onClick={() => switchToEpisode(nextEpisode, 'next')}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#e50914] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#ff1f2b] disabled:cursor-not-allowed disabled:opacity-35"
        >
          <span>الحلقة التالية</span>
          <ChevronLeft className="h-4 w-4" />
        </button>
        </div>
      )}
    </div>
  )
}
