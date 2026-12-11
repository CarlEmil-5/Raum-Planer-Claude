/**
 * Startbild: Wohnzimmer als isometrischer Schnitt mit Licht, Rollladen, Fernseher und Schalter.
 * Beim Öffnen gehen Licht und Fernseher sanft an. Erzeugt aus einem kleinen Skript (isometrische Projektion), keine Bilddateien.
 */
export function HeroArt() {
  return (
    <svg viewBox="46 -66 228 236" role="img" aria-label="Wohnzimmer mit Licht, Rollladen und Fernseher">
      <defs>
        <radialGradient id="h-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#ffd38a" stopOpacity=".75" />
          <stop offset=".6" stopColor="#ffc56b" stopOpacity=".25" />
          <stop offset="1" stopColor="#ffc56b" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="h-halo" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#fff2d1" stopOpacity=".95" />
          <stop offset="1" stopColor="#ffd38a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="h-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7fa7dc" />
          <stop offset=".7" stopColor="#f3b582" />
          <stop offset="1" stopColor="#f7d79c" />
        </linearGradient>
        <linearGradient id="h-screen" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#24427c" />
          <stop offset=".6" stopColor="#7c86c6" />
          <stop offset="1" stopColor="#f2a56c" />
        </linearGradient>
      </defs>
      <polygon className="h-wall-l" points="150.0,40.0 54.7,95.0 54.7,-4.0 150.0,-59.0" />
      <polygon className="h-wall-r" points="150.0,40.0 264.3,106.0 264.3,7.0 150.0,-59.0" />
      <polygon className="h-floor" points="150.0,40.0 264.3,106.0 169.1,161.0 54.7,95.0" />
      <line className="h-plank" x1="140.5" y1="45.5" x2="254.8" y2="111.5" />
      <line className="h-plank" x1="130.9" y1="51.0" x2="245.3" y2="117.0" />
      <line className="h-plank" x1="121.4" y1="56.5" x2="235.7" y2="122.5" />
      <line className="h-plank" x1="111.9" y1="62.0" x2="226.2" y2="128.0" />
      <line className="h-plank" x1="102.4" y1="67.5" x2="216.7" y2="133.5" />
      <line className="h-plank" x1="92.8" y1="73.0" x2="207.2" y2="139.0" />
      <line className="h-plank" x1="83.3" y1="78.5" x2="197.6" y2="144.5" />
      <line className="h-plank" x1="73.8" y1="84.0" x2="188.1" y2="150.0" />
      <line className="h-plank" x1="64.3" y1="89.5" x2="178.6" y2="155.5" />
      <ellipse className="h-glow" cx="151.9" cy="96.1" rx="60.5" ry="35.2" />
      <polygon className="h-sky" points="207.2,42.2 245.3,64.2 245.3,15.8 207.2,-6.2" />
      <polygon className="h-shutter" points="207.2,15.8 245.3,37.8 245.3,15.8 207.2,-6.2" />
      <line className="h-slat" x1="207.2" y1="12.1" x2="245.3" y2="34.1" />
      <line className="h-slat" x1="207.2" y1="8.3" x2="245.3" y2="30.3" />
      <line className="h-slat" x1="207.2" y1="4.6" x2="245.3" y2="26.6" />
      <line className="h-slat" x1="207.2" y1="0.8" x2="245.3" y2="22.8" />
      <line className="h-slat" x1="207.2" y1="-2.9" x2="245.3" y2="19.1" />
      <polygon className="h-frame-line" points="207.2,42.2 245.3,64.2 245.3,15.8 207.2,-6.2" fill="none" />
      <line className="h-mullion" x1="226.2" y1="53.2" x2="226.2" y2="26.8" />
      <polygon className="h-sill t" points="207.2,42.2 245.3,64.2 240.5,66.9 202.4,44.9" />
      <polygon className="h-sill l" points="202.4,47.1 240.5,69.2 240.5,66.9 202.4,44.9" />
      <polygon className="h-sill r" points="245.3,66.4 240.5,69.2 240.5,66.9 245.3,64.2" />
      <polygon className="h-art" points="165.2,7.0 190.0,21.3 190.0,-7.3 165.2,-21.6" />
      <polygon className="h-art-in" points="169.1,4.8 186.2,14.7 186.2,-5.1 169.1,-15.0" />
      <polygon className="h-switch" points="195.7,26.8 201.4,30.1 201.4,22.4 195.7,19.1" />
      <circle className="h-led" cx="198.6" cy="26.8" r="1.3" />
      <polygon className="h-board t" points="125.2,38.9 136.7,45.5 87.1,74.1 75.7,67.5" />
      <polygon className="h-board l" points="75.7,82.9 87.1,89.5 87.1,74.1 75.7,67.5" />
      <polygon className="h-board r" points="136.7,60.9 87.1,89.5 87.1,74.1 136.7,45.5" />
      <polygon className="h-tv" points="122.4,22.9 78.6,48.2 78.6,17.5 122.4,-7.9" />
      <polygon className="h-screen" points="120.6,21.9 80.6,45.0 80.6,18.6 120.6,-4.5" />
      <polygon className="h-screen-hill" points="120.7,22.0 80.6,45.1 80.6,37.4 94.9,23.6 107.3,22.0 120.7,11.0" />
      <polygon className="h-rug" points="156.7,68.9 204.3,96.4 151.9,126.7 104.3,99.2" />
      <polygon className="h-table t" points="151.0,69.7 172.9,82.3 148.1,96.6 126.2,84.0" />
      <polygon className="h-table l" points="126.2,86.7 148.1,99.4 148.1,96.6 126.2,84.0" />
      <polygon className="h-table r" points="172.9,85.1 148.1,99.4 148.1,96.6 172.9,82.3" />
      <polygon className="h-leg t" points="129.0,86.2 130.5,87.0 129.0,87.8 127.6,87.0" />
      <polygon className="h-leg l" points="127.6,96.9 129.0,97.8 129.0,87.8 127.6,87.0" />
      <polygon className="h-leg r" points="130.5,96.9 129.0,97.8 129.0,87.8 130.5,87.0" />
      <polygon className="h-leg t" points="148.1,97.2 149.5,98.0 148.1,98.8 146.7,98.0" />
      <polygon className="h-leg l" points="146.7,107.9 148.1,108.7 148.1,98.8 146.7,98.0" />
      <polygon className="h-leg r" points="149.5,107.9 148.1,108.7 148.1,98.8 149.5,98.0" />
      <polygon className="h-sofa t" points="204.3,82.3 227.2,95.5 175.7,125.2 152.9,112.0" />
      <polygon className="h-sofa l" points="152.9,129.6 175.7,142.8 175.7,125.2 152.9,112.0" />
      <polygon className="h-sofa r" points="227.2,113.1 175.7,142.8 175.7,125.2 227.2,95.5" />
      <polygon className="h-sofa-back t" points="222.4,75.2 227.2,77.9 175.7,107.6 171.0,104.9" />
      <polygon className="h-sofa-back l" points="171.0,122.5 175.7,125.2 175.7,107.6 171.0,104.9" />
      <polygon className="h-sofa-back r" points="227.2,95.5 175.7,125.2 175.7,107.6 227.2,77.9" />
      <polygon className="h-sofa-arm t" points="207.2,74.1 230.0,87.3 226.2,89.5 203.3,76.3" />
      <polygon className="h-sofa-arm l" points="203.3,100.5 226.2,113.7 226.2,89.5 203.3,76.3" />
      <polygon className="h-sofa-arm r" points="230.0,111.5 226.2,113.7 226.2,89.5 230.0,87.3" />
      <polygon className="h-sofa-arm t" points="152.9,105.4 175.7,118.6 171.9,120.8 149.0,107.6" />
      <polygon className="h-sofa-arm l" points="149.0,131.8 171.9,145.0 171.9,120.8 149.0,107.6" />
      <polygon className="h-sofa-arm r" points="175.7,142.8 171.9,145.0 171.9,120.8 175.7,118.6" />
      <polygon className="h-cushion t" points="202.4,80.7 219.5,90.6 197.6,103.2 180.5,93.3" />
      <polygon className="h-cushion l" points="180.5,98.3 197.6,108.2 197.6,103.2 180.5,93.3" />
      <polygon className="h-cushion r" points="219.5,95.5 197.6,108.2 197.6,103.2 219.5,90.6" />
      <polygon className="h-cushion t" points="178.6,94.4 195.7,104.3 173.8,117.0 156.7,107.1" />
      <polygon className="h-cushion l" points="156.7,112.0 173.8,121.9 173.8,117.0 156.7,107.1" />
      <polygon className="h-cushion r" points="195.7,109.3 173.8,121.9 173.8,117.0 195.7,104.3" />
      <polygon className="h-pot t" points="74.7,75.7 85.2,81.8 74.7,87.8 64.3,81.8" />
      <polygon className="h-pot l" points="64.3,95.0 74.7,101.0 74.7,87.8 64.3,81.8" />
      <polygon className="h-pot r" points="85.2,95.0 74.7,101.0 74.7,87.8 85.2,81.8" />
      <circle className="h-leaf" cx="74.7" cy="74.1" r="9.9" />
      <circle className="h-leaf" cx="68.1" cy="66.4" r="7.4" />
      <circle className="h-leaf" cx="80.5" cy="65.8" r="7.4" />
      <circle className="h-leaf" cx="74.7" cy="59.2" r="6.4" />
      <polygon className="h-pole t" points="246.2,46.0 247.4,46.7 246.2,47.4 245.1,46.7" />
      <polygon className="h-pole l" points="245.1,106.1 246.2,106.8 246.2,47.4 245.1,46.7" />
      <polygon className="h-pole r" points="247.4,106.1 246.2,106.8 246.2,47.4 247.4,46.7" />
      <ellipse className="h-shade" cx="246.2" cy="41.2" rx="9" ry="7" />
      <line className="h-cord" x1="151.9" y1="-2.9" x2="151.9" y2="19.1" />
      <circle className="h-halo" cx="151.9" cy="29.5" r="38" />
      <path className="h-pendant" d="M138.9 28.5 Q151.9 11.5 164.9 28.5 Z" />
      <ellipse className="h-bulb" cx="151.9" cy="28.5" rx="13" ry="3.2" />
    </svg>
  )
}
