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
  alpha?: number
}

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

interface SceneFrame {
  pose: LimbPose
  pole?: PoleState
  fx: LineFX[]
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
const TOTAL_DURATION = 13.4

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
  const minR = Math.max(1.2, Math.abs(L1 - L2) + 0.5)
  let d = Math.hypot(dx, dy)
  if (d < 0.5) {
    dx = 0.5
    dy = 0
    d = 0.5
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
  const midY = root[1] + dy * 0.5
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
  } = {}
): LimbPose {
  const lean = opts.lean ?? 0
  const crouch = opts.crouch ?? 0
  const stride = opts.stride ?? 0
  const liftL = opts.liftL ?? 0
  const liftR = opts.liftR ?? 0
  const legLen = H * 0.445 - crouch
  const torsoLen = H * 0.335

  const hip: Vec2 = [x + Math.sin(lean) * 1.2, y - legLen]
  const shoulder: Vec2 = [
    hip[0] + Math.sin(lean) * torsoLen,
    hip[1] - Math.cos(lean) * torsoLen,
  ]
  const headAng = lean * 0.75 + (opts.headTilt ?? 0)
  const neckDist = H * 0.19
  const head: Vec2 = [
    shoulder[0] + Math.sin(headAng) * neckDist + facing * H * 0.03,
    shoulder[1] - Math.cos(headAng) * neckDist,
  ]

  const footBase = H * 0.14
  const footL: Vec2 = [x - footBase * 0.45 - stride, y - liftL]
  const footR: Vec2 = [x + footBase * 0.45 + stride, y - liftR]

  const armDrop = H * 0.34
  const handL: Vec2 = opts.handL ?? [
    shoulder[0] - facing * H * 0.16,
    shoulder[1] + armDrop,
  ]
  const handR: Vec2 = opts.handR ?? [
    shoulder[0] + facing * H * 0.18,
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
  }
}

function drawStickman(
  ctx: CanvasRenderingContext2D,
  pose: LimbPose,
  H: number,
  ink: string
) {
  const alpha = pose.alpha ?? 1
  if (alpha <= 0.01) return

  const headR = H * 0.148
  const leg1 = H * 0.238
  const leg2 = H * 0.238
  const arm1 = H * 0.195
  const arm2 = H * 0.195
  const lw = Math.max(1.5, H * 0.095)

  const spX = pose.shoulder[0] - pose.hip[0]
  const spY = pose.shoulder[1] - pose.hip[1]
  const spLen = Math.hypot(spX, spY) || 1
  const u: Vec2 = [spX / spLen, spY / spLen]
  // When upright u=(0,-1) & facing=+1 -> front f=(+1, 0) (right).
  const front: Vec2 = [-u[1] * pose.facing, u[0] * pose.facing]
  const back: Vec2 = [-front[0], -front[1]]

  const headCenter: Vec2 = pose.head ?? [
    pose.shoulder[0] + u[0] * (headR + H * 0.045) + front[0] * H * 0.03,
    pose.shoulder[1] + u[1] * (headR + H * 0.045) + front[1] * H * 0.03,
  ]

  const legL = solveLimb(pose.hip, pose.footL, leg1, leg2, front)
  const legR = solveLimb(pose.hip, pose.footR, leg1, leg2, front)
  const armL = solveLimb(
    pose.shoulder,
    pose.handL,
    arm1,
    arm2,
    pose.preferElbowL ?? back
  )
  const armR = solveLimb(
    pose.shoulder,
    pose.handR,
    arm1,
    arm2,
    pose.preferElbowR ?? back
  )

  const footVec: Vec2 = [front[0] * H * 0.1, front[1] * H * 0.03]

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

  // Far limbs slightly attenuated for clean Alan Becker depth separation
  ctx.globalAlpha = alpha * 0.78
  drawLimb(pose.hip, legL, footVec)
  drawLimb(pose.shoulder, armL)

  // Spine + head + near limbs
  ctx.globalAlpha = alpha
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

  // Solid round Alan Becker silhouette head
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
  // Perpendicular upward-left normal to bow the vault pole smoothly
  const nx = dy / len
  const ny = -dx / len
  const bend = pole.bend ?? 0
  const cx = (pole.tip[0] + pole.grip[0]) * 0.5 + nx * bend
  const cy = (pole.tip[1] + pole.grip[1]) * 0.5 + ny * bend

  ctx.save()
  ctx.globalAlpha = a
  ctx.strokeStyle = ink
  ctx.lineWidth = Math.max(1.3, H * 0.075)
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(pole.tip[0], pole.tip[1])
  ctx.quadraticCurveTo(cx, cy, pole.grip[0], pole.grip[1])
  ctx.stroke()
  ctx.restore()
}

