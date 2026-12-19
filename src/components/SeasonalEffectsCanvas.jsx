import { useEffect, useRef, useState } from 'react'
import { useSeason } from '../context/DarkModeContext'

const LEAF_COLORS = ['#d97706', '#b45309', '#dc2626', '#ea580c', '#ca8a04', '#9a3412']
const SURFACE_SELECTOR = '.card, .card-clay, .btn-primary, .btn-secondary, .input'
const BIN_WIDTH = 6
const MAX_BOTTOM_HEIGHT = 30
const MAX_CARD_HEIGHT = 11
const PUFF_POOL_SIZE = 160

function windNoise(t, seed) {
  return (
    Math.sin(t * 0.55 + seed) * 0.55 +
    Math.sin(t * 1.3 + seed * 2.1) * 0.3 +
    Math.sin(t * 2.4 + seed * 0.7) * 0.15
  )
}

// Pre-render a soft feathered radial-gradient sprite onto an offscreen canvas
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

// Smooth bottom viewport snow drift
function drawBottomSnowPile(ctx, width, baseY, bins, scale, opacity) {
  if (opacity <= 0.01 || scale <= 0.01) return
  if (!bins.some((v) => v > 0.2)) return
  relaxHeightmap(bins)

  const grad = ctx.createLinearGradient(0, baseY - MAX_BOTTOM_HEIGHT * scale, 0, baseY + 2)
  grad.addColorStop(0, `rgba(255, 255, 255, ${0.96 * opacity})`)
  grad.addColorStop(0.6, `rgba(226, 232, 240, ${0.92 * opacity})`)
  grad.addColorStop(1, `rgba(218, 228, 240, ${0.86 * opacity})`)

  ctx.save()
  ctx.fillStyle = grad
  ctx.beginPath()
  ctx.moveTo(0, baseY + 4)
  for (let i = 0; i < bins.length; i++) {
    const x = i * BIN_WIDTH
    const y = baseY - bins[i] * scale
    if (i === 0) ctx.lineTo(x, y)
    else {
      const px = (i - 1) * BIN_WIDTH
      const py = baseY - bins[i - 1] * scale
      ctx.quadraticCurveTo(px, py, (px + x) * 0.5, (py + y) * 0.5)
    }
  }
  ctx.lineTo(width, baseY + 4)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

// Exact Bezier-contoured snow cap hugging card borderTopLeftRadius & borderTopRightRadius
function drawCardSnowCap(ctx, rect, rL, rR, avgHeight, scale, opacity) {
  const h = avgHeight * scale
  if (h < 0.8 || opacity <= 0.01) return

  const x = rect.left
  const y = rect.top
  const w = rect.width
  const cL = Math.min(rL, w / 2, rect.height / 2)
  const cR = Math.min(rR, w / 2, rect.height / 2)

  const grad = ctx.createLinearGradient(0, y - h, 0, y + Math.max(cL, cR) + 1)
  grad.addColorStop(0, `rgba(255, 255, 255, ${0.98 * opacity})`)
  grad.addColorStop(1, `rgba(218, 228, 240, ${0.95 * opacity})`)

  ctx.save()
  ctx.shadowColor = `rgba(15, 23, 42, ${0.14 * opacity})`
  ctx.shadowBlur = 2
  ctx.shadowOffsetY = 2
  ctx.fillStyle = grad

  ctx.beginPath()
  // Start right where the top-left curve begins on the left edge
  ctx.moveTo(x, y + cL)
  // Follow the exact top-left corner arc
  if (cL > 0) ctx.arcTo(x, y, x + cL, y, cL)
  else ctx.lineTo(x, y)
  // Across the top edge to the top-right curve start
  ctx.lineTo(x + w - cR, y)
  // Follow the exact top-right corner arc
  if (cR > 0) ctx.arcTo(x + w, y, x + w, y + cR, cR)
  else ctx.lineTo(x + w, y)
  // Cubic Bezier dome crest tapering cleanly down to 0px at both curved corners
  ctx.bezierCurveTo(
    x + w - cR * 0.45,
    y - h * 0.95,
    x + cL * 0.45,
    y - h * 0.95,
    x,
    y + cL
  )
  ctx.closePath()
  ctx.fill()
  ctx.restore()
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

    // Pre-rendered soft feathered snowflake & powder puff sprites
    const farSprite = createSoftSprite(16, 1)
    const midSprite = createSoftSprite(20, 1)
    const bokehSprite = createSoftSprite(32, 0.9)
    const puffSprite = createSoftSprite(24, 0.85)

    let rafId = null
    let paused = false
    let dirtySurfaces = true
    let time = 0

    const resize = () => {
      canvas.width = window.innerWidth
      canvas.height = window.innerHeight
      dirtySurfaces = true
    }
    resize()

    let bottomBins = new Array(Math.ceil(window.innerWidth / BIN_WIDTH)).fill(0)
    const surfaceMap = new WeakMap()
    const hoverBound = new WeakSet()
    let surfaces = []

    const refreshSurfaces = () => {
      const next = []
      document.querySelectorAll(SURFACE_SELECTOR).forEach((el) => {
        const rect = el.getBoundingClientRect()
        if (rect.width < 48 || rect.height < 22 || rect.bottom < 0 || rect.top > window.innerHeight) return
        const style = getComputedStyle(el)
        const rL = parseFloat(style.borderTopLeftRadius) || 0
        const rR = parseFloat(style.borderTopRightRadius) || 0
        let entry = surfaceMap.get(el)
        if (!entry) {
          entry = { fill: 0 }
          surfaceMap.set(el, entry)
        }
        if (isWinter && !hoverBound.has(el)) {
          hoverBound.add(el)
          el.addEventListener('mouseenter', () => {
            const r = el.getBoundingClientRect()
            spawnPowderPuff(r.left + r.width * (0.25 + Math.random() * 0.5), r.top, 2)
          })
        }
        next.push({ el, rect, rL, rR, entry })
      })
      surfaces = next
      dirtySurfaces = false
    }

    // MutationObserver + ResizeObserver + scroll (throttled via rAF dirty flag)
    const markDirty = () => { dirtySurfaces = true }
    const mo = new MutationObserver(markDirty)
    mo.observe(document.body, { childList: true, subtree: true })

    const ro = new ResizeObserver(() => {
      resize()
      bottomBins = new Array(Math.ceil(window.innerWidth / BIN_WIDTH)).fill(0)
    })
    ro.observe(document.documentElement)
    window.addEventListener('scroll', markDirty, { passive: true })

    const onVisibility = () => {
      paused = document.hidden
      if (!paused && !rafId) rafId = requestAnimationFrame(animate)
    }
    document.addEventListener('visibilitychange', onVisibility)

    // Mouse tracking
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

    // Soft powder puff object pool (heavy, low arc, radial alpha)
    const puffPool = Array.from({ length: PUFF_POOL_SIZE }, () => ({
      active: false, x: 0, y: 0, vx: 0, vy: 0, r: 5, life: 0, decay: 0.02,
      color: '#ffffff', rotation: 0, rotSpeed: 0,
    }))
    let puffCursor = 0

    const spawnPowderPuff = (x, y, count = 2) => {
      for (let i = 0; i < count; i++) {
        const p = puffPool[puffCursor]
        puffCursor = (puffCursor + 1) % PUFF_POOL_SIZE
        p.active = true
        p.x = x + (Math.random() - 0.5) * 14
        p.y = y - Math.random() * 2
        p.vx = (Math.random() - 0.5) * 1.4 + mouse.vx * 0.06
        p.vy = -(Math.random() * 1.3 + 0.7) // low 15–35px puff arc
        p.r = isWinter ? Math.random() * 5 + 3 : Math.random() * 3.5 + 2.5
        p.life = 0.75 + Math.random() * 0.25
        p.decay = 0.018 + Math.random() * 0.014
        p.color = LEAF_COLORS[Math.floor(Math.random() * LEAF_COLORS.length)]
        p.rotation = Math.random() * Math.PI * 2
        p.rotSpeed = (Math.random() - 0.5) * 0.08
      }
    }

    // 3-layer translucent parallax snowflakes / autumn leaves
    const makeParticle = (layer) => {
      if (isWinter) {
        if (layer === 0) {
          return { layer, x: Math.random() * canvas.width, y: Math.random() * canvas.height, r: Math.random() * 1 + 1.5, vy: Math.random() * 0.25 + 0.2, opacity: Math.random() * 0.15 + 0.25, seed: Math.random() * 100 }
        }
        if (layer === 1) {
          return { layer, x: Math.random() * canvas.width, y: Math.random() * canvas.height, r: Math.random() * 1.5 + 3, vy: Math.random() * 0.35 + 0.35, opacity: Math.random() * 0.2 + 0.5, seed: Math.random() * 100 }
        }
        return { layer, x: Math.random() * canvas.width, y: Math.random() * canvas.height, r: Math.random() * 4 + 6, vy: Math.random() * 0.45 + 0.45, opacity: Math.random() * 0.15 + 0.15, seed: Math.random() * 100 }
      }
      return {
        layer, x: Math.random() * canvas.width, y: Math.random() * canvas.height,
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
      ctx.clearRect(0, 0, canvas.width, canvas.height)

      // 1. Falling snowflakes / leaves
      for (const p of particles) {
        p.x += windNoise(time, p.seed) * (isWinter ? 0.32 : 0.85) + gust * (0.3 + p.layer * 0.18)
        p.y += p.vy

        let landed = false
        if (!st.exiting && p.layer >= 1) {
          for (const s of surfaces) {
            if (p.x >= s.rect.left + s.rL * 0.3 && p.x <= s.rect.right - s.rR * 0.3 && p.y >= s.rect.top - 2 && p.y <= s.rect.top + 5) {
              if (s.entry.fill < MAX_CARD_HEIGHT) s.entry.fill += isWinter ? 0.28 : 0.35
              landed = true
              break
            }
          }
        }

        if (!landed && !st.exiting && p.y > canvas.height - 4) {
          const bi = Math.floor(p.x / BIN_WIDTH)
          if (bi >= 0 && bi < bottomBins.length && bottomBins[bi] < MAX_BOTTOM_HEIGHT) {
            bottomBins[bi] += isWinter ? 0.8 : 1.0
          }
          landed = true
        }

        if (landed && !st.exiting) {
          p.y = -14
          p.x = Math.random() * canvas.width
        }
        if (p.x > canvas.width + 18) p.x = -18
        if (p.x < -18) p.x = canvas.width + 18

        if (isWinter) {
          const sprite = p.layer === 0 ? farSprite : p.layer === 1 ? midSprite : bokehSprite
          const size = p.r * 2
          ctx.globalAlpha = p.opacity * st.opacity
          ctx.drawImage(sprite, p.x - p.r, p.y - p.r, size, size)
        } else {
          p.tumble += p.tumbleSpeed
          p.rotation += p.rotSpeed
          drawLeaf(ctx, p.x, p.y, p.r, p.rotation, 0.45 + 0.55 * Math.abs(Math.cos(p.tumble)), p.color, p.opacity * st.opacity)
        }
      }
      ctx.globalAlpha = 1

      // 2. Card contour snow caps (exact border-radius arc + soft cubic Bezier crest)
      for (const s of surfaces) {
        if (isWinter) {
          if (mouse.speed > 1 && mouse.x > s.rect.left && mouse.x < s.rect.right && mouse.y > s.rect.top - 24 && mouse.y < s.rect.top + 16 && s.entry.fill > 1) {
            s.entry.fill = Math.max(0, s.entry.fill - 0.5)
            if (Math.random() < 0.3) spawnPowderPuff(mouse.x, s.rect.top, 1)
          }
          drawCardSnowCap(ctx, s.rect, s.rL, s.rR, s.entry.fill, st.pileScale, st.opacity)
        }
      }

      // 3. Soft Gaussian wake displacement + bottom snow drift
      if (mouse.speed > 1 && mouse.y > canvas.height - 90) {
        const radius = 10
        const centerIdx = Math.floor(mouse.x / BIN_WIDTH)
        for (let offset = -radius; offset <= radius; offset++) {
          const idx = centerIdx + offset
          if (idx < 0 || idx >= bottomBins.length) continue
          const g = Math.exp(-(offset * offset) / (2 * 16))
          const indent = g * Math.min(1.8, 0.4 + mouse.speed * 0.04)
          if (bottomBins[idx] > 0.4) {
            bottomBins[idx] = Math.max(0, bottomBins[idx] - indent)
          }
          // Gentle displaced mounds at the wake edges
          if (Math.abs(offset) >= 7 && Math.abs(offset) <= 10) {
            bottomBins[idx] = Math.min(MAX_BOTTOM_HEIGHT, bottomBins[idx] + indent * 0.35)
          }
        }
        if (Math.random() < 0.4) spawnPowderPuff(mouse.x, canvas.height - (bottomBins[centerIdx] || 0), 2)
      }

      if (isWinter) {
        drawBottomSnowPile(ctx, canvas.width, canvas.height, bottomBins, st.pileScale, st.opacity)
      } else {
        for (let i = 0; i < bottomBins.length; i += 2) {
          const h = bottomBins[i] * st.pileScale
          if (h < 1.1) continue
          drawLeaf(ctx, i * BIN_WIDTH, canvas.height - h * 0.45, Math.min(8, 4 + h * 0.2), (i * 0.9) % Math.PI, 0.95, LEAF_COLORS[i % LEAF_COLORS.length], st.opacity * 0.88)
        }
      }

      // 4. Soft powder puff particles (low arc, high air drag)
      for (let i = 0; i < PUFF_POOL_SIZE; i++) {
        const p = puffPool[i]
        if (!p.active) continue
        p.x += p.vx
        p.y += p.vy
        p.vx *= 0.92 // heavy air drag
        p.vy += 0.065 // gentle gravity settling back down
        p.life -= p.decay
        if (p.life <= 0 || p.y > canvas.height + 12) {
          p.active = false
          continue
        }
        if (isWinter) {
          ctx.globalAlpha = p.life * 0.65 * st.opacity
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
    }
  }, [activeSeason])

  if (activeSeason === 'none') return null

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none"
      style={{ zIndex: 9999 }}
    />
  )
}
