import { MotionConfig, motion } from 'framer-motion'
import {
  ArrowRight,
  ArrowUpRight,
  Github,
  Linkedin,
  Mail,
  MapPin,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import portraitImg from './assets/portrait.jpeg'

/* ─────────────────────────────────────
   AMBIENT CURSOR LIGHT FIELD
───────────────────────────────────── */

function CursorAmbientField() {
  const primaryRef = useRef<HTMLDivElement>(null)
  const secondaryRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const primary = primaryRef.current
    const secondary = secondaryRef.current
    if (!primary || !secondary) return

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    const coarseQuery = window.matchMedia('(hover: none), (pointer: coarse)')

    if (motionQuery.matches || coarseQuery.matches) {
      return
    }

    let raf = 0
    let isRunning = false
    let isVisible = false
    let targetX = window.innerWidth * 0.5
    let targetY = window.innerHeight * 0.35
    let x1 = targetX
    let y1 = targetY
    let x2 = targetX
    let y2 = targetY
    let opacity = 0

    const wake = () => {
      if (isRunning || motionQuery.matches || coarseQuery.matches) return
      isRunning = true
      raf = requestAnimationFrame(render)
    }

    const render = () => {
      const targetOpacity = isVisible && document.visibilityState !== 'hidden' ? 1 : 0
      opacity += (targetOpacity - opacity) * 0.08

      const dx1 = targetX - x1
      const dy1 = targetY - y1
      x1 += dx1 * 0.085
      y1 += dy1 * 0.085

      const dx2 = targetX - x2
      const dy2 = targetY - y2
      x2 += dx2 * 0.042
      y2 += dy2 * 0.042

      const speed = Math.min(Math.hypot(dx1, dy1), 160)
      const stretch = 1 + speed * 0.0022
      const squash = 1 - speed * 0.0008
      const angle = speed > 1 ? Math.atan2(dy1, dx1) : 0

      primary.style.opacity = opacity.toFixed(3)
      primary.style.transform = `translate3d(${x1}px, ${y1}px, 0) translate(-50%, -50%) rotate(${angle.toFixed(3)}rad) scale(${stretch.toFixed(3)}, ${squash.toFixed(3)})`

      secondary.style.opacity = (opacity * 0.85).toFixed(3)
      secondary.style.transform = `translate3d(${x2}px, ${y2}px, 0) translate(-50%, -50%)`

      const settled =
        Math.abs(dx1) < 0.35 &&
        Math.abs(dy1) < 0.35 &&
        Math.abs(dx2) < 0.35 &&
        Math.abs(dy2) < 0.35 &&
        Math.abs(targetOpacity - opacity) < 0.01

      if (!settled) {
        raf = requestAnimationFrame(render)
      } else {
        isRunning = false
      }
    }

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      if (!isVisible) {
        x1 = e.clientX
        y1 = e.clientY
        x2 = e.clientX
        y2 = e.clientY
      }
      isVisible = true
      targetX = e.clientX
      targetY = e.clientY
      wake()
    }

    const handlePointerLeave = () => {
      isVisible = false
      wake()
    }

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        isVisible = false
        isRunning = false
        cancelAnimationFrame(raf)
      }
    }

    window.addEventListener('pointermove', handlePointerMove, { passive: true })
    document.addEventListener('pointerleave', handlePointerLeave)
    document.addEventListener('visibilitychange', handleVisibility)

    return () => {
      isRunning = false
      cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', handlePointerMove)
      document.removeEventListener('pointerleave', handlePointerLeave)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [])

  return (
    <div className="cursor-ambient-field" aria-hidden="true">
      <div ref={secondaryRef} className="cursor-ambient-secondary" />
      <div ref={primaryRef} className="cursor-ambient-primary" />
    </div>
  )
}

/* ─────────────────────────────────────
   CINEMATIC TERRAIN & FLOWING TRAIL
───────────────────────────────────── */

const TRAIL_SAMPLES = 220
const RIDGE_SAMPLES = 180

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number) {
  const t2 = t * t
  const t3 = t2 * t
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  )
}

