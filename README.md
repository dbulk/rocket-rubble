# Game Template

Tap 1 to 9 in order, as fast as you can.

![Game Template](screenshot.webp)

## Make a game from this

Delete this section when you're done.

1. Press **Use this template** on GitHub, make the new repo public, and clone it. Check the name for trademarks first.
2. Put the game's name in. This covers the package, script, element, page title, storage keys and this file:

   ```sh
   git grep -lzE 'game-template|template-game|Game Template' | xargs -0 perl -pi -e 's/game-template/pebble/g; s/template-game/pebble-game/g; s/Game Template/Pebble/g'
   ```

3. Change the description, here, in `package.json` and on GitHub, and the icon in `src/index.html`.
4. Make a `dev` branch. PRs go into it, and it is merged into `main` to release.
5. Replace the placeholder game: `game.ts`, its test, the tones in `sound.ts`, the end of `styles.ts`, and most of `main.ts`. Delete what the game doesn't use. A game with music adds `'music'` to `channels` and `music-volume` to `observedAttributes`.
6. Replace `screenshot.webp` and `screenshot-dark.webp`, or delete the dark one if the game has one look. Releases need the first.
7. Start `CHANGELOG.md` over.

## Put it on your site

Unzip the [latest release](https://github.com/dbulk/game-template/releases/latest) into a folder on your site, load its script, and put the game where you want it:

```html
<script type="module" src="/game-template/game-template.js"></script>
<template-game style="height: 700px"></template-game>
```

It fills the box it's given, so give it a height. The `index.html` in the folder plays it on a page of its own. The best time and sound setting are kept in `localStorage`, under keys starting with `game-template:`.

### Sound

By itself the game has its own sound button. Set `effects-volume`, from 0 to 1, and it uses that and hides its button. The element's `channels` property lists the sounds it has, `['effects']` here.

```js
document.querySelector('template-game').setAttribute('effects-volume', '0.5');
```

## Development

`npm install`, then `npm start` to play it, `npm test` and `npm run lint` to check it, and `npm run build` to write it to `dist/`. Pushing a version tag publishes a release.

## License

[MIT](LICENSE)