function evaluateScene(t: number, m: TextMetricsSnapshot): SceneFrame {
  const G = m.glyphs
  const H = Math.max(16.8, m.capH * 1.54)
  const capY = m.capTopY
  const xY = m.xTopY
  const dotY = m.iDotTopY
  const baseLine = m.baselineY
  const poleLen = Math.max(22, m.capH * 2.15)
  const fx: LineFX[] = []

  const tPosLeft: Vec2 = [G[0].left + 1.5, capY]
  const tPosRight: Vec2 = [G[0].right - 1.5, capY]
  const o1Top: Vec2 = [G[1].cx, xY]
  const nPeak: Vec2 = [G[2].right - 1.5, xY]
  const yArm1Plant: Vec2 = [G[3].left + 2.0, xY + 1.8]
  const kTop: Vec2 = [G[5].cx, capY]
  const kPlant: Vec2 = [G[5].right - 1.2, capY + 2.2]
  const smallKTop: Vec2 = [G[8].cx - 0.5, capY]
  const smallKPlant: Vec2 = [G[8].right - 0.8, xY + 1.2]
  const mTop: Vec2 = [G[10].cx, xY]
  const mPlant: Vec2 = [G[10].right - 1.5, xY + 0.5]
  const bTop: Vec2 = [G[11].left + 2.2, capY]
  const bPlant: Vec2 = [G[11].right - 1.6, xY + 1.2]
  const o2Top: Vec2 = [G[12].cx, xY]
  const iDot: Vec2 = [G[13].cx, dotY]

  const carryPole = (
    pose: LimbPose,
    angleRad: number,
    tailFrac = 0.45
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

  // Helper for each pole-vault hop in Beat 6–7
  const evalVault = (
    localT: number,
    dur: number,
    startXY: Vec2,
    plantXY: Vec2,
    landXY: Vec2,
    arcPeak: number
  ): SceneFrame => {
    const plantRatio = 0.22
    const flightEnd = 0.86
    if (localT < plantRatio) {
      const u = easeInOut(localT / plantRatio)
      const x = lerp(startXY[0], startXY[0] + 1.5, u)
      const y = lerp(startXY[1], startXY[1], u)
      const p = makeStandingPose(x, y, 1, H, {
        lean: lerp(0.08, 0.24, u),
        crouch: u * H * 0.08,
        handL: [x - H * 0.06, y - H * 0.36],
        handR: [x + H * 0.14, y - H * 0.34],
      })
      const tip = lerp2([x + poleLen * 0.45, y - H * 0.65], plantXY, u)
      return {
        pose: p,
        pole: { tip, grip: p.handR, bend: 0 },
        fx: [],
      }
    }
    if (localT < flightEnd) {
      const u = (localT - plantRatio) / (flightEnd - plantRatio)
      const eu = easeInOut(u)
      const x = lerp(startXY[0] + 1.5, landXY[0], eu)
      const baseY = lerp(startXY[1], landXY[1], eu)
      const arc = Math.sin(u * Math.PI) * arcPeak
      const y = baseY - arc
      const lean = Math.sin(u * Math.PI) * 0.38
      const crouch = Math.sin(u * Math.PI) * H * 0.08
      const footLift = Math.sin(u * Math.PI) * H * 0.14
      const grip: Vec2 = [x + H * 0.16, y - H * 0.66]
      const tip: Vec2 =
        u < 0.56
          ? plantXY
          : lerp2(
              plantXY,
              [x + H * 0.58, y - H * 0.18],
              easeOut((u - 0.56) / 0.44)
            )
      const bend = u < 0.56 ? Math.sin((u / 0.56) * Math.PI) * (H * 0.34) : 0

      if (u > 0.12 && u < 0.52) {
        fx.push({
          pts: [
            [plantXY[0] - 2.5, plantXY[1] - 2],
            [plantXY[0] - 4.5, plantXY[1] - 4],
          ],
          alpha: 0.55,
          width: 1.1,
        })
      }

      const p = makeStandingPose(x, y, 1, H, {
        lean,
        crouch,
        stride: Math.sin(u * Math.PI) * H * 0.12,
        liftL: footLift,
        liftR: footLift * 0.7,
        handL: [x + H * 0.04, y - H * 0.6],
        handR: grip,
        preferElbowL: [1, -1],
        preferElbowR: [1, -1],
      })
      return {
        pose: p,
        pole: { tip, grip, bend },
        fx,
      }
    }
    // Brief squash cushion landing
    const u = (localT - flightEnd) / (1 - flightEnd)
    const sq = Math.sin(u * Math.PI) * H * 0.12
    const p = makeStandingPose(landXY[0], landXY[1], 1, H, {
      crouch: sq,
      lean: (1 - u) * 0.12,
      handL: [landXY[0] - H * 0.08, landXY[1] - H * 0.42 + sq],
      handR: [landXY[0] + H * 0.18, landXY[1] - H * 0.46 + sq],
    })
    return {
      pose: p,
      pole: carryPole(p, -0.35, 0.35),
      fx: [],
    }
  }

  // -------------------------------------------------------------------------
  // BEAT 1 (0.00 - 1.10s): Appear from left of 'T', pop head in, climb onto 'T'
  // -------------------------------------------------------------------------
  if (t < 1.1) {
    const tEdge = G[0].left - 0.5
    if (t < 0.65) {
      // Appears from the left of 'T', pops head in toward the name, holds to look
      const u = easeOut(seg(t, 0.0, 0.42))
      const alpha = easeOut(seg(t, 0.0, 0.18))
      const peekX = lerp(G[0].left - H * 0.68, G[0].left - H * 0.1, u)
      const lookNod =
        t > 0.42 ? Math.sin(((t - 0.42) / 0.23) * Math.PI) * 0.14 : 0
      const pose: LimbPose = {
        hip: [peekX - H * 0.34, capY + H * 0.38],
        shoulder: [peekX - H * 0.12, capY + H * 0.06],
        head: [peekX + H * 0.08, capY - H * 0.08 + lookNod * H * 0.08],
        facing: 1,
        footL: [peekX - H * 0.42, capY + H * 0.68],
        footR: [peekX - H * 0.22, capY + H * 0.64],
        handL: [tEdge + 0.4, capY + H * 0.06],
        handR: [tEdge + 1.0, capY - H * 0.04],
        alpha,
      }
      return { pose, fx }
    }
    // Step/climb up onto left crossbar of 'T'
    const u = easeInOut(seg(t, 0.65, 1.1))
    const x = lerp(G[0].left - 1.8, tPosLeft[0], u)
    const y =
      lerp(capY + H * 0.22, capY, easeOut(u)) - Math.sin(u * Math.PI) * 3.8
    const pose = makeStandingPose(x, y, 1, H, {
      crouch: Math.sin(u * Math.PI) * H * 0.12,
      lean: lerp(0.28, 0.08, u),
      liftR: Math.sin(u * Math.PI) * H * 0.18,
      handL: [x - H * 0.12, y - H * 0.35],
      handR: [x + H * 0.18, y - H * 0.22],
    })
    return { pose, fx }
  }

  // -------------------------------------------------------------------------
  // BEAT 2 (1.10 - 2.25s): Slow sneaky tiptoe walk across 'T'
  // -------------------------------------------------------------------------
  if (t < 2.25) {
    const u = seg(t, 1.1, 2.25)
    const steps = 4
    const phase = u * steps * Math.PI
    const x = lerp(tPosLeft[0], tPosRight[0], u)
    const stride = Math.sin(phase) * H * 0.13
    const liftL = Math.max(0, -Math.sin(phase)) * H * 0.16
    const liftR = Math.max(0, Math.sin(phase)) * H * 0.16
    const bob = Math.abs(Math.sin(phase)) * H * 0.04
    const pose = makeStandingPose(x, capY, 1, H, {
      lean: 0.16,
      crouch: H * 0.07 + bob,
      stride,
      liftL,
      liftR,
      headTilt: 0.08,
      handL: [x - H * 0.22, capY - H * 0.44 - Math.cos(phase) * 1.1],
      handR: [x + H * 0.24, capY - H * 0.44 + Math.cos(phase) * 1.1],
    })
    return { pose, fx }
  }

  // -------------------------------------------------------------------------
  // BEAT 3 (2.25 - 3.00s): Jump down from 'T' onto 'o' with hands UP + marks
  // -------------------------------------------------------------------------
  if (t < 3.0) {
    if (t < 2.43) {
      // Crouch gather at right tip of 'T'
      const u = easeInOut(seg(t, 2.25, 2.43))
      const pose = makeStandingPose(tPosRight[0], capY, 1, H, {
        crouch: u * H * 0.19,
        lean: lerp(0.1, 0.25, u),
        handL: [tPosRight[0] - H * 0.24, capY - H * 0.32],
        handR: [tPosRight[0] - H * 0.14, capY - H * 0.28],
      })
      return { pose, fx }
    }
    if (t < 2.83) {
      // Airborne arc down onto 'o' with BOTH HANDS HIGH UP + side speed marks
      const u = seg(t, 2.43, 2.83)
      const eu = easeOut(u)
      const x = lerp(tPosRight[0], o1Top[0], eu)
      const y =
        lerp(capY, o1Top[1], u * u * 0.4 + eu * 0.6) -
        Math.sin(u * Math.PI) * 5.2
      // Motion marks on left/right of jumper
      if (u > 0.2 && u < 0.92) {
        const ma = Math.sin(((u - 0.2) / 0.72) * Math.PI) * 0.8
        fx.push(
          {
            pts: [
              [x - H * 0.34, y - H * 1.05],
              [x - H * 0.38, y - H * 0.55],
            ],
            alpha: ma,
            width: 1.2,
          },
          {
            pts: [
              [x - H * 0.46, y - H * 0.92],
              [x - H * 0.49, y - H * 0.48],
            ],
            alpha: ma * 0.7,
            width: 1.0,
          },
          {
            pts: [
              [x + H * 0.36, y - H * 1.0],
              [x + H * 0.39, y - H * 0.52],
            ],
            alpha: ma * 0.85,
            width: 1.15,
          }
        )
      }
      const pose = makeStandingPose(x, y, 1, H, {
        crouch: Math.sin(u * Math.PI) * H * 0.08,
        lean: lerp(0.18, -0.06, u),
        stride: H * 0.08,
        liftL: H * 0.1,
        liftR: H * 0.05,
        handL: [x - H * 0.3, y - H * 1.12],
        handR: [x + H * 0.3, y - H * 1.12],
        preferElbowL: [-1, 0.2],
        preferElbowR: [1, 0.2],
      })
      return { pose, fx }
    }
    // Landing squash on 'o' + subtle bounce ticks
    const u = seg(t, 2.83, 3.0)
    const sq = Math.sin(u * Math.PI) * H * 0.17
    if (u < 0.7) {
      const ta = (1 - u / 0.7) * 0.65
      fx.push(
        {
          pts: [
            [o1Top[0] - 4, o1Top[1] - 1.5],
            [o1Top[0] - 6.5, o1Top[1] - 3],
          ],
          alpha: ta,
          width: 1.0,
        },
        {
          pts: [
            [o1Top[0] + 4, o1Top[1] - 1.5],
            [o1Top[0] + 6.5, o1Top[1] - 3],
          ],
          alpha: ta,
          width: 1.0,
        }
      )
    }
    const pose = makeStandingPose(o1Top[0], o1Top[1], 1, H, {
      crouch: sq,
      handL: [o1Top[0] - H * 0.25, o1Top[1] - H * 0.78 + sq],
      handR: [o1Top[0] + H * 0.25, o1Top[1] - H * 0.78 + sq],
    })
    return { pose, fx }
  }

  // -------------------------------------------------------------------------
  // BEAT 4 (3.00 - 3.55s): Hop onto 'n'
  // -------------------------------------------------------------------------
  if (t < 3.55) {
    const u = seg(t, 3.0, 3.55)
    if (u < 0.72) {
      const au = u / 0.72
      const x = lerp(o1Top[0], nPeak[0], easeInOut(au))
      const y = xY - Math.sin(au * Math.PI) * 5.2
      const pose = makeStandingPose(x, y, 1, H, {
        lean: 0.14,
        stride: Math.sin(au * Math.PI) * H * 0.12,
        liftL: H * 0.08,
        handL: [x - H * 0.2, y - H * 0.68],
        handR: [x + H * 0.22, y - H * 0.72],
      })
      return { pose, fx }
    }
    const lu = (u - 0.72) / 0.28
    const pose = makeStandingPose(nPeak[0], xY, 1, H, {
      crouch: Math.sin(lu * Math.PI) * H * 0.12,
    })
    return { pose, fx }
  }

  // -------------------------------------------------------------------------
  // BEAT 5 (3.55 - 4.85s): Lie flat on 'n', grab 'y' first arm & pull pole out
  // -------------------------------------------------------------------------
  if (t < 4.85) {
    const gripTarget: Vec2 = [yArm1Plant[0] + 0.5, xY + 1.8]
    const nDeckY = xY - H * 0.08
    if (t < 3.92) {
      // Transition down onto belly across 'n'
      const u = easeInOut(seg(t, 3.55, 3.92))
      const up = makeStandingPose(nPeak[0], xY, 1, H, { crouch: H * 0.12 })
      const proneHip: Vec2 = [G[2].left + 0.5, nDeckY]
      const proneSh: Vec2 = [G[2].right - 0.5, nDeckY - H * 0.03]
      const pose: LimbPose = {
        hip: lerp2(up.hip, proneHip, u),
        shoulder: lerp2(up.shoulder, proneSh, u),
        facing: 1,
        footL: lerp2(up.footL, [o1Top[0] - 1.5, xY - 0.4], u),
        footR: lerp2(up.footR, [o1Top[0] + 0.8, xY], u),
        handL: lerp2(up.handL, gripTarget, u),
        handR: lerp2(up.handR, [gripTarget[0] + 0.8, gripTarget[1] + 0.4], u),
        preferElbowL: [0, -1],
        preferElbowR: [0, -1],
      }
      return { pose, fx }
    }
    if (t < 4.55) {
      // Prone on 'n', 2 crisp tugs pulling the pole out from the first arm of 'y'
      const u = seg(t, 3.92, 4.55)
      const tugPhase =
        u < 0.45
          ? Math.sin((u / 0.45) * Math.PI)
          : Math.sin(((u - 0.45) / 0.55) * Math.PI)
      const pullShift = easeIn(u) * 3.8 + tugPhase * 1.8
      const shX = G[2].right - 0.6 - pullShift
      const shY = nDeckY - H * 0.04 - tugPhase * 1.1
      const hipX = G[2].left + 0.4 - pullShift * 0.85
      const hipY = nDeckY
      const handGrip: Vec2 = [
        lerp(gripTarget[0], shX + 1.5, easeIn(u)),
        lerp(gripTarget[1], shY - 1.0, easeIn(u)),
      ]
      const pullProg = clamp(u * 1.15, 0.08, 1)
      const tip: Vec2 = [
        handGrip[0] + poleLen * (0.28 + 0.72 * pullProg),
        handGrip[1] + lerp(3.5, -1.8, pullProg),
      ]
      if (tugPhase > 0.35) {
        fx.push({
          pts: [
            [gripTarget[0] - 1.5, gripTarget[1] - 4],
            [gripTarget[0] + 0.5, gripTarget[1] - 5.8],
          ],
          alpha: tugPhase * 0.75,
          width: 1.1,
        })
      }
      const pose: LimbPose = {
        hip: [hipX, hipY],
        shoulder: [shX, shY],
        facing: 1,
        footL: [o1Top[0] - 2.2, xY - 0.5],
        footR: [o1Top[0] + 0.4, xY],
        handL: handGrip,
        handR: [handGrip[0] + 0.9, handGrip[1] + 0.3],
        preferElbowL: [0, -1],
        preferElbowR: [0, -1],
      }
      return { pose, pole: { tip, grip: [handGrip[0] - 1.5, handGrip[1]] }, fx }
    }
    // Stand up triumphantly on 'n' holding the newly pulled pole
    const u = easeOut(seg(t, 4.55, 4.85))
    const p = makeStandingPose(nPeak[0] - 2.5, xY, 1, H, {
      crouch: (1 - u) * H * 0.16,
      lean: lerp(-0.18, 0.05, u),
      handL: [nPeak[0] - 4.2, xY - H * 0.42],
      handR: [nPeak[0] - 0.5, xY - H * 0.46],
    })
    return { pose: p, pole: carryPole(p, -0.35, 0.35), fx }
  }

  // -------------------------------------------------------------------------
  // BEAT 6 (4.85 - 6.25s): Back up onto 'o', sprint forward, plant on 'y', vault to 'K'
  // -------------------------------------------------------------------------
  if (t < 6.25) {
    if (t < 5.22) {
      // Back up smoothly to 'o' holding the pole ready
      const u = easeInOut(seg(t, 4.85, 5.22))
      const x = lerp(nPeak[0] - 2.5, G[1].left - 0.5, u)
      const phase = u * 3 * Math.PI
      const p = makeStandingPose(x, xY, 1, H, {
        lean: -0.1,
        crouch: H * 0.05,
        stride: Math.sin(phase) * H * 0.12,
        liftL: Math.max(0, Math.sin(phase)) * H * 0.12,
        liftR: Math.max(0, -Math.sin(phase)) * H * 0.12,
        handL: [x - H * 0.14, xY - H * 0.45],
        handR: [x + H * 0.18, xY - H * 0.45],
      })
      return { pose: p, pole: carryPole(p, 0.06, 0.42), fx }
    }
    if (t < 5.62) {
      // Sprint forward across 'o' and 'n' holding pole horizontal ahead
      const u = seg(t, 5.22, 5.62)
      const x = lerp(
        G[1].left - 0.5,
        G[2].right - 0.5,
        easeIn(u) * 0.35 + u * 0.65
      )
      const phase = u * 4 * Math.PI
      const p = makeStandingPose(x, xY, 1, H, {
        lean: 0.26,
        crouch: H * 0.08 + Math.abs(Math.sin(phase)) * H * 0.05,
        stride: Math.sin(phase) * H * 0.18,
        liftL: Math.max(0, -Math.sin(phase)) * H * 0.18,
        liftR: Math.max(0, Math.sin(phase)) * H * 0.18,
        handL: [x - H * 0.08, xY - H * 0.44],
        handR: [x + H * 0.24, xY - H * 0.46],
      })
      return { pose: p, pole: carryPole(p, 0.14, 0.4), fx }
    }
    // Plant on 'y' first branch and VAULT high over the space to 'K'
    const frame = evalVault(
      seg(t, 5.62, 6.25),
      0.63,
      [G[2].right - 0.5, xY],
      yArm1Plant,
      kTop,
      14.0
    )
    return frame
  }

  // -------------------------------------------------------------------------
  // BEAT 7 (6.25 - 8.95s): Vault chain across "Kipkemboi" (K -> k -> m -> b -> o)
  // -------------------------------------------------------------------------
  if (t < 6.95) {
    return evalVault(seg(t, 6.25, 6.95), 0.7, kTop, kPlant, smallKTop, 13.5)
  }
  if (t < 7.6) {
    return evalVault(
      seg(t, 6.95, 7.6),
      0.65,
      smallKTop,
      smallKPlant,
      mTop,
      12.0
    )
  }
  if (t < 8.25) {
    return evalVault(seg(t, 7.6, 8.25), 0.65, mTop, mPlant, bTop, 13.0)
  }
  if (t < 8.95) {
    return evalVault(seg(t, 8.25, 8.95), 0.7, bTop, bPlant, o2Top, 11.5)
  }

  // Persistent thrown pole flying past top of 'i' into white space (9.15s - 9.90s)
  let chuckedPole: PoleState | undefined
  if (t >= 9.15 && t < 9.95) {
    const pu = seg(t, 9.15, 9.95)
    const ep = easeOut(pu)
    const cx = lerp(o2Top[0] + 4, G[13].right + 52, pu)
    const cy = lerp(xY - H * 0.65, capY - 40, ep) - pu * 14
    const ang = lerp(-0.8, 1.35, pu)
    const half = poleLen * 0.5
    chuckedPole = {
      tip: [cx + Math.cos(ang) * half, cy + Math.sin(ang) * half],
      grip: [cx - Math.cos(ang) * half, cy - Math.sin(ang) * half],
      alpha: 1 - easeIn(seg(pu, 0.55, 1.0)),
    }
  }

  // -------------------------------------------------------------------------
  // BEAT 8 (8.95 - 9.45s): Wind up & chuck the pole upward past top of 'i'
  // -------------------------------------------------------------------------
  if (t < 9.45) {
    if (t < 9.15) {
      // Wind-up throw preparation on 'o'
      const u = easeInOut(seg(t, 8.95, 9.15))
      const p = makeStandingPose(o2Top[0], o2Top[1], 1, H, {
        lean: lerp(0.05, -0.26, u),
        crouch: u * H * 0.08,
        handL: [o2Top[0] - H * 0.16, o2Top[1] - H * 0.45],
        handR: lerp2(
          [o2Top[0] + H * 0.18, o2Top[1] - H * 0.46],
          [o2Top[0] - H * 0.2, o2Top[1] - H * 0.84],
          u
        ),
        preferElbowR: [-1, 0],
      })
      return { pose: p, pole: carryPole(p, lerp(-0.35, -1.15, u), 0.5), fx }
    }
    // Follow-through right after release, arm pointing after soaring pole
    const u = easeOut(seg(t, 9.15, 9.45))
    const p = makeStandingPose(o2Top[0], o2Top[1], 1, H, {
      lean: lerp(-0.26, 0.18, u),
      handL: [o2Top[0] - H * 0.18, o2Top[1] - H * 0.42],
      handR: lerp2(
        [o2Top[0] - H * 0.15, o2Top[1] - H * 0.84],
        [o2Top[0] + H * 0.34, o2Top[1] - H * 0.92],
        u
      ),
      preferElbowR: [1, -1],
    })
    return { pose: p, pole: chuckedPole, fx }
  }

  // -------------------------------------------------------------------------
  // BEAT 9 (9.45 - 10.45s): Sit down on 'o' and wiggle/swing feet playfully
  // -------------------------------------------------------------------------
  if (t < 10.45) {
    const sitU = easeInOut(seg(t, 9.45, 9.7))
    const hipSit: Vec2 = [o2Top[0] - 0.6, xY - 0.7]
    const shSit: Vec2 = [o2Top[0] - 1.3, xY - H * 0.39]
    if (t < 9.7) {
      const stand = makeStandingPose(o2Top[0], o2Top[1], 1, H)
      const pose: LimbPose = {
        hip: lerp2(stand.hip, hipSit, sitU),
        shoulder: lerp2(stand.shoulder, shSit, sitU),
        facing: 1,
        footL: lerp2(stand.footL, [o2Top[0] + 3.2, xY + 2.4], sitU),
        footR: lerp2(stand.footR, [o2Top[0] + 3.5, xY + 1.8], sitU),
        handL: lerp2(stand.handL, [o2Top[0] - 2.6, xY - 0.1], sitU),
        handR: lerp2(stand.handR, [o2Top[0] + 1.3, xY - 0.1], sitU),
      }
      return { pose, pole: chuckedPole, fx }
    }
    const wig = (t - 9.7) * 14.0
    const kickL = Math.sin(wig) * 2.5
    const kickR = Math.sin(wig + Math.PI) * 2.5
    const bob = Math.sin(wig * 0.5) * 0.5
    const pose: LimbPose = {
      hip: hipSit,
      shoulder: [shSit[0], shSit[1] + bob],
      facing: 1,
      footL: [o2Top[0] + 3.4 + kickL * 0.85, xY + 2.2 - kickL * 0.55],
      footR: [o2Top[0] + 3.6 + kickR * 0.85, xY + 2.2 - kickR * 0.55],
      handL: [o2Top[0] - 2.5, xY - 0.1],
      handR: [o2Top[0] + 1.4, xY],
    }
    return { pose, pole: chuckedPole, fx }
  }

  // -------------------------------------------------------------------------
  // BEAT 10 (10.45 - 11.68s): Drop inside 'o' on back -> sling -> jump to 'i' dot
  // -------------------------------------------------------------------------
  const oCenter: Vec2 = [G[12].cx, (xY + baseLine) * 0.5 + 0.1]
  const oRadius = Math.max(4.5, (baseLine - xY) * 0.64)

  if (t < 11.68) {
    if (t < 10.65) {
      // Drop inside 'o' bowl landing onto his back along top-left wall
      const u = easeIn(seg(t, 10.45, 10.65))
      const entryAngle = -Math.PI * 0.65
      const backDirX = Math.cos(entryAngle)
      const backDirY = Math.sin(entryAngle)
      const tangX = -Math.sin(entryAngle)
      const tangY = Math.cos(entryAngle)
      const backPos: Vec2 = [
        oCenter[0] + backDirX * oRadius,
        oCenter[1] + backDirY * oRadius,
      ]
      const targetHip: Vec2 = [
        backPos[0] + tangX * H * 0.14,
        backPos[1] + tangY * H * 0.14,
      ]
      const targetSh: Vec2 = [
        backPos[0] - tangX * H * 0.14,
        backPos[1] - tangY * H * 0.14,
      ]
      const prevHip: Vec2 = [o2Top[0] - 0.6, xY - 0.7]
      const prevSh: Vec2 = [o2Top[0] - 1.3, xY - H * 0.39]
      const pose: LimbPose = {
        hip: lerp2(prevHip, targetHip, u),
        shoulder: lerp2(prevSh, targetSh, u),
        facing: 1,
        footL: [oCenter[0] + 1.5, oCenter[1] + 0.8],
        footR: [oCenter[0] + 0.8, oCenter[1] + 1.5],
        handL: [oCenter[0] - 1.2, oCenter[1] - 1.2],
        handR: [oCenter[0] + 1.0, oCenter[1] - 0.8],
        spineBow: H * 0.08 * u,
      }
      return { pose, fx }
    }

    if (t < 11.18) {
      // Sling ON HIS BACK counter-clockwise inside 'o', building speed!
      const u = seg(t, 10.65, 11.18)
      const startAng = -Math.PI * 0.65
      const totalSweep = Math.PI * 2.65
      const ang = startAng - u * u * totalSweep
      const rx = Math.cos(ang)
      const ry = Math.sin(ang)
      const moveX = Math.sin(ang)
      const moveY = -Math.cos(ang)
      const backPos: Vec2 = [
        oCenter[0] + rx * oRadius,
        oCenter[1] + ry * oRadius,
      ]
      const hip: Vec2 = [
        backPos[0] + moveX * H * 0.14,
        backPos[1] + moveY * H * 0.14,
      ]
      const shoulder: Vec2 = [
        backPos[0] - moveX * H * 0.14,
        backPos[1] - moveY * H * 0.14,
      ]
      fx.push({
        pts: Array.from({ length: 8 }, (_, i) => {
          const aTrail = ang + (i / 7) * 1.15
          return [
            oCenter[0] + Math.cos(aTrail) * (oRadius + 1.2),
            oCenter[1] + Math.sin(aTrail) * (oRadius + 1.2),
          ] as Vec2
        }),
        alpha: 0.68 * (0.4 + 0.6 * u),
        width: 1.25,
      })

      const tuckedKnee: Vec2 = [
        oCenter[0] + moveX * 1.2,
        oCenter[1] + moveY * 1.2,
      ]
      const pose: LimbPose = {
        hip,
        shoulder,
        facing: 1,
        spineBow: H * 0.12,
        footL: [tuckedKnee[0] + 0.8, tuckedKnee[1] - 0.6],
        footR: [tuckedKnee[0] - 0.6, tuckedKnee[1] + 0.8],
        handL: [oCenter[0] - moveX * 1.3, oCenter[1] - moveY * 1.3],
        handR: [oCenter[0], oCenter[1]],
      }
      return { pose, fx }
    }

    // Launch tangentially up out of 'o' right side onto the DOT of 'i'
    const u = seg(t, 11.18, 11.68)
    const eu = easeInOut(u)
    const launchX = oCenter[0] + oRadius
    const launchY = oCenter[1]
    const x = lerp(launchX, iDot[0], eu)
    const baseY = lerp(launchY, iDot[1], eu)
    const y = baseY - Math.sin(u * Math.PI) * 15.5
    // Tuck flip straightens into upright landing onto the dot of 'i'
    const tilt = lerp(-1.25, 0.04, easeOut(u))
    fx.push({
      pts: [
        [launchX + 0.5, launchY],
        [launchX + 1.6, launchY - 5.2],
      ],
      alpha: (1 - u) * 0.65,
      width: 1.15,
    })
    const p = makeStandingPose(x, y, 1, H, {
      lean: tilt,
      crouch: Math.sin(u * Math.PI) * H * 0.16,
      liftL: Math.sin(u * Math.PI) * H * 0.16,
      liftR: Math.sin(u * Math.PI) * H * 0.12,
      handL: [x - H * 0.24, y - H * 0.85],
      handR: [x + H * 0.26, y - H * 0.9],
      preferElbowL: [-1, 0],
      preferElbowR: [1, 0],
    })
    return { pose: p, fx }
  }

  // -------------------------------------------------------------------------
  // BEAT 11 (11.68 - 12.55s): Stick landing on 'i' dot & crisp SALUTE!
  // -------------------------------------------------------------------------
  if (t < 12.55) {
    if (t < 11.86) {
      // Cushion land & snap to attention on 'i' dot
      const u = seg(t, 11.68, 11.86)
      const sq = Math.sin(u * Math.PI) * H * 0.14
      const p = makeStandingPose(iDot[0], iDot[1], 1, H, {
        crouch: sq,
        handL: [iDot[0] - H * 0.12, iDot[1] - H * 0.42 + sq],
        handR: [iDot[0] + H * 0.14, iDot[1] - H * 0.42 + sq],
      })
      return { pose: p, fx }
    }
    // Raise right arm cleanly to brow for salute with sharp bent right elbow
    const upAmt =
      t < 12.02
        ? easeOut(seg(t, 11.86, 12.02))
        : t < 12.42
          ? 1
          : 1 - easeIn(seg(t, 12.42, 12.55))
    const restHandR: Vec2 = [iDot[0] + H * 0.12, iDot[1] - H * 0.44]
    const browHandR: Vec2 = [iDot[0] + H * 0.13, iDot[1] - H * 0.91]
    const p = makeStandingPose(iDot[0], iDot[1], 1, H, {
      lean: 0,
      crouch: 0,
      handL: [iDot[0] - H * 0.14, iDot[1] - H * 0.42],
      handR: lerp2(restHandR, browHandR, upAmt),
      preferElbowL: [-1, 0],
      preferElbowR: [1, 0.3],
    })
    return { pose: p, fx }
  }

  // -------------------------------------------------------------------------
  // BEAT 12 (12.55 - 13.40s): Turn right, swan-dive off screen, disappear into white space
  // -------------------------------------------------------------------------
  if (t < 12.74) {
    const u = easeInOut(seg(t, 12.55, 12.74))
    const p = makeStandingPose(iDot[0], iDot[1], 1, H, {
      crouch: u * H * 0.22,
      lean: u * 0.42,
      handL: [iDot[0] - H * 0.2, iDot[1] - H * 0.36],
      handR: [iDot[0] + H * 0.22, iDot[1] - H * 0.48],
    })
    return { pose: p, fx }
  }

  // Head-first swan dive off the right edge of 'i' into white space
  const u = seg(t, 12.74, TOTAL_DURATION)
  const dx = easeOut(u) * 76
  const dy = -Math.sin(Math.min(1, u * 1.15) * Math.PI) * 14 + u * u * 22
  const cx = iDot[0] + dx
  const cy = iDot[1] - H * 0.45 + dy
  // Velocity tangent direction for streamlined dive angle
  const diveAng = lerp(-0.52, 0.72, u)
  const dirX = Math.cos(diveAng)
  const dirY = Math.sin(diveAng)
  const halfSpine = H * 0.18
  const hip: Vec2 = [cx - dirX * halfSpine, cy - dirY * halfSpine]
  const shoulder: Vec2 = [cx + dirX * halfSpine, cy + dirY * halfSpine]
  const head: Vec2 = [
    shoulder[0] + dirX * H * 0.19,
    shoulder[1] + dirY * H * 0.19,
  ]
  const fade = 1 - easeIn(seg(u, 0.48, 1.0))

  // Dive wake streaks
  if (u < 0.75) {
    fx.push(
      {
        pts: [
          [hip[0] - dirX * 4, hip[1] - dirY * 4 - 2],
          [hip[0] - dirX * 14, hip[1] - dirY * 14 - 2],
        ],
        alpha: fade * 0.55,
        width: 1.0,
      },
      {
        pts: [
          [hip[0] - dirX * 4, hip[1] - dirY * 4 + 2.5],
          [hip[0] - dirX * 12, hip[1] - dirY * 12 + 2.5],
        ],
        alpha: fade * 0.4,
        width: 0.9,
      }
    )
  }

  const pose: LimbPose = {
    hip,
    shoulder,
    head,
    facing: 1,
    footL: [
      hip[0] - dirX * H * 0.4 - dirY * 1.2,
      hip[1] - dirY * H * 0.4 + dirX * 1.2,
    ],
    footR: [
      hip[0] - dirX * H * 0.44 + dirY * 1.2,
      hip[1] - dirY * H * 0.44 - dirX * 1.2,
    ],
    handL: [
      head[0] + dirX * H * 0.25 - dirY * 1.2,
      head[1] + dirY * H * 0.25 + dirX * 1.2,
    ],
    handR: [
      head[0] + dirX * H * 0.28 + dirY * 1.2,
      head[1] + dirY * H * 0.28 - dirX * 1.2,
    ],
    alpha: fade,
  }
  return { pose, fx }
}

export function NameStickman({ replayToken = 0 }: { replayToken?: number }) {
  const wrapRef = useRef<HTMLSpanElement>(null)
  const textRef = useRef<HTMLSpanElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const rafRef = useRef<number | null>(null)
  const runningRef = useRef(false)
  const finishedAtRef = useRef<number>(-Infinity)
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
    if (
      canvas.width !== Math.round(cssW * dpr) ||
      canvas.height !== Math.round(cssH * dpr)
    ) {
      canvas.width = Math.round(cssW * dpr)
      canvas.height = Math.round(cssH * dpr)
      canvas.style.width = `${cssW}px`
      canvas.style.height = `${cssH}px`
    }
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, cssW, cssH)
    if (t < 0 || t >= TOTAL_DURATION) return

    const color = textRef.current
      ? getComputedStyle(textRef.current).color
      : snap.color
    const H = Math.max(16.8, snap.capH * 1.54)
    const scene = evaluateScene(t, snap)

    ctx.save()
    for (const lfx of scene.fx) {
      if (lfx.alpha <= 0.01 || lfx.pts.length < 2) continue
      ctx.save()
      ctx.globalAlpha = lfx.alpha
      ctx.strokeStyle = color
      ctx.lineWidth = lfx.width ?? 1.15
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(lfx.pts[0][0], lfx.pts[0][1])
      for (let i = 1; i < lfx.pts.length; i++) {
        ctx.lineTo(lfx.pts[i][0], lfx.pts[i][1])
      }
      ctx.stroke()
      ctx.restore()
    }
    if (scene.pole) {
      drawPole(ctx, scene.pole, H, color)
    }
    drawStickman(ctx, scene.pose, H, color)
    ctx.restore()
  }, [])

  const startPlayback = useCallback(() => {
    if (runningRef.current) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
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
        finishedAtRef.current = now
        rafRef.current = null
        return
      }
      renderAtTime(elapsed, snap)
      rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)
  }, [measure, renderAtTime])

  useEffect(() => {
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | null = null

    window.__seekNameStickman = (timeSec: number | null) => {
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

    const ready = document.fonts?.ready ?? Promise.resolve()
    ready.then(() => {
      if (cancelled) return
      timer = setTimeout(() => {
        if (!cancelled) startPlayback()
      }, 360)
    })

    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
      window.removeEventListener('resize', onResize)
      delete window.__seekNameStickman
    }
  }, [measure, renderAtTime, startPlayback])

  useEffect(() => {
    if (replayToken <= 0) return
    if (runningRef.current) return
    if (performance.now() - finishedAtRef.current < 1200) return
    startPlayback()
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