function sampleSpline(
  waypoints: [number, number][],
  count: number,
  outX: Float32Array,
  outY: Float32Array
) {
  const segCount = waypoints.length - 1
  for (let i = 0; i < count; i++) {
    const u = i / (count - 1)
    const scaled = u * segCount
    const seg = Math.min(segCount - 1, Math.floor(scaled))
    const localT = scaled - seg

    const p0 = waypoints[Math.max(0, seg - 1)]
    const p1 = waypoints[seg]
    const p2 = waypoints[Math.min(segCount, seg + 1)]
    const p3 = waypoints[Math.min(segCount, seg + 2)]

    outX[i] = catmullRom(p0[0], p1[0], p2[0], p3[0], localT)
    outY[i] = catmullRom(p0[1], p1[1], p2[1], p3[1], localT)
  }
}

function drawSmoothCurve(
  targetCtx: CanvasRenderingContext2D,
  pts: [number, number][],
  move = true
) {
  if (move) {
    targetCtx.moveTo(pts[0][0], pts[0][1])
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const xc = (pts[i][0] + pts[i + 1][0]) * 0.5
    const yc = (pts[i][1] + pts[i + 1][1]) * 0.5
    targetCtx.quadraticCurveTo(pts[i][0], pts[i][1], xc, yc)
  }
  const last = pts[pts.length - 1]
  targetCtx.lineTo(last[0], last[1])
}

