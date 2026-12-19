import { useEffect, useRef, useState } from 'react'
import { useSeason } from '../context/DarkModeContext'

const LEAF_COLORS = ['#d97706', '#b45309', '#dc2626', '#ea580c', '#ca8a04', '#9a3412']
const CARD_SELECTOR = '.card, .card-clay'
const EXCLUDED_TAGS = new Set(['BUTTON', 'A', 'INPUT', 'SELECT', 'TEXTAREA'])
const BIN_WIDTH = 6
const MAX_BOTTOM_HEIGHT = 32
const MAX_CARD_HEIGHT = 12
const PUFF_POOL_SIZE = 160

function windNoise(t, seed) {
  return (
    Math.sin(t * 0.55 + seed) * 0.55 +
    Math.sin(t * 1.3 + seed * 2.1) * 0.3 +
    Math.sin(t * 2.4 + seed * 0.7) * 0.15
  )
}

function createSoftSprite(size, innerAlpha) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')
  const r = size / 2
  const g = ctx.createRadialGradient(r, r, 0, r, r, r)
  g.addColorStop(0, `rgba(255, 255, 255, ${innerAlpha})`)
  g.addColorStop(0.45, `rgba(244, 249, 255, ${innerAlpha * 0.55})`)
  g.addColorStop(1, 'rgba(255, 255, 255, 0)')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(r, r, r, 0, Math.PI * 2)
  ctx.fill()
  return c
}

// Crisp, semi-translucent snow crystal sprite for splash particles
// Inner 50% is crisp white (0.75 alpha), feathering smoothly to 0 in outer 50%
function createCrispSplashSprite(size) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')
  const r = size / 2
  const g = ctx.createRadialGradient(r, r, 0, r, r, r)
  g.addColorStop(0, 'rgba(255, 255, 255, 0.75)')
  g.addColorStop(0.5, 'rgba(255, 255, 255, 0.75)')
  g.addColorStop(1, 'rgba(255, 255, 255, 0)')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(r, r, r, 0, Math.PI * 2)
  ctx.fill()
  return c
}

function drawLeaf(ctx, x, y, size, rotation, scaleX, color, opacity) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rotation)
  ctx.scale(scaleX, 1)
  ctx.globalAlpha = opacity
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(0, size)
  ctx.bezierCurveTo(-size * 0.85, size * 0.55, -size * 0.95, -size * 0.25, -size * 0.32, -size * 0.7)
  ctx.quadraticCurveTo(0, -size * 1.08, size * 0.32, -size * 0.7)
  ctx.bezierCurveTo(size * 0.95, -size * 0.25, size * 0.85, size * 0.55, 0, size)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = 'rgba(55, 18, 4, 0.4)'
  ctx.lineWidth = 0.7
  ctx.beginPath()
  ctx.moveTo(0, size * 1.25)
  ctx.lineTo(0, -size * 0.7)
  ctx.stroke()
  ctx.restore()
}

function relaxHeightmap(bins) {
  for (let i = 1; i < bins.length - 1; i++) {
    bins[i] = bins[i - 1] * 0.22 + bins[i] * 0.56 + bins[i + 1] * 0.22
  }
}

// Pre-seed a soft, rolling 12–22px snow bank immediately on Winter activation
function createSeededBottomBins(width) {
  const count = Math.ceil(width / BIN_WIDTH) + 1
  return Array.from({ length: count }, (_, i) => {
    const t = i / Math.max(1, count - 1)
    return (
      15 +
      Math.sin(t * Math.PI * 3.5 + 0.4) * 4 +
      Math.sin(t * Math.PI * 9.0 + 1.2) * 2.2
    )
  })
}

