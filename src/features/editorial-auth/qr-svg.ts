// Gerador local de QR Code (ISO/IEC 18004, modo Byte, correção de erro nível M, versões 1..10).
// Renderiza SVG diretamente no cliente sem enviar o segredo TOTP para serviços externos.

interface VersionSpec {
  version: number;
  dataCodewords: number;
  ecPerBlock: number;
  group1Blocks: number;
  group1Data: number;
  group2Blocks: number;
  group2Data: number;
  alignments: readonly number[];
}

const VERSION_SPECS_M: readonly VersionSpec[] = [
  {
    version: 1,
    dataCodewords: 16,
    ecPerBlock: 10,
    group1Blocks: 1,
    group1Data: 16,
    group2Blocks: 0,
    group2Data: 0,
    alignments: [],
  },
  {
    version: 2,
    dataCodewords: 28,
    ecPerBlock: 16,
    group1Blocks: 1,
    group1Data: 28,
    group2Blocks: 0,
    group2Data: 0,
    alignments: [6, 18],
  },
  {
    version: 3,
    dataCodewords: 44,
    ecPerBlock: 26,
    group1Blocks: 1,
    group1Data: 44,
    group2Blocks: 0,
    group2Data: 0,
    alignments: [6, 22],
  },
  {
    version: 4,
    dataCodewords: 64,
    ecPerBlock: 18,
    group1Blocks: 2,
    group1Data: 32,
    group2Blocks: 0,
    group2Data: 0,
    alignments: [6, 26],
  },
  {
    version: 5,
    dataCodewords: 86,
    ecPerBlock: 24,
    group1Blocks: 2,
    group1Data: 43,
    group2Blocks: 0,
    group2Data: 0,
    alignments: [6, 30],
  },
  {
    version: 6,
    dataCodewords: 108,
    ecPerBlock: 16,
    group1Blocks: 4,
    group1Data: 27,
    group2Blocks: 0,
    group2Data: 0,
    alignments: [6, 34],
  },
  {
    version: 7,
    dataCodewords: 124,
    ecPerBlock: 18,
    group1Blocks: 4,
    group1Data: 31,
    group2Blocks: 0,
    group2Data: 0,
    alignments: [6, 22, 38],
  },
  {
    version: 8,
    dataCodewords: 154,
    ecPerBlock: 22,
    group1Blocks: 2,
    group1Data: 38,
    group2Blocks: 2,
    group2Data: 39,
    alignments: [6, 24, 42],
  },
  {
    version: 9,
    dataCodewords: 182,
    ecPerBlock: 22,
    group1Blocks: 3,
    group1Data: 36,
    group2Blocks: 2,
    group2Data: 37,
    alignments: [6, 26, 46],
  },
  {
    version: 10,
    dataCodewords: 216,
    ecPerBlock: 26,
    group1Blocks: 4,
    group1Data: 43,
    group2Blocks: 1,
    group2Data: 44,
    alignments: [6, 28, 50],
  },
];

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function reedSolomonGenerator(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i += 1) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function reedSolomonRemainder(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = reedSolomonGenerator(ecCount);
  const remainder = new Uint8Array(ecCount);
  for (const byte of data) {
    const factor = byte ^ remainder[0];
    remainder.copyWithin(0, 1);
    remainder[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let i = 0; i < ecCount; i += 1) {
        remainder[i] ^= gfMul(gen[i + 1], factor);
      }
    }
  }
  return remainder;
}

function selectVersion(byteLength: number): VersionSpec {
  for (const spec of VERSION_SPECS_M) {
    const countBits = spec.version <= 9 ? 8 : 16;
    const capacityBits = spec.dataCodewords * 8 - 4 - countBits;
    if (byteLength * 8 <= capacityBits) {
      return spec;
    }
  }
  throw new Error("Conteúdo excede a capacidade suportada pelo QR Code local.");
}

