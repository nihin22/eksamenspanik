// The lines that can be recorded in the voice studio (studio.html).
// A recording is saved as assets/voices/<id>.wav and listed in assets/voices/voices.json.
// Lines with a "tts" setting fall back to the browser's own speech when nothing is recorded.
export const VOICE_LINES = [
  { group: "Hr. Krage", id: "strike", who: "Hr. Krage", when: "Når du får en advarsel", text: "Hvad laver du? Sæt dig ned!", tts: { pitch: 0.55, rate: 0.95 } },
  { group: "Hr. Krage", id: "suspicious", who: "Hr. Krage", when: "Når han begynder at lægge mærke til dig", text: "Hmm? Hvad sker der dernede?" },
  { group: "Hr. Krage", id: "sit", who: "Hr. Krage", when: "Når han sætter sig ved katederet", text: "Så. Lige en lille pause." },
  { group: "Hr. Krage", id: "bribe", who: "Hr. Krage", when: "Når du giver ham en guffer", text: "Mmm. Guffer.", tts: { pitch: 0.5, rate: 0.85 } },
  { group: "Hr. Krage", id: "full", who: "Hr. Krage", when: "Når han ikke vil have flere guffer", text: "Nej tak. Jeg er mæt.", tts: { pitch: 0.5, rate: 0.85 } },
  { group: "Hr. Krage", id: "ko", who: "Hr. Krage", when: "Når han bliver ramt af en bog", text: "Av! Hvem kastede den?" },
  { group: "Eleverne", id: "yell", who: "Sladrehank", when: "Når en elev sladrer om dig", text: "Lærer! Der er en, der snyder!", tts: { pitch: 1.5, rate: 1.15 } },
  { group: "Eleverne", id: "peekwarn", who: "Irriteret elev", when: "Når en elev opdager, at du kigger på deres papir", text: "Hey! Kig på din egen opgave!" },
  { group: "Eleverne", id: "hit", who: "Ramt elev", when: "Når du rammer en elev med noget", text: "Av! Hvad laver du?" },
  { group: "Eleverne", id: "cry", who: "Stresset elev", when: "Når en stresset elev begynder at græde", text: "Jeg har ikke læst noget..." },
  { group: "Eleverne", id: "hub1", who: "Elev i forhallen (1)", when: "Snak i forhallen, når du går forbi", text: "Har du læst?" },
  { group: "Eleverne", id: "hub2", who: "Elev i forhallen (2)", when: "Snak i forhallen, når du går forbi", text: "Hr. Krage er SÅ creepy." },
  { group: "Eleverne", id: "hub3", who: "Elev i forhallen (3)", when: "Snak i forhallen, når du går forbi", text: "Giv ham en guffer, når han sidder ned!" },
];
