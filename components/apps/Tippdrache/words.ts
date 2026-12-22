export type Language = "de" | "en";

// Without umlauts, so the words can be typed on any keyboard
const LISTS: Record<Language, string> = {
  de: `
    tee uhr hut rad tor see eis arm bus zug ohr weg tag mut rot ast
    haus baum wind mond burg gold feld hand brot meer wald berg fisch
    nest turm wolf seil sand lied zelt blau wild ring
    feuer stern wolke insel stein flug drohne kaktus drache pixel
    apfel nebel sturm tiger pferd nacht regen kerze blume tisch
    vogel hafen zebra kabel musik radio
    garten himmel winter sommer schloss wasser fenster flamme
    kamera kaffee rakete planet laterne butter spiegel donner
    segeln ritter silber tasche magnet muster kompass
    abenteuer tastatur computer schatten gewitter elefant
    bahnhof bibliothek schmiede teleskop dinosaurier fahrrad
    schatztruhe leuchtturm wanderung werkstatt landschaft
    propeller programm bildschirm raumschiff wasserfall
    internet geschichte schokolade sternwarte schublade
    regenbogen marmelade krokodil labyrinth lagerfeuer
    satellit nachteule flugzeug horizont feuerwerk
    dampfmaschine kartoffel morgenstern papierflieger
    schneeflocke sonnenbrille taschenlampe wetterbericht
    erdbeerkuchen bergsteiger wolkenkratzer drachenhort
    kopfsteinpflaster unterwasserwelt gartenzwerg
    zauberstab sonnenaufgang flaschenpost wirbelwind
  `,
  en: `
    ice sky fox egg map bus key sun run red cup oak jet owl
    fire wind moon gold rock tree bird lamp rain snow wolf cave
    wing leaf ship road star blue frog kite
    storm cloud stone river flame tiger eagle ocean pixel
    piano lemon night robot drone horse bread light plant
    chair tower magic radio beach
    dragon castle cactus desert rocket planet window garden
    silver winter summer bridge forest camera coffee puzzle
    candle island mirror engine meteor pirate
    volcano journey thunder rainbow harbour compass lantern
    library blanket diamond feather gravity kitchen
    keyboard computer dinosaur mountain elephant treasure
    midnight airplane notebook starfish umbrella
    adventure butterfly satellite telescope crocodile
    lightning chocolate moonlight pineapple waterfall
    lighthouse spaceship watermelon strawberry blacksmith
    helicopter playground basketball
    grasshopper thunderbolt marshmallow imagination
    skyscraper observatory hummingbird
    caterpillar thunderstorm constellation refrigerator
  `,
};

export const LONGEST_WORD = 14;
export const SHORTEST_WORD = 3;

export const WORDS = Object.fromEntries(
  Object.entries(LISTS).map(([language, list]) => [
    language,
    list
      .trim()
      .split(/\s+/)
      .filter(({ length }) => length <= LONGEST_WORD),
  ])
) as Record<Language, string[]>;