// High-contrast bottom viewport snow drift rendered strictly in CSS pixel coords
function drawBottomSnowPile(ctx, vw, vh, bins, scale, opacity) {
  if (opacity <= 0.01 || scale <= 0.01) return
  relaxHeightmap(bins)

  ctx.save()
  ctx.shadowColor = `rgba(148, 163, 184, ${0.35 * opacity})`
  ctx.shadowBlur = 10
  ctx.shadowOffsetY = -2

  ctx.beginPath()
  ctx.moveTo(0, vh + 2)
  for (let i = 0; i < bins.length; i++) {
    const x = i * BIN_WIDTH
    const y = vh - bins[i] * scale
    if (i === 0) ctx.lineTo(x, y)
    else {
      const px = (i - 1) * BIN_WIDTH
      const py = vh - bins[i - 1] * scale
      ctx.quadraticCurveTo(px, py, (px + x) * 0.5, (py + y) * 0.5)
    }
  }
  ctx.lineTo(vw, vh + 2)
  ctx.closePath()
  ctx.fillStyle = `rgba(248, 250, 252, ${0.96 * opacity})`
  ctx.fill()

  // Crisp bright white 2px top rim highlight
  ctx.shadowBlur = 0
  ctx.shadowOffsetY = 0
  ctx.beginPath()
  for (let i = 0; i < bins.length; i++) {
    const x = i * BIN_WIDTH
    const y = vh - bins[i] * scale
    if (i === 0) ctx.moveTo(x, y)
    else {
      const px = (i - 1) * BIN_WIDTH
      const py = vh - bins[i - 1] * scale
      ctx.quadraticCurveTo(px, py, (px + x) * 0.5, (py + y) * 0.5)
    }
  }
  ctx.strokeStyle = `rgba(255, 255, 255, ${opacity})`
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.restore()
}

