import { attach, box, cone, cyl, humanoid, keys, sphere, STD_MATS, v, wedge, type Part, type Pose, type UnitModel } from "../model/kit";

/** Mounted lancer: a brown horse with a team-coloured saddle blanket and a rider with a pennant lance. */
const mats = { ...STD_MATS, horse: { color: "#7a4a2a" }, horseDark: { color: "#4a2c18" }, mane: { color: "#2b1a10" }, blanket: { color: "#ffffff", team: true } };

const leg = (name: string, x: number, y: number): Part => ({
  name, pos: [x, y, 0.88],
  faces: cyl(0.075, 0.06, 0.45, [0, 0, -0.22], "horse", 6, false),
  children: [{
    name: name + "K", pos: [0, 0, -0.45],
    faces: cyl(0.055, 0.045, 0.43, [0, 0, -0.21], "horse", 6, false),
    children: [{ faces: box([0.1, 0.14, 0.07], [0, 0.02, -0.43], "horseDark") }],
  }],
});

const horse: Part = {
  name: "horse",
  children: [
    leg("flR", 0.14, 0.5), leg("flL", -0.14, 0.5), leg("blR", 0.14, -0.5), leg("blL", -0.14, -0.5),
    {
      name: "body", pos: [0, 0, 0.98],
      faces: [...box([0.44, 1.25, 0.42], [0, 0, 0], "horse"), ...sphere(0.26, [0, -0.62, 0.02], "horse", 6, 3), ...sphere(0.27, [0, 0.58, 0.05], "horse", 6, 3)],
      children: [
        { faces: [...box([0.5, 0.62, 0.05], [0, -0.05, 0.22], "blanket"), ...box([0.5, 0.05, 0.3], [0, -0.35, 0.1], "blanket"), ...box([0.5, 0.05, 0.3], [0, 0.25, 0.1], "blanket")] },
        { name: "tail", pos: [0, -0.8, 0.15], rot: [-35, 0, 0], faces: cone(0.07, 0.5, [0, 0, -0.22], "mane", 5) },
        {
          name: "neck", pos: [0, 0.55, 0.15], rot: [-40, 0, 0],
          faces: box([0.22, 0.24, 0.55], [0, 0, 0.25], "horse"),
          children: [{
            name: "headH", pos: [0, 0, 0.55], rot: [75, 0, 0],
            faces: [...box([0.2, 0.2, 0.42], [0, 0, 0.12], "horse"), ...box([0.14, 0.18, 0.2], [0, 0, 0.4], "horseDark"), ...cone(0.04, 0.12, [0.07, -0.04, -0.12], "horseDark", 4), ...cone(0.04, 0.12, [-0.07, -0.04, -0.12], "horseDark", 4)],
          }, { faces: box([0.07, 0.15, 0.5], [0, -0.14, 0.28], "mane") }],
        },
      ],
    },
  ],
};

const rider = humanoid({ tunic: "cloth", legs: "pants" });
rider.name = "rider";
rider.pos = [0, -0.05, 1.18];
attach(rider, "head", { faces: [...sphere(0.185, v(0, 0, 0.17), "metal", 6, 3, 0.8), ...cyl(0.19, 0.19, 0.05, v(0, 0, 0.1), "metalDark", 8), ...cone(0.04, 0.14, v(0, 0, 0.36), "team", 4)] });
// lance in the right hand: shaft, steel head and a team pennant
attach(rider, "handR", {
  rot: [-185, 0, 0],
  faces: [...cyl(0.03, 0.03, 1.4, v(0, 0, 0.3), "wood", 5, true), ...cone(0.05, 0.28, v(0, 0, 1.12), "metal", 4), ...wedge(0.02, 0.36, 0.2, v(0, 0, 0.9), "team")],
});
attach(rider, "elbowL", { pos: v(0.06, 0.05, -0.2), faces: cyl(0.24, 0.24, 0.04, v(0, 0, 0), "team", 8, true, "y") });

