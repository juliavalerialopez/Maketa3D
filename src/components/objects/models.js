import Sofa from './Sofa'
import CoffeeTable from './CoffeeTable'
import Armchair from './Armchair'
import Bookshelf from './Bookshelf'
import FloorLamp from './FloorLamp'
import TvStand from './TvStand'
import Box from './Box'
import LShapedSofa from './LShapedSofa'
import LoungeChair from './LoungeChair'
import DiningChair from './DiningChair'
import OfficeChair from './OfficeChair'
import Stool from './Stool'
import Bench from './Bench'
import SideTable from './SideTable'
import DiningTable from './DiningTable'
import Desk from './Desk'
import ConsoleTable from './ConsoleTable'
import Cabinet from './Cabinet'
import Plant from './Plant'
import Rug from './Rug'
import WallArt from './WallArt'

// The 3D model component of each type in catalog.js, by its `model` key (I.4).
// Only the scene draws models, so only scene/Objects.jsx imports this.
export const OBJECT_MODELS = {
  sofa: Sofa,
  coffeeTable: CoffeeTable,
  armchair: Armchair,
  bookshelf: Bookshelf,
  floorLamp: FloorLamp,
  tvStand: TvStand,
  box: Box,
  lShapedSofa: LShapedSofa,
  loungeChair: LoungeChair,
  diningChair: DiningChair,
  officeChair: OfficeChair,
  stool: Stool,
  bench: Bench,
  sideTable: SideTable,
  diningTable: DiningTable,
  desk: Desk,
  consoleTable: ConsoleTable,
  // The Sideboard, the Cabinet and the Wardrobe share this one.
  cabinet: Cabinet,
  plant: Plant,
  rug: Rug,
  wallArt: WallArt,
}
