# Leaderboard, sign-in and races

`cloud.js` is a file of its own that the game fetches only when somebody opens the board or is signed in. It uses Firebase Authentication (Google, or email and password) and the Realtime Database, both within the free Spark plan, which needs no payment card.

`database.rules.json` decides what is allowed: everybody reads the top of a board, a player writes only their own row, a score only goes up, it is a whole number up to 60,000, and a daily run counts only while that day is going on somewhere on Earth. The game runs on the player's own device, so a determined cheat can still send a false score below that limit. Remove such a row in the Firebase console, under Realtime Database.

## Races

`danger.js` and `race.js` are joined to the end of `cloud.js` by the build. Every device skis its own skier and writes where it is eight times a second to `races/<code>`; nobody checks that skiing, so a race is for friends who trust each other. The mountain itself is never sent, only its seed. The danger is one for all: every device works out the same one from where the skiers are, and a message also says how far its sender's danger is, so that no device falls behind. Whoever joins a race gets a guest account (Firebase calls it anonymous) that holds no name and no email. It lasts until the tab is closed, but its number stays in the project's list of users. The name typed for a race stands in the room only, and the room is removed when the last one leaves. One that was left behind by a crash can be taken over by a new room after three hours.

The free plan allows 100 connections at one time, so about 100 people can race at once. A race of six for five minutes downloads about 12.5 MB from the database, out of 10 GB a month: some 800 such races. When a month's 10 GB are used up, the leaderboard stops too until the next month.

## Runs that players share

With `runs` in `config.json` the game asks once, at the start, whether it may send runs to train an AI skier. Without it nobody is asked and nothing is recorded. Only after "Allow" is a run recorded, and it is sent when it ends: the mountain and the input, under a random number made on the device. "Don't allow", or closing the question, sends nothing. The switch in Settings changes the answer; turning it off deletes everything under that number, and if there is no internet the game tries again each time it opens. Races are never recorded.

`runs` is the address of a Realtime Database in a **second** Firebase project, so that shared runs can never fill up the leaderboard's. Publish `runs.rules.json` there and set `open` to `true` in the console; `false` stops new runs at once. Nobody but the owner of the project can read them. It needs no sign-in, so somebody could send made-up runs: whoever uses them should play each one again (`Tape.play` in `src/core.js`) and leave out those that end differently. Say on your privacy page what is kept before you turn it on. `node tools/runs-check.js` tests all of this.

## Connect your own Firebase project

1. In the [Firebase console](https://console.firebase.google.com) create a project. Google Analytics is not needed.
2. Authentication: turn on Google, Email/Password, and Anonymous (for races). In its settings add the domain of your site to the authorised domains.
3. Realtime Database: create one in locked mode. Then paste `database.rules.json` into its Rules tab and publish.
4. Project settings, Your apps: add a web app. Copy the values it shows into `cloud/config.json`, in the form of `config.example.json`. `privacy` is the address of your own privacy page. `wipe` can stay empty. If the site around the game keeps more under the same account, it is the address of a JavaScript module there: its default export `async (uid, db)` gives the places in the database to empty, as `{ place: null }`, when a player deletes the account in the game.
5. `node tools/build.js` now also writes `dist/cloud.js`.

These values are not secret (every visitor's browser gets them), but `config.json` stays out of git so that copies of this project do not write to your board. Never put a service account key in this project: nothing here needs one.