function TerrainCanvas() {
  const wrapperRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const wrapper = wrapperRef.current
    const canvas = canvasRef.current
    if (!wrapper || !canvas) return

    const ctx = canvas.getContext('2d', { alpha: true })
    if (!ctx) return

    const farCanvas = document.createElement('canvas')
    const farCtx = farCanvas.getContext('2d', { alpha: true })
    const nearCanvas = document.createElement('canvas')
    const nearCtx = nearCanvas.getContext('2d', { alpha: true })
    if (!farCtx || !nearCtx) return

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')

    let width = 0
    let height = 0
    let dpr = 1
    let raf = 0
    let isRunning = false
    let isVisible = true
    let isTabActive = document.visibilityState !== 'hidden'
    let prefersReducedMotion = motionQuery.matches
    let lastTimestamp = 0
    let progress = 0.22

    // Restrained normalized pointer parallax without layout reads on pointermove
    let targetParallaxX = 0
    let targetParallaxY = 0
    let parallaxX = 0
    let parallaxY = 0

    // Pre-computed spline coordinates for the organic ridge and ascending trail
    const ridgeX = new Float32Array(RIDGE_SAMPLES)
    const ridgeY = new Float32Array(RIDGE_SAMPLES)
    const trailX = new Float32Array(TRAIL_SAMPLES)
    const trailY = new Float32Array(TRAIL_SAMPLES)
    let summitX = 0
    let summitY = 0

    const buildStaticLayers = () => {
      if (width <= 0 || height <= 0) return

      const pixelW = Math.max(1, Math.floor(width * dpr))
      const pixelH = Math.max(1, Math.floor(height * dpr))

      for (const [layer, lCtx] of [
        [farCanvas, farCtx],
        [nearCanvas, nearCtx],
      ] as const) {
        layer.width = pixelW
        layer.height = pixelH
        lCtx.setTransform(dpr, 0, 0, dpr, 0, 0)
        lCtx.clearRect(0, 0, width, height)
      }

      const isCompact = width < 720

      // Sample one continuous, organic mountain ridge silhouette on the right side
      const ridgeControls: [number, number][] = (
        isCompact
          ? [
              [-0.04, 0.99],
              [0.18, 0.94],
              [0.36, 0.85],
              [0.52, 0.72],
              [0.63, 0.54],
              [0.72, 0.38],
              [0.79, 0.29],
              [0.86, 0.34],
              [0.95, 0.45],
              [1.07, 0.56],
            ]
          : [
              [-0.04, 0.99],
              [0.18, 0.95],
              [0.36, 0.87],
              [0.5, 0.76],
              [0.61, 0.61],
              [0.69, 0.46],
              [0.75, 0.34],
              [0.81, 0.25],
              [0.86, 0.28],
              [0.93, 0.39],
              [1.0, 0.48],
              [1.07, 0.56],
            ]
      ).map(([nx, ny]) => [nx * width, ny * height])

      sampleSpline(ridgeControls, RIDGE_SAMPLES, ridgeX, ridgeY)

      // Locate exact highest summit point on the organic ridge curve
      let minY = Infinity
      let minIdx = Math.floor(RIDGE_SAMPLES * 0.7)
      for (let i = 0; i < RIDGE_SAMPLES; i++) {
        if (ridgeY[i] < minY) {
          minY = ridgeY[i]
          minIdx = i
        }
      }
      summitX = ridgeX[minIdx]
      summitY = ridgeY[minIdx]

      // 1. FAR LAYER: Quiet atmospheric horizon + distant ridge + curved contour lines
      const mist = farCtx.createRadialGradient(
        summitX,
        summitY + height * 0.08,
        6,
        summitX,
        summitY + height * 0.14,
        Math.max(width, height) * 0.46
      )
      mist.addColorStop(0, 'rgba(186, 255, 56, 0.038)')
      mist.addColorStop(0.45, 'rgba(92, 134, 34, 0.016)')
      mist.addColorStop(1, 'rgba(8, 9, 8, 0)')
      farCtx.fillStyle = mist
      farCtx.fillRect(0, 0, width, height)

      // Distant secondary shoulder behind the primary right-side mountain
      const farRidge: [number, number][] = [
        [-0.04, 0.93],
        [0.24, 0.84],
        [0.46, 0.71],
        [0.64, 0.55],
        [0.74, 0.4],
        [0.88, 0.32],
        [1.06, 0.42],
      ].map(([nx, ny]) => [nx * width, ny * height])

      const farFill = farCtx.createLinearGradient(0, height * 0.28, 0, height)
      farFill.addColorStop(0, 'rgba(16, 21, 15, 0.58)')
      farFill.addColorStop(1, 'rgba(8, 9, 8, 0.96)')

      farCtx.beginPath()
      farCtx.moveTo(-24, height + 24)
      farCtx.lineTo(farRidge[0][0], farRidge[0][1])
      drawSmoothCurve(farCtx, farRidge, false)
      farCtx.lineTo(width + 24, height + 24)
      farCtx.closePath()
      farCtx.fillStyle = farFill
      farCtx.fill()

      const farRimGrad = farCtx.createLinearGradient(width * 0.2, 0, width, 0)
      farRimGrad.addColorStop(0, 'rgba(255, 255, 255, 0)')
      farRimGrad.addColorStop(0.55, 'rgba(186, 255, 56, 0.04)')
      farRimGrad.addColorStop(1, 'rgba(255, 255, 255, 0.02)')

      farCtx.beginPath()
      drawSmoothCurve(farCtx, farRidge)
      farCtx.strokeStyle = farRimGrad
      farCtx.lineWidth = 1
      farCtx.stroke()

      // Curved topographic contour lines flowing from the bottom toward the mountain
      const contourSets: { offset: number; alpha: number; lime?: boolean }[] = [
        { offset: -0.055, alpha: 0.025 },
        { offset: 0.035, alpha: 0.032 },
        { offset: 0.085, alpha: 0.038, lime: true },
        { offset: 0.145, alpha: 0.026 },
      ]

      for (const contour of contourSets) {
        const pts: [number, number][] = [
          [width * 0.06, height * (0.98 + contour.offset * 0.35)],
          [width * 0.28, height * (0.91 + contour.offset * 0.55)],
          [width * 0.48, height * (0.8 + contour.offset * 0.72)],
          [width * 0.65, height * (0.65 + contour.offset * 0.8)],
          [width * 0.82, height * (0.52 + contour.offset * 0.85)],
          [width * 1.04, height * (0.58 + contour.offset * 0.75)],
        ]

        const cGrad = farCtx.createLinearGradient(width * 0.1, 0, width, 0)
        cGrad.addColorStop(0, 'rgba(255, 255, 255, 0)')
        cGrad.addColorStop(
          0.45,
          contour.lime
            ? `rgba(186, 255, 56, ${contour.alpha})`
            : `rgba(255, 255, 255, ${contour.alpha})`
        )
        cGrad.addColorStop(1, 'rgba(255, 255, 255, 0.01)')

        farCtx.beginPath()
        drawSmoothCurve(farCtx, pts)
        farCtx.strokeStyle = cGrad
        farCtx.lineWidth = 1
        farCtx.stroke()
      }

      // 2. NEAR LAYER: Organic sculpted mountain ridge silhouette on the right side
      const nearFill = nearCtx.createLinearGradient(0, summitY, 0, height)
      nearFill.addColorStop(0, 'rgba(15, 20, 14, 0.9)')
      nearFill.addColorStop(0.55, 'rgba(10, 13, 10, 0.97)')
      nearFill.addColorStop(1, 'rgba(8, 9, 8, 1)')

      nearCtx.beginPath()
      nearCtx.moveTo(-24, height + 24)
      nearCtx.lineTo(ridgeX[0], ridgeY[0])
      for (let i = 1; i < RIDGE_SAMPLES; i++) {
        nearCtx.lineTo(ridgeX[i], ridgeY[i])
      }
      nearCtx.lineTo(width + 24, height + 24)
      nearCtx.closePath()
      nearCtx.fillStyle = nearFill
      nearCtx.fill()

      // Subtle organic crest rim peaking softly at the summit
      const crestRim = nearCtx.createLinearGradient(width * 0.28, 0, width, 0)
      crestRim.addColorStop(0, 'rgba(255, 255, 255, 0)')
      crestRim.addColorStop(0.45, 'rgba(186, 255, 56, 0.05)')
      crestRim.addColorStop(0.76, 'rgba(186, 255, 56, 0.12)')
      crestRim.addColorStop(1, 'rgba(255, 255, 255, 0.03)')

      nearCtx.beginPath()
      nearCtx.moveTo(ridgeX[0], ridgeY[0])
      for (let i = 1; i < RIDGE_SAMPLES; i++) {
        nearCtx.lineTo(ridgeX[i], ridgeY[i])
      }
      nearCtx.strokeStyle = crestRim
      nearCtx.lineWidth = 1.15
      nearCtx.stroke()

      // Quiet foreground contour shelf at lower right
      const foreContour: [number, number][] = [
        [0.2, 0.995],
        [0.46, 0.935],
        [0.68, 0.855],
        [0.88, 0.78],
        [1.06, 0.815],
      ].map(([nx, ny]) => [nx * width, ny * height])

      nearCtx.beginPath()
      nearCtx.moveTo(width * 0.15, height + 20)
      nearCtx.lineTo(foreContour[0][0], foreContour[0][1])
      drawSmoothCurve(nearCtx, foreContour, false)
      nearCtx.lineTo(width + 20, height + 20)
      nearCtx.closePath()
      nearCtx.fillStyle = 'rgba(8, 9, 8, 0.92)'
      nearCtx.fill()

      nearCtx.beginPath()
      drawSmoothCurve(nearCtx, foreContour)
      nearCtx.strokeStyle = 'rgba(255, 255, 255, 0.025)'
      nearCtx.lineWidth = 1
      nearCtx.stroke()

      // 3. SINGLE CONTINUOUS TRAIL PATH: lower landscape -> foothills -> exact summit
      const waypoints: [number, number][] = [
        [width * (isCompact ? 0.2 : 0.31), height * 0.97],
        [width * (isCompact ? 0.34 : 0.44), height * 0.86],
        [width * (isCompact ? 0.47 : 0.56), height * 0.74],
        [width * (isCompact ? 0.59 : 0.65), height * 0.58],
        [width * (isCompact ? 0.67 : 0.72), height * 0.42],
        [summitX - width * 0.04, summitY + height * 0.052],
        [summitX, summitY],
      ]

      sampleSpline(waypoints, TRAIL_SAMPLES, trailX, trailY)
    }

    const drawFrame = (cycleProgress: number) => {
      if (width <= 0 || height <= 0) return

      ctx.clearRect(0, 0, width, height)

      // Multi-plane restrained parallax: far contours move 0.35x, near ridge + trail move 1.0x
      const farOx = parallaxX * 0.35
      const farOy = parallaxY * 0.35
      const nearOx = parallaxX
      const nearOy = parallaxY

      ctx.drawImage(farCanvas, farOx, farOy, width, height)
      ctx.drawImage(nearCanvas, nearOx, nearOy, width, height)

      // Subtle continuous path etched into the landscape leading to the exact summit
      ctx.beginPath()
      ctx.moveTo(trailX[0] + nearOx, trailY[0] + nearOy)
      for (let i = 1; i < TRAIL_SAMPLES; i++) {
        ctx.lineTo(trailX[i] + nearOx, trailY[i] + nearOy)
      }
      ctx.strokeStyle = 'rgba(186, 255, 56, 0.055)'
      ctx.lineWidth = 1.05
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.stroke()

      // Single flowing #BAFF38 trail ascending to and terminating precisely at the summit
      const span = 0.32
      const headNorm = Math.min(1, cycleProgress)
      const tailNorm = cycleProgress - span

      const start = Math.max(0, Math.floor(tailNorm * (TRAIL_SAMPLES - 1)))
      const end = Math.min(
        TRAIL_SAMPLES - 1,
        Math.ceil(headNorm * (TRAIL_SAMPLES - 1))
      )

      const arrivalFade =
        cycleProgress <= 1
          ? Math.min(1, cycleProgress * 4.5)
          : Math.max(0, 1 - (cycleProgress - 1) / 0.26)

      if (end > start && arrivalFade > 0.01) {
        const steps = 12
        const totalWindow = end - start

        for (let s = 0; s < steps; s++) {
          const i0 = start + Math.floor((s / steps) * totalWindow)
          const i1 = Math.min(
            end,
            start + Math.ceil(((s + 1) / steps) * totalWindow)
          )
          if (i1 <= i0) continue

          const tMid = (s + 0.5) / steps
          const envelope =
            Math.pow(tMid, 1.55) * Math.sin(Math.min(1, tMid) * Math.PI * 0.94)
          const alpha = Math.max(0, Math.min(1, envelope * arrivalFade))
          if (alpha <= 0.01) continue

          ctx.beginPath()
          ctx.moveTo(trailX[i0] + nearOx, trailY[i0] + nearOy)
          for (let i = i0 + 1; i <= i1; i++) {
            ctx.lineTo(trailX[i] + nearOx, trailY[i] + nearOy)
          }

          // Restrained soft outer tint (no heavy bloom)
          ctx.strokeStyle = `rgba(186, 255, 56, ${(alpha * 0.038).toFixed(4)})`
          ctx.lineWidth = 7.5
          ctx.stroke()

          // Mid luminance ribbon
          ctx.strokeStyle = `rgba(186, 255, 56, ${(alpha * 0.14).toFixed(4)})`
          ctx.lineWidth = 3.1
          ctx.stroke()

          // Crisp #BAFF38 core line
          ctx.strokeStyle = `rgba(186, 255, 56, ${(alpha * 0.7).toFixed(4)})`
          ctx.lineWidth = 1.35
          ctx.stroke()
        }

        // Leading point along the climb, terminating precisely at the summit
        const tipIndex = Math.max(
          0,
          Math.min(TRAIL_SAMPLES - 1, Math.round(headNorm * (TRAIL_SAMPLES - 1)))
        )
        const tipAlpha =
          cycleProgress <= 1
            ? Math.min(1, cycleProgress * 4) * 0.78
            : Math.max(0, 1 - (cycleProgress - 1) / 0.26) * 0.84

        if (tipAlpha > 0.02) {
          const tx = trailX[tipIndex] + nearOx
          const ty = trailY[tipIndex] + nearOy

          // Tiny restrained summit highlight right where the trail meets the peak
          if (cycleProgress > 0.93) {
            const peakPulse =
              cycleProgress <= 1
                ? (cycleProgress - 0.93) / 0.07
                : Math.max(0, 1 - (cycleProgress - 1) / 0.26)
            const sx = summitX + nearOx
            const sy = summitY + nearOy

            ctx.beginPath()
            ctx.arc(sx, sy, 5, 0, Math.PI * 2)
            ctx.fillStyle = `rgba(186, 255, 56, ${(peakPulse * 0.14).toFixed(3)})`
            ctx.fill()

            ctx.beginPath()
            ctx.arc(sx, sy, 2.2, 0, Math.PI * 2)
            ctx.strokeStyle = `rgba(186, 255, 56, ${(peakPulse * 0.45).toFixed(3)})`
            ctx.lineWidth = 0.85
            ctx.stroke()
          }

          ctx.beginPath()
          ctx.arc(tx, ty, 1.85, 0, Math.PI * 2)
          ctx.fillStyle = `rgba(224, 255, 152, ${tipAlpha.toFixed(3)})`
          ctx.fill()
        }
      }
    }

    const render = (timestamp: number) => {
      if (!isRunning) return

      if (!lastTimestamp) lastTimestamp = timestamp
      const dt = Math.min(0.05, Math.max(0, (timestamp - lastTimestamp) / 1000))
      lastTimestamp = timestamp

      // Calm upward ascent reaching the exact summit (0..1) and dissolving gently (1..1.26)
      progress += dt * 0.15
      if (progress > 1.26) {
        progress = 0.0
      }

      // Very smooth, restrained parallax damping
      const damp = Math.min(1, dt * 3.8)
      parallaxX += (targetParallaxX - parallaxX) * damp
      parallaxY += (targetParallaxY - parallaxY) * damp

      drawFrame(progress)
      raf = requestAnimationFrame(render)
    }

    const syncRunState = () => {
      const shouldRun = isVisible && isTabActive && !prefersReducedMotion

      if (shouldRun && !isRunning) {
        isRunning = true
        lastTimestamp = 0
        raf = requestAnimationFrame(render)
      } else if (!shouldRun && isRunning) {
        isRunning = false
        cancelAnimationFrame(raf)
      }

      if (prefersReducedMotion && width > 0 && height > 0) {
        parallaxX = 0
        parallaxY = 0
        drawFrame(1.0)
      }
    }

    const resize = () => {
      const rect = wrapper.getBoundingClientRect()
      width = rect.width
      height = rect.height
      if (width <= 0 || height <= 0) return

      dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      canvas.width = Math.max(1, Math.floor(width * dpr))
      canvas.height = Math.max(1, Math.floor(height * dpr))
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      buildStaticLayers()
      drawFrame(prefersReducedMotion ? 1.0 : progress)
      syncRunState()
    }

    const handlePointerMove = (e: PointerEvent) => {
      if (prefersReducedMotion) return
      const nx = e.clientX / Math.max(1, window.innerWidth) - 0.5
      const ny = e.clientY / Math.max(1, window.innerHeight) - 0.5
      targetParallaxX = nx * 8
      targetParallaxY = ny * 5
    }

    const handlePointerLeave = () => {
      targetParallaxX = 0
      targetParallaxY = 0
    }

    const handleVisibilityChange = () => {
      isTabActive = document.visibilityState !== 'hidden'
      syncRunState()
    }

    const handleMotionChange = (e: MediaQueryListEvent) => {
      prefersReducedMotion = e.matches
      syncRunState()
    }

    resize()

    const resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(wrapper)

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true
        syncRunState()
      },
      { threshold: 0.02 }
    )
    intersectionObserver.observe(wrapper)

    window.addEventListener('pointermove', handlePointerMove, { passive: true })
    window.addEventListener('pointerleave', handlePointerLeave)
    document.addEventListener('visibilitychange', handleVisibilityChange)
    motionQuery.addEventListener('change', handleMotionChange)

    return () => {
      isRunning = false
      cancelAnimationFrame(raf)
      resizeObserver.disconnect()
      intersectionObserver.disconnect()
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerleave', handlePointerLeave)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      motionQuery.removeEventListener('change', handleMotionChange)
    }
  }, [])

  return (
    <div ref={wrapperRef} className="terrain-layer" aria-hidden="true">
      <canvas ref={canvasRef} />
    </div>
  )
}

