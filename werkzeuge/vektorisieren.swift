// Wandelt eine Schwarz-Weiß-Maske (weiße Fläche auf Schwarz) in einen SVG-Pfad um.
// Nutzt macOS Vision (VNDetectContoursRequest), offline, ohne Zusatzprogramme.
//
// Aufruf: vektorisieren <maske.png> <epsilon> <modus> [min_flaeche]
//   epsilon     Vereinfachung in Pixeln (z. B. 1.5 = genau, 6 = kantig)
//   modus       rund  = weiche Tuschekurven (Catmull-Rom → Bézier)
//               eckig = gerade Kanten (für gezackte Ränder)
//   min_flaeche kleinere Inseln/Löcher in Pixel² weglassen (Standard 40)
// Ausgabe auf stdout: nur der Inhalt von d="…", Koordinaten in Pixeln der Maske.
// Zum Einsatz mit fill-rule="evenodd".
import Foundation
import Vision
import CoreImage

let a = CommandLine.arguments
guard a.count >= 4, let eps = Double(a[2]) else {
    FileHandle.standardError.write("Aufruf: vektorisieren <maske.png> <epsilon> <rund|eckig> [min_flaeche]\n".data(using: .utf8)!)
    exit(2)
}
let rund = a[3] == "rund"
let minFlaeche = a.count > 4 ? (Double(a[4]) ?? 40) : 40

guard let bild = CIImage(contentsOf: URL(fileURLWithPath: a[1])) else {
    FileHandle.standardError.write("Maske nicht lesbar: \(a[1])\n".data(using: .utf8)!)
    exit(1)
}
let W = Double(bild.extent.width), H = Double(bild.extent.height)

let anfrage = VNDetectContoursRequest()
anfrage.detectsDarkOnLight = false          // weiße Flächen auf schwarzem Grund
anfrage.contrastAdjustment = 1.0
anfrage.maximumImageDimension = Int(max(W, H))
try VNImageRequestHandler(ciImage: bild).perform([anfrage])
guard let erg = anfrage.results?.first else { exit(0) }

func punkte(_ k: VNContour) -> [(Double, Double)] {
    let vereinfacht = (try? k.polygonApproximation(epsilon: Float(eps / max(W, H)))) ?? k
    return vereinfacht.normalizedPoints.map { (Double($0.x) * W, (1 - Double($0.y)) * H) }
}
func flaeche(_ p: [(Double, Double)]) -> Double {
    var s = 0.0
    for i in 0..<p.count { let j = (i + 1) % p.count; s += p[i].0 * p[j].1 - p[j].0 * p[i].1 }
    return abs(s) / 2
}
func f(_ v: Double) -> String { String(format: "%.1f", v) }

var d = ""
func pfad(_ p: [(Double, Double)]) {
    let n = p.count
    guard n >= 3 else { return }
    if !rund {
        d += "M" + p.map { "\(f($0.0)) \(f($0.1))" }.joined(separator: "L") + "Z"
        return
    }
    // geschlossene Catmull-Rom-Kurve als kubische Béziers
    d += "M\(f(p[0].0)) \(f(p[0].1))"
    for i in 0..<n {
        let p0 = p[(i - 1 + n) % n], p1 = p[i], p2 = p[(i + 1) % n], p3 = p[(i + 2) % n]
        let c1 = (p1.0 + (p2.0 - p0.0) / 6, p1.1 + (p2.1 - p0.1) / 6)
        let c2 = (p2.0 - (p3.0 - p1.0) / 6, p2.1 - (p3.1 - p1.1) / 6)
        d += "C\(f(c1.0)) \(f(c1.1)) \(f(c2.0)) \(f(c2.1)) \(f(p2.0)) \(f(p2.1))"
    }
    d += "Z"
}
func gehe(_ k: VNContour) {
    let p = punkte(k)
    if flaeche(p) >= minFlaeche { pfad(p) }
    for kind in k.childContours { gehe(kind) }
}
for k in erg.topLevelContours { gehe(k) }
print(d)
