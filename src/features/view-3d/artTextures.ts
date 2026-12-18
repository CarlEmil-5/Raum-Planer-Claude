import * as THREE from 'three'
import type { AnimalArt } from '../../core/catalog'

/**
 * Tierbilder für die Wände, im Browser gezeichnet (keine Downloads): flache, fröhliche Illustrationen
 * wie in einem Kinderbuch, mit farbigem Hintergrund und Passepartout.
 */

type G = CanvasRenderingContext2D
const S = 512

function ellipse(g: G, x: number, y: number, rx: number, ry: number, color: string, rot = 0) {
  g.fillStyle = color
  g.beginPath()
  g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2)
  g.fill()
}
function circle(g: G, x: number, y: number, r: number, color: string) {
  ellipse(g, x, y, r, r, color)
}
function poly(g: G, pts: [number, number][], color: string) {
  g.fillStyle = color
  g.beginPath()
  g.moveTo(pts[0][0], pts[0][1])
  for (const [x, y] of pts.slice(1)) g.lineTo(x, y)
  g.closePath()
  g.fill()
}
function eye(g: G, x: number, y: number, r: number) {
  circle(g, x, y, r, '#1d1a1a')
  circle(g, x + r * 0.35, y - r * 0.35, r * 0.35, '#ffffff')
}
function sky(g: G, top: string, bottom: string) {
  const grad = g.createLinearGradient(0, 0, 0, S)
  grad.addColorStop(0, top)
  grad.addColorStop(1, bottom)
  g.fillStyle = grad
  g.fillRect(0, 0, S, S)
}