// Snow cap drawn STRICTLY ABOVE rect.top, hugging outer border-radius arcs
// Contour-parallel snow cap: radially offsets outward from corner centers
// and tapers thickness to 0px using a cosine ease along both curved corners
function drawCardSnowCap(ctx, rect, rL, rR, bins, scale, opacity) {
  if (scale <= 0.01 || opacity <= 0.01) return
  const x = rect.left
  const y = rect.top
  const w = rect.width
  const cL = Math.min(rL, w / 2, rect.height / 2)
  const cR = Math.min(rR, w / 2, rect.height / 2)
  const steps = 10

  // Edge heights at the left and right ends of the flat top section
  const hLeftEdge = (bins[0] || 0) * scale
  const hRightEdge = (bins[bins.length - 1] || 0) * scale

  // Corner arc centers
  const lcX = x + cL
  const lcY = y + cL
  const rcX = x + w - cR
  const rcY = y + cR

  const startAngleL = -Math.PI + (15 * Math.PI) / 180 // -165° on left curve
  const endAngleL = -Math.PI / 2                      // -90° at top edge
  const startAngleR = -Math.PI / 2                    // -90° at top edge
  const endAngleR = -(15 * Math.PI) / 180             // -15° on right curve

  ctx.save()
  ctx.shadowColor = `rgba(15, 23, 42, ${0.15 * opacity})`
  ctx.shadowBlur = 4
  ctx.shadowOffsetY = 2

  ctx.beginPath()

  // 1. Inner/bottom contour along the card's outer top edge (left curve -> flat top -> right curve)
  if (cL > 0) {
    for (let i = 0; i <= steps; i++) {
      const a = startAngleL + (endAngleL - startAngleL) * (i / steps)
      const px = lcX + cL * Math.cos(a)
      const py = lcY + cL * Math.sin(a)
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
  } else {
    ctx.moveTo(x, y)
  }

  ctx.lineTo(x + w - cR, y)

  if (cR > 0) {
    for (let i = 1; i <= steps; i++) {
      const a = startAngleR + (endAngleR - startAngleR) * (i / steps)
      ctx.lineTo(rcX + cR * Math.cos(a), rcY + cR * Math.sin(a))
    }
  }

  // 2. Outer/top contour returning right -> left along corner normals with cosine taper to 0px
  if (cR > 0) {
    for (let i = steps; i >= 0; i--) {
      const t = i / steps // 0 at top (-90°), 1 at outer side (-15°)
      const a = startAngleR + (endAngleR - startAngleR) * t
      const h = hRightEdge * Math.cos(t * (Math.PI / 2))
      ctx.lineTo(rcX + (cR + h) * Math.cos(a), rcY + (cR + h) * Math.sin(a))
    }
  } else {
    ctx.lineTo(x + w, y - hRightEdge)
  }

  // Flat top section with gentle organic wave from the per-card heightmap
  const flatW = Math.max(1, w - cL - cR)
  for (let i = bins.length - 1; i >= 0; i--) {
    const px = x + cL + (i / (bins.length - 1)) * flatW
    const py = y - bins[i] * scale
    ctx.lineTo(px, py)
  }

  if (cL > 0) {
    for (let i = steps; i >= 0; i--) {
      const t = 1 - i / steps // 0 at top (-90°), 1 at outer side (-165°)
      const a = startAngleL + (endAngleL - startAngleL) * (i / steps)
      const h = hLeftEdge * Math.cos(t * (Math.PI / 2))
      ctx.lineTo(lcX + (cL + h) * Math.cos(a), lcY + (cL + h) * Math.sin(a))
    }
  } else {
    ctx.lineTo(x, y - hLeftEdge)
  }

  ctx.closePath()

  const grad = ctx.createLinearGradient(0, y - MAX_CARD_HEIGHT * scale, 0, y + 4)
  grad.addColorStop(0, `rgba(255, 255, 255, ${0.98 * opacity})`)
  grad.addColorStop(1, `rgba(226, 232, 240, ${0.95 * opacity})`)
  ctx.fillStyle = grad
  ctx.fill()
  ctx.restore()
}

// Strict structural card filter (excludes buttons, links, inputs, nav/header items)
function isEligibleCard(el) {
  if (EXCLUDED_TAGS.has(el.tagName)) return false
  if (el.getAttribute('role') === 'button') return false
  if (el.closest('nav, header')) return false
  const rect = el.getBoundingClientRect()
  if (rect.width < 180 || rect.height < 80) return false
  if (rect.bottom < 0 || rect.top > window.innerHeight) return false
  const st = getComputedStyle(el)
  const hasBg = st.backgroundColor && st.backgroundColor !== 'transparent' && st.backgroundColor !== 'rgba(0, 0, 0, 0)'
  const hasBorder = parseFloat(st.borderTopWidth) > 0
  return hasBg || hasBorder
}

export default function SeasonalEffectsCanvas() {
  const { season } = useSeason()
  const [activeSeason, setActiveSeason] = useState(season)
  const seasonRef = useRef(season)
  const stateRef = useRef({
    opacity: season === 'none' ? 0 : 1,
    pileScale: season === 'none' ? 0 : 1,
    exiting: false,
    exitStart: 0,
  })
  const canvasRef = useRef(null)

  useEffect(() => {
    seasonRef.current = season
    if (season === 'none') {
      if (activeSeason !== 'none') {
        stateRef.current.exiting = true
        stateRef.current.exitStart = performance.now()
      }
    } else if (season !== activeSeason) {
      if (activeSeason === 'none') {
        setActiveSeason(season)
        stateRef.current.exiting = false
        stateRef.current.opacity = 0
        stateRef.current.pileScale = 1
      } else {
        stateRef.current.exiting = true
        stateRef.current.exitStart = performance.now()
      }
    } else {
      stateRef.current.exiting = false
    }
  }, [season, activeSeason])

  useEffect(() => {
    if (activeSeason === 'none') return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    const isWinter = activeSeason === 'winter'

    const farSprite = createSoftSprite(16, 1)
    const midSprite = createSoftSprite(20, 1)
    const bokehSprite = createSoftSprite(32, 0.9)
    const puffSprite = createCrispSplashSprite(20)

    let vw = window.innerWidth
    let vh = window.innerHeight
    let rafId = null
    let paused = false
    let dirtySurfaces = true
    let time = 0

    // DPR-safe canvas sizing so bottom drift stays anchored to CSS window.innerHeight
    const vvp = window.visualViewport

    const resize = () => {
      const dpr = window.devicePixelRatio || 1
      vw = window.innerWidth
      vh = Math.max(window.innerHeight, vvp ? Math.ceil(vvp.height + vvp.offsetTop) : 0)
      canvas.width = Math.floor(vw * dpr)
      canvas.height = Math.floor(vh * dpr)
      canvas.style.width = '100vw'
      canvas.style.height = '100lvh'
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      dirtySurfaces = true
    }
    resize()
    
    if (vvp) {
      vvp.addEventListener('resize', resize)
      vvp.addEventListener('scroll', resize)
    }
    resize()

    let bottomBins = isWinter
      ? createSeededBottomBins(vw)
      : new Array(Math.ceil(vw / BIN_WIDTH) + 1).fill(0)

    const surfaceMap = new WeakMap()
    let surfaces = []

    const refreshSurfaces = () => {
      const next = []
      document.querySelectorAll(CARD_SELECTOR).forEach((el) => {
        if (!isEligibleCard(el)) return
        const rect = el.getBoundingClientRect()
        const st = getComputedStyle(el)
        const rL = parseFloat(st.borderTopLeftRadius) || 0
        const rR = parseFloat(st.borderTopRightRadius) || 0
        let bins = surfaceMap.get(el)
        if (!bins) {
          // Pre-seed a gentle 5–8px snow ridge on eligible cards
          const count = 20
          bins = Array.from({ length: count }, (_, i) => {
            const t = i / (count - 1)
            return isWinter ? (5.5 + Math.sin(t * Math.PI * 2 + 0.5) * 1.4) * Math.sin(t * Math.PI) + 1.5 : 0
          })
          surfaceMap.set(el, bins)
        }
        next.push({ el, rect, rL, rR, bins })
      })
      surfaces = next
      dirtySurfaces = false
    }

    const markDirty = () => { dirtySurfaces = true }
    const mo = new MutationObserver(markDirty)
    mo.observe(document.body, { childList: true, subtree: true })

    const ro = new ResizeObserver(() => {
      resize()
      bottomBins = isWinter
        ? createSeededBottomBins(vw)
        : new Array(Math.ceil(vw / BIN_WIDTH) + 1).fill(0)
    })
    ro.observe(document.documentElement)
    window.addEventListener('scroll', markDirty, { passive: true })

    const onVisibility = () => {
      paused = document.hidden
      if (!paused && !rafId) rafId = requestAnimationFrame(animate)
    }
    document.addEventListener('visibilitychange', onVisibility)

    const mouse = { x: -999, y: -999, vx: 0, vy: 0, speed: 0 }
    const onMove = (e) => {
      mouse.vx = mouse.x === -999 ? 0 : e.clientX - mouse.x
      mouse.vy = mouse.y === -999 ? 0 : e.clientY - mouse.y
      mouse.speed = Math.hypot(mouse.vx, mouse.vy)
      mouse.x = e.clientX
      mouse.y = e.clientY
    }
    const onLeave = () => {
      mouse.x = mouse.y = -999
      mouse.vx = mouse.vy = mouse.speed = 0
    }
    window.addEventListener('mousemove', onMove, { passive: true })
    window.addEventListener('mouseleave', onLeave)

    const puffPool = Array.from({ length: PUFF_POOL_SIZE }, () => ({
      active: false, x: 0, y: 0, vx: 0, vy: 0, r: 5, life: 0, decay: 0.02,
      color: '#ffffff', rotation: 0, rotSpeed: 0,
    }))

    const applyDisturbance = (cx, cy, isTap = false) => {
      // Bottom snow bank
      if (cy > vh - 80) {
        const radius = isTap ? 6 : 10
        const centerIdx = Math.floor(cx / BIN_WIDTH)
        for (let offset = -radius; offset <= radius; offset++) {
          const idx = centerIdx + offset
          if (idx < 0 || idx >= bottomBins.length) continue
          const g = Math.exp(-(offset * offset) / (2 * (isTap ? 6 : 16)))
          const indent = g * (isTap ? 2.4 : Math.min(1.6, 0.35 + mouse.speed * 0.04))
          bottomBins[idx] = Math.max(0, bottomBins[idx] - indent)
          if (Math.abs(offset) >= radius - 3 && Math.abs(offset) <= radius) {
            bottomBins[idx] = Math.min(MAX_BOTTOM_HEIGHT, bottomBins[idx] + indent * 0.35)
          }
        }
        spawnPowderPuff(cx, vh - (bottomBins[centerIdx] || 0), isTap ? 4 : 2)
      }
    
      // Card top borders
      if (isWinter) {
        for (const s of surfaces) {
          if (cx >= s.rect.left && cx <= s.rect.right && Math.abs(cy - s.rect.top) < 22) {
            const center = Math.floor(((cx - s.rect.left) / s.rect.width) * (s.bins.length - 1))
            for (let o = -2; o <= 2; o++) {
              const idx = center + o
              if (idx >= 0 && idx < s.bins.length && s.bins[idx] > 1) {
                s.bins[idx] = Math.max(0.5, s.bins[idx] - (o === 0 ? 1.4 : 0.6))
              }
            }
            spawnPowderPuff(cx, s.rect.top, isTap ? 3 : 1)
          }
        }
      }
    }
    
    const onTouchStart = (e) => {
      const t = e.touches[0]
      if (!t) return
      mouse.x = t.clientX
      mouse.y = t.clientY
      mouse.vx = mouse.vy = mouse.speed = 0
      applyDisturbance(t.clientX, t.clientY, true)
    }
    
    const onTouchMove = (e) => {
      const t = e.touches[0]
      if (!t) return
      mouse.vx = mouse.x === -999 ? 0 : t.clientX - mouse.x
      mouse.vy = mouse.y === -999 ? 0 : t.clientY - mouse.y
      mouse.speed = Math.hypot(mouse.vx, mouse.vy)
      mouse.x = t.clientX
      mouse.y = t.clientY
      applyDisturbance(t.clientX, t.clientY, false)
    }
    
    const onTouchEnd = () => {
      mouse.x = mouse.y = -999
      mouse.vx = mouse.vy = mouse.speed = 0
    }
    
    window.addEventListener('touchstart', onTouchStart, { passive: true })
    window.addEventListener('touchmove', onTouchMove, { passive: true })
    window.addEventListener('touchend', onTouchEnd, { passive: true })
    
    let puffCursor = 0

    const spawnPowderPuff = (x, y, count = 2) => {
      for (let i = 0; i < count; i++) {
        const p = puffPool[puffCursor]
        puffCursor = (puffCursor + 1) % PUFF_POOL_SIZE
        p.active = true
        p.x = x + (Math.random() - 0.5) * 14
        p.y = y - Math.random() * 2
        p.vx = (Math.random() - 0.5) * 1.3 + mouse.vx * 0.05
        p.vy = -(Math.random() * 1.2 + 0.6)
        p.r = isWinter ? Math.random() * 5 + 3 : Math.random() * 3.5 + 2.5
        p.life = 0.72 + Math.random() * 0.25
        p.decay = 0.018 + Math.random() * 0.014
        p.color = LEAF_COLORS[Math.floor(Math.random() * LEAF_COLORS.length)]
        p.rotation = Math.random() * Math.PI * 2
        p.rotSpeed = (Math.random() - 0.5) * 0.08
      }
    }

    const makeParticle = (layer) => {
      if (isWinter) {
        if (layer === 0) return { layer, x: Math.random() * vw, y: Math.random() * vh, r: Math.random() * 1 + 1.5, vy: Math.random() * 0.25 + 0.2, opacity: Math.random() * 0.15 + 0.25, seed: Math.random() * 100 }
        if (layer === 1) return { layer, x: Math.random() * vw, y: Math.random() * vh, r: Math.random() * 1.5 + 3, vy: Math.random() * 0.35 + 0.35, opacity: Math.random() * 0.2 + 0.5, seed: Math.random() * 100 }
        return { layer, x: Math.random() * vw, y: Math.random() * vh, r: Math.random() * 4 + 6, vy: Math.random() * 0.45 + 0.45, opacity: Math.random() * 0.15 + 0.15, seed: Math.random() * 100 }
      }
      return {
        layer, x: Math.random() * vw, y: Math.random() * vh,
        r: Math.random() * 4 + 5.5, vy: Math.random() * 0.42 + 0.3,
        opacity: layer === 0 ? 0.55 : 0.82, seed: Math.random() * 100,
        tumble: Math.random() * Math.PI * 2, tumbleSpeed: Math.random() * 0.03 + 0.015,
        rotation: Math.random() * Math.PI * 2, rotSpeed: (Math.random() - 0.5) * 0.024,
        color: LEAF_COLORS[Math.floor(Math.random() * LEAF_COLORS.length)],
      }
    }

    const particles = isWinter
      ? [
          ...Array.from({ length: 48 }, () => makeParticle(0)),
          ...Array.from({ length: 38 }, () => makeParticle(1)),
          ...Array.from({ length: 18 }, () => makeParticle(2)),
        ]
      : [
          ...Array.from({ length: 14 }, () => makeParticle(0)),
          ...Array.from({ length: 14 }, () => makeParticle(1)),
          ...Array.from({ length: 8 }, () => makeParticle(2)),
        ]

    const animate = () => {
      if (paused) { rafId = null; return }
      time += 0.016
      if (dirtySurfaces) refreshSurfaces()

      const st = stateRef.current
      if (st.exiting) {
        const p = Math.min(1, (performance.now() - st.exitStart) / 800)
        st.opacity = 1 - p
        st.pileScale = 1 - p
        if (p >= 1) {
          setActiveSeason(seasonRef.current)
          st.exiting = false
          st.pileScale = 1
          return
        }
      } else if (st.opacity < 1) {
        st.opacity = Math.min(1, st.opacity + 0.032)
      }

      const gust = Math.sin(time * 0.22) * 0.38 + Math.max(0, Math.sin(time * 0.58)) * 0.28
      ctx.clearRect(0, 0, vw, vh)

      // 1. Falling particles
      for (const p of particles) {
        p.x += windNoise(time, p.seed) * (isWinter ? 0.32 : 0.85) + gust * (0.3 + p.layer * 0.18)
        p.y += p.vy

        let landed = false
        if (!st.exiting && isWinter && p.layer >= 1) {
          for (const s of surfaces) {
            if (p.x >= s.rect.left && p.x <= s.rect.right && p.y >= s.rect.top - 2 && p.y <= s.rect.top + 4) {
              const bi = Math.floor(((p.x - s.rect.left) / s.rect.width) * (s.bins.length - 1))
              if (bi >= 0 && bi < s.bins.length && s.bins[bi] < MAX_CARD_HEIGHT) {
                s.bins[bi] += 0.45
              }
              landed = true
              break
            }
          }
        }

        if (!landed && !st.exiting && p.y > vh - 4) {
          const bi = Math.floor(p.x / BIN_WIDTH)
          if (bi >= 0 && bi < bottomBins.length && bottomBins[bi] < MAX_BOTTOM_HEIGHT) {
            bottomBins[bi] += isWinter ? 1.65 : 2.2 // 3x faster accumulation
          }
          landed = true
        }

        if (landed && !st.exiting) {
          p.y = -14
          p.x = Math.random() * vw
        }
        if (p.x > vw + 18) p.x = -18
        if (p.x < -18) p.x = vw + 18

        if (isWinter) {
          const sprite = p.layer === 0 ? farSprite : p.layer === 1 ? midSprite : bokehSprite
          ctx.globalAlpha = p.opacity * st.opacity
          ctx.drawImage(sprite, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2)
        } else {
          p.tumble += p.tumbleSpeed
          p.rotation += p.rotSpeed
          drawLeaf(ctx, p.x, p.y, p.r, p.rotation, 0.45 + 0.55 * Math.abs(Math.cos(p.tumble)), p.color, p.opacity * st.opacity)
        }
      }
      ctx.globalAlpha = 1

      // 2. Card snow caps — ALWAYS visible on hover; only carve local spot at rect.top
      if (isWinter) {
        for (const s of surfaces) {
          if (
            mouse.speed > 1 &&
            mouse.x >= s.rect.left &&
            mouse.x <= s.rect.right &&
            Math.abs(mouse.y - s.rect.top) < 16
          ) {
            const center = Math.floor(((mouse.x - s.rect.left) / s.rect.width) * (s.bins.length - 1))
            for (let o = -2; o <= 2; o++) {
              const idx = center + o
              if (idx >= 0 && idx < s.bins.length && s.bins[idx] > 1) {
                s.bins[idx] = Math.max(0.5, s.bins[idx] - (o === 0 ? 1.1 : 0.5))
              }
            }
            if (Math.random() < 0.35) spawnPowderPuff(mouse.x, s.rect.top, 1)
          }
          drawCardSnowCap(ctx, s.rect, s.rL, s.rR, s.bins, st.pileScale, st.opacity)
        }
      }

      // 3. Bottom snow drift + soft Gaussian wake carving
      if (mouse.speed > 1 && mouse.y > vh - 70) {
        const radius = 10
        const centerIdx = Math.floor(mouse.x / BIN_WIDTH)
        for (let offset = -radius; offset <= radius; offset++) {
          const idx = centerIdx + offset
          if (idx < 0 || idx >= bottomBins.length) continue
          const g = Math.exp(-(offset * offset) / (2 * 16))
          const indent = g * Math.min(1.6, 0.35 + mouse.speed * 0.04)
          bottomBins[idx] = Math.max(0, bottomBins[idx] - indent)
          if (Math.abs(offset) >= 7 && Math.abs(offset) <= 10) {
            bottomBins[idx] = Math.min(MAX_BOTTOM_HEIGHT, bottomBins[idx] + indent * 0.35)
          }
        }
        if (Math.random() < 0.4) spawnPowderPuff(mouse.x, vh - (bottomBins[centerIdx] || 0), 2)
      }

      // Gentle ambient regrowth so disturbed/splashed gaps refill over ~3–4 seconds
      if (isWinter && !st.exiting) {
        const total = Math.max(1, bottomBins.length - 1)
        for (let i = 0; i < bottomBins.length; i++) {
          const t = i / total
          const baseline =
            18 +
            Math.sin(t * Math.PI * 3.5 + 0.4) * 3.5 +
            Math.sin(t * Math.PI * 9.0 + 1.2) * 1.8
          if (bottomBins[i] < baseline) {
            bottomBins[i] += (baseline - bottomBins[i]) * 0.014
          }
        }
      }
      
      if (isWinter) {
        drawBottomSnowPile(ctx, vw, vh, bottomBins, st.pileScale, st.opacity)
      } else {
        for (let i = 0; i < bottomBins.length; i += 2) {
          const h = bottomBins[i] * st.pileScale
          if (h < 1.1) continue
          drawLeaf(ctx, i * BIN_WIDTH, vh - h * 0.45, Math.min(8, 4 + h * 0.2), (i * 0.9) % Math.PI, 0.95, LEAF_COLORS[i % LEAF_COLORS.length], st.opacity * 0.88)
        }
      }

      // 4. Soft powder puff particles
      for (let i = 0; i < PUFF_POOL_SIZE; i++) {
        const p = puffPool[i]
        if (!p.active) continue
        p.x += p.vx
        p.y += p.vy
        p.vx *= 0.92
        p.vy += 0.065
        p.life -= p.decay
        if (p.life <= 0 || p.y > vh + 12) {
          p.active = false
          continue
        }
        if (isWinter) {
          ctx.globalAlpha = p.life * (0.55 + 0.2 * p.life) * st.opacity
          ctx.drawImage(puffSprite, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2)
        } else {
          p.rotation += p.rotSpeed
          drawLeaf(ctx, p.x, p.y, p.r, p.rotation, 0.85, p.color, p.life * st.opacity)
        }
      }
      ctx.globalAlpha = 1

      mouse.vx *= 0.82
      mouse.vy *= 0.82
      mouse.speed *= 0.82
      rafId = requestAnimationFrame(animate)
    }

    rafId = requestAnimationFrame(animate)

    return () => {
      if (rafId) cancelAnimationFrame(rafId)
      mo.disconnect()
      ro.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('scroll', markDirty)
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseleave', onLeave)
      window.removeEventListener('touchstart', onTouchStart)
      window.removeEventListener('touchmove', onTouchMove)
      window.removeEventListener('touchend', onTouchEnd)
      if (vvp) {
        vvp.removeEventListener('resize', resize)
        vvp.removeEventListener('scroll', resize)
      }
    }
  }, [activeSeason])

  if (activeSeason === 'none') return null

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100vw',
        height: '100lvh',
        minHeight: 'calc(100% + env(safe-area-inset-bottom, 0px))',
        pointerEvents: 'none',
        zIndex: 9999,
      }}
    />
  )
}
