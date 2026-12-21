# Rocket Rubble

Blast drifting rocks to rubble from a little rocket. Big rocks split in two, twice, and saucers come looking for you. Shoot them first for powerups. Keyboard or touch.

![Rocket Rubble](screenshot.webp)

## Put it on your site

Unzip the [latest release](https://github.com/dbulk/rocket-rubble/releases/latest) into a folder on your site, load its script, and put the game where you want it:

```html
<script type="module" src="/rocket-rubble/rocket-rubble.js"></script>
<rocket-rubble style="height: 700px"></rocket-rubble>
```

It fills the box it's given, so give it a height. The `index.html` in the folder plays it on a page of its own. The best score and sound setting are kept in `localStorage`, under keys starting with `rocket-rubble:`.

### Keys

| | |
|---|---|
| Turn | ← → or A D |
| Thrust | ↑ or W |
| Fire | Space, held for the machine gun |
| Hyperspace | ↓ or S |
| Pause | P or Escape |

On a touchscreen there are buttons instead. There, or when your page calls `requestFullscreen()` on the element, the game takes the shape of its box and fills it.

### Sound

By itself the game has its own sound button. Set `effects-volume`, from 0 to 1, and it uses that and hides its button. The element's `channels` property lists the sounds it has, `['effects']` here.

```js
document.querySelector('rocket-rubble').setAttribute('effects-volume', '0.5');
```

## Development

`npm install`, then `npm start` to play it, `npm test` and `npm run lint` to check it, and `npm run build` to write it to `dist/`. Pushing a version tag publishes a release.

## License

[MIT](LICENSE)