function encodeDataCodewords(payload: Uint8Array, spec: VersionSpec): Uint8Array {
  const bits: number[] = [];
  const pushBits = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i -= 1) {
      bits.push((value >>> i) & 1);
    }
  };

  // Byte mode indicator (0100)
  pushBits(0b0100, 4);
  pushBits(payload.length, spec.version <= 9 ? 8 : 16);
  for (const byte of payload) {
    pushBits(byte, 8);
  }

  const totalDataBits = spec.dataCodewords * 8;
  const terminatorLen = Math.min(4, totalDataBits - bits.length);
  pushBits(0, terminatorLen);

  while (bits.length % 8 !== 0) bits.push(0);

  const codewords = new Uint8Array(spec.dataCodewords);
  let byteIndex = 0;
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let bit = 0; bit < 8; bit += 1) {
      byte = (byte << 1) | bits[i + bit];
    }
    codewords[byteIndex] = byte;
    byteIndex += 1;
  }

  const padBytes = [0xec, 0x11];
  let padIndex = 0;
  while (byteIndex < spec.dataCodewords) {
    codewords[byteIndex] = padBytes[padIndex % 2];
    byteIndex += 1;
    padIndex += 1;
  }

  return codewords;
}

function buildFinalCodewords(dataCodewords: Uint8Array, spec: VersionSpec): Uint8Array {
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;

  for (let b = 0; b < spec.group1Blocks; b += 1) {
    const block = dataCodewords.slice(offset, offset + spec.group1Data);
    offset += spec.group1Data;
    dataBlocks.push(block);
    ecBlocks.push(reedSolomonRemainder(block, spec.ecPerBlock));
  }

  for (let b = 0; b < spec.group2Blocks; b += 1) {
    const block = dataCodewords.slice(offset, offset + spec.group2Data);
    offset += spec.group2Data;
    dataBlocks.push(block);
    ecBlocks.push(reedSolomonRemainder(block, spec.ecPerBlock));
  }

  const maxDataLen = Math.max(spec.group1Data, spec.group2Data);
  const totalBlocks = spec.group1Blocks + spec.group2Blocks;
  const result = new Uint8Array(spec.dataCodewords + totalBlocks * spec.ecPerBlock);
  let out = 0;

  for (let i = 0; i < maxDataLen; i += 1) {
    for (const block of dataBlocks) {
      if (i < block.length) {
        result[out] = block[i];
        out += 1;
      }
    }
  }

  for (let i = 0; i < spec.ecPerBlock; i += 1) {
    for (const ec of ecBlocks) {
      result[out] = ec[i];
      out += 1;
    }
  }

  return result;
}

