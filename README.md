# PGN to GIF

[Open PGN to GIF](https://joshythedev.github.io/pgn-to-gif/)

Paste a PGN, Chess.com live or daily game URL. You can use the replay controls
or position slider to review the game. Choose different board colours, player label
fonts, and toggle move animations. Select **Make GIF**, then **Download GIF**. Easy peezy!

The board shows White at the bottom. PGN clock comments and available Chess.com
player portraits are included in the replay and GIF.

![Animated replay of the Opera Game, moves 13–17](assets/opera-game.gif)

The final five moves of the **Opera Game**, Paul Morphy vs. the Duke of
Brunswick and Count Isouard, Paris, 1858. The clip starts with 13. Rxd7 and
ends with 17. Rd8#. [Game score](https://www.chesscenter.net/files/NotationANOperaHse.pdf#page=2)

## Run locally

Serve the project over HTTP. There is no build step.

```sh
python3 -m http.server 8000
```

Open <http://localhost:8000>. An internet connection is needed to load the required
chess and GIF libraries from jsDelivr. PGN parsing and GIF encoding run in the
browser. Game and player lookups go to Chess.com and may also go through Jina
Reader or AllOrigins. If an import fails, use **Share → PGN** on Chess.com and
paste the PGN directly.

**PGN to GIF is not affiliated with Chess.com.**

For GitHub Pages, select GitHub Actions as the source. The included workflow
publishes the site on pushes to `main` and can also be run manually.

### Third-party software and artwork

- [chess.js 1.4.0](https://github.com/jhlywa/chess.js/blob/v1.4.0/LICENSE) uses the BSD 2-Clause licence.
- [gif.js 0.2.0](https://github.com/jnordberg/gif.js/blob/55bdbfea897753787fd2f4efc62f144371351522/README.md#license) uses the MIT licence. Its worker includes [Anthony Dekker’s NeuQuant](https://github.com/jnordberg/gif.js/blob/55bdbfea897753787fd2f4efc62f144371351522/src/TypedNeuQuant.js), which has a separate copyright notice.

Livius is Martin Sedlák’s original design from [kmar/chess_svg_piece_sets](https://github.com/kmar/chess_svg_piece_sets/tree/af40ea51e87eddee1ae7ee35ae312893a1271233).
Its public-domain dedication is included in [the Livius licence](assets/pieces/livius/LICENSE).

The project’s own source code is available under the [MIT licence](LICENSE).
See [third-party notices](THIRD-PARTY-NOTICES.txt) for the browser dependencies.
