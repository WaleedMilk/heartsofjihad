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
