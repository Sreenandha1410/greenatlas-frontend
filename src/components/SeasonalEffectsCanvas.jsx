import { useEffect, useRef, useState } from 'react'
import { useSeason } from '../context/DarkModeContext'

const LEAF_COLORS = ['#d97706', '#b45309', '#dc2626', '#ea580c', '#ca8a04', '#9a3412']
const SURFACE_SELECTOR = '.card, .card-clay, .btn-primary, .btn-secondary, .input'
const BIN_WIDTH = 6
const MAX_BOTTOM_HEIGHT = 30
const MAX_CARD_HEIGHT = 12
const SPLASH_POOL_SIZE = 220

// Smooth layered sine noise for organic horizontal drift
function windNoise(t, seed) {
  return (
    Math.sin(t * 0.55 + seed) * 0.55 +
    Math.sin(t * 1.3 + seed * 2.1) * 0.3 +
    Math.sin(t * 2.4 + seed * 0.7) * 0.15
  )
}

// Detailed vector autumn leaf with stem and central/side veins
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

  ctx.strokeStyle = 'rgba(55, 18, 4, 0.42)'
  ctx.lineWidth = 0.75
  ctx.beginPath()
  ctx.moveTo(0, size * 1.28)
  ctx.lineTo(0, -size * 0.72)
  ctx.stroke()

  ctx.lineWidth = 0.45
  ctx.beginPath()
  ctx.moveTo(0, size * 0.22)
  ctx.lineTo(-size * 0.36, -size * 0.08)
  ctx.moveTo(0, size * 0.22)
  ctx.lineTo(size * 0.36, -size * 0.08)
  ctx.stroke()
  ctx.restore()
}

// Gaussian / cellular automata relaxation pass for soft rolling snow drifts
function relaxHeightmap(bins, iterations = 1) {
  const len = bins.length
  if (len < 3) return
  for (let iter = 0; iter < iterations; iter++) {
    for (let i = 1; i < len - 1; i++) {
      const avg = bins[i - 1] * 0.22 + bins[i] * 0.56 + bins[i + 1] * 0.22
      bins[i] = avg
    }
  }
}