const sit = (extra: Pose = {}): Pose => ({ hipR: { rot: [78, 14, 0] }, hipL: { rot: [78, -14, 0] }, kneeR: { rot: [60, 0, 0] }, kneeL: { rot: [60, 0, 0] }, ...extra });
const gallop = (t: number): Pose => {
  const p = t * Math.PI * 2, s = (o: number): number => Math.sin(p + o);
  const reach = (o: number): number => 38 * s(o);
  const fold = (o: number): number => 25 + 40 * Math.max(0, Math.cos(p + o));
  return {
    flR: { rot: [reach(0), 0, 0] }, flL: { rot: [reach(0.5), 0, 0] }, blR: { rot: [reach(Math.PI), 0, 0] }, blL: { rot: [reach(Math.PI + 0.5), 0, 0] },
    flRK: { rot: [fold(0), 0, 0] }, flLK: { rot: [fold(0.5), 0, 0] }, blRK: { rot: [-fold(Math.PI) * 0.6, 0, 0] }, blLK: { rot: [-fold(Math.PI + 0.5) * 0.6, 0, 0] },
    body: { rot: [5 * s(0.6), 0, 0] }, neck: { rot: [-6 * s(1.4), 0, 0] }, tail: { rot: [-8 * s(0.6), 0, 0] },
    horse: { pos: [0, 0, 0.1 * Math.abs(s(0.3))] }, rider: { pos: [0, 0, 0.1 * Math.abs(s(0.3))] },
  };
};

export const cavalry: UnitModel = {
  kind: "unit", id: "unit_cavalry", frame: 192, scale: 44, feet: 0.7, root: { name: "root", children: [horse, rider] },
  mats,
  shadow: { rx: 0.45, ry: 0.85 },
  poses: {
    idle: (t) => ({ ...sit({ shoulderR: { rot: [55, 0, 0] }, shoulderL: { rot: [30, 0, 0] }, elbowR: { rot: [40, 0, 0] } }), neck: { rot: [-4 * Math.sin(t * 6.28), 0, 0] } }),
    walk: (t) => ({ ...gallop(t), ...sit({ shoulderR: { rot: [55, 0, 0] }, shoulderL: { rot: [30, 0, 0] }, elbowR: { rot: [40, 0, 0] }, rider: { pos: [0, 0, 0.1 * Math.abs(Math.sin(t * 6.28 + 0.3))] }, torso: { rot: [6, 0, 0] } }) }),
    attack: (t) => {
      const f = keys(t, [[0, 0], [0.3, -0.5], [0.55, 1], [0.8, 0.5], [1, 0]]);
      return { ...sit({ shoulderR: { rot: [55 + 25 * f, 0, 0] }, elbowR: { rot: [40 - 35 * Math.max(0, f), 0, 0] }, shoulderL: { rot: [30, 0, 0] }, torso: { rot: [0, 0, 10 * f] }, rider: { pos: [0, 0.12 * f, 0] } }), flR: { rot: [keys(t, [[0, 0], [0.4, 55], [0.7, 20], [1, 0]]), 0, 0] }, flRK: { rot: [keys(t, [[0, 0], [0.4, 60], [1, 0]]), 0, 0] }, flL: { rot: [keys(t, [[0, 0], [0.45, 50], [0.75, 15], [1, 0]]), 0, 0] }, flLK: { rot: [keys(t, [[0, 0], [0.45, 60], [1, 0]]), 0, 0] }, body: { rot: [keys(t, [[0, 0], [0.4, -14], [1, 0]]), 0, 0] } };
    },
    die: (t) => {
      const fall = keys(t, [[0, 0], [0.6, 1], [1, 1]]);
      return { ...sit(), horse: { rot: [0, 80 * fall, 0], pos: [0, 0, -0.3 * fall] }, rider: { rot: [0, 80 * fall, 0], pos: [0, 0.15 * fall, -0.35 * fall] }, shoulderR: { rot: [-30 * fall, 0, 30 * fall] }, shoulderL: { rot: [-20 * fall, 0, -30 * fall] }, neck: { rot: [-30 * fall, 0, 0] } };
    },
  },
};
