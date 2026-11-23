# Style Guide (asset-artist agents: follow this exactly)

- **View:** slightly angled top-down. Light from top-left. One outline weight (`OUTLINE_W` in `tools/assets/src/palette.ts`), colour `PAL.outline`.
- **Scale:** units 32x32 at 1x (rendered 2x), cavalry 40x40 (size field), buildings 64x64 to 128x128. Soft ground shadow ellipse under each sprite (`svgDoc` does this).
- **Palette:** only colours from `PAL`. Muted terrain/buildings so units pop. 2-3 shades per part max.
- **Team colour:** wrap the team-coloured region (shield, banner, tabard) in `team(...)` filled with `PAL.TEAM_MASK`. The client tints it per player. Never hard-code a player colour.
- **Silhouettes:** settler = short, carries tool/basket. Infantry = shield + spear. Archer = slim, bow. Cavalry = horse, wide footprint. Each must be recognisable filled solid black.
- **Facings:** draw `down`, `up`, `side` (right). Left is mirrored at runtime.
- **Motifs:** pointed arches, domes, minarets, geometric tile patterns. Mosques are respectful: ruined state is weathered stone, never mocked.
- **Representation (hard rule):** no depiction of prophets in any form. Commanders = Arabic calligraphy tughra emblems + banner colours; field hero has a banner bearer, no detailed face. No invented quotes.
- **Fire/smoke/burnt:** distinct hues from team colours (orange/yellow flame, grey smoke, charcoal burnt).
- **Workflow:** one file per asset in `tools/assets/src/assets/`, exporting an `AssetSpec` (auto-discovered); check one with `pnpm --filter @hoj/assets check src/assets/<file>.ts`, all with `pnpm assets`; check `tools/assets/out/contact-sheet.html`. Coverage check must pass (12%-85% opaque).

## Terrain art direction (decided with the user, 2026-11-22)
Chosen from the style lab (`docs/style-lab.png`, live at `/lab.html`): one low-poly faceted language for solid landmarks over smooth painterly ground.
- **No mountains (dropped 2026-11-22).** Elevation is plateaus: raised ground whose top surface is drawn shifted up ~19 px, with a baked cliff face (strata, bright lip, dark foot) below its south edge, a soft cast shadow to the south-east, and bevel light on the north/west lips. Rock (`T.ROCK`) rings are impassable cliff walls; a `T.HILL` tile touching low ground is a ramp. Units, trees and buildings on plateaus are lifted by the same smooth elevation.
- **Trees = T2 faceted conifers (cedar/cypress).** Stacked two-tone triangles (lit left `forestL`, shaded right `forestD`), small trunk, hard ground shadow, a darker forest-floor patch under each grove. Individual sprites per tree (removable).
- **Fire states use the same style:** burning = orange-tinted facets plus animated flames; burnt = charcoal faceted silhouettes and an ash patch; stump = flat ring-top stub; regrowth scales the sprite 0.2 -> 1.0.
- Ground stays smooth blended (grass, sand, water, plateaus). No outlines on terrain; units/buildings keep their dark outline.

## Unit and building art direction (decided 2026-11-22, replaces the flat 2D SVG sprites)
Low-poly 3D models authored in code, rendered by `tools/assets/src/model/` into animated sprite sheets.
- **Why:** flat 2D vector can't turn, walk or fight convincingly; pixel art is hard to generate well and would clash with the faceted terrain. Small articulated low-poly models share the faceted, top-left-lit look of mountains and conifers, and rotating joints gives real walk / attack / death cycles from 8 viewing directions.
- **Models:** a tree of parts (head, torso, arms, legs, weapons...) built from primitives (box, cylinder/frustum, cone, sphere, wedge, dome) with pivots; materials give colour; `team: true` materials are tinted per player at runtime (white-shaded layer). Flat shading from one light (from the west, slightly north, high); ambient 0.5; no outlines except a hairline same-colour stroke to hide seams; soft ground shadow to the bottom-right.
- **Camera:** orthographic, tilted ~40 degrees from the south. `heading` 0 = east, 90 = south (toward camera), in tile space.
- **Units:** sheet layout = rows of (animation, direction): `idle` (1 frame), `walk` (8), `attack` (6), `die` (6) x 8 directions; frame size per unit in the model def. Proportions: infantry ~1.9 model units tall; cavalry horse + rider; silhouettes must differ (see unit silhouettes above: settler tool + sack, infantry sword + round shield, archer bow + quiver, cavalry horse).
- **Buildings:** one rendered view each (single direction), team banners/cloths as team material; construction and burning states are handled in the client (alpha, flames).
- **Authoring rules for agents:** one file per model in `tools/assets/src/models/`; use only kit primitives and the material helpers; poses are pure functions `(t in [0,1)) => Pose`; verify with `pnpm --filter @hoj/assets check-model src/models/<file>.ts` and look at the preview.

