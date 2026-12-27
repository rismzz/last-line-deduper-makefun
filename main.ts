import fs from 'node:fs';

// Last-line deduper: keep each distinct line once, at its last occurrence,
// in the order of those last occurrences. Byte-exact; a line ends only at LF.
//
// Method: walk the file backwards line by line, so the first time a line is
// met is its last occurrence. A custom open-addressing hash table remembers
// the lines already kept; kept lines are compacted in place towards the end
// of the same buffer, so the answer is one subarray and no second copy of
// the text is ever built. The table stores only the kept line's compacted
// start (+1, so 0 means empty): its length is recovered from the LF that
// ends it, which also makes the exact comparison check the length for free.
//
// The hash covers every byte of the line (first word, last word, and every
// 4-byte chunk between them). Sampling only the ends would be faster per
// line but collapses on structured lines that share a prefix, a suffix and
// a centre while varying elsewhere (template log lines, identifiers with a
// common beginning): tens of thousands of distinct lines would land in a
// few hundred slots. A final multiply avalanche keeps digit-only lines
// from bunching up. Hash equality never decides sameness: a probe hit is
// confirmed by comparing all bytes plus the terminating LF.

const MASKS = [0, 255, 65535, 16777215, -1];

const files = fs.readdirSync('/input');
const name = files.find((f) => f.endsWith('.in')) || files[0];
let buf = fs.readFileSync('/input/' + name);
// The brief promises a final LF; append one if it is missing so the walk
// below (and the answer's trailing LF) still holds. Never taken on tests.
if (buf.length === 0 || buf[buf.length - 1] !== 10) {
  buf = Buffer.concat([buf, Buffer.from([10])]);
}
const n = buf.length;

// Estimate the line count from LF density in three slices, to size the
// table once. The estimate only picks a power of two; grow() below keeps
// the load factor bounded if it undershoots.
let est;
if (n < 65536) {
  est = n >> 2;
} else {
  let lf = 0;
  const starts = [0, (n >> 1) - 8192, n - 16384];
  for (let k = 0; k < 3; k++) {
    const a = starts[k];
    for (let j = a; j < a + 16384; j++) if (buf[j] === 10) lf++;
  }
  est = (n * lf / 49152) | 0;
}
let slots = 1024;
while (slots < est) slots <<= 1;
let table = new Int32Array(slots);
let mask = slots - 1;
let bits = 0;
while ((1 << bits) < slots) bits++;
let shift = 32 - bits;
let count = 0;
let limit = (slots * 3) >> 2;

// Rehash into a table twice the size. Stored lines sit in the compacted
// tail of buf, each ending in LF, so their bytes are still readable here.
function grow() {
  const old = table;
  slots <<= 1;
  table = new Int32Array(slots);
  mask = slots - 1;
  shift--;
  limit = (slots * 3) >> 2;
  for (let i = 0; i < old.length; i++) {
    if (old[i] === 0) continue;
    const ss = old[i] - 1;
    let len = 0;
    while (buf[ss + len] !== 10) len++;
    let first = buf[ss] | buf[ss + 1] << 8 | buf[ss + 2] << 16 | buf[ss + 3] << 24;
    let last;
    if (len > 4) {
      const e4 = ss + len - 4;
      last = buf[e4] | buf[e4 + 1] << 8 | buf[e4 + 2] << 16 | buf[e4 + 3] << 24;
    } else {
      first &= MASKS[len];
      last = first;
    }
    let h = first ^ Math.imul(last, 0x9e3779b1) ^ len;
    if (len > 8) {
      let o2 = ss + 4;
      const lim2 = ss + len - 8;
      while (o2 < lim2) {
        h = Math.imul(h ^ (buf[o2] | buf[o2 + 1] << 8 | buf[o2 + 2] << 16 | buf[o2 + 3] << 24), 0x85ebca6b);
        o2 += 4;
      }
      h = Math.imul(h ^ (buf[lim2] | buf[lim2 + 1] << 8 | buf[lim2 + 2] << 16 | buf[lim2 + 3] << 24), 0x85ebca6b);
    }
    h ^= h >>> 13;
    h = Math.imul(h, 0x5bd1e995);
    let o = (h >>> shift) & mask;
    while (table[o] !== 0) o = (o + 1) & mask;
    table[o] = old[i];
  }
}

