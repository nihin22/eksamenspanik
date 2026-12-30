# Eksamenspanik

A 3D browser game for 1-8 friends: you go to an exam you have not studied for. Every question is nonsense, so the only way to pass is to sneak around the exam hall, peek at the other students' papers, find notes in books and throw crumpled notes to your friends, without the invigilator catching you.

**Play:** open the deployed site, type your name, and press *Opret lobby* (create lobby). Give your friends the 5-letter code; they press *Join*. Or press *Spil alene* to play alone.

## How to play

| Key | Action |
|---|---|
| WASD / arrows | Walk |
| Mouse | Look (click the game first) |
| Shift | Sneak: slower and quieter |
| E | Use things. Hold E next to another student to read their answers |
| T | Write a note; left-click throws it crumpled up |
| Space | Stand up from your desk |

1. In the school hallway, write your name on the sign-up sheet on the notice board.
2. The host picks one of 10 levels on the green board.
3. The host walks to the door *Eksamenslokale 2.14* at the end of the hallway to start.
4. In the exam: sit at your desk to answer. Stand up to cheat. If the invigilator sees you standing, the suspicion meter fills; when it is full you get a warning. Too many warnings and you are expelled.
5. Students who are peeked at for too long call the teacher. Books contain notes (on later levels some notes lie).

### The 10 levels
1. Første forsøg: one slow invigilator
2. Dobbeltvagt: two invigilators
3. Knirkesko: squeaky shoes, the invigilator hears you unless you sneak
4. Strømsvigt: power cut, invigilators with torches
5. Sure nørder: students notice you twice as fast
6. Øjne i nakken: invigilators suddenly turn around
7. Tidspres: half the time, more questions
8. Falske noter: some notes lie
9. Overvågning: a rotating security camera
10. Censor fra helvede: everything at once, only 5 warnings

Passing a level (grade 02 or better on the Danish 7-point scale) unlocks the next one for the host.

## Tech

- Plain HTML, CSS and JavaScript modules, no build step.
- 3D: [three.js](https://threejs.org) 0.160 from unpkg. All textures are drawn in code.
- Multiplayer: peer-to-peer with [PeerJS](https://peerjs.com) 1.5 (WebRTC). The host's browser runs the invigilators and relays positions; PeerJS's free public server is only used to connect the players.
- Nothing is stored on a server. Your name and which levels you have unlocked are saved in your own browser.

## Deploy on Vercel

1. Go to https://vercel.com/new and sign in with GitHub.
2. Import the `eksamenspanik` repository.
3. Framework preset: **Other**. Leave build command and output directory empty.
4. Press **Deploy**. Every push to `main` deploys again automatically.

To run locally: `python -m http.server 8000` in this folder, then open http://localhost:8000.
