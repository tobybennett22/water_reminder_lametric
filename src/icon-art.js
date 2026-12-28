/**
 * 8×8 pixel-art frames for the water reminder icons.
 * Each string is one row; characters map through the icon palette.
 */

export const FILL_PALETTE = [
  [0, 0, 0],
  [56, 132, 176],
  [0, 132, 255],
  [0, 220, 255],
  [230, 250, 255],
  [0, 72, 188],
  [120, 236, 255],
];

export const DROP_PALETTE = [
  [0, 0, 0],
  [0, 92, 220],
  [0, 168, 255],
  [80, 220, 255],
  [230, 250, 255],
];

export const QUIET_PALETTE = [
  [0, 0, 0],
  [24, 56, 96],
  [36, 84, 140],
  [56, 110, 168],
  [96, 90, 58],
];

const FILL_CHARS = {
  ".": 0,
  G: 1,
  B: 2,
  C: 3,
  W: 4,
  D: 5,
  S: 6,
};

const DROP_CHARS = {
  ".": 0,
  B: 1,
  C: 2,
  S: 3,
  W: 4,
};

const QUIET_CHARS = {
  ".": 0,
  D: 1,
  B: 2,
  C: 3,
  M: 4,
};

export function rowsToIndices(rows, charMap) {
  if (rows.length !== 8) throw new Error("Icon art must have 8 rows");
  const indices = [];
  for (const row of rows) {
    if (row.length !== 8) throw new Error(`Icon row must be 8 pixels: ${row}`);
    for (const ch of row) {
      if (!(ch in charMap)) throw new Error(`Unknown pixel '${ch}'`);
      indices.push(charMap[ch]);
    }
  }
  return indices;
}

export const WATER_FILL_ROWS = [
  [
    "...CC...",
    "..CCCC..",
    "...CC...",
    "........",
    ".G....G.",
    ".G....G.",
    ".G....G.",
    ".GGGGGG.",
  ],
  [
    "........",
    "...CC...",
    "..CCCC..",
    "...CC...",
    ".G....G.",
    ".G....G.",
    ".G....G.",
    ".GGGGGG.",
  ],
  [
    "........",
    "........",
    "...CC...",
    "..CCCC..",
    ".G.CC.G.",
    ".G....G.",
    ".G....G.",
    ".GGGGGG.",
  ],
  [
    "........",
    "........",
    "........",
    "...WW...",
    ".G.CC.G.",
    ".G.BB.G.",
    ".GBBBBG.",
    ".GGGGGG.",
  ],
  [
    "........",
    "........",
    "........",
    ".G....G.",
    ".G.BB.G.",
    ".GBBBBG.",
    ".GBBBBG.",
    ".GGGGGG.",
  ],
  [
    "........",
    "........",
    ".G....G.",
    ".G.SS.G.",
    ".GBBBBG.",
    ".GBBBBG.",
    ".GBBBBG.",
    ".GGGGGG.",
  ],
  [
    "........",
    ".G....G.",
    ".G.WW.G.",
    ".GCCCCG.",
    ".GBBBBG.",
    ".GBBBBG.",
    ".GBBBBG.",
    ".GGGGGG.",
  ],
  [
    "........",
    ".G....G.",
    ".GWW..G.",
    ".GCCCCG.",
    ".GSBBBG.",
    ".GBBBBG.",
    ".GBBBBG.",
    ".GGGGGG.",
  ],
];

export const WATER_DROP_ROWS = [
  [
    "...BB...",
    "..BCCB..",
    ".BCCCCB.",
    ".BCCWCB.",
    ".BCCCCB.",
    "..BCCB..",
    "...BB...",
    "........",
  ],
  [
    "........",
    "...BB...",
    "..BCCB..",
    ".BCCWCB.",
    ".BCCCCB.",
    "..BCCB..",
    "...BB...",
    "........",
  ],
  [
    "...BB..W",
    "..BCCB..",
    ".BCCCCB.",
    ".BCWWCB.",
    ".BCCCCB.",
    "..BCCB..",
    "...BB...",
    "........",
  ],
];

export const WATER_QUIET_ROWS = [
  [
    ".....MM.",
    "...D.M..",
    "..DBBD..",
    "..DBCD..",
    "...DD...",
    "........",
    "........",
    "........",
  ],
  [
    ".....MM.",
    "...D.M..",
    "..DBBD..",
    "..DBBD..",
    "...DD...",
    "........",
    "........",
    "........",
  ],
];

export const WATER_EMPTY_ROWS = [
  [
    "...BB...",
    "..B..B..",
    ".B....B.",
    ".B....B.",
    ".B....B.",
    "..B..B..",
    "...BB...",
    "........",
  ],
];

export const WATER_LOW_ROWS = [
  [
    "...BB...",
    "..B..B..",
    ".B....B.",
    ".B....B.",
    ".B.CC.B.",
    "..BCCB..",
    "...BB...",
    "........",
  ],
];

export const WATER_MID_ROWS = [
  [
    "...BB...",
    "..B..B..",
    ".B....B.",
    ".BCCCCB.",
    ".BCCCCB.",
    "..BCCB..",
    "...BB...",
    "........",
  ],
];

export const WATER_HIGH_ROWS = [
  [
    "...BB...",
    "..BCCB..",
    ".BCCCCB.",
    ".BCCWCB.",
    ".BCCCCB.",
    "..BCCB..",
    "...BB...",
    "........",
  ],
];

export const WATER_GOAL_ROWS = [
  [
    "...BB..W",
    "..BCCB..",
    ".BCCCCB.",
    ".BCWWCB.",
    ".BCCCCB.",
    "..BCCB..",
    "...BB...",
    "........",
  ],
  [
    "...BB...",
    "..BCCB.W",
    ".BCCCCB.",
    ".BCWWCB.",
    ".BCCCCB.",
    "..BCCB..",
    "...BB...",
    "........",
  ],
];

export function waterFillFrames() {
  return WATER_FILL_ROWS.map((rows) => rowsToIndices(rows, FILL_CHARS));
}

export function waterDropFrames() {
  return WATER_DROP_ROWS.map((rows) => rowsToIndices(rows, DROP_CHARS));
}

export function waterQuietFrames() {
  return WATER_QUIET_ROWS.map((rows) => rowsToIndices(rows, QUIET_CHARS));
}

export function waterEmptyFrames() {
  return WATER_EMPTY_ROWS.map((rows) => rowsToIndices(rows, DROP_CHARS));
}

export function waterLowFrames() {
  return WATER_LOW_ROWS.map((rows) => rowsToIndices(rows, DROP_CHARS));
}

export function waterMidFrames() {
  return WATER_MID_ROWS.map((rows) => rowsToIndices(rows, DROP_CHARS));
}

export function waterHighFrames() {
  return WATER_HIGH_ROWS.map((rows) => rowsToIndices(rows, DROP_CHARS));
}

export function waterGoalFrames() {
  return WATER_GOAL_ROWS.map((rows) => rowsToIndices(rows, DROP_CHARS));
}
