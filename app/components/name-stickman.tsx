'use client'

import { useCallback, useEffect, useRef } from 'react'

type Vec2 = [number, number]

interface GlyphBox {
  left: number
  right: number
  cx: number
  width: number
}

interface TextMetricsSnapshot {
  glyphs: GlyphBox[]
  wrapW: number
  wrapH: number
  capTopY: number
  xTopY: number
  baselineY: number
  iDotTopY: number
  oBottomY: number
  capH: number
  color: string
}

interface LimbPose {
  hip: Vec2
  shoulder: Vec2
  head?: Vec2
  facing: 1 | -1
  footL: Vec2
  footR: Vec2
  handL: Vec2
  handR: Vec2
  spineBow?: number
  preferElbowL?: Vec2
  preferElbowR?: Vec2
  explicitElbowR?: Vec2
  preferKneeL?: Vec2
  preferKneeR?: Vec2
  alpha?: number
}

let hasPlayedInitialSession = false

interface PoleState {
  tip: Vec2
  grip: Vec2
  bend?: number
  alpha?: number
}

interface LineFX {
  pts: Vec2[]
  alpha: number
  width?: number
}

interface WaterRipple {
  cx: number
  cy: number
  progress: number
  maxRx: number
  rings?: number
  dropletScale?: number
}

interface SceneFrame {
  pose: LimbPose
  pole?: PoleState
  fx: LineFX[]
  ripples: WaterRipple[]
  waterY?: number
  clipPoseToWater?: boolean
  clipPoleToWater?: boolean
  halo?: boolean
}

declare global {
  interface Window {
    __seekNameStickman?: (timeSec: number | null) => void
  }
}

const NAME_TEXT = 'Tony Kipkemboi'
const PAD_L = 20
const PAD_R = 96
const PAD_T = 58
const PAD_B = 28
const TOTAL_DURATION = 30.85

const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const lerp2 = (a: Vec2, b: Vec2, t: number): Vec2 => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
]
const easeInOut = (t: number) => {
  const x = clamp(t, 0, 1)
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
}
const easeOut = (t: number) => 1 - Math.pow(1 - clamp(t, 0, 1), 3)
const easeIn = (t: number) => {
  const x = clamp(t, 0, 1)
  return x * x * x
}
const seg = (t: number, t0: number, t1: number) =>
  clamp((t - t0) / Math.max(0.0001, t1 - t0), 0, 1)

function hermite2(p0: Vec2, v0: Vec2, p1: Vec2, v1: Vec2, s: number): Vec2 {
  const s2 = s * s
  const s3 = s2 * s
  const h00 = 2 * s3 - 3 * s2 + 1
  const h10 = s3 - 2 * s2 + s
  const h01 = -2 * s3 + 3 * s2
  const h11 = s3 - s2
  return [
    h00 * p0[0] + h10 * v0[0] + h01 * p1[0] + h11 * v1[0],
    h00 * p0[1] + h10 * v0[1] + h01 * p1[1] + h11 * v1[1],
  ]
}

function solveLimb(
  root: Vec2,
  target: Vec2,
  L1: number,
  L2: number,
  preferDir: Vec2
): { joint: Vec2; end: Vec2 } {
  let dx = target[0] - root[0]
  let dy = target[1] - root[1]
  const maxR = (L1 + L2) * 0.992
  const minR = Math.max(1.0, Math.abs(L1 - L2) + 0.4)
  let d = Math.hypot(dx, dy)
  if (d < 0.4) {
    dx = 0.4
    dy = 0
    d = 0.4
  }
  if (d > maxR) {
    dx = (dx / d) * maxR
    dy = (dy / d) * maxR
    d = maxR
  } else if (d < minR) {
    dx = (dx / d) * minR
    dy = (dy / d) * minR
    d = minR
  }
  const cosA = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1)
  const sinAngle = Math.acos(cosA)
  const base = Math.atan2(dy, dx)

  const j1: Vec2 = [
    root[0] + L1 * Math.cos(base + sinAngle),
    root[1] + L1 * Math.sin(base + sinAngle),
  ]
  const j2: Vec2 = [
    root[0] + L1 * Math.cos(base - sinAngle),
    root[1] + L1 * Math.sin(base - sinAngle),
  ]

  const midX = root[0] + dx * 0.5
  const midY = root[0] * 0 + root[1] + dy * 0.5
  const dot1 = (j1[0] - midX) * preferDir[0] + (j1[1] - midY) * preferDir[1]
  const dot2 = (j2[0] - midX) * preferDir[0] + (j2[1] - midY) * preferDir[1]
  return {
    joint: dot1 >= dot2 ? j1 : j2,
    end: [root[0] + dx, root[1] + dy],
  }
}

function makeStandingPose(
  x: number,
  y: number,
  facing: 1 | -1,
  H: number,
  opts: {
    lean?: number
    crouch?: number
    stride?: number
    liftL?: number
    liftR?: number
    handL?: Vec2
    handR?: Vec2
    headTilt?: number
    alpha?: number
    preferElbowL?: Vec2
    preferElbowR?: Vec2
    explicitElbowR?: Vec2
  } = {}
): LimbPose {
  const lean = opts.lean ?? 0
  const crouch = opts.crouch ?? 0
  const stride = opts.stride ?? 0
  const liftL = opts.liftL ?? 0
  const liftR = opts.liftR ?? 0
  const legLen = H * 0.445 - crouch
  const torsoLen = H * 0.335

  const hip: Vec2 = [x + Math.sin(lean) * 1.0, y - legLen]
  const shoulder: Vec2 = [
    hip[0] + Math.sin(lean) * torsoLen,
    hip[1] - Math.cos(lean) * torsoLen,
  ]
  const headAng = lean * 0.75 + (opts.headTilt ?? 0)
  const neckDist = H * 0.175
  const head: Vec2 = [
    shoulder[0] + Math.sin(headAng) * neckDist + facing * H * 0.025,
    shoulder[1] - Math.cos(headAng) * neckDist,
  ]

  const footBase = H * 0.14
  const footL: Vec2 = [x - footBase * 0.45 - stride, y - liftL]
  const footR: Vec2 = [x + footBase * 0.45 + stride, y - liftR]

  const armDrop = H * 0.34
  const handL: Vec2 = opts.handL ?? [
    shoulder[0] - facing * H * 0.14,
    shoulder[1] + armDrop,
  ]
  const handR: Vec2 = opts.handR ?? [
    shoulder[0] + facing * H * 0.16,
    shoulder[1] + armDrop,
  ]

  return {
    hip,
    shoulder,
    head,
    facing,
    footL,
    footR,
    handL,
    handR,
    alpha: opts.alpha,
    preferElbowL: opts.preferElbowL,
    preferElbowR: opts.preferElbowR,
    explicitElbowR: opts.explicitElbowR,
  }
}

function drawStickman(
  ctx: CanvasRenderingContext2D,
  pose: LimbPose,
  H: number,
  ink: string,
  extraWidth = 0
) {
  const headR = H * 0.13 + extraWidth * 0.45
  const leg1 = H * 0.238
  const leg2 = H * 0.238
  const arm1 = H * 0.195
  const arm2 = H * 0.195
  const lw = Math.max(1.08, H * 0.082) + extraWidth

  const spX = pose.shoulder[0] - pose.hip[0]
  const spY = pose.shoulder[1] - pose.hip[1]
  const spLen = Math.hypot(spX, spY) || 1
  const u: Vec2 = [spX / spLen, spY / spLen]
  const front: Vec2 = [-u[1] * pose.facing, u[0] * pose.facing]
  const back: Vec2 = [-front[0], -front[1]]

  const headCenter: Vec2 = pose.head ?? [
    pose.shoulder[0] + u[0] * (H * 0.17) + front[0] * H * 0.025,
    pose.shoulder[1] + u[1] * (H * 0.17) + front[1] * H * 0.025,
  ]

  const legL = solveLimb(
    pose.hip,
    pose.footL,
    leg1,
    leg2,
    pose.preferKneeL ?? front
  )
  const legR = solveLimb(
    pose.hip,
    pose.footR,
    leg1,
    leg2,
    pose.preferKneeR ?? front
  )
  const armL = solveLimb(
    pose.shoulder,
    pose.handL,
    arm1,
    arm2,
    pose.preferElbowL ?? back
  )
  const armR = pose.explicitElbowR
    ? { joint: pose.explicitElbowR, end: pose.handR }
    : solveLimb(
        pose.shoulder,
        pose.handR,
        arm1,
        arm2,
        pose.preferElbowR ?? back
      )

  const footVec: Vec2 = [front[0] * H * 0.085, front[1] * H * 0.085]

  const drawLimb = (root: Vec2, ik: { joint: Vec2; end: Vec2 }, toe?: Vec2) => {
    ctx.beginPath()
    ctx.moveTo(root[0], root[1])
    ctx.lineTo(ik.joint[0], ik.joint[1])
    ctx.lineTo(ik.end[0], ik.end[1])
    if (toe) {
      ctx.lineTo(ik.end[0] + toe[0], ik.end[1] + toe[1])
    }
    ctx.stroke()
  }

  ctx.save()
  ctx.strokeStyle = ink
  ctx.fillStyle = ink
  ctx.lineWidth = lw
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  drawLimb(pose.hip, legL, footVec)
  drawLimb(pose.shoulder, armL)

  const bow = pose.spineBow ?? 0
  const midSpineX = (pose.hip[0] + pose.shoulder[0]) * 0.5 + back[0] * bow
  const midSpineY = (pose.hip[1] + pose.shoulder[1]) * 0.5 + back[1] * bow
  ctx.beginPath()
  ctx.moveTo(pose.hip[0], pose.hip[1])
  ctx.quadraticCurveTo(midSpineX, midSpineY, pose.shoulder[0], pose.shoulder[1])
  ctx.lineTo(headCenter[0], headCenter[1])
  ctx.stroke()

  drawLimb(pose.hip, legR, footVec)
  drawLimb(pose.shoulder, armR)

  ctx.beginPath()
  ctx.arc(headCenter[0], headCenter[1], headR, 0, Math.PI * 2)
  ctx.fill()

  ctx.restore()
}