/* ─────────────────────────────────────
   PROJECTS
───────────────────────────────────── */

const projects = [
  {
    num: '01',
    title: 'Smart Video-to-Text Tool',
    desc: 'Transcribe, summarize and interact with video content using retrieval and a local language model.',
    tags: ['Whisper', 'BART', 'FAISS', 'RAG'],
    visual: 'VIDEO / KNOWLEDGE',
    color: 'purple',
  },
  {
    num: '02',
    title: 'ClipForge AI',
    desc: 'An AI-assisted workflow for generating video scripts and content concepts.',
    tags: ['React', 'FastAPI', 'Gemini'],
    visual: 'AI / CONTENT',
    color: 'violet',
  },
  {
    num: '03',
    title: 'GG Rental System',
    desc: 'A web-based rental management system for organizing inventory, availability, and rental workflows.',
    tags: ['Web App', 'Rental Management'],
    visual: 'WEB / RENTAL MANAGEMENT',
    color: 'blue',
  },
]

const stackItems = [
  'Python',
  'Java',
  'C',
  'React',
  'Flutter',
  'MySQL',
  'HTML',
  'CSS',
  'Git',
  'AI / ML',
]

/* ─────────────────────────────────────
   MAIN APP
───────────────────────────────────── */

export default function App() {
  const [portraitRevealed, setPortraitRevealed] = useState(false)

  return (
    <MotionConfig reducedMotion="user">
      <CursorAmbientField />
      <main className="portfolio-main">
        {/* NAVIGATION */}

        <nav className="nav container" aria-label="Primary">
          <a className="brand" href="#home">
            AC<span>.</span>
          </a>

          <div className="navlinks">
            <a className="active" href="#home">
              Home
            </a>
            <a href="#projects">Projects</a>
            <a href="#about">About</a>
            <a href="#experience">Experience</a>
            <a href="#contact">Contact</a>
          </div>

          <a className="resume" href="#contact">
            Resume <ArrowUpRight size={15} />
          </a>
        </nav>

        {/* HERO */}

        <section className="hero container" id="home">
          <TerrainCanvas />
          <div className="hero-scrim" aria-hidden="true" />

          <div className="hero-grid">
            {/* HERO COPY */}

            <div className="hero-copy">
              <div className="eyebrow">
                DEVELOPER <i>/</i> AI ENTHUSIAST <i>/</i> PROBLEM SOLVER
              </div>

              <motion.h1
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
              >
                I build intelligent
                <br />
                systems that
                <br />
                <span>solve real problems.</span>
              </motion.h1>

              <p className="intro">
                Final-year B.Tech CSE (AI) student crafting AI-powered
                applications and scalable software solutions.
              </p>

              <div className="cta">
                <a className="primary" href="#projects">
                  Explore My Work <ArrowUpRight size={16} />
                </a>

                <a className="secondary" href="#contact">
                  Get in Touch
                </a>
              </div>

              <div className="socials">
                <a
                  aria-label="GitHub"
                  href="https://github.com/A-bhinav-c"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Github />
                </a>

                <a
                  aria-label="LinkedIn"
                  href="https://www.linkedin.com/in/abhinav0c/"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Linkedin />
                </a>

                <a 
                  href="https://mail.google.com/mail/?view=cm&fs=1&to=abhinavc.connect@gmail.com"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  abhinavc.connect@gmail.com
                </a>

                <span className="social-divider" aria-hidden="true" />

                <span>
                  <MapPin size={15} />
                  Trivandrum, India
                </span>
              </div>
            </div>

            {/* HERO SIDE DETAILS */}

            <div className="hero-meta">
              <div className="availability">
                <span className="dot" aria-hidden="true" />
                <div>
                  OPEN TO
                  <br />
                  OPPORTUNITIES
                </div>
              </div>

              <div className="focus-list" aria-label="Focus areas">
                <span>AI / ML</span>
                <span>SOFTWARE</span>
                <span>PRODUCTS</span>
                <span>SYSTEMS</span>
              </div>
            </div>
          </div>

          <div className="hero-bottom">
            <span>SCROLL TO EXPLORE</span>
            <span>01 — 04</span>
          </div>
        </section>

        {/* PROJECTS */}

        <section className="projects container section" id="projects">
          <div className="section-head">
            <h2>
              <i>/</i> SELECTED PROJECTS
            </h2>

            <a href="#contact">
              VIEW ALL PROJECTS <ArrowUpRight size={15} />
            </a>
          </div>

          <div className="project-grid">
            {projects.map((p, i) => (
              <article className={`project-card ${p.color}`} key={p.num}>
                <div className="project-art">
                  <div className="art-grid" />

                  <div className="art-label">{p.visual}</div>

                  <div className={`art-object obj-${i}`}>
                    <div className="art-inner">
                      {i === 0
                        ? 'VIDEO\nNOTES'
                        : i === 1
                          ? 'CLIP\nFORGE'
                          : 'GG\nRENTAL'}
                    </div>
                  </div>

                  <span className="art-index">{p.num}</span>
                </div>

                <div className="project-content">
                  <div className="project-title">
                    <h3>{p.title}</h3>
                    <ArrowRight size={18} />
                  </div>

                  <p>{p.desc}</p>

                  <div className="tags">
                    {p.tags.map((t) => (
                      <span key={t}>{t}</span>
                    ))}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* ABOUT & STACK */}

        <section className="lower container section" id="about">
          <div className="about-block">
            <div className="section-head">
              <h2>
                <i>/</i> ABOUT ME
              </h2>
            </div>

            <div className="about-content">
              <button
                type="button"
                className={`portrait-card${portraitRevealed ? ' is-revealed' : ''}`}
                onClick={() => setPortraitRevealed((prev) => !prev)}
                aria-pressed={portraitRevealed}
                aria-label="Reveal portrait of Abhinav C."
              >
                <span className="portrait-face portrait-front" aria-hidden="true">
                  <span className="portrait-monogram">AC</span>
                  <span className="portrait-orbit" />
                </span>

                <span className="portrait-face portrait-back">
                  <img
                    src={portraitImg}
                    alt="Portrait of Abhinav C."
                    className="portrait-photo"
                    loading="lazy"
                    decoding="async"
                  />
                </span>
              </button>

              <div>
                <h3>
                  Hi, I'm <span>Abhinav C.</span>
                </h3>

                <p>
                  A final-year B.Tech CSE (AI) student, interested in building
                  practical AI applications and real-world software products.
                </p>

                <a className="inline-link" href="#contact">
                  More about me <ArrowRight size={15} />
                </a>
              </div>
            </div>
          </div>

          {/* TECH STACK */}

          <div className="stack-block">
            <div className="section-head">
              <h2>
                <i>/</i> TECH STACK
              </h2>
            </div>

            <div className="stack-grid">
              {stackItems.map((s) => (
                <div className="stack-tile" key={s}>
                  {s}
                </div>
              ))}
            </div>
          </div>

          {/* EXPERIENCE */}

          <div className="experience-block" id="experience">
            <div className="section-head">
              <h2>
                <i>/</i> EXPERIENCE
              </h2>
            </div>

            <div className="timeline timeline-single">
              <div className="timeline-item">
                <span className="timeline-dot bright" aria-hidden="true" />

                <div>
                  <h4>B.Tech CSE (AI)</h4>
                  <p>
                    Mar Baselios College of Engineering and Technology
                  </p>
                </div>

                <small>2022 — 2027</small>
              </div>
            </div>
          </div>
        </section>

        {/* FOOTER */}

        <footer className="container footer" id="contact">
          <div>
            <div className="eyebrow">HAVE SOMETHING IN MIND?</div>

            <h2>
              Let's build something
              <br />
              <span>meaningful.</span>
            </h2>
          </div>

          <a className="primary" href="mailto:abhinavc.connect@gmail.com">
            Get in touch <ArrowUpRight size={16} />
          </a>

          <div className="footer-bottom">
            <span>AC. © 2026</span>

            <span>Designed &amp; built with curiosity.</span>

            <div>
              <a href="#home">Back to top ↑</a>
            </div>
          </div>
        </footer>
      </main>
    </MotionConfig>
  )
}
