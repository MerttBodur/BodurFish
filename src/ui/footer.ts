// The bottom of every page: the privacy text, what BodurFish is made of and under which licenses.
// The privacy text describes what the code does. Change it when the site stores or sends something new.
import { el } from './loadScreen';

const SOURCE_URL = 'https://github.com/MerttBodur/BodurFish';
// The build that scripts/copy-engine.mjs ships; a test compares the version with the installed one.
const STOCKFISH_SOURCE_URL = 'https://github.com/nmrugg/stockfish.js/tree/v19.0.2';

const link = (href: string, text: string) => el('a', { href, target: '_blank', rel: 'noopener' }, text);
const part = (heading: string, ...content: Node[]) => [el('h3', {}, heading), ...content];

function privacy(): HTMLElement {
  return el('section', { className: 'privacy' },
    el('h2', {}, 'Privacy'),
    el('p', {}, 'BodurFish has no accounts, no cookies, no ads and no tracking. '
      + 'Your games are analyzed on your own device and are not sent to us.'),
    el('details', {},
      el('summary', {}, 'How BodurFish handles your data'),
      ...part('What stays in your browser',
        el('ul', {},
          el('li', {}, 'The games you review: the moves, the details in the game file (such as player names and ratings), '
            + 'the results of the review and the side you chose.'),
          el('li', {}, 'The engine results of positions, so the same position is not calculated twice.'),
          el('li', {}, 'The opening lessons you have finished.')),
        el('p', {}, 'This is saved only in this browser, on this device. We cannot see it.')),
      ...part('What is sent when you look for a player',
        el('p', {}, 'When you press Find games, your browser asks Lichess or Chess.com for the public games and ratings of that player. '
          + 'The site you chose gets the player name, your IP address and the technical details that a browser always sends. '
          + 'We do not get them. That site’s own rules apply: ',
        link('https://lichess.org/privacy', 'Lichess privacy policy'), ', ',
        link('https://www.chess.com/legal/privacy', 'Chess.com privacy policy'), '.')),
      ...part('Visiting this site',
        el('p', {}, 'Like every website, BodurFish is delivered by a web host. The host gets your IP address and sees which files '
          + 'your browser asks for, and may keep this in its logs. Links to other sites open only when you click them.')),
      ...part('How to delete your data',
        el('p', {}, 'Press Delete next to a review to remove that review. To remove everything, engine results and finished lessons too, '
          + 'clear the data of this site in the settings of your browser.')),
      ...part('Questions',
        el('p', {}, 'Ask on ', link(`${SOURCE_URL}/issues`, 'the GitHub page of BodurFish'),
          '. Everyone can read what is written there, so do not share private details.'),
        el('p', {}, 'Last changed on December 26, 2026.'))));
}

function credits(): HTMLElement {
  return el('section', { className: 'credits' },
    el('h2', {}, 'Licenses'),
    el('p', {}, 'BodurFish is free software under the ', link('https://www.gnu.org/licenses/agpl-3.0.html', 'AGPL-3.0-or-later'),
      '. ', link(SOURCE_URL, 'Source code'), '.'),
    el('p', {}, 'It uses ', link('engine/Copying.txt', 'Stockfish'), ' (GPL-3.0, ',
      link(STOCKFISH_SOURCE_URL, 'Stockfish source code'), '), ',
      link('https://github.com/lichess-org/chessground/blob/master/LICENSE', 'chessground'), ' (GPL-3.0) and the ',
      link('https://github.com/lichess-org/chess-openings', 'Lichess opening list'), ' (CC0).'),
    el('p', {}, 'Move ratings use ', link('https://github.com/CSSLab/maia3', 'Maia-3'), ' (AGPL-3.0) and ',
      link('https://github.com/microsoft/onnxruntime', 'ONNX Runtime'), ' (MIT).'),
    el('p', {}, 'Coach comments use ideas from ', link('https://github.com/ornicar/lichess-puzzler', 'lichess-puzzler'),
      ' (AGPL-3.0). Sounds: ', link('https://github.com/lichess-org/lila/blob/master/COPYING.md', 'Enigmahack'),
      ' (AGPL-3.0). Font: ', link('https://github.com/googlefonts/rubik', 'Rubik'), ' (OFL).'),
    el('p', {}, 'Opening lessons are based on ', link('https://en.wikibooks.org/wiki/Chess_Opening_Theory', 'Wikibooks'), ' (',
      link('https://creativecommons.org/licenses/by-sa/4.0/', 'CC BY-SA 4.0'), '), changed.'),
    el('p', {}, 'The libraries in BodurFish and their ', link('licenses.txt', 'license notices'), '.'),
    el('p', {}, 'BodurFish is not affiliated with Stockfish, Lichess or Chess.com.'));
}

export const createFooter = (): HTMLElement => el('footer', {}, privacy(), credits());
