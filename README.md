# Featherfield

A bird engine-building board game for 1 to 5 players, playable in the browser. Play online with friends using a room link, or pass one device around the table. You can add computer players to fill seats.

It's a static website: plain HTML, CSS and JavaScript with no build step and no server to run. That's why it can be hosted free on GitHub Pages.

## Put it on GitHub Pages

1. On github.com, create a new **public** repository, for example `featherfield`.
2. On the repository page, click **Add file → Upload files**. Drag in everything inside this folder (`index.html`, `README.md`, `.nojekyll` and the `css`, `js` and `fonts` folders). Keep the folder structure, then click **Commit changes**.
3. Go to **Settings → Pages**. Under *Build and deployment*, set Source to **Deploy from a branch**, Branch to **main** and the folder to **/ (root)**, then click **Save**.
4. After a minute or two, the game is live at `https://<your-username>.github.io/featherfield/`.

If you use git instead:

```bash
cd featherfield
git init && git add . && git commit -m "Featherfield"
git branch -M main
git remote add origin https://github.com/<your-username>/featherfield.git
git push -u origin main
```

Then turn on Pages as in step 3.

## Playing online

1. One person opens the site, enters a name and clicks **Open a room**.
2. They click **Copy link** and send it to friends. Friends open the link, enter their names and click **Join room**. A room holds up to 5 players, including computer players.
3. The host clicks **Start game**.

How it works: the host's browser runs the game. Other players connect directly to the host, peer-to-peer over WebRTC. The free PeerJS service only introduces the browsers to each other, and the game itself never touches a server.

- **Keep the host's tab open.** If the host closes or refreshes it, everyone waits. The host can go back to the site and click **Reopen room**. Players reconnect by themselves.
- **If a player drops out**, they open the same link on the same device and click **Join room**. They get their seat back.
- **Some networks block peer-to-peer connections**, such as strict office or campus Wi-Fi. If players can't connect, try a phone hotspot.

## Playing on one device

Add the players' names (and any computer players) under **Play on this device**, then click **Start game**. Between turns, a screen asks you to pass the device so nobody sees anyone else's hand.

## Rules in brief

- The game has 4 rounds. Each player gets 8, 7, 6, then 5 turns.
- On your turn, do one thing:
  - **Play a bird**: pay its food cost and any egg cost shown on the slot.
  - **Forest**: gain food from the birdfeeder.
  - **Grassland**: lay eggs.
  - **Wetland**: draw cards.
- Each habitat gets stronger as you add birds to it. Some steps also offer a bonus trade. After you use a habitat, its birds' brown "when activated" powers fire from right to left.
- At the end of each round, players are ranked on that round's goal.
- Points come from birds, bonus cards, round goals, eggs, cached food and tucked cards.

Click **Rules** in the game for the full summary.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | The page |
| `css/style.css` | All styling |
| `js/cards.js` | 97 bird cards, 14 bonus cards, 17 round goals |
| `js/engine.js` | Rules engine: turns, powers, scoring, computer player |
| `js/net.js` | Online connections (PeerJS) |
| `js/app.js` | Screens, lobby, host and player logic |
| `js/vendor/peerjs.min.js` | PeerJS 1.5.5, MIT licence |
| `fonts/` | Hind and Rozha One, SIL Open Font Licence |

To change the cards, edit the list at the top of `js/cards.js`. Each row is: name, points, habitats, food cost, nest, egg limit, wingspan, colour, art shape, power.

## Credits

The game design, cards and bird illustrations are original. Bird names and wingspans are real-world facts. The game is inspired by bird engine-building board games and is not affiliated with Wingspan or Stonemaier Games.
