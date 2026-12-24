/** Short player-facing release notes shown in Settings > What's new. Newest first. Keep each line to one short sentence. Full detail lives in CHANGELOG.md. */
export interface ReleaseNotes { version: string; title: string; groups: Array<{ name: string; items: string[] }> }

export const RELEASES: readonly ReleaseNotes[] = [
  {
    version: "1.5",
    title: "Expand, scout and outfit your army",
    groups: [
      {
        name: "Bases and maps",
        items: [
          "Maps are bigger and wider. Each start has a main base with one small gold vein, a natural expansion just outside, and a rich third base out toward the middle.",
          "Build more Citadels (350 gold, 300 wood) to claim new bases. You are out only when every Citadel has fallen.",
          "Buildings left outside your borders slowly crumble.",
          "Ruins now pay about 1 gold a second to whoever holds them.",
          "Mountains are smaller and broken up; every map was rebuilt on the new base layout.",
        ],
      },
      {
        name: "Scouting",
        items: [
          "Enemy bases are no longer marked on the minimap: scout to find them.",
          "The AI plays fair: it only knows what it has seen, sends scouts to find you, raids, and counters your army.",
          "The AI builds its base the same way from every start, so no starting corner is stronger.",
          "Trained units step out of a building on the side facing its rally point (or the middle of the map), not always the bottom.",
        ],
      },
      {
        name: "Armoury",
        items: [
          "New Armoury (200 wood) researches four upgrades: Fletching, Forged Mail, Wheelbarrows and Knight's Stables.",
          "Knight's Stables lets the stable train heavy knights.",
        ],
      },
      {
        name: "Teams and pacing",
        items: [
          "Send gold to an ally with the +100 / +250 buttons by their name. A caravan carries it, and enemies who catch it keep the gold.",
          "Matches can run to 40 minutes. Sudden Siege now builds up from minute 28 to minute 36 instead of switching on at once.",
          "Right-clicking a tree or vein outside your borders now walks your settlers there instead of showing an error.",
        ],
      },
      {
        name: "Leaders",
        items: [
          "Six leaders remain: Salahuddin, Baybars, Alp Arslan, Suleiman, Umar Mukhtar and Harun al-Rashid. Ertugrul, Ibn Taymiyyah and Nizam al-Mulk have retired.",
          "Fire can be switched off in match setup and the online lobby: no torches, burning bridges or wildfire.",
          "Each leader now has a doctrine: some units or buildings he gives up, and two map-wide powers on long cooldowns (R and T, or the buttons on the commander card).",
          "Powers so far: Rally the Army, Mamluk Charge, Remount, Kanuni Order, Vanish and Embassy. The rest arrive with each leader's own units.",
          "Baybars: his Citadels train cavalry, knights and the new mounted archers; his knights need no Armoury research; his roads cost half and are laid from farther away. In return he has no shield soldiers and his archer towers are 25% weaker.",
          "Salahuddin: his workshop trains naphtha throwers instead of mangonels (fire pots that splash and set men alight), he can raise wells that put out fires nearby (or heal his troops when Fire is off), and his troops take half damage from fire. Firestorm sets an area ablaze, even open ground.",
          "Soldiers left to themselves walk out of a Firestorm instead of standing in it, and swordsmen will not chase an enemy into one. A unit you ordered to stand or attack keeps your order.",
          "Suleiman: Janissary musketeers at the barracks (their musket balls ignore shields and forest cover), bombards at the workshop, and gun batteries that shell enemy buildings from 13 tiles for 6 gold a shot. Janissary Levy brings four Janissaries out of a barracks at once. In return his soldiers cost 15% more gold, march 10% slower, and his riders don't charge.",
          "Umar Mukhtar: cheap camps in place of flags, which you can pitch on any ground no other player holds, far from home. Enemies only spot a camp from close by, and it burns down fast. Riflemen at the barracks outrange archers. His men hide on dunes as well as in forest. Supply Cache drops a finished camp anywhere you have explored. In return he has no siege workshop and his Citadels have three quarters of the health.",
          "Alp Arslan: Pack up turns a Citadel into a yurt train you can drive anywhere and Settle on any free ground, so you can follow the gold. Packing and unpacking take 20 s each, standing still, and the Citadel can't shoot, train or take deposits while it's on the road. Horse archers at the stable. Great Migration packs and unpacks at once, and the train takes no damage for a minute. Steppe Riders brings four free horse archers. He still builds no palisades or archer towers.",
          "Harun al-Rashid: build a Market and train caravans that walk between your Citadels and the ruins you hold, earning gold for every tile of road, so far roads pay most and raiders may cut them. Hire turns any soldier into an instant purchase for 60% more gold. In return your miners dig at half speed and normal training takes a quarter longer. Caravanserai doubles caravan speed and pay for 30 s; Embassy makes enemies in an area stop attacking for 10 s.",
        ],
      },
      {
        name: "Phones",
        items: [
          "Menus fit phones held sideways, and the in-game bar no longer covers the battlefield.",
          "Drag one finger to box-select units; two fingers pan and pinch zooms.",
          "Holding a phone upright during a match asks you to turn it sideways.",
        ],
      },
    ],
  },
  {
    version: "1.1",
    title: "Borders, tactics and polish",
    groups: [
      {
        name: "Territory",
        items: [
          "Every Citadel claims a border. Wood, gold, roads and buildings only work inside your own border.",
          "Build Border Flags (40 wood) to push your border outward; flags must connect back to your Citadel.",
          "A contested prize sits at the centre of most maps (the Sultan's Diwan, or the Cairo pyramid). Hold it to heal nearby, see far and gain +5 unit limit.",
          "Bridges are the only building you can place outside your border.",
          "Your unit limit now grows with the ground you hold (20 up to 80). Over the limit, training pauses and units slow down.",
          "One gold vein sits inside each start; more are further out, so you must expand. Veins hold 1,800 gold.",
        ],
      },
      {
        name: "Battle tactics",
        items: [
          "New Shield Soldier. Press B to raise the shield wall: immune to arrows, blocks arrows aimed at friends behind it, but cannot move or fight.",
          "Spearmen are trainable. Press B to brace: a charge into them hurts the charger, and they jab enemies in a long reach.",
          "Standing in forest cuts arrow damage. Palisades block arrows. Soldiers prefer enemies they counter.",
          "Standard infantry are now Brutes (sword, no shield).",
          "Groups march together and arrive together. Units no longer stack, and moving units slip past each other.",
          "Unit damage is 15% lower, so fights last longer. Archer towers are weaker and slower to build.",
        ],
      },
      {
        name: "Interface",
        items: [
          "Buildings are grouped Production, Defense and Extra. The bottom bar is smaller and fits short screens.",
          "Control groups (Ctrl+1..9) show as a brigade strip. Role markers and team rings show when zoomed out.",
          "Key bindings can be remapped in Settings > Controls.",
          "Mixed armies keep per-class speeds, so siege no longer drags cavalry.",
        ],
      },
      {
        name: "Fighting pays",
        items: [
          "Spoils of war: a kill pays the killer 20% of the unit's gold cost (a settler's carried load too), and razing a building refunds a quarter of its wood.",
          "Brace, Dig in and Shield now act on the whole selection together: the button only reads Stand down when every selected soldier is braced, and a mixed group braces as one.",
          "Big forest fires no longer drag the frame rate: flames and smoke thin out when many tiles burn.",
          "Training buttons: a click is no longer lost when the command card refreshes under the cursor, and the button greys out with a reason at the unit limit or with a full queue.",
          "Archer towers hit harder (+2 damage per second) and cost 10 more wood (130).",
          "Teammates now start side by side (two to a bank on Baghdad and Constantinople) instead of across the water from each other.",
          "Picking a smaller map moves players from seats past its limit into open seats, so a leftover open seat no longer sends someone to spectate.",
          "Play vs AI setup now has a team button on every seat, so you can ally with computer players (or put them on the same team against you).",
          "Veterancy: units earn up to four chevrons (3, 8, 15 and 25 kills), each worth +6% damage plus a small heal.",
          "The 30-minute time cap is now decided by Renown (kills, razed buildings, commander kills, held points); Citadel health only breaks ties.",
        ],
      },
      {
        name: "Defeat and the crown",
        items: [
          "When your Citadel falls, your commander comes back after five minutes at the middle of the map as a ghost, walking slowly: neutral to everyone, sees the whole map, and fights only if it strikes first (the team it hits can hit back for 30 s). It can't build, train or capture.",
          "In games of three or more, a crown marks the clear leader (army and buildings) beside their name after the first five minutes.",
        ],
      },
      {
        name: "Lobby and after the match",
        items: [
          "Per-seat handicap (-30% to +30% gathering, building and training speed), set by the host in the lobby.",
          "Regicide mutator: lose your commander and you are out (everyone gets a commander).",
          "The host can end a game in progress with the End game button (top right); everyone gets the end screen with no winner, then can rematch.",
          "King of the Hill mutator: hold the centre prize or the Great Pyramid for 3 minutes in total to win (maps with a centre only).",
          "The person who created a room is waited for: they keep their seat and the host role for 5 minutes after closing the tab (other players get 30 seconds).",
          "Rematch with changes: next map, shift teams, new commanders (host's choice).",
          "Rivalry: the lobby shows your head-to-head record with people you have played before (kept in this browser, by name).",
          "Regicide and handicap are also in offline match setup.",
          "Commander history: each commander's entry unlocks once you have played with or against them (shown in the picker).",
          "New players get a Tutorial nudge with an \"I know RTS\" skip; enemy-near alerts say which way they come from and about when they arrive.",
          "Two new 3-player maps: Merv (open plain with ridges and a centre Diwan) and Raqqa (three rivers, three wedges, one ford each).",
          "Commanders are always on foot now: Salahuddin, Harun and Baybars are swordsmen and Ertugrul an archer, so none outruns an army and rushes the early game (Salahuddin's Gallop is now Forced March).",
          "Generated maps are checked for fairness (wood, open ground, plateaus, and the walk to the centre and to the nearest enemy) and unfair layouts are re-rolled. Baghdad has a single ford, at the centre of the river, as its only crossing.",
          "Connection: a dropped or frozen connection is replaced straight away (when the tab returns to the foreground or the network comes back, or after 9 s of silence) instead of waiting for the browser to report it, and one bad message no longer drops you.",
          "Roads now cancel the slowdown of dunes and hills before adding their speed bonus (now +45%, up from +35%), so pathfinding favours them much more.",
          "Shield soldiers are as fast as Brutes now, so they no longer hold the army back; stragglers hurry to rejoin the group instead of everyone waiting.",
          "Armies on foot and siege march 30% faster (cavalry, settlers and boats are unchanged).",
          "Pathing: units no longer cut corners across water and rock edges, and shoved units re-plan instead of walking through walls.",
          "Foot commanders now have three-quarter (diagonal) views too. When the match ends the camera lingers on the last Citadel fall.",
          "The end screen tells the story of the match (first blood, commander kills, Citadel falls, the biggest fight) with a Show button for each.",
        ],
      },
      {
        name: "Fixes and feel",
        items: [
          "Fixed the white line that streaked from the corner of the map when melee hits landed.",
          "Beyond the map edge is now a dark void, and you can scroll further past it.",
          "Fonts are bundled with the game, so titles and Arabic names look the same on every device.",
          "Foot soldiers and settlers now have three-quarter (diagonal) views when walking and fighting diagonally.",
          "Ambient effects: drifting cloud shadows and sparkling water (toggle in Settings > Graphics).",
          "Buildings throw chips when hit, and a struck Citadel booms.",
          "Sound effects reworked: fewer pure bell and horn tones, more wood, drum and plucked-string sounds.",
        ],
      },
      {
        name: "Online and maps",
        items: [
          "Spectators, rematch, rename, host kick, and seats held for 30 s after a disconnect. Rooms survive server updates.",
          "Baghdad and Constantinople are bigger and take 2 to 4 players.",
        ],
      },
    ],
  },
];
