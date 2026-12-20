import { useEffect, useRef, useState } from 'react'
import { useSeason } from '../context/DarkModeContext'

export const SEASONAL_CONFIG = {
  snow: {
    accumulationPerFlake: 0.35,      // Card snow buildup rate
    bottomAccumulationPerFlake: 0.14, // Slower buildup for bottom drift alone
    regrowthSpeed: 0.0012,           // Much slower healing of cleared bottom gaps
    maxDriftHeight: 38,              // Allows taller rolling hill peaks
    splashVelocityScale: 1.0,
    splashBlurRadius: 0,             // Crisp crystals (no blur)
    splashOpacity: 0.9,              // Clearly visible snow crystals
  },
  autumn: {
    leafCountDesktop: 64,
    leafCountMobile: 35,
    maxGroundLeaves: 135,
    swirlRadius: 80,
    swirlForce: 4.5,
  },
}

const AUTUMN_COLORS = ['#C2410C', '#D97706', '#991B1B', '#B45309', '#854D0E']
const CARD_SELECTOR = '.card, .card-clay'
const EXCLUDED_TAGS = new Set(['BUTTON', 'A', 'INPUT', 'SELECT', 'TEXTAREA'])
const BIN_WIDTH = 6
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

function createLeafSprite(type, color, size = 36) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')
  const s = size * 0.36

  ctx.translate(size / 2, size / 2)
  ctx.fillStyle = color
  ctx.beginPath()

  if (type === 'maple') {
    ctx.moveTo(0, s * 1.15)
    ctx.lineTo(-s * 0.14, s * 0.55)
    ctx.lineTo(-s * 0.78, s * 0.65)
    ctx.lineTo(-s * 0.52, s * 0.22)
    ctx.lineTo(-s * 1.05, -s * 0.05)
    ctx.lineTo(-s * 0.45, -s * 0.28)
    ctx.lineTo(-s * 0.62, -s * 0.75)
    ctx.lineTo(-s * 0.18, -s * 0.55)
    ctx.lineTo(0, -s * 1.15)
    ctx.lineTo(s * 0.18, -s * 0.55)
    ctx.lineTo(s * 0.62, -s * 0.75)
    ctx.lineTo(s * 0.45, -s * 0.28)
    ctx.lineTo(s * 1.05, -s * 0.05)
    ctx.lineTo(s * 0.52, s * 0.22)
    ctx.lineTo(s * 0.78, s * 0.65)
    ctx.lineTo(s * 0.14, s * 0.55)
  } else {
    ctx.moveTo(0, s * 1.15)
    ctx.bezierCurveTo(-s * 0.35, s * 0.9, -s * 0.72, s * 0.65, -s * 0.48, s * 0.32)
    ctx.bezierCurveTo(-s * 0.85, s * 0.18, -s * 0.85, -s * 0.22, -s * 0.44, -s * 0.32)
    ctx.bezierCurveTo(-s * 0.78, -s * 0.58, -s * 0.48, -s * 0.92, -s * 0.18, -s * 0.78)
    ctx.quadraticCurveTo(0, -s * 1.18, s * 0.18, -s * 0.78)
    ctx.bezierCurveTo(s * 0.48, -s * 0.92, s * 0.78, -s * 0.58, s * 0.44, -s * 0.32)
    ctx.bezierCurveTo(s * 0.85, -s * 0.22, s * 0.85, s * 0.18, s * 0.48, s * 0.32)
    ctx.bezierCurveTo(s * 0.72, s * 0.65, s * 0.35, s * 0.9, 0, s * 1.15)
  }

  ctx.closePath()
  ctx.fill()

  ctx.strokeStyle = 'rgba(48, 16, 4, 0.45)'
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.moveTo(0, s * 1.38)
  ctx.lineTo(0, -s * 0.85)
  ctx.stroke()

  return c
}

function relaxHeightmap(bins) {
  for (let i = 1; i < bins.length - 1; i++) {
    bins[i] = bins[i - 1] * 0.22 + bins[i] * 0.56 + bins[i + 1] * 0.22
  }
}

