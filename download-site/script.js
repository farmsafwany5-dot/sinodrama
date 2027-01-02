/**
 * Sino Drama — Download Landing Page Script
 * Edit CONFIG below to customize the Web App (PWA) URL or GitHub repo.
 */
const CONFIG = {
  githubRepo: 'farmsafwany5-dot/sinodrama',
  fallbackApkUrl:
    'https://github.com/farmsafwany5-dot/sinodrama/releases/latest/download/SinoDrama.apk',
  webAppUrl: 'https://sinodrama-46390023677.europe-west2.run.app',
  apkAssetName: 'SinoDrama.apk',
}

function formatFileSizeMB(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return ''
  const mb = bytes / (1024 * 1024)
  return `${mb.toFixed(1)} MB`
}

function formatArabicDate(isoDate) {
  const date = new Date(isoDate)
  if (Number.isNaN(date.getTime())) return ''
  try {
    return date.toLocaleDateString('ar-EG-u-nu-latn', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })
  } catch {
    return date.toISOString().slice(0, 10)
  }
}

/* ============================================================
   1. Dynamic GitHub Release Info (Version, Date, File Size)
   ============================================================ */
async function loadLatestReleaseInfo() {
  const badgeText = document.getElementById('releaseBadgeText')
  const apkMeta = document.getElementById('apkMeta')
  const apkLinks = document.querySelectorAll('[data-apk-link]')

  // Set configured Web App URL
  const webBtn = document.getElementById('webAppBtn')
  if (webBtn && CONFIG.webAppUrl) {
    webBtn.href = CONFIG.webAppUrl
  }

  // Fallback immediately visible if API is unreachable
  const applyFallback = () => {
    if (badgeText) {
      badgeText.textContent = 'أحدث إصدار جاهز للأندرويد · تحديث مستمر'
    }
    if (apkMeta) {
      apkMeta.textContent = 'تحميل مباشر من GitHub Releases · مجاني بالكامل'
    }
  }

  try {
    const apiUrl = `https://api.github.com/repos/${CONFIG.githubRepo}/releases/latest`
    const res = await fetch(apiUrl, {
      headers: { Accept: 'application/vnd.github+json' },
    })
    if (!res.ok) throw new Error(`GitHub API ${res.status}`)

    const data = await res.json()
    const tag = (data.tag_name || 'latest').trim()
    const assets = Array.isArray(data.assets) ? data.assets : []
    const apkAsset =
      assets.find((a) => a.name === CONFIG.apkAssetName) ||
      assets.find((a) => typeof a.name === 'string' && a.name.toLowerCase().endsWith('.apk'))

    const updatedIso = apkAsset?.updated_at || data.published_at || data.created_at
    const formattedDate = updatedIso ? formatArabicDate(updatedIso) : ''
    const sizeText = apkAsset?.size ? formatFileSizeMB(apkAsset.size) : ''

    if (badgeText) {
      const versionLabel = tag === 'latest' ? 'الإصدار الأحدث' : `الإصدار ${tag}`
      badgeText.textContent = formattedDate
        ? `${versionLabel} · آخر تحديث: ${formattedDate}`
        : `${versionLabel} · جاهز للتحميل`
    }

    if (apkMeta) {
      apkMeta.textContent = sizeText
        ? `حجم الملف: ${sizeText} · Android 8.0+ · تحميل مباشر وآمن`
        : 'تحميل مباشر من GitHub Releases · Android 8.0+'
    }

    const downloadUrl = apkAsset?.browser_download_url || CONFIG.fallbackApkUrl
    apkLinks.forEach((link) => {
      link.setAttribute('href', downloadUrl)
    })
  } catch {
    applyFallback()
  }
}

/* ============================================================
   2. Navbar Scroll Effect & Mobile Drawer
   ============================================================ */
function setupNavbar() {
  const navbar = document.getElementById('navbar')
  const toggle = document.getElementById('menuToggle')
  const drawer = document.getElementById('mobileDrawer')

  const onScroll = () => {
    if (!navbar) return
    navbar.classList.toggle('scrolled', window.scrollY > 18)
  }
  window.addEventListener('scroll', onScroll, { passive: true })
  onScroll()

  if (toggle && drawer) {
    toggle.addEventListener('click', () => {
      const expanded = toggle.getAttribute('aria-expanded') === 'true'
      toggle.setAttribute('aria-expanded', String(!expanded))
      drawer.hidden = expanded
    })

    drawer.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => {
        toggle.setAttribute('aria-expanded', 'false')
        drawer.hidden = true
      })
    })
  }
}

/* ============================================================
   3. Interactive FAQ Accordion
   ============================================================ */
function setupAccordion() {
  const items = document.querySelectorAll('.faq-item')
  items.forEach((item) => {
    const trigger = item.querySelector('.faq-trigger')
    const panel = item.querySelector('.faq-panel')
    if (!trigger || !panel) return

    trigger.addEventListener('click', () => {
      const isOpen = item.classList.contains('open')

      // Close sibling items for clean focus
      items.forEach((other) => {
        if (other !== item) {
          other.classList.remove('open')
          const ot = other.querySelector('.faq-trigger')
          const op = other.querySelector('.faq-panel')
          if (ot) ot.setAttribute('aria-expanded', 'false')
          if (op) op.hidden = true
        }
      })

      item.classList.toggle('open', !isOpen)
      trigger.setAttribute('aria-expanded', String(!isOpen))
      panel.hidden = isOpen
    })
  })
}

/* ============================================================
   4. Friendly Toast & Share / Copy Link Button
   ============================================================ */
let toastTimer = null
function showToast(message) {
  const toast = document.getElementById('toast')
  const toastText = document.getElementById('toastText')
  if (!toast || !toastText) return

  toastText.textContent = message
  toast.hidden = false
  if (toastTimer) window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => {
    toast.hidden = true
  }, 2600)
}

function setupCopyLink() {
  const btn = document.getElementById('copyLinkBtn')
  if (!btn) return

  btn.addEventListener('click', async () => {
    const url = window.location.href
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(url)
      } else {
        const temp = document.createElement('textarea')
        temp.value = url
        temp.style.position = 'fixed'
        temp.style.opacity = '0'
        document.body.appendChild(temp)
        temp.select()
        document.execCommand('copy')
        document.body.removeChild(temp)
      }
      showToast('تم نسخ رابط الصفحة بنجاح')
    } catch {
      showToast('تعذّر النسخ تلقائياً، يمكنك نسخ الرابط من شريط العنوان')
    }
  })
}

/* ============================================================
   5. Smooth Scroll Reveal Observer
   ============================================================ */
function setupReveal() {
  const els = document.querySelectorAll('.reveal')
  if (!('IntersectionObserver' in window)) {
    els.forEach((el) => el.classList.add('visible'))
    return
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible')
          observer.unobserve(entry.target)
        }
      })
    },
    { threshold: 0.12, rootMargin: '0px 0px -30px 0px' },
  )

  els.forEach((el) => observer.observe(el))
}

document.addEventListener('DOMContentLoaded', () => {
  setupNavbar()
  setupAccordion()
  setupCopyLink()
  setupReveal()
  void loadLatestReleaseInfo()
})
