import type { ComponentType } from 'react'
import { Bird, BirdFlock, Butterflies, Cat, Dog, DogBed, Hedgehog, Rabbit, Squirrel } from './Animals'
import { Popcorn, Projector } from './Cinema'
import { Alpaca, Chameleon, Donkey, HayBale, Llama, Penguins, RailFence, Shelter, Trough, Zesel } from './Farm'
import { BirdBath, Birdhouse, Parasol, StringLights } from './Garden'
import { Bush, Conifer, FlowerBed, Flowers, Hedge, Lawn, PottedTree, Tree } from './Plants'
import { SpiralStairs, StraightStairs } from './Stairs'
import { Pond, Pool } from './Water'
import type { ModelProps } from './common'

/**
 * Frei modellierte Objekte je Form. Alle übrigen Möbel entstehen aus ihren Kastenteilen (core/catalog.ts).
 * Die Teile bleiben trotzdem für Grundriss, Prüfungen und die niedrige Wandansicht maßgeblich.
 */
export const CUSTOM_MODELS: Record<string, ComponentType<ModelProps>> = {
  stairs: StraightStairs,
  'spiral-stairs': SpiralStairs,
  pool: Pool,
  pond: Pond,
  'koi-pond': Pond,
  llama: Llama,
  alpaca: Alpaca,
  donkey: Donkey,
  zesel: Zesel,
  penguins: Penguins,
  chameleon: Chameleon,
  'rail-fence': RailFence,
  shelter: Shelter,
  'hay-bale': HayBale,
  trough: Trough,
  'flower-bed': FlowerBed,
  flowers: Flowers,
  tree: Tree,
  'apple-tree': Tree,
  'cherry-tree': Tree,
  conifer: Conifer,
  bush: Bush,
  hedge: Hedge,
  'potted-tree': PottedTree,
  lawn: Lawn,
  parasol: Parasol,
  'string-lights': StringLights,
  birdhouse: Birdhouse,
  'bird-bath': BirdBath,
  dog: Dog,
  'dog-bed': DogBed,
  cat: Cat,
  rabbit: Rabbit,
  hedgehog: Hedgehog,
  squirrel: Squirrel,
  bird: Bird,
  'bird-flock': BirdFlock,
  butterflies: Butterflies,
  projector: Projector,
  popcorn: Popcorn,
}

export type { ModelProps }
