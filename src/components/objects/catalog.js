import { tvStandSize } from './tvStandSize.js'

// One entry per placeable object type: plain data only, no React (I.4), so
// stores, the layout file and tests can use it without the 3D models. The
// model of each type is in models.js. Adding a type = a model file, one entry
// here and one line in models.js.
// The Objects section shows one Add button per entry, in this order.
// Each entry has (K.2.1):
// - `label`, `category` (a key of CATEGORIES), the default `size` (m) and `color`;
// - `front`: '+z' for a type with a front (seat, shelves, screen) that faces
//   local +z in its model, or null; the restyle request says which way it
//   faces (I.19);
// - `clearance`: the space (m) needed in front of it;
// - `placement`: 'floor' | 'surface' | 'flat' | 'wall';
// - `wall`: 'against-wall' | 'freestanding' | 'either';
// - `role`: 'seat' | 'surface' | 'storage' | 'light' | 'focal' | null;
// - `model`: the key of its 3D model in models.js;
// - `options` (optional): the settings of its own it shows in Object details.
// `clearance`, `placement`, `wall` and `role` are for the smart spot (K.2.3,
// K.2.14).
// A type with `screenInches` has a Screen size field: the object stores
// `screenInches` (whole inches, min to max) and its size is sizeFor(inches).

// The groups of the furniture library (K.2.7), in this order: each has a
// label, the type its tile adds (`defaultType`) and an icon name.
export const CATEGORIES = {
  sitting: { label: 'Sitting', defaultType: 'sofa', icon: 'sitting' },
  tables: { label: 'Tables', defaultType: 'coffeeTable', icon: 'tables' },
  storage: { label: 'Storage', defaultType: 'bookshelf', icon: 'storage' },
  decor: { label: 'Light and decor', defaultType: 'floorLamp', icon: 'decor' },
  // "Your item" (K.2.7): not a tile of the grid but its own button; a plain
  // box to start from.
  custom: { label: 'Your item', defaultType: 'box', icon: 'custom', placeholder: true },
}

// The picture of a type (K.2.9), made by scripts/render-type-previews.mjs: a
// static file in public/, so a URL string, never an import.
export const previewUrl = (type) => `/previews/${type}.png`

export const OBJECT_TYPES = {
  sofa: {
    label: 'Sofa',
    category: 'sitting',
    size: { width: 2.0, depth: 0.9, height: 0.8 },
    color: '#b5654a',
    front: '+z',
    clearance: 0.9,
    placement: 'floor',
    wall: 'either',
    role: 'seat',
    model: 'sofa',
  },
  coffeeTable: {
    label: 'Coffee table',
    category: 'tables',
    size: { width: 1.0, depth: 0.55, height: 0.4 },
    color: '#8a6a4f',
    front: null,
    clearance: 0.4,
    placement: 'floor',
    wall: 'freestanding',
    role: 'surface',
    model: 'coffeeTable',
  },
  armchair: {
    label: 'Armchair',
    category: 'sitting',
    size: { width: 0.8, depth: 0.85, height: 0.85 },
    color: '#3d6e52',
    front: '+z',
    clearance: 0.6,
    placement: 'floor',
    wall: 'either',
    role: 'seat',
    model: 'armchair',
  },
  bookshelf: {
    label: 'Bookshelf',
    category: 'storage',
    size: { width: 0.8, depth: 0.3, height: 1.8 },
    color: '#a0785a',
    front: '+z',
    clearance: 0.8,
    placement: 'floor',
    wall: 'against-wall',
    role: 'storage',
    model: 'bookshelf',
  },
  floorLamp: {
    label: 'Floor lamp',
    category: 'decor',
    size: { width: 0.36, depth: 0.36, height: 1.7 },
    color: '#c9a66b',
    front: null,
    clearance: 0,
    placement: 'floor',
    wall: 'either',
    role: 'light',
    model: 'floorLamp',
  },
  tvStand: {
    label: 'TV stand',
    category: 'storage',
    size: tvStandSize(55),
    color: '#d9d2bf',
    front: '+z',
    clearance: 1.5,
    placement: 'floor',
    wall: 'against-wall',
    role: 'focal',
    model: 'tvStand',
    options: ['screenInches'],
    screenInches: { min: 32, max: 85, default: 55 },
    sizeFor: tvStandSize,
  },
  // "Your item" (K.2.7): a plain 1 m box, named Item, to be sized as needed.
  box: {
    label: 'Item',
    category: 'custom',
    size: { width: 1.0, depth: 1.0, height: 1.0 },
    color: '#c9c2b0',
    front: null,
    clearance: 0,
    placement: 'floor',
    wall: 'either',
    role: null,
    model: 'box',
  },
}
