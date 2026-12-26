# Leaderboard and sign-in

`cloud.js` is a file of its own that the game fetches only when somebody opens the board or is signed in. It uses Firebase Authentication (Google, or email and password) and the Realtime Database, both within the free Spark plan, which needs no payment card.

`database.rules.json` decides what is allowed: everybody reads the top of a board, a player writes only their own row, a score only goes up, it is a whole number up to 60,000, and a daily run counts only while that day is going on somewhere on Earth. The game runs on the player's own device, so a determined cheat can still send a false score below that limit. Remove such a row in the Firebase console, under Realtime Database.

## Connect your own Firebase project

1. In the [Firebase console](https://console.firebase.google.com) create a project. Google Analytics is not needed.
2. Authentication: turn on Google, and Email/Password. In its settings add the domain of your site to the authorised domains.
3. Realtime Database: create one in locked mode. Then paste `database.rules.json` into its Rules tab and publish.
4. Project settings, Your apps: add a web app. Copy the values it shows into `cloud/config.json`, in the form of `config.example.json`. `privacy` is the address of your own privacy page.
5. `node tools/build.js` now also writes `dist/cloud.js`.

These values are not secret (every visitor's browser gets them), but `config.json` stays out of git so that copies of this project do not write to your board. Never put a service account key in this project: nothing here needs one.
