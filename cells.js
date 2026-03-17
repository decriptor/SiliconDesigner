/**
 * SiliconDesigner — Standard Cell Library
 * Pre-designed CMOS standard cells with transistor-level layouts.
 * Each cell is defined in lambda (λ) units following SCMOS design rules.
 */

const CELL_LIBRARY = {

  // ── Inverter (INV) ───────────────────────────────────────────────
  inv: {
    name: 'INV',
    desc: 'CMOS Inverter',
    w: 16,
    h: 24,
    pins: [
      { name: 'A', x: 0, y: 12, layer: 'metal1' },
      { name: 'Y', x: 16, y: 12, layer: 'metal1' },
      { name: 'VDD', x: 8, y: 0, layer: 'metal1' },
      { name: 'GND', x: 8, y: 24, layer: 'metal1' },
    ],
    subElements: [
      // N-Well for PMOS
      { type: 'rect', layer: 'nwell', x: 0, y: 0, w: 16, h: 12 },
      // P-Diffusion (PMOS)
      { type: 'rect', layer: 'pdiff', x: 3, y: 2, w: 10, h: 8 },
      // N-Diffusion (NMOS)
      { type: 'rect', layer: 'ndiff', x: 3, y: 14, w: 10, h: 8 },
      // Polysilicon gate
      { type: 'rect', layer: 'poly', x: 6, y: 1, w: 3, h: 22 },
      // Metal1 - VDD rail
      { type: 'rect', layer: 'metal1', x: 0, y: 0, w: 16, h: 2 },
      // Metal1 - GND rail
      { type: 'rect', layer: 'metal1', x: 0, y: 22, w: 16, h: 2 },
      // Metal1 - Output connection
      { type: 'rect', layer: 'metal1', x: 12, y: 4, w: 3, h: 16 },
      // Contacts
      { type: 'rect', layer: 'contact', x: 12, y: 4, w: 2, h: 2 },
      { type: 'rect', layer: 'contact', x: 12, y: 18, w: 2, h: 2 },
      { type: 'rect', layer: 'contact', x: 4, y: 4, w: 2, h: 2 },
      { type: 'rect', layer: 'contact', x: 4, y: 18, w: 2, h: 2 },
    ],
  },

  // ── 2-Input NAND Gate ────────────────────────────────────────────
  nand2: {
    name: 'NAND2',
    desc: '2-Input NAND Gate',
    w: 24,
    h: 24,
    pins: [
      { name: 'A', x: 0, y: 8, layer: 'metal1' },
      { name: 'B', x: 0, y: 16, layer: 'metal1' },
      { name: 'Y', x: 24, y: 12, layer: 'metal1' },
      { name: 'VDD', x: 12, y: 0, layer: 'metal1' },
      { name: 'GND', x: 12, y: 24, layer: 'metal1' },
    ],
    subElements: [
      // N-Well
      { type: 'rect', layer: 'nwell', x: 0, y: 0, w: 24, h: 12 },
      // P-Diffusion (two parallel PMOS)
      { type: 'rect', layer: 'pdiff', x: 3, y: 2, w: 8, h: 8 },
      { type: 'rect', layer: 'pdiff', x: 13, y: 2, w: 8, h: 8 },
      // N-Diffusion (two series NMOS)
      { type: 'rect', layer: 'ndiff', x: 5, y: 14, w: 14, h: 8 },
      // Poly gates
      { type: 'rect', layer: 'poly', x: 6, y: 1, w: 2, h: 22 },
      { type: 'rect', layer: 'poly', x: 16, y: 1, w: 2, h: 22 },
      // Metal1 rails
      { type: 'rect', layer: 'metal1', x: 0, y: 0, w: 24, h: 2 },
      { type: 'rect', layer: 'metal1', x: 0, y: 22, w: 24, h: 2 },
      // Metal1 output
      { type: 'rect', layer: 'metal1', x: 20, y: 4, w: 3, h: 14 },
      // Contacts
      { type: 'rect', layer: 'contact', x: 4, y: 4, w: 2, h: 2 },
      { type: 'rect', layer: 'contact', x: 14, y: 4, w: 2, h: 2 },
      { type: 'rect', layer: 'contact', x: 8, y: 16, w: 2, h: 2 },
      { type: 'rect', layer: 'contact', x: 20, y: 4, w: 2, h: 2 },
      { type: 'rect', layer: 'contact', x: 20, y: 18, w: 2, h: 2 },
    ],
  },

  // ── 2-Input NOR Gate ─────────────────────────────────────────────
  nor2: {
    name: 'NOR2',
    desc: '2-Input NOR Gate',
    w: 24,
    h: 24,
    pins: [
      { name: 'A', x: 0, y: 8, layer: 'metal1' },
      { name: 'B', x: 0, y: 16, layer: 'metal1' },
      { name: 'Y', x: 24, y: 12, layer: 'metal1' },
      { name: 'VDD', x: 12, y: 0, layer: 'metal1' },
      { name: 'GND', x: 12, y: 24, layer: 'metal1' },
    ],
    subElements: [
      // N-Well
      { type: 'rect', layer: 'nwell', x: 0, y: 0, w: 24, h: 12 },
      // P-Diffusion (two series PMOS)
      { type: 'rect', layer: 'pdiff', x: 5, y: 2, w: 14, h: 8 },
      // N-Diffusion (two parallel NMOS)
      { type: 'rect', layer: 'ndiff', x: 3, y: 14, w: 8, h: 8 },
      { type: 'rect', layer: 'ndiff', x: 13, y: 14, w: 8, h: 8 },
      // Poly gates
      { type: 'rect', layer: 'poly', x: 6, y: 1, w: 2, h: 22 },
      { type: 'rect', layer: 'poly', x: 16, y: 1, w: 2, h: 22 },
      // Metal1 rails
      { type: 'rect', layer: 'metal1', x: 0, y: 0, w: 24, h: 2 },
      { type: 'rect', layer: 'metal1', x: 0, y: 22, w: 24, h: 2 },
      // Metal1 output
      { type: 'rect', layer: 'metal1', x: 20, y: 4, w: 3, h: 14 },
      // Contacts
      { type: 'rect', layer: 'contact', x: 4, y: 16, w: 2, h: 2 },
      { type: 'rect', layer: 'contact', x: 14, y: 16, w: 2, h: 2 },
      { type: 'rect', layer: 'contact', x: 8, y: 4, w: 2, h: 2 },
      { type: 'rect', layer: 'contact', x: 20, y: 4, w: 2, h: 2 },
      { type: 'rect', layer: 'contact', x: 20, y: 18, w: 2, h: 2 },
    ],
  },

  // ── Buffer ───────────────────────────────────────────────────────
  buf: {
    name: 'BUF',
    desc: 'Non-Inverting Buffer (2x INV)',
    w: 30,
    h: 24,
    pins: [
      { name: 'A', x: 0, y: 12, layer: 'metal1' },
      { name: 'Y', x: 30, y: 12, layer: 'metal1' },
      { name: 'VDD', x: 15, y: 0, layer: 'metal1' },
      { name: 'GND', x: 15, y: 24, layer: 'metal1' },
    ],
    subElements: [
      // N-Well
      { type: 'rect', layer: 'nwell', x: 0, y: 0, w: 30, h: 12 },
      // First stage PMOS
      { type: 'rect', layer: 'pdiff', x: 3, y: 2, w: 8, h: 8 },
      // Second stage PMOS
      { type: 'rect', layer: 'pdiff', x: 18, y: 2, w: 8, h: 8 },
      // First stage NMOS
      { type: 'rect', layer: 'ndiff', x: 3, y: 14, w: 8, h: 8 },
      // Second stage NMOS
      { type: 'rect', layer: 'ndiff', x: 18, y: 14, w: 8, h: 8 },
      // Poly gates
      { type: 'rect', layer: 'poly', x: 5, y: 1, w: 2, h: 22 },
      { type: 'rect', layer: 'poly', x: 21, y: 1, w: 2, h: 22 },
      // Internal metal connection
      { type: 'rect', layer: 'metal1', x: 10, y: 6, w: 10, h: 3 },
      { type: 'rect', layer: 'metal1', x: 10, y: 15, w: 10, h: 3 },
      // Metal1 rails
      { type: 'rect', layer: 'metal1', x: 0, y: 0, w: 30, h: 2 },
      { type: 'rect', layer: 'metal1', x: 0, y: 22, w: 30, h: 2 },
      // Output
      { type: 'rect', layer: 'metal1', x: 26, y: 5, w: 3, h: 14 },
      // Contacts
      { type: 'rect', layer: 'contact', x: 10, y: 6, w: 2, h: 2 },
      { type: 'rect', layer: 'contact', x: 10, y: 16, w: 2, h: 2 },
      { type: 'rect', layer: 'contact', x: 26, y: 5, w: 2, h: 2 },
      { type: 'rect', layer: 'contact', x: 26, y: 17, w: 2, h: 2 },
    ],
  },

  // ── 2-Input XOR ──────────────────────────────────────────────────
  xor2: {
    name: 'XOR2',
    desc: '2-Input XOR Gate',
    w: 36,
    h: 24,
    pins: [
      { name: 'A', x: 0, y: 8, layer: 'metal1' },
      { name: 'B', x: 0, y: 16, layer: 'metal1' },
      { name: 'Y', x: 36, y: 12, layer: 'metal1' },
      { name: 'VDD', x: 18, y: 0, layer: 'metal1' },
      { name: 'GND', x: 18, y: 24, layer: 'metal1' },
    ],
    subElements: [
      // N-Well
      { type: 'rect', layer: 'nwell', x: 0, y: 0, w: 36, h: 12 },
      // PMOS transistors
      { type: 'rect', layer: 'pdiff', x: 3, y: 2, w: 6, h: 8 },
      { type: 'rect', layer: 'pdiff', x: 11, y: 2, w: 6, h: 8 },
      { type: 'rect', layer: 'pdiff', x: 21, y: 2, w: 6, h: 8 },
      { type: 'rect', layer: 'pdiff', x: 29, y: 2, w: 6, h: 8 },
      // NMOS transistors
      { type: 'rect', layer: 'ndiff', x: 3, y: 14, w: 6, h: 8 },
      { type: 'rect', layer: 'ndiff', x: 11, y: 14, w: 6, h: 8 },
      { type: 'rect', layer: 'ndiff', x: 21, y: 14, w: 6, h: 8 },
      { type: 'rect', layer: 'ndiff', x: 29, y: 14, w: 6, h: 8 },
      // Poly gates
      { type: 'rect', layer: 'poly', x: 5, y: 1, w: 2, h: 22 },
      { type: 'rect', layer: 'poly', x: 13, y: 1, w: 2, h: 22 },
      { type: 'rect', layer: 'poly', x: 23, y: 1, w: 2, h: 22 },
      { type: 'rect', layer: 'poly', x: 31, y: 1, w: 2, h: 22 },
      // Metal1 rails
      { type: 'rect', layer: 'metal1', x: 0, y: 0, w: 36, h: 2 },
      { type: 'rect', layer: 'metal1', x: 0, y: 22, w: 36, h: 2 },
      // Output
      { type: 'rect', layer: 'metal1', x: 33, y: 5, w: 3, h: 14 },
      // Internal routing
      { type: 'rect', layer: 'metal2', x: 8, y: 5, w: 14, h: 2 },
      { type: 'rect', layer: 'metal2', x: 8, y: 17, w: 14, h: 2 },
    ],
  },

  // ── D Flip-Flop ──────────────────────────────────────────────────
  dff: {
    name: 'DFF',
    desc: 'D Flip-Flop (Master-Slave)',
    w: 48,
    h: 28,
    pins: [
      { name: 'D', x: 0, y: 14, layer: 'metal1' },
      { name: 'CLK', x: 0, y: 22, layer: 'metal1' },
      { name: 'Q', x: 48, y: 14, layer: 'metal1' },
      { name: 'VDD', x: 24, y: 0, layer: 'metal1' },
      { name: 'GND', x: 24, y: 28, layer: 'metal1' },
    ],
    subElements: [
      // N-Well
      { type: 'rect', layer: 'nwell', x: 0, y: 0, w: 48, h: 14 },
      // Master latch PMOS
      { type: 'rect', layer: 'pdiff', x: 3, y: 2, w: 8, h: 10 },
      { type: 'rect', layer: 'pdiff', x: 13, y: 2, w: 8, h: 10 },
      // Slave latch PMOS
      { type: 'rect', layer: 'pdiff', x: 27, y: 2, w: 8, h: 10 },
      { type: 'rect', layer: 'pdiff', x: 37, y: 2, w: 8, h: 10 },
      // Master latch NMOS
      { type: 'rect', layer: 'ndiff', x: 3, y: 16, w: 8, h: 10 },
      { type: 'rect', layer: 'ndiff', x: 13, y: 16, w: 8, h: 10 },
      // Slave latch NMOS
      { type: 'rect', layer: 'ndiff', x: 27, y: 16, w: 8, h: 10 },
      { type: 'rect', layer: 'ndiff', x: 37, y: 16, w: 8, h: 10 },
      // Poly gates
      { type: 'rect', layer: 'poly', x: 5, y: 1, w: 2, h: 26 },
      { type: 'rect', layer: 'poly', x: 15, y: 1, w: 2, h: 26 },
      { type: 'rect', layer: 'poly', x: 29, y: 1, w: 2, h: 26 },
      { type: 'rect', layer: 'poly', x: 39, y: 1, w: 2, h: 26 },
      // Metal1 rails
      { type: 'rect', layer: 'metal1', x: 0, y: 0, w: 48, h: 2 },
      { type: 'rect', layer: 'metal1', x: 0, y: 26, w: 48, h: 2 },
      // Internal connections
      { type: 'rect', layer: 'metal1', x: 20, y: 5, w: 8, h: 3 },
      { type: 'rect', layer: 'metal1', x: 20, y: 20, w: 8, h: 3 },
      // Output
      { type: 'rect', layer: 'metal1', x: 44, y: 5, w: 3, h: 18 },
      // Clock routing (Metal2)
      { type: 'rect', layer: 'metal2', x: 1, y: 13, w: 46, h: 2 },
      // Contacts
      { type: 'rect', layer: 'contact', x: 10, y: 4, w: 2, h: 2 },
      { type: 'rect', layer: 'contact', x: 10, y: 20, w: 2, h: 2 },
      { type: 'rect', layer: 'contact', x: 20, y: 5, w: 2, h: 2 },
      { type: 'rect', layer: 'contact', x: 34, y: 4, w: 2, h: 2 },
      { type: 'rect', layer: 'contact', x: 34, y: 20, w: 2, h: 2 },
      { type: 'rect', layer: 'contact', x: 44, y: 5, w: 2, h: 2 },
      { type: 'rect', layer: 'contact', x: 44, y: 21, w: 2, h: 2 },
    ],
  },

  // ── 2:1 Multiplexer ─────────────────────────────────────────────
  mux2: {
    name: 'MUX2',
    desc: '2:1 Multiplexer',
    w: 30,
    h: 28,
    pins: [
      { name: 'A', x: 0, y: 8, layer: 'metal1' },
      { name: 'B', x: 0, y: 20, layer: 'metal1' },
      { name: 'S', x: 15, y: 28, layer: 'metal1' },
      { name: 'Y', x: 30, y: 14, layer: 'metal1' },
      { name: 'VDD', x: 15, y: 0, layer: 'metal1' },
      { name: 'GND', x: 15, y: 28, layer: 'metal1' },
    ],
    subElements: [
      // N-Well
      { type: 'rect', layer: 'nwell', x: 0, y: 0, w: 30, h: 14 },
      // Transmission gates
      { type: 'rect', layer: 'pdiff', x: 5, y: 2, w: 8, h: 10 },
      { type: 'rect', layer: 'pdiff', x: 17, y: 2, w: 8, h: 10 },
      { type: 'rect', layer: 'ndiff', x: 5, y: 16, w: 8, h: 10 },
      { type: 'rect', layer: 'ndiff', x: 17, y: 16, w: 8, h: 10 },
      // Poly gates
      { type: 'rect', layer: 'poly', x: 8, y: 1, w: 2, h: 26 },
      { type: 'rect', layer: 'poly', x: 20, y: 1, w: 2, h: 26 },
      // Metal1 rails
      { type: 'rect', layer: 'metal1', x: 0, y: 0, w: 30, h: 2 },
      { type: 'rect', layer: 'metal1', x: 0, y: 26, w: 30, h: 2 },
      // Output
      { type: 'rect', layer: 'metal1', x: 26, y: 5, w: 3, h: 18 },
      // Internal
      { type: 'rect', layer: 'metal1', x: 12, y: 8, w: 6, h: 3 },
      { type: 'rect', layer: 'metal1', x: 12, y: 17, w: 6, h: 3 },
      // Contacts
      { type: 'rect', layer: 'contact', x: 12, y: 8, w: 2, h: 2 },
      { type: 'rect', layer: 'contact', x: 12, y: 18, w: 2, h: 2 },
      { type: 'rect', layer: 'contact', x: 26, y: 5, w: 2, h: 2 },
      { type: 'rect', layer: 'contact', x: 26, y: 21, w: 2, h: 2 },
    ],
  },

  // ── Transmission Gate ────────────────────────────────────────────
  tgate: {
    name: 'TGATE',
    desc: 'CMOS Transmission Gate',
    w: 16,
    h: 20,
    pins: [
      { name: 'IN', x: 0, y: 10, layer: 'metal1' },
      { name: 'OUT', x: 16, y: 10, layer: 'metal1' },
      { name: 'EN', x: 8, y: 0, layer: 'poly' },
      { name: 'ENB', x: 8, y: 20, layer: 'poly' },
    ],
    subElements: [
      // N-Well for PMOS
      { type: 'rect', layer: 'nwell', x: 0, y: 0, w: 16, h: 10 },
      // PMOS
      { type: 'rect', layer: 'pdiff', x: 3, y: 2, w: 10, h: 6 },
      // NMOS
      { type: 'rect', layer: 'ndiff', x: 3, y: 12, w: 10, h: 6 },
      // Poly gates
      { type: 'rect', layer: 'poly', x: 6, y: 1, w: 3, h: 8 },
      { type: 'rect', layer: 'poly', x: 6, y: 11, w: 3, h: 8 },
      // Metal connections
      { type: 'rect', layer: 'metal1', x: 1, y: 4, w: 3, h: 12 },
      { type: 'rect', layer: 'metal1', x: 12, y: 4, w: 3, h: 12 },
      // Contacts
      { type: 'rect', layer: 'contact', x: 2, y: 4, w: 2, h: 2 },
      { type: 'rect', layer: 'contact', x: 2, y: 14, w: 2, h: 2 },
      { type: 'rect', layer: 'contact', x: 12, y: 4, w: 2, h: 2 },
      { type: 'rect', layer: 'contact', x: 12, y: 14, w: 2, h: 2 },
    ],
  },
};