function computeFormatBits(mask: number): number {
  // ECC Level M = 00
  const data = (0b00 << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i += 1) {
    rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function computeVersionBits(version: number): number {
  let rem = version;
  for (let i = 0; i < 12; i += 1) {
    rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
  }
  return (version << 12) | rem;
}

function maskCondition(mask: number, row: number, col: number): boolean {
  switch (mask) {
    case 0:
      return (row + col) % 2 === 0;
    case 1:
      return row % 2 === 0;
    case 2:
      return col % 3 === 0;
    case 3:
      return (row + col) % 3 === 0;
    case 4:
      return (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0;
    case 5:
      return ((row * col) % 2) + ((row * col) % 3) === 0;
    case 6:
      return (((row * col) % 2) + ((row * col) % 3)) % 2 === 0;
    case 7:
      return (((row + col) % 2) + ((row * col) % 3)) % 2 === 0;
    default:
      return false;
  }
}

function createBaseMatrix(spec: VersionSpec): { modules: boolean[][]; isFunction: boolean[][] } {
  const size = spec.version * 4 + 17;
  const modules = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const isFunction = Array.from({ length: size }, () => Array<boolean>(size).fill(false));

  const setFunc = (row: number, col: number, dark: boolean) => {
    if (row < 0 || row >= size || col < 0 || col >= size) return;
    modules[row][col] = dark;
    isFunction[row][col] = true;
  };

  // Finder patterns + separators
  const drawFinder = (centerRow: number, centerCol: number) => {
    for (let dr = -4; dr <= 4; dr += 1) {
      for (let dc = -4; dc <= 4; dc += 1) {
        const dist = Math.max(Math.abs(dr), Math.abs(dc));
        setFunc(centerRow + dr, centerCol + dc, dist !== 2 && dist !== 4);
      }
    }
  };
  drawFinder(3, 3);
  drawFinder(3, size - 4);
  drawFinder(size - 4, 3);

  // Timing patterns
  for (let i = 0; i < size; i += 1) {
    if (!isFunction[6][i]) setFunc(6, i, i % 2 === 0);
    if (!isFunction[i][6]) setFunc(i, 6, i % 2 === 0);
  }

  // Alignment patterns
  const centers = spec.alignments;
  for (let i = 0; i < centers.length; i += 1) {
    for (let j = 0; j < centers.length; j += 1) {
      const isCorner =
        (i === 0 && j === 0) ||
        (i === 0 && j === centers.length - 1) ||
        (i === centers.length - 1 && j === 0);
      if (isCorner) continue;
      const r = centers[i];
      const c = centers[j];
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          setFunc(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
        }
      }
    }
  }

  // Dark module + format reservation
  for (let i = 0; i <= 8; i += 1) {
    if (i !== 6) {
      setFunc(8, i, false);
      setFunc(i, 8, false);
    }
  }
  for (let i = 0; i < 8; i += 1) {
    setFunc(8, size - 1 - i, false);
  }
  for (let i = 0; i < 7; i += 1) {
    setFunc(size - 1 - i, 8, false);
  }
  setFunc(size - 8, 8, true);

  // Version info (v >= 7)
  if (spec.version >= 7) {
    const bits = computeVersionBits(spec.version);
    for (let i = 0; i < 18; i += 1) {
      const dark = ((bits >>> i) & 1) === 1;
      const row = Math.floor(i / 3);
      const col = size - 11 + (i % 3);
      setFunc(row, col, dark);
      setFunc(col, row, dark);
    }
  }

  return { modules, isFunction };
}

function drawFormatBits(modules: boolean[][], mask: number): void {
  const size = modules.length;
  const bits = computeFormatBits(mask);

  for (let i = 0; i <= 5; i += 1) {
    modules[8][i] = ((bits >>> i) & 1) === 1;
  }
  modules[8][7] = ((bits >>> 6) & 1) === 1;
  modules[8][8] = ((bits >>> 7) & 1) === 1;
  modules[7][8] = ((bits >>> 8) & 1) === 1;
  for (let i = 9; i < 15; i += 1) {
    modules[14 - i][8] = ((bits >>> i) & 1) === 1;
  }

  for (let i = 0; i < 8; i += 1) {
    modules[8][size - 1 - i] = ((bits >>> i) & 1) === 1;
  }
  for (let i = 8; i < 15; i += 1) {
    modules[size - 15 + i][8] = ((bits >>> i) & 1) === 1;
  }
  modules[size - 8][8] = true;
}

function placeCodewords(
  modules: boolean[][],
  isFunction: boolean[][],
  codewords: Uint8Array,
): void {
  const size = modules.length;
  let bitIndex = 0;
  const totalBits = codewords.length * 8;

  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert += 1) {
      const upward = ((right + 1) & 2) === 0;
      const row = upward ? size - 1 - vert : vert;
      for (let j = 0; j < 2; j += 1) {
        const col = right - j;
        if (isFunction[row][col]) continue;
        let dark = false;
        if (bitIndex < totalBits) {
          dark = ((codewords[bitIndex >>> 3] >>> (7 - (bitIndex & 7))) & 1) === 1;
          bitIndex += 1;
        }
        modules[row][col] = dark;
      }
    }
  }
}