function drawPole(
  ctx: CanvasRenderingContext2D,
  pole: PoleState,
  H: number,
  ink: string
) {
  const a = pole.alpha ?? 1
  if (a <= 0.01) return
  const dx = pole.grip[0] - pole.tip[0]
  const dy = pole.grip[1] - pole.tip[1]
  const len = Math.hypot(dx, dy) || 1
  const nx = dy / len
  const ny = -dx / len
  const bend = pole.bend ?? 0
  const cx = (pole.tip[0] + pole.grip[0]) * 0.5 + nx * bend
  const cy = (pole.tip[1] + pole.grip[1]) * 0.5 + ny * bend
  const lw = Math.max(1.08, H * 0.082) * 0.96

  ctx.save()
  ctx.globalAlpha = a
  ctx.strokeStyle = ink
  ctx.lineWidth = lw
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(pole.tip[0], pole.tip[1])
  ctx.quadraticCurveTo(cx, cy, pole.grip[0], pole.grip[1])
  ctx.stroke()
  ctx.restore()
}

function drawWaterRipple(
  ctx: CanvasRenderingContext2D,
  r: WaterRipple,
  ink: string
) {
  const p = clamp(r.progress, 0, 1)
  if (p <= 0.001 || p >= 0.999) return
  const rings = r.rings ?? 3

  ctx.save()
  ctx.strokeStyle = ink
  ctx.fillStyle = ink
  ctx.lineCap = 'round'

  for (let k = 0; k < rings; k++) {
    const delay = k * 0.16
    const rp = clamp((p - delay) / (1 - delay), 0, 1)
    if (rp <= 0.005) continue
    const rx = lerp(1.8, r.maxRx * (1 - k * 0.17), easeOut(rp))
    const ry = Math.max(0.85, rx * 0.24)
    const fadeIn = Math.min(1, rp * 5.5)
    const fadeOut = Math.pow(1 - rp, 1.35)
    const ringAlpha = fadeIn * fadeOut * (1 - k * 0.18) * 0.88
    if (ringAlpha <= 0.015) continue

    ctx.globalAlpha = ringAlpha
    ctx.lineWidth = lerp(1.08, 0.52, rp)
    ctx.beginPath()
    ctx.ellipse(r.cx, r.cy, rx, ry, 0, 0, Math.PI * 2)
    ctx.stroke()
  }

  // Tiny crisp impact splash droplets arcing upward and falling back to water
  if (p < 0.42) {
    const dp = p / 0.42
    const scale = r.dropletScale ?? 1
    const specs: [number, number, number][] = [
      [-4.2, 5.2, 0.85],
      [0.3, 6.8, 0.95],
      [4.4, 4.8, 0.82],
    ]
    for (const [ox, peakH, rDot] of specs) {
      const dx = ox * scale * easeOut(dp)
      const dy = -Math.sin(dp * Math.PI) * peakH * scale
      const da = (1 - dp * dp) * 0.82
      if (da <= 0.02) continue
      ctx.globalAlpha = da
      ctx.beginPath()
      ctx.arc(
        r.cx + dx,
        r.cy + dy - 0.6,
        Math.max(0.65, rDot * scale),
        0,
        Math.PI * 2
      )
      ctx.fill()
    }
  }

  ctx.restore()
}