## Monuments and neutrals (cartoon cel, `tools/assets/src/toon/gen.mjs`)
Neutral monuments are single PNGs without team colour; the client draws the owner's flag on top at runtime.
- **Files:** `apps/client/public/assets/toon/point_<name>.png`, rendered at 2x. Names: `mosque`, `ruinTower`, `oasis`, `ruins`, `pyramid`, `goldVein` (camelCase, same as buildings).
- **Manifest:** a `points` section in `manifest.json`: `{ name: { w, h, ax, ay } }` with 1x pixel size. `ax` = horizontal centre of the footprint, `ay` = ground line under the footprint, so the anchor sits on the ground-contact centre.
- **Footprints (1x):** mosque 110x120 (anchor 55,112), ruinTower 44x80 (22,74), oasis 112x96 (56,86), ruins 104x80 (52,72), pyramid 170x150 (85,142), goldVein 84x72 (42,66).
- **Outline:** one weight, `OL` `#3a2112`, stroke 1.8 px (2 px around cel shapes). Hairlines inside shapes use the same colour at 0.6-0.9 opacity.
- **Shading:** two-tone cel. The shade layer sits underneath; the lit layer is shifted about (-2.2, -2.2) and clipped to it, so light comes from the upper left. Right-facing faces get a darker overlay (pyramid: `#6b5330` at 0.26 opacity).
- **Light direction:** upper left. Ground shadow is an ellipse `#1b2a10` at 0.3 opacity under each object.
- **Palette (monuments):** sandstone `#e8cf9c` / `#b8925a`; deep sandstone `#cfb07a` / `#8f6b3c`; light sandstone `#f3e3b8` / `#c4a774`; brick course `#8f6b3c`; teal dome `#3fa8a0` / `#1f6b68`; tile cream `#f3e6c4` / `#c9b07a`; tile teal `#2f7f7a`; limestone `#f0e2bf` / `#c4a774`; limestone joint `#8f7a52`; palm `#7fb356` / `#3f6b2a`; date `#8a5226` / `#4a2a10`; reed `#c9b35e` / `#7c6a2c`; pool `#8fd3e6` / `#2c6f91`; doorway dark `#2a1a10`.
- **Shared palette:** gold `#f7cf45` / `#c28a1c` (finials, nuggets, veins); rock `#b9ad98` / `#82765f`; stone `#e2d3ae` / `#b3a07a`; wood `#bc7a3c` / `#84491f`; water `#e9fbff` / `#7fc3d9`; sparkle highlights pure white.
- **Representation (hard rule):** no people, figures or faces on monuments. No calligraphy or script of any kind. The mosque uses plain geometric tile bands (lozenges) only. Ruin is weathered stone, never mocked.
- **Adding a monument:** add a function returning `{ svg, W, H, ax, ay }` in the monuments block, register it in `POINTS`, and run the generator. Do not hand-edit PNGs or the manifest.

## Sprite additions (polish pass)
All generated by `tools/assets/src/toon/gen.mjs` (`pnpm --filter @hoj/assets build`); all listed in `apps/client/public/assets/toon/manifest.json`. Existing names, canvas sizes and anchors are unchanged; only the art of existing units/buildings was revised.

**Revised art (same names):** infantry has a bigger round team-colour shield; spearman has a dark team tunic, bigger blade and a team pennant under the blade; settler carries a bright wicker basket; archer has a larger quiver with bright fletching; knight rides a dapple-grey horse (cavalry stays chestnut); mangonel has a boulder pile at the rear. Buildings: barracks (pointed pavilion roof, weapon rack, tent), stable (gambrel hay roof, horse over a rail), workshop (mono-pitch roof, cogs, hoist beam), dock (quay bollards and mooring rope), archerTower (corbels, hanging shield), watchtower (bell), citadel (paved forecourt, tile frieze, dome flags). Note: the barracks, stable and workshop ridge flags moved (stable flag on the ridge right of centre, workshop flag on the high right edge, barracks has none; the peak carries a gold finial).

### Commander sprite sets: `hero_<id>`
Names: `hero_salahuddin`, `hero_ertugrul`, `hero_harun`, `hero_baybars` (cavalry body), `hero_suleiman`, `hero_ibnTaymiyyah` (infantry body), `hero_nizam`, `hero_alpArslan`, `hero_umarMukhtar` (archer body). Files `hero_<id>_<south|east|north>_<team>.png`, exactly like `hero_agent`: same manifest `units` entry shape, same frame layout (idle 2, walk 8, attack 6, die 6), west is mirrored by the game. Frame size and anchor equal the body kind: infantry/archer 64x64 anchor (32,58); cavalry 112x80 anchor (56,72). Use as the commander's sprite (the game scales heroes 1.3x as for the agent). Accents: cape colour (fixed per commander, team-colour hem trim), helm or headwrap silhouette (spike, felt cap with feather, tall black turban, plume, large turban, white turban, tall hat, fur helm, white wrap), mount colour and trappings for cavalry, a staff instead of sword and no shield for Ibn Taymiyyah, a bow slung on the back for Ertugrul. Faces are the same small flat dot faces as other units; no emblems with figures, no text.

### Construction, damage and rubble overlays
Transparent PNGs at 2x (manifest `overlays`, 1x sizes below), team-neutral. Draw them at the building's anchor position, same as the building sprite of that footprint (so `x = bx - ax`, `y = by - ay` in 1x px).

| footprint | w x h | anchor (ax, ay) | matching building sprites |
| --- | --- | --- | --- |
| 1x1 | 48 x 84 | (22, 76) | archerTower |
| 2x2 | 84 x 80 | (42, 70) | barracks, stable, workshop, dock, goldMine |
| 3x3 | 140 x 150 | (70, 140) | citadel |

- `scaffold_1x1`, `scaffold_2x2`, `scaffold_3x3`: wooden poles, planks, braces and a ladder. Draw over the half-built building (building sprite at partial alpha or cropped by progress, scaffold on top at full alpha); remove on completion. Watchtower and palisade (other sizes) can use `scaffold_1x1`, centred on their anchor.
- `damage1_<fp>` (light: a few cracks, faint soot) and `damage2_<fp>` (heavy: many cracks, big scorch marks, missing masonry chips): draw over the finished building, `damage1` below about 66% HP and `damage2` below about 33%. Neutral dark marks; they read on stone and timber alike.
- `rubble_1x1`, `rubble_2x2`, `rubble_3x3`: stones, broken beams, charred ground patch with a ground shadow; same canvas and anchor as the building, swap in place when the building is destroyed (or fade the building out and fade the rubble in).
