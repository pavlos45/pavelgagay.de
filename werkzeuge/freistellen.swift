// Stellt die größte Person/das größte Motiv in einem Foto frei (macOS Vision, offline).
// Aufruf: swift freistellen.swift <eingabe.jpg> <ausgabe.png>
import Foundation
import Vision
import CoreImage

let args = CommandLine.arguments
guard args.count >= 3 else {
    FileHandle.standardError.write("Aufruf: swift freistellen.swift <eingabe> <ausgabe.png>\n".data(using: .utf8)!)
    exit(2)
}
let eingabe = URL(fileURLWithPath: args[1])
let ausgabe = URL(fileURLWithPath: args[2])

guard let bild = CIImage(contentsOf: eingabe, options: [.applyOrientationProperty: true]) else {
    FileHandle.standardError.write("Bild nicht lesbar: \(args[1])\n".data(using: .utf8)!)
    exit(1)
}

let handler = VNImageRequestHandler(ciImage: bild)
let anfrage = VNGenerateForegroundInstanceMaskRequest()
try handler.perform([anfrage])

guard let ergebnis = anfrage.results?.first, !ergebnis.allInstances.isEmpty else {
    FileHandle.standardError.write("Kein Motiv gefunden.\n".data(using: .utf8)!)
    exit(1)
}

// Größte Instanz wählen (Pixel pro Label zählen), damit Nebenpersonen wegfallen.
let maske = ergebnis.instanceMask
CVPixelBufferLockBaseAddress(maske, .readOnly)
let breite = CVPixelBufferGetWidth(maske)
let hoehe = CVPixelBufferGetHeight(maske)
let zeile = CVPixelBufferGetBytesPerRow(maske)
let basis = CVPixelBufferGetBaseAddress(maske)!.assumingMemoryBound(to: UInt8.self)
var anzahl = [Int](repeating: 0, count: 256)
for y in 0..<hoehe {
    for x in 0..<breite { anzahl[Int(basis[y * zeile + x])] += 1 }
}
CVPixelBufferUnlockBaseAddress(maske, .readOnly)
let groesste = ergebnis.allInstances.max { anzahl[$0] < anzahl[$1] }!

let puffer = try ergebnis.generateMaskedImage(
    ofInstances: IndexSet(integer: groesste), from: handler, croppedToInstancesExtent: false)  // volle Fotogröße: Prozentangaben beziehen sich aufs Originalfoto
let freigestellt = CIImage(cvPixelBuffer: puffer)
try CIContext().writePNGRepresentation(
    of: freigestellt, to: ausgabe, format: .RGBA8,
    colorSpace: CGColorSpace(name: CGColorSpace.sRGB)!)
print("ok \(ausgabe.lastPathComponent) (Instanz \(groesste) von \(ergebnis.allInstances.count))")