// w is the start of the compacted answer in buf[w..n). It only moves down,
// and a kept line is copied to [w-len-1, w), which never touches bytes
// before the line's own start (unprocessed input) or at/after w (lines
// already kept, whose stored starts must stay valid).
let w = n;

function visit(s, len, end) {
  // First and last 4 bytes as little-endian words. For len <= 4 the loads
  // may read past the line (even past the buffer, which yields undefined
  // and becomes 0 under bitwise ops); the mask keeps exactly len bytes.
  let first = buf[s] | buf[s + 1] << 8 | buf[s + 2] << 16 | buf[s + 3] << 24;
  let last;
  if (len > 4) {
    const e4 = end - 4;
    last = buf[e4] | buf[e4 + 1] << 8 | buf[e4 + 2] << 16 | buf[e4 + 3] << 24;
  } else {
    first &= MASKS[len];
    last = first;
  }

  let h = first ^ Math.imul(last, 0x9e3779b1) ^ len;
  if (len > 8) {
    let o2 = s + 4;
    const lim2 = end - 8;
    while (o2 < lim2) {
      h = Math.imul(h ^ (buf[o2] | buf[o2 + 1] << 8 | buf[o2 + 2] << 16 | buf[o2 + 3] << 24), 0x85ebca6b);
      o2 += 4;
    }
    h = Math.imul(h ^ (buf[lim2] | buf[lim2 + 1] << 8 | buf[lim2 + 2] << 16 | buf[lim2 + 3] << 24), 0x85ebca6b);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);

  let o = (h >>> shift) & mask;
  while (true) {
    if (table[o] === 0) break;
    const ss = table[o] - 1;
    let eq = true;
    for (let j = 0; j < len; j++) {
      if (buf[s + j] !== buf[ss + j]) { eq = false; break; }
    }
    // The stored line must also end exactly here: same bytes, same length.
    if (eq && buf[ss + len] !== 10) eq = false;
    if (eq) return; // seen later in the file: not the last occurrence
    o = (o + 1) & mask;
  }

  // Keep this line: copy it (plus its LF) down to the answer tail. The
  // destination is at or after s, so short copies go through the words
  // already in registers and the byte loop runs backwards; both are safe
  // when source and destination overlap.
  const d = w - len - 1;
  if (len <= 8) {
    if (len >= 4) {
      buf[d] = first; buf[d + 1] = first >> 8; buf[d + 2] = first >> 16; buf[d + 3] = first >> 24;
      const dl = d + len - 4;
      buf[dl] = last; buf[dl + 1] = last >> 8; buf[dl + 2] = last >> 16; buf[dl + 3] = last >> 24;
    } else {
      if (len >= 1) buf[d] = first;
      if (len >= 2) buf[d + 1] = first >> 8;
      if (len >= 3) buf[d + 2] = first >> 16;
    }
  } else if (len <= 32) {
    for (let j = len - 1; j >= 0; j--) buf[d + j] = buf[s + j];
  } else {
    buf.copy(buf, d, s, end);
  }
  buf[d + len] = 10;

  table[o] = d + 1;
  w = d;
  if (++count >= limit) grow();
}

// Backward scan for LF bytes. A plain byte loop beats lastIndexOf here:
// lines are short on average, so the native call overhead dominates.
let end = n - 1; // index of the final LF
for (let i = n - 2; i >= 0; i--) {
  if (buf[i] === 10) {
    visit(i + 1, end - i - 1, end);
    end = i;
  }
}
visit(0, end, end); // first line

fs.writeFileSync('/output/' + name.replace(/\.in$/, '.out'), buf.subarray(w, n));
