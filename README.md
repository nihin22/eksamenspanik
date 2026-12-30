# Eksamenspanik

A 3D browser game for 1-8 friends: you go to an exam you have not studied for. Every question is nonsense, so the only way to pass is to sneak around the exam hall, peek at the other students' papers, find notes in books and throw crumpled notes to your friends, without the invigilator catching you.

**Play:** open the deployed site, type your name, and press *Opret lobby* (create lobby). Give your friends the 5-letter code; they press *Join*. Or press *Spil alene* to play alone.

## How to play

| Key | Action |
|---|---|
| WASD / arrows | Walk |
| Mouse | Look (click the game first) |
| Shift | Sneak: slower and quieter |
| C | Crouch. Crouching behind a desk hides you from the invigilator |
| M | Music on/off |
| E | Use things. Hold E next to another student to read their answers |
| T | Write a note (it ends up crumpled in your hand) |
| Left-click | Throw what you are holding |
| F | Unfold the note in your hand and read it |
| G | Put down what you are holding |
| Space | Stand up from your desk |

1. In the school hallway, write your name on the sign-up sheet on the notice board.
2. The host picks one of 10 levels on the green board.
3. The host walks to the door *Eksamenslokale 2.14* at the end of the hallway to start.
4. In the exam: sit at your desk to answer. Stand up to cheat. If the invigilator sees you standing, the suspicion meter fills; when it is full you get a warning. Too many warnings and you are expelled.
5. Students who are peeked at for too long call the teacher. Their faces show their mood: smug nerds, stressed and later panicking students, bored class clowns, and angry faces when you annoy them.
6. Stressed students start crying when you hover next to them.
7. Get a sweet ("guffer") from the vending machine in the hallway, or find one in the exam hall. Now and then Hr. Krage sits down at his desk to read the newspaper. Sneak up from the side and give him the sweet: he whispers some answers (two the first time, then one, at most three sweets per exam) and is too happy to notice anything for a few seconds.
8. Books and notes stay in the room. Pick a book up to read its note (on later levels some notes lie), put it on your desk, or throw it at Hr. Krage's head to knock him out for 10 seconds. Notes can be picked up, unfolded, read and thrown again.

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
- Sound: all music and sound effects are synthesised with the Web Audio API. Voice lines for the teacher and the students can be recorded in the voice studio (`studio.html`, linked from the menu): record a line, make the voice deeper or higher and add an effect (hall, walkie-talkie, robot, echo, ghost), listen, and press "Send til spillet". The studio commits the disguised WAV files and `assets/voices/voices.json` straight to this repository through the GitHub API (it needs a fine-grained token with Contents read/write on this repo only, kept in the browser), and the sites redeploy by themselves. Each student plays a recording at a slightly different speed so they do not all sound alike. Lines without a recording use the browser's built-in speech or stay silent.
- Graphics setting in the menu (Low, Normal, High). Normal draws shadows once per room instead of every frame; the game also lowers its own resolution if the computer cannot keep up. Repeated furniture is drawn with instancing and static objects are merged, so each frame needs far fewer draw calls.

## Privacy

- No login, no database, no cookies, no analytics. Nothing about you is stored on a server, shared or sold.
- Your name, unlocked levels and settings are kept only in your own browser (local storage). Clearing the site data deletes them.
- Multiplayer: PeerJS's free public server is only used to connect the players. After that, names, positions and notes go directly between the players' browsers and are not stored anywhere.
- Voice studio: the microphone is only used while recording, and the recording is processed in your browser. Only the disguised version is ever sent, and only when you press "Send til spillet": it is then committed to this public repository so everyone who plays can hear it. The GitHub token stays in your browser and is only sent to GitHub.
- The pages are served by GitHub Pages and Vercel, and three.js and PeerJS by unpkg. Like any website, they can see technical data such as your IP address.

## Credits

Furniture, plants and the clipboard are CC0 models from [Poly Haven](https://polyhaven.com) (small_wooden_table_01, painted_wooden_chair_01, wooden_bookshelf_worn, drawer_cabinet, potted_plant_02, clipboard), stored in `assets/`. (`book_encyclopedia_set_01` is also in the folder but no longer used: it was too heavy, so the shelf books are now simple boxes.) The people, faces, sounds and all other textures are made in code.

## Deploy on Vercel

1. Go to https://vercel.com/new and sign in with GitHub.
2. Import the `eksamenspanik` repository.
3. Framework preset: **Other**. Leave build command and output directory empty.
4. Press **Deploy**. Every push to `main` deploys again automatically.

To run locally: `python -m http.server 8000` in this folder, then open http://localhost:8000.