const DRAW: Record<AnimalArt, (g: G) => void> = {
  fox(g) {
    sky(g, '#bfe8d6', '#e9f7ef')
    ellipse(g, 256, 470, 300, 70, '#8cc58b')
    // Buschiger Schwanz
    ellipse(g, 360, 380, 95, 45, '#f08a3c', -0.6)
    ellipse(g, 425, 330, 30, 22, '#fff8ef', -0.6)
    // Körper
    ellipse(g, 250, 370, 90, 100, '#f08a3c')
    ellipse(g, 250, 395, 50, 70, '#fff8ef')
    // Kopf mit Ohren
    poly(g, [[170, 150], [205, 230], [150, 235]], '#f08a3c')
    poly(g, [[330, 150], [295, 230], [350, 235]], '#f08a3c')
    poly(g, [[172, 168], [195, 222], [162, 225]], '#3b2a24')
    poly(g, [[328, 168], [305, 222], [338, 225]], '#3b2a24')
    poly(g, [[140, 230], [360, 230], [250, 330]], '#f08a3c')
    poly(g, [[140, 230], [215, 260], [250, 330]], '#fff8ef')
    poly(g, [[360, 230], [285, 260], [250, 330]], '#fff8ef')
    circle(g, 250, 322, 12, '#2a1f1c')
    eye(g, 210, 262, 11)
    eye(g, 290, 262, 11)
  },
  owl(g) {
    sky(g, '#27325a', '#46507e')
    for (let i = 0; i < 26; i++) circle(g, (i * 97) % S, (i * 53) % 230 + 20, (i % 3) + 1.5, '#fff7c2')
    circle(g, 410, 90, 42, '#fff3b0')
    circle(g, 428, 80, 40, '#27325a')
    g.fillStyle = '#7a5434'
    g.fillRect(40, 400, 440, 26)
    ellipse(g, 256, 300, 115, 135, '#a06b43')
    ellipse(g, 256, 335, 75, 95, '#e9c79d')
    for (let r = 0; r < 3; r++) for (let c = -1; c <= 1; c++) poly(g, [[256 + c * 36 - 10, 300 + r * 40], [256 + c * 36 + 10, 300 + r * 40], [256 + c * 36, 315 + r * 40]], '#b9875e')
    poly(g, [[160, 180], [190, 120], [215, 185]], '#a06b43')
    poly(g, [[352, 180], [322, 120], [297, 185]], '#a06b43')
    circle(g, 205, 220, 48, '#fffaf0')
    circle(g, 307, 220, 48, '#fffaf0')
    circle(g, 205, 222, 26, '#f4a51c')
    circle(g, 307, 222, 26, '#f4a51c')
    eye(g, 205, 222, 15)
    eye(g, 307, 222, 15)
    poly(g, [[240, 255], [272, 255], [256, 290]], '#f4a51c')
    ellipse(g, 160, 320, 30, 80, '#8a5a36', 0.25)
    ellipse(g, 352, 320, 30, 80, '#8a5a36', -0.25)
    for (const x of [225, 245, 267, 287]) ellipse(g, x, 425, 8, 14, '#f4a51c')
  },
  elephant(g) {
    sky(g, '#fff1c1', '#ffd98a')
    circle(g, 400, 120, 55, '#ff9f43')
    ellipse(g, 256, 470, 300, 70, '#e8c27a')
    ellipse(g, 270, 330, 140, 100, '#9aa7b8')
    for (const x of [175, 230, 315, 365]) {
      g.fillStyle = '#8e9bad'
      g.fillRect(x - 22, 380, 44, 90)
      ellipse(g, x, 470, 24, 8, '#f4efe6')
    }
    circle(g, 150, 260, 78, '#9aa7b8')
    ellipse(g, 200, 250, 60, 80, '#b6c1cf')
    // Rüssel
    g.strokeStyle = '#9aa7b8'
    g.lineWidth = 40
    g.lineCap = 'round'
    g.beginPath()
    g.moveTo(100, 290)
    g.quadraticCurveTo(70, 380, 120, 410)
    g.stroke()
    eye(g, 128, 245, 10)
    poly(g, [[110, 310], [130, 305], [90, 340]], '#fffaf0')
    g.strokeStyle = '#8e9bad'
    g.lineWidth = 8
    g.beginPath()
    g.moveTo(408, 320)
    g.quadraticCurveTo(440, 340, 430, 380)
    g.stroke()
  },
  giraffe(g) {
    sky(g, '#bfe4ff', '#e7f5ff')
    ellipse(g, 400, 300, 70, 60, '#7cc47a')
    g.fillStyle = '#8a6648'
    g.fillRect(392, 330, 16, 140)
    ellipse(g, 256, 480, 320, 60, '#9ad27b')
    const body = '#f6c453'
    ellipse(g, 270, 380, 100, 60, body)
    for (const x of [195, 235, 305, 345]) {
      g.fillStyle = body
      g.fillRect(x - 12, 400, 24, 80)
    }
    poly(g, [[200, 370], [250, 360], [210, 130], [175, 140]], body)
    ellipse(g, 190, 120, 55, 32, body, -0.3)
    ellipse(g, 150, 135, 22, 16, '#e6a94a', -0.3)
    g.fillStyle = '#8a6648'
    g.fillRect(186, 62, 8, 30)
    g.fillRect(214, 66, 8, 30)
    circle(g, 190, 62, 9, '#8a6648')
    circle(g, 218, 66, 9, '#8a6648')
    eye(g, 200, 112, 9)
    const spots: [number, number, number][] = [[215, 200, 14], [200, 260, 12], [225, 320, 15], [260, 370, 18], [310, 360, 16], [330, 400, 14], [230, 400, 12], [205, 160, 10]]
    for (const [x, y, r] of spots) ellipse(g, x, y, r * 1.2, r, '#c97c3a', 0.4)
  },
  whale(g) {
    sky(g, '#c9ecff', '#8fd3ff')
    g.fillStyle = '#4fa8e8'
    g.fillRect(0, 380, S, 132)
    for (let x = -40; x < S + 40; x += 80) ellipse(g, x, 380, 44, 18, '#4fa8e8')
    ellipse(g, 250, 330, 160, 90, '#3a6fc4')
    ellipse(g, 260, 370, 120, 45, '#bfe2ff')
    poly(g, [[390, 320], [470, 250], [480, 300], [440, 330], [480, 360], [465, 400]], '#3a6fc4')
    eye(g, 150, 315, 11)
    g.strokeStyle = '#2a4f8f'
    g.lineWidth = 6
    g.beginPath()
    g.arc(130, 345, 26, 0.3, 1.2)
    g.stroke()
    // Fontäne
    g.strokeStyle = '#ffffff'
    g.lineWidth = 12
    g.lineCap = 'round'
    for (const [dx, h] of [[-30, 90], [0, 120], [30, 90]]) {
      g.beginPath()
      g.moveTo(220, 245)
      g.quadraticCurveTo(220 + dx * 0.5, 245 - h * 0.6, 220 + dx, 245 - h)
      g.stroke()
    }
    for (let i = 0; i < 6; i++) circle(g, 60 + i * 80, 450 + (i % 2) * 20, 6, '#e8f6ff')
  },
  penguin(g) {
    sky(g, '#e4f3ff', '#ffffff')
    for (let i = 0; i < 30; i++) circle(g, (i * 71) % S, (i * 113) % 300 + 10, 4, '#ffffff')
    poly(g, [[60, 440], [450, 440], [420, 500], [90, 500]], '#d8efff')
    ellipse(g, 256, 300, 110, 150, '#232a3a')
    ellipse(g, 256, 330, 78, 118, '#ffffff')
    ellipse(g, 256, 195, 75, 65, '#232a3a')
    ellipse(g, 230, 205, 25, 30, '#ffffff')
    ellipse(g, 282, 205, 25, 30, '#ffffff')
    eye(g, 234, 205, 9)
    eye(g, 278, 205, 9)
    poly(g, [[240, 230], [272, 230], [256, 258]], '#ff9f1c')
    ellipse(g, 150, 310, 28, 75, '#232a3a', 0.3)
    ellipse(g, 362, 310, 28, 75, '#232a3a', -0.3)
    ellipse(g, 220, 448, 32, 12, '#ff9f1c')
    ellipse(g, 292, 448, 32, 12, '#ff9f1c')
    ellipse(g, 200, 270, 14, 9, '#ffb3c1')
    ellipse(g, 312, 270, 14, 9, '#ffb3c1')
  },
  lion(g) {
    sky(g, '#ffe0c2', '#ffc98f')
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2
      ellipse(g, 256 + Math.cos(a) * 120, 250 + Math.sin(a) * 120, 60, 45, i % 2 ? '#c8621e' : '#e07b2a', a)
    }
    circle(g, 256, 250, 120, '#d86f22')
    circle(g, 256, 260, 95, '#f6c453')
    circle(g, 180, 170, 28, '#f6c453')
    circle(g, 332, 170, 28, '#f6c453')
    circle(g, 180, 170, 14, '#e8a33a')
    circle(g, 332, 170, 14, '#e8a33a')
    ellipse(g, 256, 300, 50, 38, '#fff3d6')
    poly(g, [[234, 275], [278, 275], [256, 300]], '#7a3e1d')
    eye(g, 220, 240, 12)
    eye(g, 292, 240, 12)
    g.strokeStyle = '#7a3e1d'
    g.lineWidth = 5
    g.beginPath()
    g.moveTo(256, 300)
    g.lineTo(256, 315)
    g.arc(240, 315, 16, 0, Math.PI * 0.8)
    g.moveTo(256, 315)
    g.arc(272, 315, 16, Math.PI, Math.PI * 0.2, true)
    g.stroke()
    ellipse(g, 256, 480, 300, 50, '#e8b26a')
  },
  parrot(g) {
    sky(g, '#b9f0c9', '#e2fbe8')
    for (let i = 0; i < 7; i++) ellipse(g, 30 + i * 80, 40 + (i % 2) * 30, 70, 30, '#6cc36c', (i % 3) * 0.5)
    g.fillStyle = '#8a6648'
    g.fillRect(60, 380, 400, 22)
    // Schwanzfedern
    poly(g, [[250, 380], [280, 380], [300, 500], [270, 505]], '#3a7bd5')
    poly(g, [[235, 380], [255, 380], [245, 495], [222, 490]], '#ffd23f')
    ellipse(g, 256, 290, 75, 105, '#e63946')
    ellipse(g, 290, 300, 45, 85, '#3a7bd5', 0.2)
    ellipse(g, 300, 270, 35, 50, '#ffd23f', 0.2)
    circle(g, 245, 180, 62, '#e63946')
    ellipse(g, 225, 180, 30, 26, '#ffffff')
    eye(g, 228, 180, 9)
    g.fillStyle = '#3b3b3b'
    g.beginPath()
    g.moveTo(190, 190)
    g.quadraticCurveTo(150, 200, 165, 240)
    g.quadraticCurveTo(185, 225, 200, 215)
    g.closePath()
    g.fill()
    for (const x of [235, 270]) ellipse(g, x, 382, 12, 9, '#9a9a9a')
  },
  cat(g) {
    sky(g, '#ffd6e0', '#fff0f4')
    for (let i = 0; i < 8; i++) circle(g, 40 + i * 62, 470, 30, '#ffb3c6')
    ellipse(g, 260, 360, 110, 100, '#9aa3b5')
    ellipse(g, 260, 380, 60, 70, '#f3f4f7')
    g.strokeStyle = '#9aa3b5'
    g.lineWidth = 28
    g.lineCap = 'round'
    g.beginPath()
    g.moveTo(360, 400)
    g.quadraticCurveTo(450, 380, 420, 280)
    g.stroke()
    circle(g, 256, 220, 90, '#9aa3b5')
    poly(g, [[180, 170], [190, 95], [235, 145]], '#9aa3b5')
    poly(g, [[332, 170], [322, 95], [277, 145]], '#9aa3b5')
    poly(g, [[190, 160], [196, 115], [222, 145]], '#ffb3c6')
    poly(g, [[322, 160], [316, 115], [290, 145]], '#ffb3c6')
    ellipse(g, 220, 215, 18, 22, '#7bd389')
    ellipse(g, 292, 215, 18, 22, '#7bd389')
    ellipse(g, 220, 215, 6, 18, '#1d1a1a')
    ellipse(g, 292, 215, 6, 18, '#1d1a1a')
    poly(g, [[246, 250], [266, 250], [256, 262]], '#ff8fab')
    g.strokeStyle = '#ffffff'
    g.lineWidth = 3
    for (const s of [-1, 1])
      for (const dy of [-6, 6]) {
        g.beginPath()
        g.moveTo(256 + s * 25, 262)
        g.lineTo(256 + s * 95, 262 + dy * 2)
        g.stroke()
      }
    for (const x of [225, 290]) ellipse(g, x, 450, 24, 14, '#f3f4f7')
  },
}

const cache = new Map<string, THREE.CanvasTexture>()

/** Zeichnet das Tierbild einmal und hält es vor */
/** Motiv zu einem Tier („fox“) oder zur Möbelform („art-fox“) */
export function animalTexture(shapeOrKind: string): THREE.CanvasTexture | null {
  const kind = shapeOrKind.replace(/^art-/, '')
  const draw = DRAW[kind as AnimalArt]
  if (!draw) return null
  let t = cache.get(kind)
  if (t) return t
  const c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')!
  draw(g)
  // Feiner weißer Rand innen (Passepartout-Andeutung)
  g.strokeStyle = 'rgba(255,255,255,0.85)'
  g.lineWidth = 14
  g.strokeRect(7, 7, S - 14, S - 14)
  t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  cache.set(kind, t)
  return t
}
