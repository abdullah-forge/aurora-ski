# Aurora

**Play it: https://spark-and-draft.vercel.app/aurora/**

![The same mountain in winter, spring, summer and autumn](screenshot.jpg)

Ski down a mountain through winter, spring, summer and autumn, and stay ahead of what each season sends after you: avalanche, flood, wildfire, storm. Full 3D in one small page (under 72 KB to download): no libraries, no tracking, and no account needed.

Carve between trees, rocks and snow fences, jump over logs, fly off ramps. A hard turn costs a little speed and throws up snow. Brushing a tree makes you stumble; hitting it square is a crash. Crystals and long flights fill your booster, a golden crystal fills it at once, and the booster breaks through anything. Every flight paints the sky, and at the end you see the whole picture.

Every season has its own danger on the run too: streams to jump (two low notes and an orange hint come first), fires whose hot air lifts you, wind and lightning. A season you have reached becomes a starting point. From 31 December to 2 January the title wishes you a happy new year and fireworks go up over the mountains.

The metres of all your runs add up. At 10,000, 15,000, 25,000 and 35,000 m you get a new outfit, in the middle of the run: a wool hat, a speed suit, a fox suit and a space suit. The Outfit button on the title changes what you wear; an outfit you do not have yet is locked and shows only as a dark shape. In a race your friends see it too, with the jacket in the colour of your place in the room.

The way down also leads through six places, in a new order on every mountain, and in each one somebody waits beside the run. You do not know who until you get there.

After a run, "Share this run" makes a picture for your WhatsApp or Instagram status: you in the season you reached, your metres, time, top speed and longest jump, and your way down as a line, like a track in Strava, in the colours of the seasons. Sharing needs an `https` address; "Save picture" works everywhere.

## Controls

| | Laptop | Phone |
|---|---|---|
| Turn | Left and Right, or A and D | Slide a finger left or right, anywhere: you go as far as it goes, and stop where it stops |
| Go faster | Up, or W | Push the same finger up |
| Slow down | Down, or S | Pull it down |
| Jump (hold to jump higher) | Space, or J | Jump button, or a quick tap |
| Booster | X, or E or Shift (hold) | Tap Boost once; tap again to stop |
| Pause, sound | P or Esc, M | Corner buttons |
| Start the same mountain again | R, in a pause or after a run | Restart, in a pause |

With a mouse: drag to turn, click to jump, right button for the booster.

**Settings**, on the title and in a pause, has the steering speed, inverted steering, the camera shake, the volume of everything and of the effects, and on a laptop a new key for every action. On a phone it also lets you drag Jump and Boost to where your thumbs are and make them bigger, smaller or fainter. Upright and sideways each keep their own places.

## Play

Open the address above, or build the game (see Develop) and open `dist/index.html`. It needs a browser that has WebGL 2 (any current Chrome, Edge, Firefox or Safari should; so far only Chrome on Windows has been tested).

To play on a phone, connect it to the same Wi-Fi as the laptop, run this in the project folder, then open `http://<laptop IP>:8150` on the phone. Windows may ask to allow Python on private networks. Press Ctrl+C to stop.

    python -m http.server 8150 --directory dist

## Install as an app

This needs an `https` address, like the one above. It does not work from a file or from a laptop's Wi-Fi address.

- **Android:** open the address in Chrome and press "Install app", or use the Chrome menu.
- **iPhone, iPad:** open it in Safari, tap Share, then Add to Home Screen. Open the app once while online.
- **Windows, Mac, Linux:** press "Install app" in Chrome or Edge. In Safari on a Mac: File, then Add to Dock.

After that it opens from its own icon and works with no internet. A new version comes by itself a moment after you open the game, never in the middle of a run. The leaderboard says which version you have; opening it also brings the newest one.

To publish, put the whole `dist` folder on any static host.

## Race friends

On the address above, **Race friends** opens a room for two to six. One makes the room and sends its code or link; the others write the code, or open the link, and need no account. The host starts, everybody hears the same 3, 2, 1, and all ski the same mountain at the same moment. You see your friends on the snow with their names, and you go through each other.

There is one avalanche for all (or whatever the season sends), and it hunts whoever is last: the list at the top right says who that is. So being ahead is being safe. Whoever is behind gets more energy from every crystal, up to three times as much, and can come back with the booster. A fall costs you time, as always. Who is caught is out and watches the others. The last one still skiing wins.

A race needs internet all the time and cannot be paused: five seconds away from the game, or six without internet, and you are out. Everybody needs the same version of the game; the room says so when it differs.

## Leaderboard and sign-in

On the address above, the Leaderboard button shows today's mountain and the best runs ever. Signing in (Google or email) is optional: it puts your runs on the board and keeps your seasons, friends and best runs on all your devices. Nothing is fetched for it until somebody presses the button. A copy you build yourself has no leaderboard unless you connect your own Firebase project: see [cloud/README.md](cloud/README.md).

## Develop

Needs only Node. Nothing to install.

    node tools/build.js     # src/ -> dist/index.html
    npm test                # tests of the rules and the movement
    node tools/sim.js       # how long different players last
    node tools/app-check.js # install, offline, updates, controls, sharp picture, sound, notch, settings and keys, places, seasons, outfits, picture to share, panels, New Year, odd windows (uses installed Chrome)
    node tools/rules-check.js # what the database of the leaderboard and the races allows (needs Java and Firebase's database emulator)
    node tools/race-sim.js  # hundreds of races without a browser: how long they last, who is caught first, how often the lead changes
    node tools/race-check.js  # a race between three and six players with a mobile connection (the same)
    node tools/cloud-check.js # leaderboard and sign-in as two devices (the same, and Chrome); add "title" or "board" for one half
    node tools/icons.js     # after changing src/app/icon.svg (needs Python with Pillow)
    node tools/perf.js 4    # loading and frame speed, CPU 4x slower (uses installed Chrome)

The mood is inspired by Alto's Adventure and SSX. No code, art or sound comes from them.

## Licence

MIT, see [LICENSE](LICENSE).