// Render smooth volumetric snow pile contoured to top border-radius
function drawSnowPile(ctx, startX, baseY, bins, maxH, scale, opacity, rL = 0, rR = 0, width = 0, isBottom = false) {
  if (opacity <= 0.01 || scale <= 0.01) return
  let any = false
  for (let i = 0; i < bins.length; i++) {
    if (bins[i] > 0.2) {
      any = true
      break
    }
  }
  if (!any) return

  relaxHeightmap(bins, 1)

  const grad = ctx.createLinearGradient(0, baseY - maxH * scale, 0, baseY + 2)
  grad.addColorStop(0, `rgba(255, 255, 255, ${0.96 * opacity})`)
  grad.addColorStop(0.58, `rgba(226, 232, 240, ${0.9 * opacity})`)
  grad.addColorStop(1, `rgba(203, 213, 225, ${0.78 * opacity})`)

  ctx.save()
  ctx.fillStyle = grad
  ctx.beginPath()
  ctx.moveTo(startX, baseY + (isBottom ? 4 : 1))

  for (let i = 0; i < bins.length; i++) {
    const x = startX + i * BIN_WIDTH
    const dx = x - startX
    // Taper pile height smoothly over rounded top corners
    let cornerFactor = 1
    if (!isBottom && rL > 0 && dx < rL) {
      const t = Math.max(0, Math.min(1, dx / rL))
      cornerFactor = Math.sin(t * Math.PI * 0.5)
    } else if (!isBottom && rR > 0 && width - dx < rR) {
      const t = Math.max(0, Math.min(1, (width - dx) / rR))
      cornerFactor = Math.sin(t * Math.PI * 0.5)
    }
    const y = baseY - bins[i] * scale * cornerFactor

    if (i === 0) {
      ctx.lineTo(x, y)
    } else {
      const px = startX + (i - 1) * BIN_WIDTH
      const pdx = px - startX
      let pFactor = 1
      if (!isBottom && rL > 0 && pdx < rL) {
        pFactor = Math.sin(Math.max(0, Math.min(1, pdx / rL)) * Math.PI * 0.5)
      } else if (!isBottom && rR > 0 && width - pdx < rR) {
        pFactor = Math.sin(Math.max(0, Math.min(1, (width - pdx) / rR)) * Math.PI * 0.5)
      }
      const py = baseY - bins[i - 1] * scale * pFactor
      ctx.quadraticCurveTo(px, py, (px + x) * 0.5, (py + y) * 0.5)
    }
  }

  ctx.lineTo(startX + (bins.length - 1) * BIN_WIDTH, baseY + (isBottom ? 4 : 1))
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

  const bgCanvasRef = useRef(null)
  const fgCanvasRef = useRef(null)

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

    const bgCanvas = bgCanvasRef.current
    const fgCanvas = fgCanvasRef.current
    if (!bgCanvas || !fgCanvas) return

    const bgCtx = bgCanvas.getContext('2d')
    const fgCtx = fgCanvas.getContext('2d')
    const isWinter = activeSeason === 'winter'

    let rafId = null
    let paused = false
    let frame = 0
    let time = 0

    const resize = () => {
      bgCanvas.width = fgCanvas.width = window.innerWidth
      bgCanvas.height = fgCanvas.height = window.innerHeight
    }
    resize()

    // Heightmaps
    let bottomBins = new Array(Math.ceil(window.innerWidth / BIN_WIDTH)).fill(0)
    const surfaceMap = new WeakMap()
    const hoverBound = new WeakSet()
    let surfaces = []

    const onVisibility = () => {
      paused = document.hidden
      if (!paused && !rafId) rafId = requestAnimationFrame(animate)
    }
    document.addEventListener('visibilitychange', onVisibility)

    // Mouse tracking with velocity
    const mouse = { x: -999, y: -999, vx: 0, vy: 0, speed: 0 }
    const onMove = (e) => {
      const nvx = e.clientX - mouse.x
      const nvy = e.clientY - mouse.y
      mouse.vx = mouse.x === -999 ? 0 : nvx
      mouse.vy = mouse.y === -999 ? 0 : nvy
      mouse.speed = Math.hypot(mouse.vx, mouse.vy)
      mouse.x = e.clientX
      mouse.y = e.clientY
    }
    const onLeave = () => {
      mouse.x = -999
      mouse.y = -999
      mouse.vx = mouse.vy = mouse.speed = 0
    }
    window.addEventListener('mousemove', onMove, { passive: true })
    window.addEventListener('mouseleave', onLeave)

    // Object-pooled splash particles
    const splashPool = Array.from({ length: SPLASH_POOL_SIZE }, () => ({
      active: false,
      x: 0, y: 0, vx: 0, vy: 0,
      r: 1.5, life: 0, decay: 0.025,
      color: '#ffffff', rotation: 0, rotSpeed: 0,
    }))
    let splashCursor = 0

    const spawnSplash = (x, y, count = 3, boost = 1) => {
      for (let i = 0; i < count; i++) {
        const sp = splashPool[splashCursor]
        splashCursor = (splashCursor + 1) % SPLASH_POOL_SIZE
        sp.active = true
        sp.x = x + (Math.random() - 0.5) * 8
        sp.y = y
        sp.vx = (Math.random() - 0.5) * 3.6 * boost + mouse.vx * 0.12
        sp.vy = -(Math.random() * 2.8 + 1.4) * boost
        sp.r = isWinter ? Math.random() * 1.7 + 0.7 : Math.random() * 3.4 + 2.5
        sp.life = 1
        sp.decay = Math.random() * 0.024 + 0.018
        sp.color = LEAF_COLORS[Math.floor(Math.random() * LEAF_COLORS.length)]
        sp.rotation = Math.random() * Math.PI * 2
        sp.rotSpeed = (Math.random() - 0.5) * 0.16
      }
    }

    // Track rounded card surfaces with ResizeObserver
    const refreshSurfaces = () => {
      const els = document.querySelectorAll(SURFACE_SELECTOR)
      const next = []
      els.forEach((el) => {
        const rect = el.getBoundingClientRect()
        if (rect.width < 48 || rect.height < 22 || rect.bottom < 0 || rect.top > window.innerHeight) {
          return
        }
        const style = window.getComputedStyle(el)
        const rL = parseFloat(style.borderTopLeftRadius) || 0
        const rR = parseFloat(style.borderTopRightRadius) || 0
        const binCount = Math.max(2, Math.ceil(rect.width / BIN_WIDTH))
        let bins = surfaceMap.get(el)
        if (!bins || bins.length !== binCount) {
          bins = new Array(binCount).fill(0)
          surfaceMap.set(el, bins)
        }
        if (isWinter && !hoverBound.has(el)) {
          hoverBound.add(el)
          el.addEventListener('mouseenter', () => {
            const r = el.getBoundingClientRect()
            spawnSplash(r.left + r.width * (0.25 + Math.random() * 0.5), r.top, 3, 0.65)
          })
        }
        next.push({ el, rect, bins, rL, rR })
      })
      surfaces = next
    }
    refreshSurfaces()

    const ro = new ResizeObserver(() => {
      resize()
      bottomBins = new Array(Math.ceil(window.innerWidth / BIN_WIDTH)).fill(0)
      refreshSurfaces()
    })
    ro.observe(document.documentElement)
    window.addEventListener('scroll', refreshSurfaces, { passive: true })

    // 3-layer parallax snow / autumn leaves pool
    const makeParticle = (layer) => {
      // 0 = background, 1 = midground, 2 = foreground bokeh
      const rSnow = layer === 0 ? Math.random() * 0.9 + 0.6 : layer === 1 ? Math.random() * 1.2 + 1.1 : Math.random() * 1.9 + 1.8
      const vySnow = layer === 0 ? Math.random() * 0.28 + 0.18 : layer === 1 ? Math.random() * 0.45 + 0.32 : Math.random() * 0.65 + 0.45
      return {
        layer,
        x: Math.random() * bgCanvas.width,
        y: Math.random() * bgCanvas.height,
        r: isWinter ? rSnow : Math.random() * 4.2 + 5.2 + layer * 1.2,
        vy: isWinter ? vySnow : Math.random() * 0.45 + 0.3 + layer * 0.12,
        seed: Math.random() * 100,
        tumble: Math.random() * Math.PI * 2,
        tumbleSpeed: Math.random() * 0.032 + 0.014,
        rotation: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.026,
        opacity: isWinter
          ? layer === 0 ? 0.36 : layer === 1 ? 0.6 : 0.48
          : layer === 0 ? 0.6 : 0.85,
        color: LEAF_COLORS[Math.floor(Math.random() * LEAF_COLORS.length)],
      }
    }

    const particles = isWinter
      ? [
          ...Array.from({ length: 58 }, () => makeParticle(0)),
          ...Array.from({ length: 48 }, () => makeParticle(1)),
          ...Array.from({ length: 24 }, () => makeParticle(2)),
        ]
      : [
          ...Array.from({ length: 16 }, () => makeParticle(0)),
          ...Array.from({ length: 16 }, () => makeParticle(1)),
          ...Array.from({ length: 10 }, () => makeParticle(2)),
        ]

    const animate = () => {
      if (paused) {
        rafId = null
        return
      }
      frame++
      time += 0.016

      // Smooth fade-in (500ms) & melt/fade-out (800ms)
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
        st.opacity = Math.min(1, st.opacity + 0.034)
      }

      if (frame % 10 === 0) refreshSurfaces()

      // Periodic wind gust
      const gust = Math.sin(time * 0.22) * 0.45 + Math.max(0, Math.sin(time * 0.61)) * 0.35

      bgCtx.clearRect(0, 0, bgCanvas.width, bgCanvas.height)
      fgCtx.clearRect(0, 0, fgCanvas.width, fgCanvas.height)

      // 1. Update & draw falling particles on background canvas
      for (const p of particles) {
        p.tumble += p.tumbleSpeed
        p.rotation += p.rotSpeed
        const drift = windNoise(time, p.seed) * (isWinter ? 0.35 : 0.9) + gust * (0.35 + p.layer * 0.2)
        p.x += drift
        p.y += p.vy

        // Gentle mouse wake
        const dx = p.x - mouse.x
        const dy = p.y - mouse.y
        const dist = Math.hypot(dx, dy)
        if (dist < 78 && dist > 0) {
          const force = (78 - dist) / 78
          p.x += (dx / dist) * force * 2.8 + mouse.vx * 0.04 * force
          p.y += (dy / dist) * force * 1.8
        }

        let landed = false
        if (!st.exiting && p.layer >= 1) {
          for (const s of surfaces) {
            if (
              p.x >= s.rect.left + 2 &&
              p.x <= s.rect.right - 2 &&
              p.y >= s.rect.top - 2 &&
              p.y <= s.rect.top + 6
            ) {
              const bi = Math.floor((p.x - s.rect.left) / BIN_WIDTH)
              if (bi >= 0 && bi < s.bins.length && s.bins[bi] < MAX_CARD_HEIGHT) {
                s.bins[bi] += isWinter ? 0.9 : 1.1
              }
              landed = true
              break
            }
          }
        }

        if (!landed && !st.exiting && p.y > bgCanvas.height - 5) {
          const bi = Math.floor(p.x / BIN_WIDTH)
          if (bi >= 0 && bi < bottomBins.length && bottomBins[bi] < MAX_BOTTOM_HEIGHT) {
            bottomBins[bi] += isWinter ? 0.85 : 1.2
          }
          landed = true
        } else if (st.exiting && p.y > bgCanvas.height + 16) {
          landed = true
        }

        if (landed && !st.exiting) {
          p.y = -12
          p.x = Math.random() * bgCanvas.width
        }
        if (p.x > bgCanvas.width + 16) p.x = -16
        if (p.x < -16) p.x = bgCanvas.width + 16

        if (isWinter) {
          const grad = bgCtx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * (p.layer === 2 ? 2.4 : 1.8))
          grad.addColorStop(0, `rgba(255, 255, 255, ${p.opacity * st.opacity})`)
          grad.addColorStop(1, 'rgba(255, 255, 255, 0)')
          bgCtx.fillStyle = grad
          bgCtx.beginPath()
          bgCtx.arc(p.x, p.y, p.r * (p.layer === 2 ? 2.4 : 1.8), 0, Math.PI * 2)
          bgCtx.fill()
        } else {
          const scaleX = 0.42 + 0.58 * Math.abs(Math.cos(p.tumble))
          drawLeaf(bgCtx, p.x, p.y, p.r, p.rotation, scaleX, p.color, p.opacity * st.opacity)
        }
      }

      // 2. Carve / splash + render card/button snow caps
      for (const s of surfaces) {
        if (mouse.speed > 1 && mouse.y > s.rect.top - 40 && mouse.y < s.rect.top + 32) {
          for (let i = 0; i < s.bins.length; i++) {
            const bx = s.rect.left + i * BIN_WIDTH
            const d = Math.abs(bx - mouse.x)
            if (d < 42 && s.bins[i] > 0.6) {
              const carve = Math.min(s.bins[i], 1.2 + mouse.speed * 0.08)
              s.bins[i] -= carve
              if (Math.random() < 0.35) spawnSplash(bx, s.rect.top - s.bins[i], 2, 0.9)
            }
          }
        }
        if (isWinter) {
          drawSnowPile(fgCtx, s.rect.left, s.rect.top, s.bins, MAX_CARD_HEIGHT, st.pileScale, st.opacity, s.rL, s.rR, s.rect.width, false)
        } else {
          for (let i = 0; i < s.bins.length; i += 3) {
            if (s.bins[i] < 1.5) continue
            drawLeaf(fgCtx, s.rect.left + i * BIN_WIDTH, s.rect.top - 2, 5.2, i * 0.8, 0.9, LEAF_COLORS[i % LEAF_COLORS.length], st.opacity * 0.9)
          }
        }
      }

      // 3. Carve / splash + render bottom viewport pile
      if (mouse.speed > 1 && mouse.y > fgCanvas.height - 95) {
        for (let i = 0; i < bottomBins.length; i++) {
          const bx = i * BIN_WIDTH
          const d = Math.abs(bx - mouse.x)
          if (d < 56 && bottomBins[i] > 0.6) {
            const carve = Math.min(bottomBins[i], 1.5 + mouse.speed * 0.1)
            bottomBins[i] -= carve
            // Push snow slightly outward to wake edges
            if (i > 1 && d > 28) bottomBins[i - 1] = Math.min(MAX_BOTTOM_HEIGHT, bottomBins[i - 1] + carve * 0.25)
            if (i < bottomBins.length - 2 && d > 28) bottomBins[i + 1] = Math.min(MAX_BOTTOM_HEIGHT, bottomBins[i + 1] + carve * 0.25)
            if (Math.random() < 0.5) spawnSplash(bx, fgCanvas.height - bottomBins[i], 2, 1.05)
          }
        }
      }

      if (isWinter) {
        drawSnowPile(fgCtx, 0, fgCanvas.height, bottomBins, MAX_BOTTOM_HEIGHT, st.pileScale, st.opacity, 0, 0, fgCanvas.width, true)
      } else {
        for (let i = 0; i < bottomBins.length; i += 2) {
          const h = bottomBins[i] * st.pileScale
          if (h < 1.1) continue
          drawLeaf(fgCtx, i * BIN_WIDTH, fgCanvas.height - h * 0.45, Math.min(8.5, 4 + h * 0.22), (i * 0.9) % Math.PI, 0.95, LEAF_COLORS[i % LEAF_COLORS.length], st.opacity * 0.9)
        }
      }

      // 4. Update & draw pooled splash particles
      for (let i = 0; i < SPLASH_POOL_SIZE; i++) {
        const sp = splashPool[i]
        if (!sp.active) continue
        sp.x += sp.vx
        sp.y += sp.vy
        sp.vy += 0.14
        sp.rotation += sp.rotSpeed
        sp.life -= sp.decay
        if (sp.life <= 0 || sp.y > fgCanvas.height + 10) {
          sp.active = false
          continue
        }
        if (isWinter) {
          fgCtx.fillStyle = `rgba(255, 255, 255, ${sp.life * st.opacity})`
          fgCtx.beginPath()
          fgCtx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2)
          fgCtx.fill()
        } else {
          drawLeaf(fgCtx, sp.x, sp.y, sp.r, sp.rotation, 0.85, sp.color, sp.life * st.opacity)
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
      ro.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('scroll', refreshSurfaces)
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseleave', onLeave)
    }
  }, [activeSeason])

  if (activeSeason === 'none') return null

  return (
    <>
      <canvas ref={bgCanvasRef} aria-hidden="true" className="fixed inset-0 z-0 pointer-events-none" />
      <canvas ref={fgCanvasRef} aria-hidden="true" className="fixed inset-0 z-[60] pointer-events-none" />
    </>
  )
}