function evaluateScene(t: number, m: TextMetricsSnapshot): SceneFrame {
  const G = m.glyphs
  const H = Math.max(13.8, m.capH * 1.28)
  const capY = m.capTopY
  const xY = m.xTopY
  const dotY = m.iDotTopY
  const baseLine = m.baselineY
  const waterY = baseLine + 1.2
  const poleLen = Math.max(19.5, m.capH * 1.92)
  const fx: LineFX[] = []
  const ripples: WaterRipple[] = []

  const tPosLeft: Vec2 = [G[0].left + 1.4, capY]
  const tPosRight: Vec2 = [G[0].right - 1.4, capY]
  const o1Top: Vec2 = [G[1].cx, xY]
  const nLeftTop: Vec2 = [G[2].left + 0.6, xY]
  const nPeak: Vec2 = [G[2].right - 1.2, xY]
  const yArmTop: Vec2 = [G[3].left + 0.95, xY + 0.25]
  const yVertex: Vec2 = [G[3].cx + 0.1, baseLine - 0.8]
  const yArm1Plant: Vec2 = [G[3].left + 1.8, xY + 1.4]
  const kTop: Vec2 = [G[5].cx, capY]
  const kPlant: Vec2 = [G[5].right - 1.1, capY + 2.0]
  const smallKTop: Vec2 = [G[8].cx - 0.4, capY]
  const smallKPlant: Vec2 = [G[8].right - 0.8, xY + 1.0]
  const mTop: Vec2 = [G[10].cx, xY]
  const mPlant: Vec2 = [G[10].right - 1.4, xY + 0.4]
  const bTop: Vec2 = [G[11].left + 2.1, capY]
  const bPlant: Vec2 = [G[11].right - 1.5, xY + 1.0]
  const o2Top: Vec2 = [G[12].cx, xY]
  const iDot: Vec2 = [G[13].cx, dotY]

  // Water landing targets: pole lands farther out (+46px), swimmer platform dive lands close to 'i' (+14px)
  const diveSplashX = G[13].right + 14
  const poleSplashX = G[13].right + 46

  const carryPole = (
    pose: LimbPose,
    angleRad: number,
    tailFrac = 0.42
  ): PoleState => {
    const midHand: Vec2 = [
      (pose.handL[0] + pose.handR[0]) * 0.5,
      (pose.handL[1] + pose.handR[1]) * 0.5,
    ]
    const ux = Math.cos(angleRad)
    const uy = Math.sin(angleRad)
    return {
      tip: [
        midHand[0] + ux * poleLen * (1 - tailFrac),
        midHand[1] + uy * poleLen * (1 - tailFrac),
      ],
      grip: [
        midHand[0] - ux * poleLen * tailFrac,
        midHand[1] - uy * poleLen * tailFrac,
      ],
    }
  }

  // Deliberate 1.20s pole vault helper with continuous grip & tip transitions
  const evalVault = (
    localU: number,
    startXY: Vec2,
    plantXY: Vec2,
    landXY: Vec2,
    arcPeak: number,
    initialTip?: Vec2
  ): SceneFrame => {
    const skipSettle = Boolean(initialTip)
    const settleEnd = skipSettle ? 0.0 : 0.23
    const plantEnd = skipSettle ? 0.22 : 0.4
    const flightEnd = 0.84

    const carryHandL = (x: number, y: number, dy = 0): Vec2 => [
      x - H * 0.08,
      y - H * 0.43 + dy,
    ]
    const carryHandR = (x: number, y: number, dy = 0): Vec2 => [
      x + H * 0.18,
      y - H * 0.45 + dy,
    ]

    if (!skipSettle && localU < settleEnd) {
      const u = localU / settleEnd
      const breath = Math.sin(u * Math.PI) * H * 0.03
      const p = makeStandingPose(startXY[0], startXY[1], 1, H, {
        crouch: breath,
        lean: 0.04,
        handL: carryHandL(startXY[0], startXY[1], breath),
        handR: carryHandR(startXY[0], startXY[1], breath),
      })
      return { pose: p, pole: carryPole(p, -0.3, 0.36), fx: [], ripples: [] }
    }

    if (localU < plantEnd) {
      const u = easeInOut((localU - settleEnd) / (plantEnd - settleEnd))
      const x = lerp(startXY[0], startXY[0] + 1.2, u)
      const y = startXY[1]
      const startCarryPose = makeStandingPose(startXY[0], startXY[1], 1, H, {
        handL: carryHandL(startXY[0], startXY[1]),
        handR: carryHandR(startXY[0], startXY[1]),
      })
      const startTip = initialTip ?? carryPole(startCarryPose, -0.3, 0.36).tip
      const handL = lerp2(carryHandL(x, y), [x + H * 0.03, y - H * 0.58], u)
      const handR = lerp2(carryHandR(x, y), [x + H * 0.15, y - H * 0.66], u)
      const p = makeStandingPose(x, y, 1, H, {
        lean: lerp(skipSettle ? 0.22 : 0.06, 0.24, u),
        crouch: lerp(skipSettle ? H * 0.07 : 0, H * 0.09, u),
        handL,
        handR,
        preferElbowL: [1, -1],
        preferElbowR: [1, -1],
      })
      const tip = lerp2(startTip, plantXY, u)
      return {
        pose: p,
        pole: { tip, grip: p.handR, bend: 0 },
        fx: [],
        ripples: [],
      }
    }

    if (localU < flightEnd) {
      const u = (localU - plantEnd) / (flightEnd - plantEnd)
      const eu = easeInOut(u)
      const x = lerp(startXY[0] + 1.2, landXY[0], eu)
      const baseY = lerp(startXY[1], landXY[1], eu)
      const y = baseY - Math.sin(u * Math.PI) * arcPeak
      const lean = Math.sin(u * Math.PI) * 0.34
      const crouch = Math.sin(u * Math.PI) * H * 0.08
      const footLift = Math.sin(u * Math.PI) * H * 0.14
      const landSettlePose = makeStandingPose(landXY[0], landXY[1], 1, H, {
        handL: carryHandL(landXY[0], landXY[1]),
        handR: carryHandR(landXY[0], landXY[1]),
      })
      const landCarryPole = carryPole(landSettlePose, -0.3, 0.36)
      const dropBlend = u > 0.7 ? easeInOut((u - 0.7) / 0.3) : 0
      const handL = lerp2(
        [x + H * 0.03, y - H * 0.58],
        carryHandL(x, y),
        dropBlend
      )
      const grip = lerp2(
        [x + H * 0.15, y - H * 0.66],
        carryHandR(x, y),
        dropBlend
      )
      const tip: Vec2 =
        u < 0.56
          ? plantXY
          : lerp2(plantXY, landCarryPole.tip, easeOut((u - 0.56) / 0.44))
      const poleGrip = lerp2(grip, landCarryPole.grip, dropBlend)
      const bend = u < 0.56 ? Math.sin((u / 0.56) * Math.PI) * (H * 0.34) : 0

      if (u > 0.14 && u < 0.52) {
        fx.push({
          pts: [
            [plantXY[0] - 2.2, plantXY[1] - 1.8],
            [plantXY[0] - 4.0, plantXY[1] - 3.6],
          ],
          alpha: 0.48,
          width: 0.9,
        })
      }

      const p = makeStandingPose(x, y, 1, H, {
        lean,
        crouch,
        stride: Math.sin(u * Math.PI) * H * 0.11,
        liftL: footLift,
        liftR: footLift * 0.7,
        handL,
        handR: grip,
        preferElbowL: [1, -1],
        preferElbowR: [1, -1],
      })
      return { pose: p, pole: { tip, grip: poleGrip, bend }, fx, ripples: [] }
    }

    const u = (localU - flightEnd) / (1 - flightEnd)
    const sq = Math.sin(u * Math.PI) * H * 0.12
    const p = makeStandingPose(landXY[0], landXY[1], 1, H, {
      crouch: sq,
      lean: (1 - u) * 0.1,
      handL: carryHandL(landXY[0], landXY[1], sq),
      handR: carryHandR(landXY[0], landXY[1], sq),
    })
    return { pose: p, pole: carryPole(p, -0.3, 0.36), fx: [], ripples: [] }
  }

  // -------------------------------------------------------------------------
  // BEAT 1 (0.00 - 2.40s): Appear from left of 'T', pop head in, pause & look, smooth climb onto 'T'
  // -------------------------------------------------------------------------
  if (t < 2.4) {
    const tEdge = G[0].left - 0.5
    const makePeekPose = (
      peekX: number,
      lookNod: number,
      alpha = 1
    ): LimbPose => ({
      hip: [peekX - H * 0.34, capY + H * 0.38],
      shoulder: [peekX - H * 0.12, capY + H * 0.06],
      head: [peekX + H * 0.08, capY - H * 0.08 + lookNod * H * 0.06],
      facing: 1,
      footL: [peekX - H * 0.42, capY + H * 0.68],
      footR: [peekX - H * 0.22, capY + H * 0.64],
      handL: [tEdge + 0.4, capY + H * 0.06],
      handR: [tEdge + 1.0, capY - H * 0.04],
      alpha,
    })

    if (t < 1.55) {
      const u = easeOut(seg(t, 0.0, 0.75))
      const alpha = easeOut(seg(t, 0.0, 0.28))
      const peekX = lerp(G[0].left - H * 0.65, G[0].left - H * 0.08, u)
      const lookNod =
        t > 0.75 ? Math.sin(((t - 0.75) / 0.8) * Math.PI) * 0.16 : 0
      return { pose: makePeekPose(peekX, lookNod, alpha), fx, ripples }
    }

    // Smoothly blend from exact peek pose into standing climb pose so zero joints pop
    const peekEnd = makePeekPose(G[0].left - H * 0.08, 0, 1)
    const u = easeInOut(seg(t, 1.55, 2.4))
    const blend = easeInOut(seg(t, 1.55, 1.98))
    const x = lerp(G[0].left - 1.2, tPosLeft[0], u)
    const y =
      lerp(capY + H * 0.22, capY, easeOut(u)) - Math.sin(u * Math.PI) * 3.0
    const climb = makeStandingPose(x, y, 1, H, {
      crouch: Math.sin(u * Math.PI) * H * 0.12,
      lean: lerp(0.24, 0.06, u),
      liftR: Math.sin(u * Math.PI) * H * 0.16,
      handL: [x - H * 0.12, y - H * 0.35],
      handR: [x + H * 0.18, y - H * 0.24],
    })
    const pose: LimbPose = {
      hip: lerp2(peekEnd.hip, climb.hip, blend),
      shoulder: lerp2(peekEnd.shoulder, climb.shoulder, blend),
      head: lerp2(
        peekEnd.head ?? peekEnd.shoulder,
        climb.head ?? climb.shoulder,
        blend
      ),
      facing: 1,
      footL: lerp2(peekEnd.footL, climb.footL, blend),
      footR: lerp2(peekEnd.footR, climb.footR, blend),
      handL: lerp2(peekEnd.handL, climb.handL, blend),
      handR: lerp2(peekEnd.handR, climb.handR, blend),
    }
    return { pose, fx, ripples }
  }

  // -------------------------------------------------------------------------
  // BEAT 2 (2.40 - 5.20s): Slow unhurried sneaky tiptoe across 'T' + edge look pause
  // -------------------------------------------------------------------------
  if (t < 5.2) {
    if (t < 4.7) {
      const u = seg(t, 2.4, 4.7)
      const steps = 5
      const phase = u * steps * Math.PI
      const x = lerp(tPosLeft[0], tPosRight[0], u)
      const stride = Math.sin(phase) * H * 0.12
      const liftL = Math.max(0, -Math.sin(phase)) * H * 0.15
      const liftR = Math.max(0, Math.sin(phase)) * H * 0.15
      const bob = Math.abs(Math.sin(phase)) * H * 0.035
      const pose = makeStandingPose(x, capY, 1, H, {
        lean: 0.14,
        crouch: H * 0.06 + bob,
        stride,
        liftL,
        liftR,
        headTilt: 0.06,
        handL: [x - H * 0.2, capY - H * 0.44 - Math.cos(phase) * 0.9],
        handR: [x + H * 0.22, capY - H * 0.44 + Math.cos(phase) * 0.9],
      })
      return { pose, fx, ripples }
    }
    const u = easeInOut(seg(t, 4.7, 5.2))
    const look = Math.sin(u * Math.PI)
    const pose = makeStandingPose(tPosRight[0], capY, 1, H, {
      lean: 0.08 + look * 0.14,
      headTilt: look * 0.22,
      handL: [tPosRight[0] - H * 0.15, capY - H * 0.4],
      handR: [tPosRight[0] + H * 0.12, capY - H * 0.36],
    })
    return { pose, fx, ripples }
  }

  // -------------------------------------------------------------------------
  // BEAT 3 (5.20 - 6.60s): Crouch, hands-up jump onto 'o' + motion marks, breather pause
  // -------------------------------------------------------------------------
  if (t < 6.6) {
    if (t < 5.55) {
      const u = easeInOut(seg(t, 5.2, 5.55))
      const pose = makeStandingPose(tPosRight[0], capY, 1, H, {
        crouch: u * H * 0.18,
        lean: lerp(0.08, 0.24, u),
        handL: [tPosRight[0] - H * 0.22, capY - H * 0.32],
        handR: [tPosRight[0] - H * 0.12, capY - H * 0.28],
      })
      return { pose, fx, ripples }
    }
    if (t < 6.1) {
      const u = seg(t, 5.55, 6.1)
      const eu = easeOut(u)
      const x = lerp(tPosRight[0], o1Top[0], eu)
      const y =
        lerp(capY, o1Top[1], u * u * 0.4 + eu * 0.6) -
        Math.sin(u * Math.PI) * 5.0
      if (u > 0.18 && u < 0.92) {
        const ma = Math.sin(((u - 0.18) / 0.74) * Math.PI) * 0.75
        fx.push(
          {
            pts: [
              [x - H * 0.34, y - H * 1.04],
              [x - H * 0.37, y - H * 0.56],
            ],
            alpha: ma,
            width: 0.9,
          },
          {
            pts: [
              [x - H * 0.45, y - H * 0.9],
              [x - H * 0.48, y - H * 0.48],
            ],
            alpha: ma * 0.65,
            width: 0.8,
          },
          {
            pts: [
              [x + H * 0.36, y - H * 0.98],
              [x + H * 0.39, y - H * 0.52],
            ],
            alpha: ma * 0.8,
            width: 0.9,
          }
        )
      }
      const pose = makeStandingPose(x, y, 1, H, {
        crouch: Math.sin(u * Math.PI) * H * 0.08,
        lean: lerp(0.18, -0.05, u),
        stride: H * 0.08,
        liftL: H * 0.09,
        liftR: H * 0.05,
        handL: [x - H * 0.28, y - H * 1.12],
        handR: [x + H * 0.28, y - H * 1.12],
        preferElbowL: [-1, 0.2],
        preferElbowR: [1, 0.2],
      })
      return { pose, fx, ripples }
    }
    const u = seg(t, 6.1, 6.6)
    const sq = u < 0.45 ? Math.sin((u / 0.45) * Math.PI) * H * 0.16 : 0
    if (u < 0.32) {
      const ta = (1 - u / 0.32) * 0.55
      fx.push(
        {
          pts: [
            [o1Top[0] - 3.6, o1Top[1] - 1.2],
            [o1Top[0] - 5.8, o1Top[1] - 2.6],
          ],
          alpha: ta,
          width: 0.85,
        },
        {
          pts: [
            [o1Top[0] + 3.6, o1Top[1] - 1.2],
            [o1Top[0] + 5.8, o1Top[1] - 2.6],
          ],
          alpha: ta,
          width: 0.85,
        }
      )
    }
    const pose = makeStandingPose(o1Top[0], o1Top[1], 1, H, {
      crouch: sq,
      handL: [o1Top[0] - H * 0.2, o1Top[1] - H * 0.6 + sq],
      handR: [o1Top[0] + H * 0.2, o1Top[1] - H * 0.6 + sq],
    })
    return { pose, fx, ripples }
  }

  // -------------------------------------------------------------------------
  // BEAT 4 (6.60 - 8.00s): Hop onto 'n', then pause to inspect gap & look down at 'y'
  // -------------------------------------------------------------------------
  if (t < 8.0) {
    if (t < 7.15) {
      const au = seg(t, 6.6, 7.15)
      const x = lerp(o1Top[0], nPeak[0], easeInOut(au))
      const y = xY - Math.sin(au * Math.PI) * 5.0
      const pose = makeStandingPose(x, y, 1, H, {
        lean: 0.12,
        stride: Math.sin(au * Math.PI) * H * 0.12,
        liftL: H * 0.08,
        handL: [x - H * 0.18, y - H * 0.65],
        handR: [x + H * 0.2, y - H * 0.68],
      })
      return { pose, fx, ripples }
    }
    const u = seg(t, 7.15, 8.0)
    const sq = u < 0.22 ? Math.sin((u / 0.22) * Math.PI) * H * 0.11 : 0
    const glanceDown =
      u > 0.45 ? Math.sin(((u - 0.45) / 0.55) * Math.PI) * 0.26 : 0
    const pose = makeStandingPose(nPeak[0], xY, 1, H, {
      crouch: sq,
      lean: glanceDown * 0.45,
      headTilt: glanceDown,
    })
    return { pose, fx, ripples }
  }

  // -------------------------------------------------------------------------
  // BEAT 5 (8.00 - 12.00s): Clean lie-down perched on 'n', grab 'y' first arm & EXTEND COLINEARLY UP
  // -------------------------------------------------------------------------
  const standOnNX = nLeftTop[0] + 0.6

  if (t < 12.0) {
    const proneHip: Vec2 = [nLeftTop[0], xY - 1.9]
    const proneSh: Vec2 = [nPeak[0] + 0.5, xY - 2.3]
    const proneHead: Vec2 = [nPeak[0] + 2.3, xY - 3.3]
    const proneFootL: Vec2 = [o1Top[0] - 0.6, xY - 0.3]
    const proneFootR: Vec2 = [o1Top[0] + 1.0, xY]
    const proneGrip: Vec2 = [yArmTop[0], yArmTop[1]]

    // Strictly colinear ray along 'y' left branch to exact poleLen!
    const yDirX = yArmTop[0] - yVertex[0]
    const yDirY = yArmTop[1] - yVertex[1]
    const yArmBaseLen = Math.max(4, Math.hypot(yDirX, yDirY))
    const fullMult = poleLen / yArmBaseLen
    const midMult = lerp(1, fullMult, 0.48)
    const midTop: Vec2 = [
      yVertex[0] + yDirX * midMult,
      yVertex[1] + yDirY * midMult,
    ]
    const highTop: Vec2 = [
      yVertex[0] + yDirX * fullMult,
      yVertex[1] + yDirY * fullMult,
    ]

    if (t < 8.75) {
      const u = easeInOut(seg(t, 8.0, 8.75))
      const up = makeStandingPose(nPeak[0], xY, 1, H)
      const pose: LimbPose = {
        hip: lerp2(up.hip, proneHip, u),
        shoulder: lerp2(up.shoulder, proneSh, u),
        head: lerp2(up.head ?? up.shoulder, proneHead, u),
        facing: 1,
        footL: lerp2(up.footL, proneFootL, u),
        footR: lerp2(up.footR, proneFootR, u),
        handL: lerp2(up.handL, proneGrip, u),
        handR: lerp2(up.handR, [proneGrip[0] + 0.7, proneGrip[1] + 0.3], u),
        preferElbowL: [0, -1],
        preferElbowR: [0, -1],
        preferKneeL: [0, 1],
        preferKneeR: [0, 1],
      }
      return { pose, fx, ripples, halo: true }
    }

    if (t < 9.2) {
      const u = easeInOut(seg(t, 8.75, 9.2))
      const coil = Math.sin(u * Math.PI) * 0.4
      const pose: LimbPose = {
        hip: [proneHip[0] - coil, proneHip[1]],
        shoulder: [proneSh[0] - coil, proneSh[1] - coil * 0.4],
        head: [proneHead[0] - coil * 0.5, proneHead[1]],
        facing: 1,
        footL: proneFootL,
        footR: proneFootR,
        handL: proneGrip,
        handR: [proneGrip[0] + 0.7, proneGrip[1] + 0.3],
        preferElbowL: [0, -1],
        preferElbowR: [0, -1],
        preferKneeL: [0, 1],
        preferKneeR: [0, 1],
      }
      return { pose, fx, ripples, halo: true }
    }

    if (t < 11.2) {
      const halfStand = makeStandingPose(standOnNX, xY, 1, H, {
        crouch: H * 0.22,
        lean: -0.06,
      })
      const tallReach = makeStandingPose(standOnNX, xY, 1, H, {
        crouch: -H * 0.04,
        lean: -0.04,
      })

      let gripTop: Vec2
      let hip: Vec2
      let shoulder: Vec2
      let head: Vec2
      let footL: Vec2
      let footR: Vec2
      let prefEL: Vec2 = [-0.4, -1]
      let prefER: Vec2 = [0.6, 1]

      if (t < 10.05) {
        const u = easeInOut(seg(t, 9.2, 10.05))
        gripTop = lerp2(yArmTop, midTop, u)
        hip = lerp2(proneHip, halfStand.hip, u)
        shoulder = lerp2(proneSh, halfStand.shoulder, u)
        head = lerp2(proneHead, halfStand.head ?? halfStand.shoulder, u)
        footL = lerp2(proneFootL, halfStand.footL, u)
        footR = lerp2(proneFootR, halfStand.footR, u)
        prefEL = [-0.5, -1]
        prefER = [0.5, -0.5]
      } else if (t < 10.25) {
        const u = seg(t, 10.05, 10.25)
        hip = halfStand.hip
        shoulder = halfStand.shoulder
        head = halfStand.head ?? halfStand.shoulder
        footL = halfStand.footL
        footR = halfStand.footR
        const shift = Math.sin(u * Math.PI) * 0.03
        gripTop = [midTop[0] + yDirX * shift, midTop[1] + yDirY * shift]
      } else {
        const u = easeInOut(seg(t, 10.25, 11.05))
        gripTop = lerp2(midTop, highTop, u)
        hip = lerp2(halfStand.hip, tallReach.hip, u)
        shoulder = lerp2(halfStand.shoulder, tallReach.shoulder, u)
        head = lerp2(
          halfStand.head ?? halfStand.shoulder,
          tallReach.head ?? tallReach.shoulder,
          u
        )
        footL = lerp2(halfStand.footL, tallReach.footL, u)
        footR = lerp2(halfStand.footR, tallReach.footR, u)
        prefEL = [-0.8, 0.2]
        prefER = [0.8, 0.2]
      }

      const handLPos: Vec2 = lerp2(gripTop, yVertex, 0.16)
      const handRPos: Vec2 = lerp2(gripTop, yVertex, 0.06)
      const pose: LimbPose = {
        hip,
        shoulder,
        head,
        facing: 1,
        footL,
        footR,
        handL: handLPos,
        handR: handRPos,
        preferElbowL: prefEL,
        preferElbowR: prefER,
      }
      return { pose, pole: { tip: yVertex, grip: gripTop }, fx, ripples }
    }

    // 11.20 - 11.65s: Pluck colinear pole +3.6px UP along ray out of 'y', then tilt into carry (11.65 - 12.00s)
    const pluckU = easeInOut(seg(t, 11.2, 11.65))
    const carryU = easeInOut(seg(t, 11.65, 12.0))
    const startTip = yVertex
    const startGrip = highTop
    const pluckedTip: Vec2 = [yVertex[0] - 0.5, yVertex[1] - 3.6]
    const pluckedGrip: Vec2 = [startGrip[0] - 0.5, startGrip[1] - 3.6]

    if (t < 11.65) {
      const tip = lerp2(startTip, pluckedTip, pluckU)
      const grip = lerp2(startGrip, pluckedGrip, pluckU)
      const p = makeStandingPose(standOnNX, xY, 1, H, {
        crouch: Math.sin(pluckU * Math.PI) * H * 0.08,
        lean: lerp(-0.04, 0.0, pluckU),
        handL: lerp2(grip, tip, 0.16),
        handR: lerp2(grip, tip, 0.06),
        preferElbowL: [-0.8, 0.2],
        preferElbowR: [0.8, 0.2],
      })
      return { pose: p, pole: { tip, grip }, fx, ripples }
    }

    const p = makeStandingPose(standOnNX, xY, 1, H, {
      crouch: carryU * H * 0.04,
      lean: lerp(0.0, -0.06, carryU),
      handL: lerp2(
        lerp2(pluckedGrip, pluckedTip, 0.16),
        [standOnNX - H * 0.12, xY - H * 0.44],
        carryU
      ),
      handR: lerp2(
        lerp2(pluckedGrip, pluckedTip, 0.06),
        [standOnNX + H * 0.18, xY - H * 0.44],
        carryU
      ),
    })
    const targetPole = carryPole(p, -0.72, 0.4)
    const pole: PoleState = {
      tip: lerp2(pluckedTip, targetPole.tip, carryU),
      grip: lerp2(pluckedGrip, targetPole.grip, carryU),
    }
    return { pose: p, pole, fx, ripples }
  }

  // -------------------------------------------------------------------------
  // BEAT 6 (12.00 - 14.90s): Walk back onto 'o', pause, sprint, plant on 'y', vault to 'K'
  // -------------------------------------------------------------------------
  if (t < 14.9) {
    const walkTargetX = o1Top[0] - 1.0
    if (t < 12.95) {
      const u = easeInOut(seg(t, 12.0, 12.95))
      const x = lerp(standOnNX, walkTargetX, u)
      const phase = u * 4 * Math.PI
      const p = makeStandingPose(x, xY, 1, H, {
        lean: -0.06,
        crouch: H * 0.04,
        stride: Math.sin(phase) * H * 0.11,
        liftL: Math.max(0, Math.sin(phase)) * H * 0.12,
        liftR: Math.max(0, -Math.sin(phase)) * H * 0.12,
        handL: [x - H * 0.12, xY - H * 0.44],
        handR: [x + H * 0.18, xY - H * 0.44],
      })
      return {
        pose: p,
        pole: carryPole(p, lerp(-0.72, 0.04, u), 0.4),
        fx,
        ripples,
      }
    }
    if (t < 13.45) {
      const u = easeInOut(seg(t, 12.95, 13.45))
      const x = walkTargetX
      const p = makeStandingPose(x, xY, 1, H, {
        lean: lerp(-0.04, 0.18, u),
        crouch: lerp(H * 0.04, H * 0.08, u),
        handL: [x - H * 0.12, xY - H * 0.43],
        handR: [x + H * 0.2, xY - H * 0.45],
      })
      return {
        pose: p,
        pole: carryPole(p, lerp(0.04, 0.12, u), 0.4),
        fx,
        ripples,
      }
    }
    const sprintEndX = G[2].right - 0.5
    const sprintEndPose = makeStandingPose(sprintEndX, xY, 1, H, {
      lean: 0.24,
      crouch: H * 0.07,
      handL: [sprintEndX - H * 0.08, xY - H * 0.43],
      handR: [sprintEndX + H * 0.22, xY - H * 0.45],
    })
    const sprintEndTip = carryPole(sprintEndPose, 0.14, 0.4).tip

    if (t < 14.0) {
      const u = seg(t, 13.45, 14.0)
      const x = lerp(walkTargetX, sprintEndX, easeIn(u) * 0.35 + u * 0.65)
      const phase = u * 4 * Math.PI
      const p = makeStandingPose(x, xY, 1, H, {
        lean: 0.24,
        crouch: H * 0.07 + Math.abs(Math.sin(phase)) * H * 0.04,
        stride: Math.sin(phase) * H * 0.16,
        liftL: Math.max(0, -Math.sin(phase)) * H * 0.16,
        liftR: Math.max(0, Math.sin(phase)) * H * 0.16,
        handL: [x - H * 0.08, xY - H * 0.43],
        handR: [x + H * 0.22, xY - H * 0.45],
      })
      return { pose: p, pole: carryPole(p, 0.14, 0.4), fx, ripples }
    }
    return evalVault(
      seg(t, 14.0, 14.9),
      [sprintEndX, xY],
      yArm1Plant,
      kTop,
      13.5,
      sprintEndTip
    )
  }

  // -------------------------------------------------------------------------
  // BEAT 7 (14.90 - 19.70s): Deliberate 4-vault chain K -> k -> m -> b -> o (1.20s each)
  // -------------------------------------------------------------------------
  if (t < 16.1) {
    return evalVault(seg(t, 14.9, 16.1), kTop, kPlant, smallKTop, 13.0)
  }
  if (t < 17.3) {
    return evalVault(seg(t, 16.1, 17.3), smallKTop, smallKPlant, mTop, 11.5)
  }
  if (t < 18.5) {
    return evalVault(seg(t, 17.3, 18.5), mTop, mPlant, bTop, 12.5)
  }
  if (t < 19.7) {
    return evalVault(seg(t, 18.5, 19.7), bTop, bPlant, o2Top, 11.0)
  }

  // -------------------------------------------------------------------------
  // THROWN POLE BALLISTIC JAVELIN ARC -> SPEARS WATER FARTHER OUT (20.40s - 21.48s)
  // & WATER RIPPLE #1 AT (poleSplashX, waterY) (21.18s - 22.68s)
  // -------------------------------------------------------------------------
  let chuckedPole: PoleState | undefined
  let clipPoleToWater = false
  if (t >= 20.4 && t < 21.48) {
    const u = (t - 20.4) / 0.88 // u = 1.0 at t = 21.28s when pole center pierces waterY
    const x0 = o2Top[0] + 2.0
    const y0 = xY - H * 0.78
    const arcLift = 20.0
    const cx = x0 + (poleSplashX - x0) * u
    const cy = y0 + (waterY - y0) * u - 4 * arcLift * u * (1 - u)
    const vx = poleSplashX - x0
    const vy = waterY - y0 - 4 * arcLift * (1 - 2 * u)
    const ang = Math.atan2(vy, vx)
    const half = poleLen * 0.5
    chuckedPole = {
      tip: [cx + Math.cos(ang) * half, cy + Math.sin(ang) * half],
      grip: [cx - Math.cos(ang) * half, cy - Math.sin(ang) * half],
      alpha: 1,
    }
    clipPoleToWater = u > 0.72
  }
  if (t >= 21.18 && t < 22.68) {
    ripples.push({
      cx: poleSplashX,
      cy: waterY,
      progress: seg(t, 21.18, 22.68),
      maxRx: 15.5,
      rings: 3,
      dropletScale: 0.85,
    })
  }

  // -------------------------------------------------------------------------
  // BEAT 8 (19.70 - 21.10s): Pause on 'o', wind up, chuck pole in high arc into water farther out
  // -------------------------------------------------------------------------
  if (t < 21.1) {
    if (t < 20.05) {
      const p = makeStandingPose(o2Top[0], o2Top[1], 1, H, {
        lean: 0.04,
        handL: [o2Top[0] - H * 0.08, o2Top[1] - H * 0.43],
        handR: [o2Top[0] + H * 0.18, o2Top[1] - H * 0.45],
      })
      return { pose: p, pole: carryPole(p, -0.3, 0.36), fx, ripples }
    }
    if (t < 20.4) {
      const u = easeInOut(seg(t, 20.05, 20.4))
      const p = makeStandingPose(o2Top[0], o2Top[1], 1, H, {
        lean: lerp(0.04, -0.24, u),
        crouch: u * H * 0.08,
        handL: [o2Top[0] - H * 0.14, o2Top[1] - H * 0.44],
        handR: lerp2(
          [o2Top[0] + H * 0.18, o2Top[1] - H * 0.45],
          [o2Top[0] - H * 0.12, o2Top[1] - H * 0.82],
          u
        ),
        preferElbowR: [-1, 0],
      })
      return {
        pose: p,
        pole: carryPole(p, lerp(-0.3, -0.92, u), 0.46),
        fx,
        ripples,
      }
    }
    const u = easeOut(seg(t, 20.4, 21.1))
    const p = makeStandingPose(o2Top[0], o2Top[1], 1, H, {
      lean: lerp(-0.24, 0.14, u),
      handL: [o2Top[0] - H * 0.15, o2Top[1] - H * 0.42],
      handR: lerp2(
        [o2Top[0] - H * 0.1, o2Top[1] - H * 0.82],
        [o2Top[0] + H * 0.3, o2Top[1] - H * 0.82],
        u
      ),
      preferElbowR: [1, -1],
    })
    return {
      pose: p,
      pole: chuckedPole,
      fx,
      ripples,
      waterY,
      clipPoleToWater,
    }
  }

  // -------------------------------------------------------------------------
  // BEAT 9 (21.10 - 24.55s): Sit atop 'o', watch pole splash & relax swinging feet, peek into bowl
  // -------------------------------------------------------------------------
  const hipSit: Vec2 = [o2Top[0] - 0.5, xY - 0.8]
  const shSit: Vec2 = [o2Top[0] - 1.2, xY - H * 0.4]

  if (t < 24.55) {
    if (t < 21.55) {
      const sitU = easeInOut(seg(t, 21.1, 21.55))
      const stand = makeStandingPose(o2Top[0], o2Top[1], 1, H)
      const pose: LimbPose = {
        hip: lerp2(stand.hip, hipSit, sitU),
        shoulder: lerp2(stand.shoulder, shSit, sitU),
        facing: 1,
        footL: lerp2(stand.footL, [o2Top[0] + 3.0, xY + 1.8], sitU),
        footR: lerp2(stand.footR, [o2Top[0] + 3.3, xY + 1.3], sitU),
        handL: lerp2(stand.handL, [o2Top[0] - 2.3, xY - 0.2], sitU),
        handR: lerp2(stand.handR, [o2Top[0] + 1.1, xY - 0.2], sitU),
      }
      return {
        pose,
        pole: chuckedPole,
        fx,
        ripples,
        waterY,
        clipPoleToWater,
        halo: true,
      }
    }
    if (t < 24.05) {
      // Relaxed 2.50s foot-swinging chill pause while watching the distant water ripple settle
      const wig = (t - 21.55) * 8.8
      const kickL = Math.sin(wig) * 2.2
      const kickR = Math.sin(wig + Math.PI) * 2.2
      const bob = Math.sin(wig * 0.5) * 0.35
      const pose: LimbPose = {
        hip: hipSit,
        shoulder: [shSit[0], shSit[1] + bob],
        facing: 1,
        footL: [o2Top[0] + 3.1 + kickL * 0.85, xY + 1.8 - kickL * 0.55],
        footR: [o2Top[0] + 3.3 + kickR * 0.85, xY + 1.8 - kickR * 0.55],
        handL: [o2Top[0] - 2.3, xY - 0.2],
        handR: [o2Top[0] + 1.1, xY - 0.1],
      }
      return {
        pose,
        pole: chuckedPole,
        fx,
        ripples,
        waterY,
        clipPoleToWater,
        halo: true,
      }
    }
    const u = easeInOut(seg(t, 24.05, 24.55))
    const pose: LimbPose = {
      hip: hipSit,
      shoulder: [shSit[0] + u * 1.4, shSit[1] + u * 0.8],
      head: [shSit[0] + u * 2.6, shSit[1] - H * 0.14 + u * 1.2],
      facing: 1,
      footL: [o2Top[0] + 2.8, xY + 1.8],
      footR: [o2Top[0] + 3.2, xY + 1.8],
      handL: [o2Top[0] - 2.0, xY - 0.2],
      handR: [o2Top[0] + 1.3, xY - 0.1],
    }
    return { pose, fx, ripples, halo: true }
  }

  // -------------------------------------------------------------------------
  // BEAT 10 (24.55 - 26.60s): Drop inside 'o' on back -> 3.35*pi sling to 3 o'clock -> seamless launch to 'i' dot
  // -------------------------------------------------------------------------
  const oCenter: Vec2 = [G[12].cx, (xY + baseLine) * 0.5 + 0.1]
  const oRadius = Math.max(4.0, (baseLine - xY) * 0.56)

  if (t < 26.6) {
    if (t < 24.95) {
      const u = easeIn(seg(t, 24.55, 24.95))
      const entryAngle = -Math.PI * 0.65
      const rx = Math.cos(entryAngle)
      const ry = Math.sin(entryAngle)
      const moveX = Math.sin(entryAngle)
      const moveY = -Math.cos(entryAngle)
      const backPos: Vec2 = [
        oCenter[0] + rx * oRadius,
        oCenter[1] + ry * oRadius,
      ]
      const targetSh: Vec2 = [
        backPos[0] + moveX * H * 0.14,
        backPos[1] + moveY * H * 0.14,
      ]
      const targetHip: Vec2 = [
        backPos[0] - moveX * H * 0.14,
        backPos[1] - moveY * H * 0.14,
      ]
      const pose: LimbPose = {
        hip: lerp2(hipSit, targetHip, u),
        shoulder: lerp2(shSit, targetSh, u),
        facing: 1,
        footL: [oCenter[0] + 1.4, oCenter[1] + 0.7],
        footR: [oCenter[0] + 0.7, oCenter[1] + 1.4],
        handL: [oCenter[0] - 1.0, oCenter[1] - 1.0],
        handR: [oCenter[0] + 0.9, oCenter[1] - 0.7],
        spineBow: H * 0.08 * u,
      }
      return { pose, fx, ripples, halo: true }
    }

    if (t < 25.8) {
      // 3.35*pi sweep from -0.65*pi ends at -4.0*pi === 0 rad (exact 3 o'clock right wall, upright!)
      const u = seg(t, 24.95, 25.8)
      const startAng = -Math.PI * 0.65
      const totalSweep = Math.PI * 3.35
      const ang = startAng - u * u * totalSweep
      const rx = Math.cos(ang)
      const ry = Math.sin(ang)
      const moveX = Math.sin(ang)
      const moveY = -Math.cos(ang)
      const backPos: Vec2 = [
        oCenter[0] + rx * oRadius,
        oCenter[1] + ry * oRadius,
      ]
      const shoulder: Vec2 = [
        backPos[0] + moveX * H * 0.14,
        backPos[1] + moveY * H * 0.14,
      ]
      const hip: Vec2 = [
        backPos[0] - moveX * H * 0.14,
        backPos[1] - moveY * H * 0.14,
      ]
      fx.push({
        pts: Array.from({ length: 8 }, (_, i) => {
          const aTrail = ang + (i / 7) * 1.15
          return [
            oCenter[0] + Math.cos(aTrail) * (oRadius + 1.0),
            oCenter[1] + Math.sin(aTrail) * (oRadius + 1.0),
          ] as Vec2
        }),
        alpha: 0.6 * (0.35 + 0.65 * u),
        width: 0.95,
      })

      const tuckedKnee: Vec2 = [
        oCenter[0] - moveX * 1.0,
        oCenter[1] - moveY * 1.0,
      ]
      const pose: LimbPose = {
        hip,
        shoulder,
        facing: 1,
        spineBow: H * 0.12,
        footL: [tuckedKnee[0] + 0.7, tuckedKnee[1] - 0.5],
        footR: [tuckedKnee[0] - 0.5, tuckedKnee[1] + 0.7],
        handL: [oCenter[0] + moveX * 1.0, oCenter[1] + moveY * 1.0],
        handR: [oCenter[0], oCenter[1]],
      }
      return { pose, fx, ripples, halo: true }
    }

    // Seamless launch out of 3 o'clock right side of 'o' onto the 'i' dot
    const u = seg(t, 25.8, 26.6)
    const eu = easeInOut(u)
    const launchX = oCenter[0] + oRadius
    const launchFootY = oCenter[1] + H * 0.44
    const x = lerp(launchX, iDot[0], eu)
    const baseY = lerp(launchFootY, iDot[1], eu)
    const y = baseY - Math.sin(u * Math.PI) * 14.5
    const tilt = lerp(-0.22, 0.04, easeOut(u))
    fx.push({
      pts: [
        [launchX + 0.5, oCenter[1]],
        [launchX + 1.6, oCenter[1] - 4.8],
      ],
      alpha: (1 - u) * 0.55,
      width: 0.9,
    })
    const p = makeStandingPose(x, y, 1, H, {
      lean: tilt,
      crouch: lerp(H * 0.14, 0, eu) + Math.sin(u * Math.PI) * H * 0.08,
      liftL: Math.sin(u * Math.PI) * H * 0.15,
      liftR: Math.sin(u * Math.PI) * H * 0.11,
      handL: [x - H * 0.22, y - H * 0.85],
      handR: [x + H * 0.24, y - H * 0.9],
      preferElbowL: [-1, 0],
      preferElbowR: [1, 0],
    })
    return { pose: p, fx, ripples }
  }

  // -------------------------------------------------------------------------
  // BEAT 11 (26.60 - 28.35s): Balance beat on 'i' dot -> crisp 1-second SALUTE!
  // -------------------------------------------------------------------------
  const shYBase = iDot[1] - H * 0.445 - H * 0.335
  const restHandL: Vec2 = [iDot[0] - H * 0.12, iDot[1] - H * 0.42]
  const restHandR: Vec2 = [iDot[0] + H * 0.12, iDot[1] - H * 0.44]

  if (t < 28.35) {
    if (t < 27.05) {
      const u = seg(t, 26.6, 27.05)
      const sq = u < 0.45 ? Math.sin((u / 0.45) * Math.PI) * H * 0.14 : 0
      const wobble =
        u > 0.35 ? Math.sin(((u - 0.35) / 0.65) * Math.PI) * 0.12 : 0
      const p = makeStandingPose(iDot[0], iDot[1], 1, H, {
        crouch: sq,
        lean: wobble,
        handL: lerp2(
          [iDot[0] - H * 0.24, iDot[1] - H * 0.52 + sq],
          restHandL,
          u
        ),
        handR: lerp2(
          [iDot[0] + H * 0.24, iDot[1] - H * 0.52 + sq],
          restHandR,
          u
        ),
      })
      return { pose: p, fx, ripples }
    }
    const upAmt =
      t < 27.27
        ? easeOut(seg(t, 27.05, 27.27))
        : t < 28.12
          ? 1
          : 1 - easeIn(seg(t, 28.12, 28.35))
    const browHandR: Vec2 = [iDot[0] + H * 0.16, shYBase - H * 0.22]
    const restElbowR: Vec2 = [iDot[0] + H * 0.1, shYBase + H * 0.18]
    const saluteElbowR: Vec2 = [iDot[0] + H * 0.31, shYBase - H * 0.08]
    const p = makeStandingPose(iDot[0], iDot[1], 1, H, {
      lean: 0,
      crouch: 0,
      handL: restHandL,
      handR: lerp2(restHandR, browHandR, upAmt),
      explicitElbowR: lerp2(restElbowR, saluteElbowR, upAmt),
      preferElbowL: [-1, 0],
    })
    return { pose: p, fx, ripples }
  }

  // -------------------------------------------------------------------------
  // BEAT 12 (28.35 - 30.85s): Swimmer starting-block track crouch -> compact platform dive -> water ripples at bottom of 'i'
  // -------------------------------------------------------------------------
  // Swimmer "Take your marks!" block grab pose on 'i' dot edge
  const blockEdgeX = G[13].right - 0.1
  const swimmerSetPose: LimbPose = {
    hip: [iDot[0] - H * 0.06, dotY - H * 0.3],
    shoulder: [blockEdgeX + H * 0.15, dotY - H * 0.29],
    head: [blockEdgeX + H * 0.29, dotY - H * 0.23],
    facing: 1,
    footL: [iDot[0] - H * 0.08, dotY],
    footR: [blockEdgeX, dotY],
    handL: [blockEdgeX - 0.2, dotY - 0.3],
    handR: [blockEdgeX + 0.4, dotY - 0.2],
    spineBow: H * 0.05,
    preferKneeL: [1, 0.3],
    preferKneeR: [1, 0.3],
    preferElbowL: [-0.6, -1],
    preferElbowR: [-0.6, -1],
  }

  if (t < 28.95) {
    // 28.35 - 28.75s fold into swimmer starting-block crouch, 28.75 - 28.95s "Take your marks!" hold
    const u = easeInOut(seg(t, 28.35, 28.75))
    const stand = makeStandingPose(iDot[0], iDot[1], 1, H, {
      handL: restHandL,
      handR: restHandR,
    })
    const pose: LimbPose = {
      hip: lerp2(stand.hip, swimmerSetPose.hip, u),
      shoulder: lerp2(stand.shoulder, swimmerSetPose.shoulder, u),
      head: lerp2(
        stand.head ?? stand.shoulder,
        swimmerSetPose.head ?? swimmerSetPose.shoulder,
        u
      ),
      facing: 1,
      footL: lerp2(stand.footL, swimmerSetPose.footL, u),
      footR: lerp2(stand.footR, swimmerSetPose.footR, u),
      handL: lerp2(stand.handL, swimmerSetPose.handL, u),
      handR: lerp2(stand.handR, swimmerSetPose.handR, u),
      spineBow: (swimmerSetPose.spineBow ?? 0) * u,
      preferKneeL: [1, 0.3],
      preferKneeR: [1, 0.3],
      preferElbowL: [-0.6, -1],
      preferElbowR: [-0.6, -1],
    }
    return { pose, fx, ripples }
  }

  // Water Ripple #2 at bottom-right of 'i' (29.29s -> 30.85s) as fingertips pierce waterY!
  const entryStartT = 29.29
  if (t >= entryStartT) {
    ripples.push({
      cx: diveSplashX,
      cy: waterY,
      progress: seg(t, entryStartT, TOTAL_DURATION),
      maxRx: 19.0,
      rings: 3,
      dropletScale: 1.05,
    })
  }

  // Compact swimmer platform dive trajectory: C^1 Hermite push-off into clean 68deg streamlined entry line
  const entryAng = 1.18 // ~68deg steep swimmer entry right beside bottom of 'i'
  const entryDirX = Math.cos(entryAng)
  const entryDirY = Math.sin(entryAng)
  const entrySpeed = H * 1.32 // travel per flight phase unit

  const p0: Vec2 = [
    (swimmerSetPose.hip[0] + swimmerSetPose.shoulder[0]) * 0.5,
    (swimmerSetPose.hip[1] + swimmerSetPose.shoulder[1]) * 0.5,
  ]
  const v0: Vec2 = [10.5, -9.2] // compact spring forward-and-up off the platform
  // At s = 1 (t = entryStartT), streamlined fingertips touch (diveSplashX, waterY)
  const p1: Vec2 = [
    diveSplashX - entryDirX * H * 0.58,
    waterY - entryDirY * H * 0.58,
  ]
  const v1: Vec2 = [entryDirX * entrySpeed, entryDirY * entrySpeed]

  const flightDur = entryStartT - 28.95 // 0.34s air time before fingertips hit water
  let center: Vec2
  let diveAng: number
  let streamlineBlend: number

  if (t < entryStartT) {
    const s = (t - 28.95) / flightDur
    center = hermite2(p0, v0, p1, v1, s)
    diveAng = lerp(-0.18, entryAng, easeInOut(s))
    streamlineBlend = easeOut(clamp(s * 1.4, 0, 1))
  } else {
    const s2 = (t - entryStartT) / flightDur
    center = [p1[0] + v1[0] * s2, p1[1] + v1[1] * s2]
    diveAng = entryAng
    streamlineBlend = 1
  }

  const dirX = Math.cos(diveAng)
  const dirY = Math.sin(diveAng)
  const halfSpine = H * 0.17
  const streamHip: Vec2 = [
    center[0] - dirX * halfSpine,
    center[1] - dirY * halfSpine,
  ]
  const streamSh: Vec2 = [
    center[0] + dirX * halfSpine,
    center[1] + dirY * halfSpine,
  ]
  const streamHead: Vec2 = [
    streamSh[0] + dirX * H * 0.17,
    streamSh[1] + dirY * H * 0.17,
  ]
  const streamFootL: Vec2 = [
    streamHip[0] - dirX * H * 0.44 - dirY * 0.55,
    streamHip[1] - dirY * H * 0.44 + dirX * 0.55,
  ]
  const streamFootR: Vec2 = [
    streamHip[0] - dirX * H * 0.45 + dirY * 0.55,
    streamHip[1] - dirY * H * 0.45 - dirX * 0.55,
  ]
  const streamTip: Vec2 = [
    center[0] + dirX * H * 0.58,
    center[1] + dirY * H * 0.58,
  ]

  const poseBlend = easeOut(seg(t, 28.95, 29.09))
  const hip = lerp2(swimmerSetPose.hip, streamHip, poseBlend)
  const shoulder = lerp2(swimmerSetPose.shoulder, streamSh, poseBlend)
  const head = lerp2(
    swimmerSetPose.head ?? swimmerSetPose.shoulder,
    streamHead,
    poseBlend
  )
  const footL = lerp2(swimmerSetPose.footL, streamFootL, streamlineBlend)
  const footR = lerp2(swimmerSetPose.footR, streamFootR, streamlineBlend)
  const handL = lerp2(
    swimmerSetPose.handL,
    [streamTip[0] - dirY * 0.45, streamTip[1] + dirX * 0.45],
    streamlineBlend
  )
  const handR = lerp2(
    swimmerSetPose.handR,
    [streamTip[0] + dirY * 0.45, streamTip[1] - dirX * 0.45],
    streamlineBlend
  )

  // Once even pointed toes have sliced below waterY, hide stickman cleanly while ripples finish
  const submerged = Math.min(footL[1], footR[1], hip[1]) > waterY + 2.0

  if (!submerged && t < entryStartT + 0.18) {
    const streakAlpha =
      (1 - seg(t, entryStartT - 0.05, entryStartT + 0.18)) * 0.42
    if (streakAlpha > 0.02) {
      fx.push({
        pts: [
          [hip[0] - dirX * 3.5, hip[1] - dirY * 3.5],
          [hip[0] - dirX * 10.0, hip[1] - dirY * 10.0],
        ],
        alpha: streakAlpha,
        width: 0.85,
      })
    }
  }

  const pose: LimbPose = {
    hip,
    shoulder,
    head,
    facing: 1,
    footL,
    footR,
    handL,
    handR,
    preferElbowL: [dirX, dirY],
    preferElbowR: [dirX, dirY],
    alpha: submerged ? 0 : 1,
  }

  return {
    pose,
    fx,
    ripples,
    waterY,
    clipPoseToWater: true,
  }
}

