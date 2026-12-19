import { useEffect, useRef, useState } from 'react'
import { useSeason } from '../context/DarkModeContext'

const LEAF_COLORS = ['#d97706', '#b45309', '#dc2626', '#ea580c', '#ca8a04', '#9a3412']
const SURFACE_SELECTOR = '.card, .card-clay, .btn-primary, .btn-secondary, .input'
const BIN_WIDTH = 8

export default function SeasonalOverlay() {
  const { season, effectsEnabled } = useSeason()
  const bgCanvasRef = useRef(null)
  const fgCanvasRef = useRef(null)
  const [visible, setVisible] = useState(false)
  const [activeSeason, setActiveSeason] = useState(season)

  // Smooth fade-out -> switch -> fade-in when changing modes
  useEffect(() => {
    if (!effectsEnabled || season === 'none') {
      setVisible(false)
      const t = setTimeout(() => setActiveSeason('none'), 450)
      return () => clearTimeout(t)
    }
    if (season !== activeSeason) {
      setVisible(false)
      const t = setTimeout(() => {
        setActiveSeason(season)
        setVisible(true)
      }, 300)
      return () => clearTimeout(t)
    }
    setVisible(true)
  }, [season, effectsEnabled, activeSeason])

  useEffect(() => {
    if (activeSeason === 'none') return

    const bgCanvas = bgCanvasRef.current
    const fgCanvas = fgCanvasRef.current
    if (!bgCanvas || !fgCanvas) return

    const bgCtx = bgCanvas.getContext('2d')
    const fgCtx = fgCanvas.getContext('2d')
    const isWinter = activeSeason === 'winter'
    let rafId
    let frame = 0

    const resize = () => {
      bgCanvas.width = fgCanvas.width = window.innerWidth
      bgCanvas.height = fgCanvas.height = window.innerHeight
    }
    resize()
    window.addEventListener('resize', resize)

    // Mouse state
    const mouse = { x: -999, y: -999, vx: 0, vy: 0, radius: 75 }
    const onMove = (e) => {
      mouse.vx = e.clientX - mouse.x
      mouse.vy = e.clientY - mouse.y
      mouse.x = e.clientX
      mouse.y = e.clientY
    }
    const onLeave = () => {
      mouse.x = -999
      mouse.y = -999
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseleave', onLeave)

    // Bottom bank heightmap
    let bottomBins = new Array(Math.ceil(window.innerWidth / BIN_WIDTH)).fill(0)

    // Per-element top-edge heightmaps (WeakMap keyed by DOM element)
    const surfaceMap = new WeakMap()
    let surfaces = []

    const refreshSurfaces = () => {
      const els = document.querySelectorAll(SURFACE_SELECTOR)
      const next = []
      els.forEach((el) => {
        const rect = el.getBoundingClientRect()
        if (
          rect.width < 40 ||
          rect.height < 20 ||
          rect.bottom < 0 ||
          rect.top > window.innerHeight
        ) {
          return
        }
        const binCount = Math.max(2, Math.ceil(rect.width / BIN_WIDTH))
        let bins = surfaceMap.get(el)
        if (!bins || bins.length !== binCount) {
          bins = new Array(binCount).fill(0)
          surfaceMap.set(el, bins)
        }
        next.push({ el, rect, bins })
      })
      surfaces = next
    }
    refreshSurfaces()

    // Splash particles created when sweeping snow or leaves
    const splashes = []
    const spawnSplash = (x, y, count = 2) => {
      if (splashes.length > 180) return
      for (let i = 0; i < count; i++) {
        splashes.push({
          x,
          y,
          vx: (Math.random() - 0.5) * 3.8 + mouse.vx * 0.14,
          vy: -(Math.random() * 2.8 + 1.4),
          r: isWinter ? Math.random() * 1.9 + 0.8 : Math.random() * 3.2 + 2.4,
          life: 1,
          decay: Math.random() * 0.03 + 0.02,
          color: LEAF_COLORS[Math.floor(Math.random() * LEAF_COLORS.length)],
          rotation: Math.random() * Math.PI * 2,
          rotSpeed: (Math.random() - 0.5) * 0.15,
        })
      }
    }

    // Falling particles (smaller, slower, lighter snow; textured autumn leaves)
    const count = isWinter ? 130 : 42
    const particles = Array.from({ length: count }, () => ({
      x: Math.random() * bgCanvas.width,
      y: Math.random() * bgCanvas.height,
      r: isWinter ? Math.random() * 1.4 + 0.7 : Math.random() * 4.5 + 5.5,
      vx: (Math.random() - 0.5) * 0.25,
      vy: isWinter ? Math.random() * 0.42 + 0.22 : Math.random() * 0.55 + 0.35,
      wobble: Math.random() * Math.PI * 2,
      wobbleSpeed: Math.random() * 0.018 + 0.008,
      rotation: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.028,
      tumble: Math.random() * Math.PI * 2,
      tumbleSpeed: Math.random() * 0.035 + 0.015,
      opacity: isWinter ? Math.random() * 0.45 + 0.3 : Math.random() * 0.25 + 0.65,
      color: LEAF_COLORS[Math.floor(Math.random() * LEAF_COLORS.length)],
    }))

    // Detailed leaf shape (stem, lobes, central vein)
    const drawLeaf = (ctx, x, y, size, rotation, scaleX, color, opacity) => {
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(rotation)
      ctx.scale(scaleX, 1)
      ctx.globalAlpha = opacity
      ctx.fillStyle = color

      ctx.beginPath()
      ctx.moveTo(0, size)
      ctx.bezierCurveTo(-size * 0.85, size * 0.55, -size * 0.95, -size * 0.25, -size * 0.3, -size * 0.7)
      ctx.quadraticCurveTo(0, -size * 1.05, size * 0.3, -size * 0.7)
      ctx.bezierCurveTo(size * 0.95, -size * 0.25, size * 0.85, size * 0.55, 0, size)
      ctx.closePath()
      ctx.fill()

      // Central vein + stem
      ctx.strokeStyle = 'rgba(60, 20, 5, 0.4)'
      ctx.lineWidth = 0.8
      ctx.beginPath()
      ctx.moveTo(0, size * 1.28)
      ctx.lineTo(0, -size * 0.72)
      ctx.stroke()

      // Side veins
      ctx.lineWidth = 0.5
      ctx.beginPath()
      ctx.moveTo(0, size * 0.2)
      ctx.lineTo(-size * 0.38, -size * 0.1)
      ctx.moveTo(0, size * 0.2)
      ctx.lineTo(size * 0.38, -size * 0.1)
      ctx.stroke()

      ctx.restore()
    }

    // Soft smooth snow pile renderer (quadratic curve)
    const drawSmoothPile = (ctx, startX, baseY, bins, maxH, isBottom) => {
      let hasPile = false
      for (let i = 0; i < bins.length; i++) {
        if (bins[i] > 0.25) {
          hasPile = true
          break
        }
      }
      if (!hasPile) return

      // Light smoothing pass so piles look organic
      for (let i = 1; i < bins.length - 1; i++) {
        bins[i] = bins[i] * 0.92 + ((bins[i - 1] + bins[i + 1]) * 0.5) * 0.08
      }

      if (isWinter) {
        const grad = ctx.createLinearGradient(0, baseY - maxH, 0, baseY + 2)
        grad.addColorStop(0, 'rgba(255, 255, 255, 0.95)')
        grad.addColorStop(1, 'rgba(218, 236, 252, 0.72)')
        ctx.fillStyle = grad
        ctx.beginPath()
        ctx.moveTo(startX, baseY + (isBottom ? 4 : 1))
        for (let i = 0; i < bins.length; i++) {
          const x = startX + i * BIN_WIDTH
          const y = baseY - bins[i]
          if (i === 0) {
            ctx.lineTo(x, y)
          } else {
            const px = startX + (i - 1) * BIN_WIDTH
            const py = baseY - bins[i - 1]
            ctx.quadraticCurveTo(px, py, (px + x) * 0.5, (py + y) * 0.5)
          }
        }
        ctx.lineTo(startX + (bins.length - 1) * BIN_WIDTH, baseY + (isBottom ? 4 : 1))
        ctx.closePath()
        ctx.fill()
      } else {
        // Overlapping autumn leaf clusters along the pile
        for (let i = 0; i < bins.length; i += 2) {
          const h = bins[i]
          if (h < 1.2) continue
          const lx = startX + i * BIN_WIDTH + (i % 4 === 0 ? 1 : -1)
          const ly = baseY - h * 0.45
          const color = LEAF_COLORS[i % LEAF_COLORS.length]
          drawLeaf(ctx, lx, ly, Math.min(8, 3.8 + h * 0.25), (i * 0.9) % Math.PI, 1, color, 0.9)
        }
      }
    }

    const animate = () => {
      frame++
      if (frame % 6 === 0) refreshSurfaces()

      bgCtx.clearRect(0, 0, bgCanvas.width, bgCanvas.height)
      fgCtx.clearRect(0, 0, fgCanvas.width, fgCanvas.height)

      // 1. Update & draw falling particles on BACKGROUND canvas
      for (const p of particles) {
        p.wobble += p.wobbleSpeed
        p.tumble += p.tumbleSpeed
        p.x += p.vx + Math.sin(p.wobble) * (isWinter ? 0.28 : 0.72)
        p.y += p.vy
        p.rotation += p.rotSpeed

        // Gentle mouse air-current push
        const dx = p.x - mouse.x
        const dy = p.y - mouse.y
        const dist = Math.hypot(dx, dy)
        if (dist < mouse.radius && dist > 0) {
          const force = (mouse.radius - dist) / mouse.radius
          p.x += (dx / dist) * force * 3.2 + mouse.vx * 0.05 * force
          p.y += (dy / dist) * force * 2.2 + mouse.vy * 0.04 * force
        }

        // Check landing on any visible card/button/input top edge
        let landed = false
        for (const s of surfaces) {
          if (
            p.x >= s.rect.left &&
            p.x <= s.rect.right &&
            p.y >= s.rect.top - 2 &&
            p.y <= s.rect.top + 6 &&
            p.vy > 0
          ) {
            const bi = Math.floor((p.x - s.rect.left) / BIN_WIDTH)
            if (bi >= 0 && bi < s.bins.length && s.bins[bi] < 11) {
              s.bins[bi] += isWinter ? 0.95 : 1.3
            }
            landed = true
            break
          }
        }

        // Check landing on viewport bottom ledge
        if (!landed && p.y > bgCanvas.height - 5) {
          const bi = Math.floor(p.x / BIN_WIDTH)
          if (bi >= 0 && bi < bottomBins.length && bottomBins[bi] < 30) {
            bottomBins[bi] += isWinter ? 0.85 : 1.15
          }
          landed = true
        }

        if (landed) {
          p.y = -12
          p.x = Math.random() * bgCanvas.width
        }

        if (p.x > bgCanvas.width + 14) p.x = -14
        if (p.x < -14) p.x = bgCanvas.width + 14

        if (isWinter) {
          const g = bgCtx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 2)
          g.addColorStop(0, `rgba(255, 255, 255, ${p.opacity})`)
          g.addColorStop(1, 'rgba(255, 255, 255, 0)')
          bgCtx.fillStyle = g
          bgCtx.beginPath()
          bgCtx.arc(p.x, p.y, p.r * 2, 0, Math.PI * 2)
          bgCtx.fill()
        } else {
          const scaleX = 0.45 + 0.55 * Math.abs(Math.cos(p.tumble))
          drawLeaf(bgCtx, p.x, p.y, p.r, p.rotation, scaleX, p.color, p.opacity)
        }
      }

      // 2. Sweep & draw piles on every visible card/button/input top edge
      for (const s of surfaces) {
        if (mouse.y > s.rect.top - 45 && mouse.y < s.rect.top + 35) {
          for (let i = 0; i < s.bins.length; i++) {
            const bx = s.rect.left + i * BIN_WIDTH
            if (Math.abs(bx - mouse.x) < 42 && s.bins[i] > 0.6) {
              const removed = Math.min(s.bins[i], 2.2)
              s.bins[i] -= removed
              if (Math.random() < 0.35) spawnSplash(bx, s.rect.top - s.bins[i], 1)
            }
          }
        }
        drawSmoothPile(fgCtx, s.rect.left, s.rect.top, s.bins, 12, false)
      }

      // 3. Sweep & draw bottom viewport pile
      if (mouse.y > fgCanvas.height - 90) {
        for (let i = 0; i < bottomBins.length; i++) {
          const bx = i * BIN_WIDTH
          if (Math.abs(bx - mouse.x) < 55 && bottomBins[i] > 0.6) {
            const removed = Math.min(bottomBins[i], 2.5)
            bottomBins[i] -= removed
            if (Math.random() < 0.45) spawnSplash(bx, fgCanvas.height - bottomBins[i], 1)
          }
        }
      }
      drawSmoothPile(fgCtx, 0, fgCanvas.height, bottomBins, 32, true)

      // 4. Update & draw splashing particles on FOREGROUND canvas
      for (let i = splashes.length - 1; i >= 0; i--) {
        const sp = splashes[i]
        sp.x += sp.vx
        sp.y += sp.vy
        sp.vy += 0.14 // gravity arc
        sp.rotation += sp.rotSpeed
        sp.life -= sp.decay
        if (sp.life <= 0) {
          splashes.splice(i, 1)
          continue
        }
        if (isWinter) {
          fgCtx.fillStyle = `rgba(255, 255, 255, ${sp.life * 0.9})`
          fgCtx.beginPath()
          fgCtx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2)
          fgCtx.fill()
        } else {
          drawLeaf(fgCtx, sp.x, sp.y, sp.r, sp.rotation, 0.85, sp.color, sp.life)
        }
      }

      mouse.vx *= 0.82
      mouse.vy *= 0.82
      rafId = requestAnimationFrame(animate)
    }

    animate()

    return () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener('resize', resize)
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseleave', onLeave)
    }
  }, [activeSeason])

  if (activeSeason === 'none') return null

  const fadeClass = `transition-opacity duration-500 ease-in-out ${
    visible ? 'opacity-100' : 'opacity-0'
  }`

  return (
    <>
      {/* Background falling particles (behind translucent UI) */}
      <canvas
        ref={bgCanvasRef}
        aria-hidden="true"
        className={`fixed inset-0 z-0 pointer-events-none ${fadeClass}`}
      />
      {/* Foreground piles + upward mouse splash particles */}
      <canvas
        ref={fgCanvasRef}
        aria-hidden="true"
        className={`fixed inset-0 z-[60] pointer-events-none ${fadeClass}`}
      />
    </>
  )
}