function penaltyScore(modules: boolean[][]): number {
  const size = modules.length;
  let score = 0;

  // Rule 1: adjacent runs of same color
  for (let r = 0; r < size; r += 1) {
    let runColor = modules[r][0];
    let runLen = 1;
    for (let c = 1; c < size; c += 1) {
      if (modules[r][c] === runColor) {
        runLen += 1;
      } else {
        if (runLen >= 5) score += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) score += 3 + (runLen - 5);
  }

  for (let c = 0; c < size; c += 1) {
    let runColor = modules[0][c];
    let runLen = 1;
    for (let r = 1; r < size; r += 1) {
      if (modules[r][c] === runColor) {
        runLen += 1;
      } else {
        if (runLen >= 5) score += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) score += 3 + (runLen - 5);
  }

  // Rule 2: 2x2 blocks
  for (let r = 0; r < size - 1; r += 1) {
    for (let c = 0; c < size - 1; c += 1) {
      const color = modules[r][c];
      if (
        color === modules[r][c + 1] &&
        color === modules[r + 1][c] &&
        color === modules[r + 1][c + 1]
      ) {
        score += 3;
      }
    }
  }

  // Rule 3: finder-like patterns
  const matchPattern = (line: boolean[], i: number): boolean => {
    const p1 = [true, false, true, true, true, false, true, false, false, false, false];
    const p2 = [false, false, false, false, true, false, true, true, true, false, true];
    let m1 = true;
    let m2 = true;
    for (let k = 0; k < 11; k += 1) {
      if (line[i + k] !== p1[k]) m1 = false;
      if (line[i + k] !== p2[k]) m2 = false;
    }
    return m1 || m2;
  };

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c <= size - 11; c += 1) {
      if (matchPattern(modules[r], c)) score += 40;
    }
  }

  const colLine = Array<boolean>(size).fill(false);
  for (let c = 0; c < size; c += 1) {
    for (let r = 0; r < size; r += 1) colLine[r] = modules[r][c];
    for (let r = 0; r <= size - 11; r += 1) {
      if (matchPattern(colLine, r)) score += 40;
    }
  }

  // Rule 4: dark ratio balance
  let darkCount = 0;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (modules[r][c]) darkCount += 1;
    }
  }
  const total = size * size;
  const k = Math.ceil(Math.abs(darkCount * 20 - total * 10) / total) - 1;
  score += Math.max(0, k) * 10;

  return score;
}

export interface QrMatrix {
  version: number;
  size: number;
  modules: boolean[][];
}

export function generateQrMatrix(text: string): QrMatrix {
  const payload = new TextEncoder().encode(text);
  const spec = selectVersion(payload.length);
  const dataCodewords = encodeDataCodewords(payload, spec);
  const finalCodewords = buildFinalCodewords(dataCodewords, spec);
  const { modules: baseModules, isFunction } = createBaseMatrix(spec);
  placeCodewords(baseModules, isFunction, finalCodewords);

  const size = baseModules.length;
  let bestMask = 0;
  let bestScore = Number.POSITIVE_INFINITY;
  let bestModules = baseModules;

  for (let mask = 0; mask < 8; mask += 1) {
    const candidate = baseModules.map((row, r) =>
      row.map((val, c) => (!isFunction[r][c] && maskCondition(mask, r, c) ? !val : val)),
    );
    drawFormatBits(candidate, mask);
    const score = penaltyScore(candidate);
    if (score < bestScore) {
      bestScore = score;
      bestMask = mask;
      bestModules = candidate;
    }
  }

  drawFormatBits(bestModules, bestMask);
  return { version: spec.version, size, modules: bestModules };
}

export function buildQrSvgPath(
  matrix: QrMatrix,
  quietZone = 4,
): {
  viewBoxSize: number;
  pathData: string;
} {
  const parts: string[] = [];
  for (let r = 0; r < matrix.size; r += 1) {
    for (let c = 0; c < matrix.size; c += 1) {
      if (matrix.modules[r][c]) {
        parts.push(`M${c + quietZone},${r + quietZone}h1v1h-1z`);
      }
    }
  }
  return {
    viewBoxSize: matrix.size + quietZone * 2,
    pathData: parts.join(""),
  };
}
