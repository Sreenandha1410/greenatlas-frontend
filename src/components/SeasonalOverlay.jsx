import { useEffect, useRef } from 'react'
import { useSeason } from '../context/DarkModeContext'

const LEAF_COLORS = ['#d97706', '#b45309', '#dc2626', '#ea580c', '#f59e0b']

export default function SeasonalOverlay() {
  const { season, effectsEnabled } = useSeason()
  const canvasRef = useRef(null)

  useEffect(() => {
    if (!effectsEnabled || season === 'none') return

    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    let rafId

    const resize = () => {
      canvas.width = window.innerWidth
      canvas.height = window.innerHeight
    }
    resize()
    window.addEventListener('resize', resize)

    const isWinter = season === 'winter'
    const count = isWinter ? 120 : 45

    // Mouse repulsion / sweeping state
    const mouse = { x: -999, y: -999, vx: 0, vy: 0, radius: 95 }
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

    // Bottom snow-chunk accumulation grid (winter only)
    const binWidth = 10
    let bins = new Array(Math.ceil(window.innerWidth / binWidth)).fill(0)

    const particles = Array.from({ length: count }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: isWinter ? Math.random() * 3.2 + 1.2 : Math.random() * 6 + 5,
      vx: (Math.random() - 0.5) * 0.6,
      vy: isWinter ? Math.random() * 1.1 + 0.5 : Math.random() * 1.0 + 0.6,
      wobble: Math.random() * Math.PI * 2,
      wobbleSpeed: Math.random() * 0.03 + 0.01,
      rotation: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.04,
      opacity: isWinter ? Math.random() * 0.55 + 0.35 : Math.random() * 0.4 + 0.55,
      color: LEAF_COLORS[Math.floor(Math.random() * LEAF_COLORS.length)],
    }))

    const drawLeaf = (p) => {
      ctx.save()
      ctx.translate(p.x, p.y)
      ctx.rotate(p.rotation)
      ctx.globalAlpha = p.opacity
      ctx.fillStyle = p.color
      ctx.beginPath()
      ctx.ellipse(0, 0, p.r, p.r * 0.52, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }

    const animate = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height)

      // Update & draw falling particles
      for (const p of particles) {
        p.wobble += p.wobbleSpeed
        p.x += p.vx + Math.sin(p.wobble) * (isWinter ? 0.45 : 0.9)
        p.y += p.vy
        p.rotation += p.rotSpeed

        // Mouse push / clean interaction
        const dx = p.x - mouse.x
        const dy = p.y - mouse.y
        const dist = Math.hypot(dx, dy)
        if (dist < mouse.radius && dist > 0) {
          const force = (mouse.radius - dist) / mouse.radius
          p.x += (dx / dist) * force * 6 + mouse.vx * 0.08 * force
          p.y += (dy / dist) * force * 4 + mouse.vy * 0.06 * force
        }

        // Accumulate snow on bottom ledge
        if (isWinter && p.y > canvas.height - 6) {
          const idx = Math.floor(p.x / binWidth)
          if (idx >= 0 && idx < bins.length && bins[idx] < 24) {
            bins[idx] += 0.35
          }
          p.y = -10
          p.x = Math.random() * canvas.width
        } else if (p.y > canvas.height + 16) {
          p.y = -16
          p.x = Math.random() * canvas.width
        }

        if (p.x > canvas.width + 16) p.x = -16
        if (p.x < -16) p.x = canvas.width + 16

        if (isWinter) {
          ctx.beginPath()
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
          ctx.fillStyle = `rgba(255, 255, 255, ${p.opacity})`
          ctx.shadowColor = 'rgba(200, 230, 255, 0.7)'
          ctx.shadowBlur = 4
          ctx.fill()
        } else {
          drawLeaf(p)
        }
      }

      // Draw & sweep bottom snow bank (winter only)
      if (isWinter) {
        ctx.shadowBlur = 0
        ctx.fillStyle = 'rgba(240, 248, 255, 0.88)'
        ctx.beginPath()
        ctx.moveTo(0, canvas.height)
        for (let i = 0; i < bins.length; i++) {
          const bx = i * binWidth
          // Mouse clears snow pile when hovering near bottom
          if (Math.abs(bx - mouse.x) < 55 && mouse.y > canvas.height - 80) {
            bins[i] = Math.max(0, bins[i] - 1.4)
          }
          ctx.lineTo(bx, canvas.height - bins[i])
        }
        ctx.lineTo(canvas.width, canvas.height)
        ctx.closePath()
        ctx.fill()
      }

      mouse.vx *= 0.85
      mouse.vy *= 0.85
      rafId = requestAnimationFrame(animate)
    }

    animate()

    return () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener('resize', resize)
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseleave', onLeave)
    }
  }, [season, effectsEnabled])

  if (!effectsEnabled || season === 'none') return null

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-[60] pointer-events-none"
    />
  )
}
