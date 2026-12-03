# Crimson Keep

A glossy cartoon lane-strategy game for iPhone and desktop, inspired by Red Reign. Play Humans, Orcs, Zombies, Fairies, or Astronauts against the AI. The nine-battle campaign saves each faction’s progress on the device. Skirmish opens every map immediately.

## Try it on your Mac

Double-click `index.html` to try the graphics and gameplay. To test installation, offline behavior, or saved progress on a stable web address, run this from the game folder:

```sh
python3 -m http.server 8123 --bind 127.0.0.1
```

Open <http://localhost:8123/>. If you use your old Tailscale address or localhost, campaign progress at that address is separate from progress on GitHub Pages.

## Update the existing GitHub Pages game

Open the **Crimson-Keep** folder inside the **ez123456789/crimson-keep** repository. Choose **Add file → Upload files** inside that folder and drag in the contents of this release. Preserve the art, vendor, and tools directories. Commit to main. This release already includes its new offline cache version. Its public address stays <https://ez123456789.github.io/crimson-keep/Crimson-Keep/>. Open the installed game online, give it time to update, close any other open game windows, then reopen it. Look for nine battlefields, including Honeybell Hollow and Starfall Garden.

## Publish a new GitHub Pages site

1. Sign in to GitHub and create a **public** repository named `crimson-keep`. A public repository works on GitHub Free. Add a README when creating it so the default branch exists.
2. Open the new repository and choose **Add file → Upload files**. Drag the contents of the extracted release folder into the upload area. Include the `art` and `vendor` folders and keep their names. Check that `index.html` appears at the top level. Commit to `main`.
3. Open **Settings → Pages**. Under **Build and deployment**, set **Source** to **Deploy from a branch**, then select **main** and **/(root)** and click **Save**.
4. When deployment finishes, use **Visit site** in Pages settings. The link normally looks like `https://YOUR-USERNAME.github.io/crimson-keep/`. Anyone can open it.

On iPhone, open the link in Safari. Choose **Share → Add to Home Screen**, enable **Open as Web App** if shown, then tap **Add**. Open the icon once while online and wait for **Ready for offline play**. Close and reopen the game in Airplane Mode with Wi-Fi off to check it.

For later releases, upload the changed files to the same repository, bump `RELEASE` in `sw.js`, and commit. The phone checks for a new service worker while online. Once the new files download, close all open instances of the game and reopen it to switch releases. Continue using the same URL to keep local campaign progress.

## Playing

Spend gold to recruit troops, then deploy your mustered group down an available road. Fighters at muster intercept enemies from any approach and return to their posts. Support units heal wounded defenders. Spend wood to upgrade the stronghold and unlock higher tiers. Troops march past buildings. Hold the building or its prompt for 1.35 seconds while your deployed troops are nearby and enemies are clear. Mines supply gold, sawmills supply wood, watchtowers shoot single targets, and wizard towers deal 32 damage to every enemy within 110 world units of impact. Plant your banner near the keep for ×1.75 base gold and wood, or place it on a tree for ×1.75 base wood. The miner or woodcutter, resource effects, and highlighted counters show the active bonus. In the field, banners heal friends and burn enemies. Win by destroying the enemy keep.

| Battlefield | Objective |
| --- | --- |
| Crown Meadow | Two mines flank the watchtower on the middle road. |
| Tideglass Ford | The central sawmill adds 2.5 wood per second for its owner before difficulty scaling. |
| Ember Caldera | A mine guards the central route between two watchtowers. |
| Ice Bowl | A single road crosses a 96,000 HP ice wall. Each side starts with 220 gold and drafts one free basic troop every 8 seconds while the wall stands. The breach opens the road between the castles. |
| Honeybell Hollow | Two looping routes around the apiaries offer a gold mine and a wizard tower. |
| Lanternfen | Two winding trails through a glowcap marsh lead to a sawmill and a wizard tower. |
| Ribbon Regatta | Three braided boardwalks trade places around the lighthouse. The Pearl lane holds the wizard tower. |
| Clockwork Carnival | A single switchback visits the ticket mine and a wizard tower along the same parade route. |
| Starfall Garden | Three orbital roads loop around an orrery, a central wizard tower, a watchtower and a sawmill. |

Campaign victories open the next map for the winning faction. Defeats and skirmish wins leave campaign progress unchanged. Completed battles can be replayed at any difficulty.

## Graphics and development

`miniatures.js` defines the 25 original, articulated Three.js models. Select a troop portrait in the lobby and drag the miniature to rotate it. The roster falls back to its illustrated portrait if WebGL is unavailable. The battle draws 2D animation frames baked from the same models for idle, marching, and combat. The engine and art are served from this folder and work offline.

After editing a model, regenerate the atlas with `node tools/bake-sprites.cjs`. `battlefields.js` contains lane geometry, terrain palettes, and capture points. `game.js` contains the simulation, campaign, controls, and HUD. The release includes the running game and the sprite-baking tool. Three.js r184 is distributed under the included MIT license.

The campaign tracks all five factions independently. Existing Human and Orc clears carry forward.