function createSeededBottomBins(width) {
  const count = Math.ceil(width / BIN_WIDTH) + 1
  return Array.from({ length: count }, (_, i) => {
    const t = i / Math.max(1, count - 1)
    return (
      14 +
      Math.sin(t * Math.PI * 2.2 + 0.3) * 8 +
      Math.sin(t * Math.PI * 5.6 + 1.4) * 5.5 +
      Math.sin(t * Math.PI * 11.0 + 0.7) * 2.2
    )
  })
}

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

// Contour-parallel snow cap hugging outer border-radius arcs (zero triangular ears)
function drawCardSnowCap(ctx, rect, rL, rR, bins, scale, opacity) {
  if (scale <= 0.01 || opacity <= 0.01) return
  const x = rect.left
  const y = rect.top
  const w = rect.width
  const cL = Math.min(rL, w / 2, rect.height / 2)
  const cR = Math.min(rR, w / 2, rect.height / 2)
  const steps = 12

  const hLeftEdge = (bins[0] || 0) * scale
  const hRightEdge = (bins[bins.length - 1] || 0) * scale
  const lcX = x + cL
  const lcY = y + cL
  const rcX = x + w - cR
  const rcY = y + cR

  // Symmetrical corner arc ranges: side curve -> top flat edge
  const sideL = -Math.PI + (12 * Math.PI) / 180
  const topAngle = -Math.PI / 2
  const sideR = -(12 * Math.PI) / 180

  ctx.save()
  ctx.shadowColor = `rgba(15, 23, 42, ${0.15 * opacity})`
  ctx.shadowBlur = 4
  ctx.shadowOffsetY = 2

  ctx.beginPath()

  // Bottom/inner contour tracing the exact outer card border
  if (cL > 0) {
    for (let i = 0; i <= steps; i++) {
      const a = sideL + (topAngle - sideL) * (i / steps)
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
      const a = topAngle + (sideR - topAngle) * (i / steps)
      ctx.lineTo(rcX + cR * Math.cos(a), rcY + cR * Math.sin(a))
    }
  }

  // Top/outer contour: right corner (t=1 side -> t=0 top)
  if (cR > 0) {
    for (let i = steps; i >= 0; i--) {
      const t = i / steps
      const a = topAngle + (sideR - topAngle) * t
      const h = hRightEdge * Math.cos(t * (Math.PI / 2))
      ctx.lineTo(rcX + (cR + h) * Math.cos(a), rcY + (cR + h) * Math.sin(a))
    }
  } else {
    ctx.lineTo(x + w, y - hRightEdge)
  }

  // Flat top section (right -> left)
  const flatW = Math.max(1, w - cL - cR)
  for (let i = bins.length - 1; i >= 0; i--) {
    const px = x + cL + (i / (bins.length - 1)) * flatW
    const py = y - bins[i] * scale
    ctx.lineTo(px, py)
  }

  // Left corner (t=0 top -> t=1 side), exact mirror of right corner
  if (cL > 0) {
    for (let i = steps; i >= 0; i--) {
      const t = 1 - i / steps
      const a = sideL + (topAngle - sideL) * (i / steps)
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
    const vvp = window.visualViewport

    const farSprite = createSoftSprite(16, 1)
    const midSprite = createSoftSprite(20, 1)
    const bokehSprite = createSoftSprite(32, 0.9)
    const leafSprites = AUTUMN_COLORS.flatMap((color) => [
      createLeafSprite('maple', color, 36),
      createLeafSprite('oak', color, 36),
    ])

    let vw = window.innerWidth
    let vh = window.innerHeight
    let rafId = null
    let paused = false
    let dirtySurfaces = true
    let time = 0

    const resize = () => {
      const dpr = window.devicePixelRatio || 1
      vw = document.documentElement.clientWidth
      vh = Math.max(window.innerHeight, vvp ? Math.ceil(vvp.height + vvp.offsetTop) : 0)
      canvas.width = Math.floor(vw * dpr)
      canvas.height = Math.floor(vh * dpr)
      canvas.style.width = '100%'
      canvas.style.height = '100lvh'
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      dirtySurfaces = true
    }
    resize()

    if (vvp) {
      vvp.addEventListener('resize', resize)
      vvp.addEventListener('scroll', resize)
    }

    let bottomBins = isWinter
      ? createSeededBottomBins(vw)
      : new Array(Math.ceil(vw / BIN_WIDTH) + 1).fill(0)

    const groundLeaves = []
    if (!isWinter) {
      const seedCount = Math.min(22, SEASONAL_CONFIG.autumn.maxGroundLeaves)
      for (let i = 0; i < seedCount; i++) {
        const size = 9 + Math.random() * 6
        groundLeaves.push({
          x: Math.random() * vw,
          y: vh - size * 0.35 - Math.random() * 4,
          vx: 0, vy: 0,
          rotation: (Math.random() - 0.5) * 1.4,
          rotSpeed: 0,
          size,
          sprite: leafSprites[Math.floor(Math.random() * leafSprites.length)],
          airborne: false,
        })
      }
    }

    const surfaceMap = new WeakMap()
    const cardLeafMap = new WeakMap()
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
          const count = 20
          bins = Array.from({ length: count }, (_, i) => {
            const t = i / (count - 1)
            return isWinter
              ? (5.5 + Math.sin(t * Math.PI * 2 + 0.5) * 1.4) * Math.sin(t * Math.PI) + 1.5
              : 0
          })
          surfaceMap.set(el, bins)
        }

        let restingLeaves = cardLeafMap.get(el)
        if (!isWinter && !restingLeaves) {
          const num = 1 + Math.floor(Math.random() * 3)
          restingLeaves = Array.from({ length: num }, () => ({
            offsetRatio: 0.15 + Math.random() * 0.7,
            rotation: (Math.random() - 0.5) * 1.1,
            size: 8 + Math.random() * 4,
            sprite: leafSprites[Math.floor(Math.random() * leafSprites.length)],
          }))
          cardLeafMap.set(el, restingLeaves)
        }

        next.push({ el, rect, rL, rR, bins, restingLeaves: restingLeaves || [] })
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

    const puffPool = Array.from({ length: PUFF_POOL_SIZE }, () => ({
      active: false, x: 0, y: 0, vx: 0, vy: 0, r: 2, life: 0, decay: 0.025,
      tint: '255, 255, 255', alpha: 0.65, sides: 6,
      rotation: 0, rotSpeed: 0, sprite: null,
    }))
    let puffCursor = 0

    const spawnPowderPuff = (x, y, count = 3) => {
      const velScale = SEASONAL_CONFIG.snow.splashVelocityScale
      for (let i = 0; i < count; i++) {
        const p = puffPool[puffCursor]
        puffCursor = (puffCursor + 1) % PUFF_POOL_SIZE
        p.active = true
        p.x = x + (Math.random() - 0.5) * 12
        p.y = y - Math.random() * 2
        p.vx = mouse.vx * 0.25 + (Math.random() - 0.5) * 4.8 * velScale
        p.vy = -(Math.random() * 1.4 + 0.6) * velScale // short lift, falls to the sides
        p.r = isWinter ? Math.random() * 1.8 + 1.4 : Math.random() * 3.5 + 2.5
        p.life = 1
        p.decay = isWinter ? 0.02 + Math.random() * 0.015 : 0.016
        p.tint = Math.random() > 0.45 ? '255, 255, 255' : '241, 245, 249'
        p.alpha = isWinter ? 0.85 : 0.85
        p.sides = 5 + Math.floor(Math.random() * 3)
        p.rotation = Math.random() * Math.PI * 2
        p.rotSpeed = (Math.random() - 0.5) * 0.22
        p.sprite = leafSprites[Math.floor(Math.random() * leafSprites.length)]
      }
    }

    const swirlAt = (cx, cy) => {
      const { swirlRadius, swirlForce } = SEASONAL_CONFIG.autumn
      for (const gl of groundLeaves) {
        const dx = gl.x - cx
        const dy = gl.y - cy
        const d = Math.hypot(dx, dy)
        if (d < swirlRadius) {
          const f = (1 - d / swirlRadius) * swirlForce
          gl.vx += (dx / Math.max(1, d)) * f * 0.65 + (Math.random() - 0.5) * f * 0.4
          gl.vy -= f * (0.75 + Math.random() * 0.45)
          gl.rotSpeed += (Math.random() - 0.5) * 0.28
          gl.airborne = true
        }
      }
    }

    const applyDisturbance = (cx, cy, isTap = false) => {
      if (!isWinter) {
        swirlAt(cx, cy)
        for (const s of surfaces) {
          if (
            cx >= s.rect.left &&
            cx <= s.rect.right &&
            Math.abs(cy - s.rect.top) < 28 &&
            s.restingLeaves.length > 0
          ) {
            const leaf = s.restingLeaves.pop()
            if (groundLeaves.length < SEASONAL_CONFIG.autumn.maxGroundLeaves + 12) {
              groundLeaves.push({
                x: s.rect.left + leaf.offsetRatio * s.rect.width,
                y: s.rect.top - 2,
                vx: mouse.vx * 0.22 + (Math.random() - 0.5) * 2.5,
                vy: -(Math.random() * 2.2 + 1.4),
                rotation: leaf.rotation,
                rotSpeed: (Math.random() - 0.5) * 0.14,
                size: leaf.size,
                sprite: leaf.sprite,
                airborne: true,
              })
            }
          }
        }
        return
      }

      if (cy > vh - 80) {
        const radius = isTap ? 8 : 13
        const centerIdx = Math.floor(cx / BIN_WIDTH)
        for (let offset = -radius; offset <= radius; offset++) {
          const idx = centerIdx + offset
          if (idx < 0 || idx >= bottomBins.length) continue
          const g = Math.exp(-(offset * offset) / (2 * (isTap ? 10 : 28)))
          const indent = g * (isTap ? 4.8 : Math.min(4.2, 1.4 + mouse.speed * 0.1))
          bottomBins[idx] = Math.max(0, bottomBins[idx] - indent)
          if (Math.abs(offset) >= radius - 3 && Math.abs(offset) <= radius) {
            bottomBins[idx] = Math.min(SEASONAL_CONFIG.snow.maxDriftHeight, bottomBins[idx] + indent * 0.28)
          }
        }
        spawnPowderPuff(cx, vh - (bottomBins[centerIdx] || 0), isTap ? 5 : 3)
      }

      for (const s of surfaces) {
        if (cx >= s.rect.left && cx <= s.rect.right && Math.abs(cy - s.rect.top) < 22) {
          const center = Math.floor(((cx - s.rect.left) / s.rect.width) * (s.bins.length - 1))
          for (let o = -2; o <= 2; o++) {
            const idx = center + o
            if (idx >= 0 && idx < s.bins.length && s.bins[idx] > 1) {
              s.bins[idx] = Math.max(0.5, s.bins[idx] - (o === 0 ? 1.4 : 0.6))
            }
          }
          spawnPowderPuff(cx, s.rect.top, isTap ? 4 : 2)
        }
      }
    }

    const onMove = (e) => {
      mouse.vx = mouse.x === -999 ? 0 : e.clientX - mouse.x
      mouse.vy = mouse.y === -999 ? 0 : e.clientY - mouse.y
      mouse.speed = Math.hypot(mouse.vx, mouse.vy)
      mouse.x = e.clientX
      mouse.y = e.clientY
      if (mouse.speed > 1) applyDisturbance(e.clientX, e.clientY, false)
    }
    const onLeave = () => {
      mouse.x = mouse.y = -999
      mouse.vx = mouse.vy = mouse.speed = 0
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

    window.addEventListener('mousemove', onMove, { passive: true })
    window.addEventListener('mouseleave', onLeave)
    window.addEventListener('touchstart', onTouchStart, { passive: true })
    window.addEventListener('touchmove', onTouchMove, { passive: true })
    window.addEventListener('touchend', onTouchEnd, { passive: true })

    const isMobile = vw < 768
    const makeParticle = (layer) => {
      if (isWinter) {
        if (layer === 0) return { layer, x: Math.random() * vw, y: Math.random() * vh, r: Math.random() * 1 + 1.5, vy: Math.random() * 0.25 + 0.2, opacity: Math.random() * 0.15 + 0.25, seed: Math.random() * 100 }
        if (layer === 1) return { layer, x: Math.random() * vw, y: Math.random() * vh, r: Math.random() * 1.5 + 3, vy: Math.random() * 0.35 + 0.35, opacity: Math.random() * 0.2 + 0.5, seed: Math.random() * 100 }
        return { layer, x: Math.random() * vw, y: Math.random() * vh, r: Math.random() * 4 + 6, vy: Math.random() * 0.45 + 0.45, opacity: Math.random() * 0.15 + 0.15, seed: Math.random() * 100 }
      }
      return {
        layer,
        x: Math.random() * vw,
        y: Math.random() * vh,
        r: Math.random() * 5 + 8 + layer * 1.5,
        vy: Math.random() * 0.45 + 0.32 + layer * 0.08,
        opacity: layer === 0 ? 0.65 : 0.9,
        seed: Math.random() * 100,
        tumbleX: Math.random() * Math.PI * 2,
        tumbleY: Math.random() * Math.PI * 2,
        tumbleSpeed: Math.random() * 0.032 + 0.015,
        rotation: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.025,
        sprite: leafSprites[Math.floor(Math.random() * leafSprites.length)],
      }
    }

    const totalLeaves = isMobile
      ? SEASONAL_CONFIG.autumn.leafCountMobile
      : SEASONAL_CONFIG.autumn.leafCountDesktop

    const particles = isWinter
      ? [
          ...Array.from({ length: 48 }, () => makeParticle(0)),
          ...Array.from({ length: 38 }, () => makeParticle(1)),
          ...Array.from({ length: 18 }, () => makeParticle(2)),
        ]
      : Array.from({ length: totalLeaves }, (_, i) => makeParticle(i % 3))

    const animate = () => {
      if (paused) { rafId = null; return }
      time += 0.016
      if (dirtySurfaces) refreshSurfaces()
      
      if (bi >= 0 && bi < bottomBins.length && bottomBins[bi] < SEASONAL_CONFIG.snow.maxDriftHeight) {
        bottomBins[bi] += SEASONAL_CONFIG.snow.bottomAccumulationPerFlake
      }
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

      // 1. Falling snowflakes / 3D-tumbling autumn leaves
      for (const p of particles) {
        p.x += windNoise(time, p.seed) * (isWinter ? 0.32 : 0.9) + gust * (0.3 + p.layer * 0.18)
        p.y += p.vy

        let landed = false
        if (!st.exiting && isWinter && p.layer >= 1) {
          for (const s of surfaces) {
            if (p.x >= s.rect.left && p.x <= s.rect.right && p.y >= s.rect.top - 2 && p.y <= s.rect.top + 4) {
              const bi = Math.floor(((p.x - s.rect.left) / s.rect.width) * (s.bins.length - 1))
              if (bi >= 0 && bi < s.bins.length && s.bins[bi] < MAX_CARD_HEIGHT) {
                s.bins[bi] += SEASONAL_CONFIG.snow.accumulationPerFlake
              }
              landed = true
              break
            }
          }
        }

        if (!landed && !st.exiting && p.y > vh - 4) {
          if (isWinter) {
            const bi = Math.floor(p.x / BIN_WIDTH)
            if (bi >= 0 && bi < bottomBins.length && bottomBins[bi] < SEASONAL_CONFIG.snow.maxDriftHeight) {
              bottomBins[bi] += SEASONAL_CONFIG.snow.accumulationPerFlake
            }
          } else if (groundLeaves.length < SEASONAL_CONFIG.autumn.maxGroundLeaves) {
            groundLeaves.push({
              x: p.x,
              y: vh - p.r * 0.35 - Math.random() * 4,
              vx: 0, vy: 0,
              rotation: p.rotation,
              rotSpeed: 0,
              size: p.r,
              sprite: p.sprite,
              airborne: false,
            })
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
          p.tumbleX += p.tumbleSpeed
          p.tumbleY += p.tumbleSpeed * 0.72
          p.rotation += p.rotSpeed
          ctx.save()
          ctx.globalAlpha = p.opacity * st.opacity
          ctx.translate(p.x, p.y)
          ctx.rotate(p.rotation)
          ctx.scale(
            0.4 + 0.6 * Math.abs(Math.cos(p.tumbleX)),
            0.65 + 0.35 * Math.abs(Math.sin(p.tumbleY))
          )
          ctx.drawImage(p.sprite, -p.r, -p.r, p.r * 2, p.r * 2)
          ctx.restore()
        }
      }
      ctx.globalAlpha = 1

      // 2. Card snow caps OR resting autumn leaves
      if (isWinter) {
        for (const s of surfaces) {
          drawCardSnowCap(ctx, s.rect, s.rL, s.rR, s.bins, st.pileScale, st.opacity)
        }
      } else {
        for (const s of surfaces) {
          for (const leaf of s.restingLeaves) {
            ctx.save()
            ctx.globalAlpha = 0.9 * st.opacity
            ctx.translate(s.rect.left + leaf.offsetRatio * s.rect.width, s.rect.top - 1)
            ctx.rotate(leaf.rotation)
            ctx.drawImage(leaf.sprite, -leaf.size, -leaf.size, leaf.size * 2, leaf.size * 2)
            ctx.restore()
          }
        }
      }

      // 3. Bottom viewport drift / scattered autumn leaves
      if (isWinter) {
        if (!st.exiting) {
          const total = Math.max(1, bottomBins.length - 1)
          for (let i = 0; i < bottomBins.length; i++) {
            const t = i / total
           const baseline =
              14 +
              Math.sin(t * Math.PI * 2.2 + 0.3) * 8 +
              Math.sin(t * Math.PI * 5.6 + 1.4) * 5.5 +
              Math.sin(t * Math.PI * 11.0 + 0.7) * 2.2
            if (bottomBins[i] < baseline) {
              bottomBins[i] += (baseline - bottomBins[i]) * SEASONAL_CONFIG.snow.regrowthSpeed
            }
          }
        }
        drawBottomSnowPile(ctx, vw, vh, bottomBins, st.pileScale, st.opacity)
      } else {
        for (const gl of groundLeaves) {
          if (gl.airborne) {
            gl.x += gl.vx
            gl.y += gl.vy
            gl.vx *= 0.96
            gl.vy += 0.11
            gl.rotation += gl.rotSpeed
            if (gl.y >= vh - gl.size * 0.35) {
              gl.y = vh - gl.size * 0.35
              gl.vx = gl.vy = gl.rotSpeed = 0
              gl.airborne = false
            }
          }
          ctx.save()
          ctx.globalAlpha = 0.9 * st.opacity
          ctx.translate(gl.x, gl.y)
          ctx.rotate(gl.rotation)
          ctx.drawImage(gl.sprite, -gl.size, -gl.size, gl.size * 2, gl.size * 2)
          ctx.restore()
        }
      }

      // 4. Crisp snow crystal splashes (zero blur!) & leaf bursts
      ctx.shadowBlur = SEASONAL_CONFIG.snow.splashBlurRadius
      ctx.filter = 'none'

      for (let i = 0; i < PUFF_POOL_SIZE; i++) {
        const p = puffPool[i]
        if (!p.active) continue
        p.x += p.vx
        p.y += p.vy
        p.vx *= 0.94
        p.vy += 0.34 // realistic gravity pulling crystals to the sides and down
        p.rotation += p.rotSpeed
        p.life -= p.decay
        if (p.life <= 0 || p.y > vh + 14) {
          p.active = false
          continue
        }

        if (isWinter) {
          ctx.save()
          ctx.translate(p.x, p.y)
          ctx.rotate(p.rotation)
          ctx.fillStyle = `rgba(${p.tint}, ${p.life * p.alpha * SEASONAL_CONFIG.snow.splashOpacity * st.opacity})`
          ctx.beginPath()
          for (let k = 0; k < p.sides; k++) {
            const a = (k / p.sides) * Math.PI * 2
            const rad = p.r * (k % 2 === 0 ? 1 : 0.68)
            if (k === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad)
            else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad)
          }
          ctx.closePath()
          ctx.fill()
          ctx.restore()
        } else {
          ctx.save()
          ctx.globalAlpha = p.life * st.opacity
          ctx.translate(p.x, p.y)
          ctx.rotate(p.rotation)
          ctx.drawImage(p.sprite, -p.r * 2, -p.r * 2, p.r * 4, p.r * 4)
          ctx.restore()
        }
      }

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
        width: '100%',
        height: '100lvh',
        minHeight: 'calc(100% + env(safe-area-inset-bottom, 0px))',
        pointerEvents: 'none',
        zIndex: 9999,
      }}
    />
  )
}
