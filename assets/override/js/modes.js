/* What every button shows: where the camera looks from (radians), the box it has to see (mm), the clip and how it repeats. */
const TURNS = 3;                                              // of the wheels until every hole stands as at the start
const only = (sub) => (part) => part.sub === sub;

export const MODES = {
  whole: { az: 0.72, el: 0.17, at: [0, 0, 175], box: [600, 560] },
  drive: { az: -0.98, el: 0.36, at: [0, 0, 62], box: [470, 330], through: true, keeps: (part, axle) => axle?.[2] === "drive", moves: "drive", length: TURNS, speed: 0.3, again: "wrap", loop: 0 },
  lift: { az: 0.95, el: 0.08, at: [0, 0, 610], box: [820, 1420], keeps: only("lift"), moves: "clip", clip: "lift", speed: 0.8, again: "back", back: 1 },
  claw: { az: 1.32, el: 0.16, at: [0, 0, 300], box: [820, 760], keeps: only("claw"), moves: "clip", clip: "claw", speed: 0.75, again: "wrap" },
  toggle: { az: -0.62, el: 0.36, at: [-70, -130, 230], box: [900, 620], keeps: only("toggle"), moves: "clip", clip: "toggle", speed: 1, again: "wrap", loop: 0 },
  apart: { az: 0.66, el: 0.26, at: [0, 0, 175], box: [600, 560], far: { at: [0, -70, 290], box: [1500, 1080] }, moves: "apart", length: 1, speed: 0.3, again: "stop" },
};
export const REST = 0.5;                                      // s at the end of a move before it goes on