export function NameStickman({ replayToken = 0 }: { replayToken?: number }) {
  const wrapRef = useRef<HTMLSpanElement>(null)
  const textRef = useRef<HTMLSpanElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const scratchRef = useRef<HTMLCanvasElement | null>(null)
  const rafRef = useRef<number | null>(null)
  const initTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const runningRef = useRef(false)
  const metricsRef = useRef<TextMetricsSnapshot | null>(null)

  const measure = useCallback((): TextMetricsSnapshot | null => {
    const wrapEl = wrapRef.current
    const textEl = textRef.current
    if (!wrapEl || !textEl) return null
    const textNode = textEl.firstChild
    if (!textNode || textNode.nodeType !== Node.TEXT_NODE) return null

    const wrapRect = wrapEl.getBoundingClientRect()
    const cs = getComputedStyle(textEl)
    const probe = document.createElement('canvas').getContext('2d')
    if (!probe) return null
    probe.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`

    const mRef = probe.measureText('Tyg')
    const mT = probe.measureText('T')
    const mo = probe.measureText('o')
    const mi = probe.measureText('i')

    const boxH =
      (mRef.fontBoundingBoxAscent || parseFloat(cs.fontSize) * 0.9) +
      (mRef.fontBoundingBoxDescent || parseFloat(cs.fontSize) * 0.25)
    const halfLeading = (wrapRect.height - boxH) * 0.5
    const baselineY =
      PAD_T +
      halfLeading +
      (mRef.fontBoundingBoxAscent || parseFloat(cs.fontSize) * 0.9)

    const capTopY =
      baselineY - (mT.actualBoundingBoxAscent || parseFloat(cs.fontSize) * 0.72)
    const xTopY =
      baselineY - (mo.actualBoundingBoxAscent || parseFloat(cs.fontSize) * 0.53)
    const iDotTopY =
      baselineY - (mi.actualBoundingBoxAscent || parseFloat(cs.fontSize) * 0.75)
    const oBottomY = baselineY + (mo.actualBoundingBoxDescent || 0.2)

    const glyphs: GlyphBox[] = []
    const len = Math.min(NAME_TEXT.length, textNode.textContent?.length || 0)
    for (let i = 0; i < len; i++) {
      const range = document.createRange()
      range.setStart(textNode, i)
      range.setEnd(textNode, i + 1)
      const r = range.getBoundingClientRect()
      const left = r.left - wrapRect.left + PAD_L
      const right = r.right - wrapRect.left + PAD_L
      glyphs.push({
        left,
        right,
        cx: (left + right) * 0.5,
        width: r.width,
      })
    }

    if (glyphs.length < 14) return null

    return {
      glyphs,
      wrapW: wrapRect.width,
      wrapH: wrapRect.height,
      capTopY,
      xTopY,
      baselineY,
      iDotTopY,
      oBottomY,
      capH: Math.max(8, baselineY - capTopY),
      color: cs.color || '#111116',
    }
  }, [])

  const renderAtTime = useCallback((t: number, snap: TextMetricsSnapshot) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const dpr = Math.min(3, (window.devicePixelRatio || 1) * 1.5)
    const cssW = Math.ceil(snap.wrapW + PAD_L + PAD_R)
    const cssH = Math.ceil(snap.wrapH + PAD_T + PAD_B)
    const pxW = Math.round(cssW * dpr)
    const pxH = Math.round(cssH * dpr)

    if (canvas.width !== pxW || canvas.height !== pxH) {
      canvas.width = pxW
      canvas.height = pxH
      canvas.style.width = `${cssW}px`
      canvas.style.height = `${cssH}px`
    }

    if (!scratchRef.current) {
      scratchRef.current = document.createElement('canvas')
    }
    const scratch = scratchRef.current
    if (scratch.width !== pxW || scratch.height !== pxH) {
      scratch.width = pxW
      scratch.height = pxH
    }

    const ctx = canvas.getContext('2d')
    const sctx = scratch.getContext('2d')
    if (!ctx || !sctx) return

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, cssW, cssH)
    if (t < 0 || t >= TOTAL_DURATION) return

    const color = textRef.current
      ? getComputedStyle(textRef.current).color
      : snap.color
    const isDark = document.documentElement.classList.contains('dark')
    const baseInkOpacity = isDark ? 0.86 : 0.89
    const haloColor = isDark ? '#0c0c0d' : '#ffffff'

    const H = Math.max(13.8, snap.capH * 1.28)
    const scene = evaluateScene(t, snap)
    const poseAlpha = scene.pose.alpha ?? 1
    const hasProps =
      Boolean(scene.pole && (scene.pole.alpha ?? 1) > 0.01) ||
      scene.fx.length > 0 ||
      scene.ripples.length > 0

    if (poseAlpha <= 0.01 && !hasProps) return

    // Pass 1: FX, pole (clipped at water surface during splash), and concentric water ripples
    if (hasProps) {
      sctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      sctx.clearRect(0, 0, cssW, cssH)

      for (const lfx of scene.fx) {
        if (lfx.alpha <= 0.01 || lfx.pts.length < 2) continue
        sctx.save()
        sctx.globalAlpha = lfx.alpha
        sctx.strokeStyle = color
        sctx.lineWidth = lfx.width ?? 0.9
        sctx.lineCap = 'round'
        sctx.beginPath()
        sctx.moveTo(lfx.pts[0][0], lfx.pts[0][1])
        for (let i = 1; i < lfx.pts.length; i++) {
          sctx.lineTo(lfx.pts[i][0], lfx.pts[i][1])
        }
        sctx.stroke()
        sctx.restore()
      }

      if (scene.pole) {
        sctx.save()
        if (scene.clipPoleToWater && scene.waterY !== undefined) {
          sctx.beginPath()
          sctx.rect(0, 0, cssW, scene.waterY)
          sctx.clip()
        }
        drawPole(sctx, scene.pole, H, color)
        sctx.restore()
      }

      for (const rip of scene.ripples) {
        drawWaterRipple(sctx, rip, color)
      }

      ctx.save()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.globalAlpha = baseInkOpacity
      ctx.drawImage(scratch, 0, 0)
      ctx.restore()
    }

    // Pass 2: Stickman silhouette (optional subtle halo over glyphs + water-plane clipping during dive)
    if (poseAlpha > 0.01) {
      if (scene.halo) {
        ctx.save()
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        ctx.globalAlpha = 0.58 * poseAlpha
        drawStickman(ctx, scene.pose, H, haloColor, 1.5)
        ctx.restore()
      }

      sctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      sctx.clearRect(0, 0, cssW, cssH)
      sctx.save()
      if (scene.clipPoseToWater && scene.waterY !== undefined) {
        sctx.beginPath()
        sctx.rect(0, 0, cssW, scene.waterY)
        sctx.clip()
      }
      drawStickman(sctx, scene.pose, H, color)
      sctx.restore()

      ctx.save()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.globalAlpha = baseInkOpacity * poseAlpha
      ctx.drawImage(scratch, 0, 0)
      ctx.restore()
    }
  }, [])

  const startPlayback = useCallback(
    (forceRestart = false) => {
      if (runningRef.current && !forceRestart) return
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
      if (initTimerRef.current) {
        clearTimeout(initTimerRef.current)
        initTimerRef.current = null
      }
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current)
        rafRef.current = null
      }
      hasPlayedInitialSession = true
      const snap = measure()
      if (!snap) return
      metricsRef.current = snap
      runningRef.current = true
      const t0 = performance.now()

      const tick = (now: number) => {
        const elapsed = (now - t0) / 1000
        if (elapsed >= TOTAL_DURATION) {
          renderAtTime(TOTAL_DURATION, snap)
          runningRef.current = false
          rafRef.current = null
          return
        }
        renderAtTime(elapsed, snap)
        rafRef.current = requestAnimationFrame(tick)
      }
      rafRef.current = requestAnimationFrame(tick)
    },
    [measure, renderAtTime]
  )

  useEffect(() => {
    let cancelled = false

    window.__seekNameStickman = (timeSec: number | null) => {
      if (initTimerRef.current) {
        clearTimeout(initTimerRef.current)
        initTimerRef.current = null
      }
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current)
        rafRef.current = null
      }
      runningRef.current = false
      const snap = measure()
      if (!snap) return
      metricsRef.current = snap
      if (timeSec === null) {
        renderAtTime(-1, snap)
        return
      }
      renderAtTime(timeSec, snap)
    }

    const onResize = () => {
      metricsRef.current = measure()
    }
    window.addEventListener('resize', onResize)

    const triggerInitialOnce = () => {
      if (cancelled || hasPlayedInitialSession) return
      hasPlayedInitialSession = true
      initTimerRef.current = setTimeout(() => {
        initTimerRef.current = null
        if (!cancelled) startPlayback(false)
      }, 420)
    }

    const onVisChange = () => {
      if (document.visibilityState === 'visible') {
        document.removeEventListener('visibilitychange', onVisChange)
        triggerInitialOnce()
      }
    }

    const ready = document.fonts?.ready ?? Promise.resolve()
    ready.then(() => {
      if (cancelled || hasPlayedInitialSession) return
      if (document.visibilityState === 'visible') {
        triggerInitialOnce()
      } else {
        document.addEventListener('visibilitychange', onVisChange)
      }
    })

    return () => {
      cancelled = true
      if (initTimerRef.current) {
        clearTimeout(initTimerRef.current)
        initTimerRef.current = null
      }
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
      window.removeEventListener('resize', onResize)
      document.removeEventListener('visibilitychange', onVisChange)
      delete window.__seekNameStickman
    }
  }, [measure, renderAtTime, startPlayback])

  useEffect(() => {
    if (replayToken <= 0) return
    startPlayback(true)
  }, [replayToken, startPlayback])

  return (
    <span ref={wrapRef} className="relative inline-block">
      <span ref={textRef}>{NAME_TEXT}</span>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none select-none"
        style={{
          position: 'absolute',
          left: -PAD_L,
          top: -PAD_T,
          zIndex: 20,
        }}
      />
    </span>
  )
}
