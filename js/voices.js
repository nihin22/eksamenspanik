// The lines that can be recorded in the voice studio (studio.html).
// A recording is saved as assets/voices/<id>.wav and listed in assets/voices/voices.json.
// Lines with a "tts" setting fall back to the browser's own speech when nothing is recorded.
export const VOICE_LINES = [
  { id: "strike", who: "Hr. Krage", when: "Når du får en advarsel", text: "Hvad laver du? Sæt dig ned!", tts: { pitch: 0.55, rate: 0.95 } },
  { id: "suspicious", who: "Hr. Krage", when: "Når han begynder at lægge mærke til dig", text: "Hmm? Hvad sker der dernede?" },
  { id: "sit", who: "Hr. Krage", when: "Når han sætter sig ved katederet", text: "Så. Lige en lille pause." },
  { id: "bribe", who: "Hr. Krage", when: "Når du giver ham en guffer", text: "Mmm. Guffer.", tts: { pitch: 0.5, rate: 0.85 } },
  { id: "full", who: "Hr. Krage", when: "Når han ikke vil have flere guffer", text: "Nej tak. Jeg er mæt.", tts: { pitch: 0.5, rate: 0.85 } },
  { id: "ko", who: "Hr. Krage", when: "Når han bliver ramt af en bog", text: "Av! Hvem kastede den?" },
  { id: "yell", who: "En elev", when: "Når en elev sladrer om dig", text: "Lærer! Der er en, der snyder!", tts: { pitch: 1.5, rate: 1.15 } },
];
