# Changelog

## v0.5.0 - 2026-12-29

- Credits links to the game's code, its license and what it's made with, each in a new tab
- For sites: your logo goes on the credits page, with `credits-logo` and `credits-logo-dark`. `byline-logo` and `byline-logo-dark` are gone

## v0.4.1 - 2026-12-24

- On a phone, the touch buttons are slimmer and see-through
- Menu, on the pause screen, goes back to the start screen, where you can resume
- For sites: the game fires `startopen` and `startclose` as its start screen opens and closes, so your page can make room for the play

## v0.4.0 - 2026-12-24

- On a big screen the buttons and text are larger, and the drawing is sharper. The game also fills a large box when it isn't in full screen

## v0.3.2 - 2026-12-24

- For sites: the screenshot shows only the play, without the title and buttons

## v0.3.1 - 2026-12-23

- The sound button works while the game is paused
- For sites: set `byline` or `byline-logo` to put your name or logo on the start screen. It no longer says who made the game, which is under Credits

## v0.3.0 - 2026-12-22

- After a pause, a 3, 2, 1 shows over the game before play carries on, so you can see where the rocks are
- The game opens on a start screen of its own, with rocks drifting by. High scores, how to play and credits open inside it
- Pausing and the end of a game show over the dimmed game, with no box around them

## v0.2.2 - 2026-12-22

- Playing in two tabs no longer loses high scores
- Pressing Escape while entering your initials no longer loses your public score
- For sites: removing the game from the page also stops its audio
- For sites: a game that is moved, or taken off the page and put back, is paused where it was
- The game no longer keeps the browser's audio running while it's paused
- For sites: the art now has its own license, `LICENSE-ART.md` in the release. Use it for anything with credit, except training AI. The code is still MIT

## v0.2.1 - 2026-12-21

- The game has its own icon for browser tabs and home screens

## v0.2.0 - 2026-12-21

- High scores: your own ten best are kept, with the day you got them, starting with your best so far. See them from the opening screen or after a game
- On a site that keeps public scores, make this week's or the all-time top ten and put your initials on it
- For sites: set the element's `scores` property to keep public scores

## v0.1.0 - 2026-12-21

- The first playable version: a rocket with thrust and drift, rocks that split, two kinds of saucer, hyperspace, and an extra rocket every 10,000 points
- Saucers drop powerups: a machine gun, spread shot, laser or shield
- Iron rocks from wave 3, which take three hits
- Buttons to play with on a touchscreen
- The game fills the screen on a phone or tablet, and in fullscreen
