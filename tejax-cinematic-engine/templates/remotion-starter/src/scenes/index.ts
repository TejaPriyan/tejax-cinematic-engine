import type React from 'react';
import type {SceneType} from '../lib/types';
import {HeadlineScene, HookScene, OutroScene} from './Scenes2D';
import {ChipScene, CoreScene, NeuralScene, TunnelScene} from './Scenes3D';
import {StatsScene, TerminalScene, TimelineScene} from './ScenesData';
import {FootageScene} from './ScenesFootage';
import {BentoScene, KineticPosterScene} from './ScenesEditorial';
import {SplitScene} from './ScenesSplit';

/** Scene registry: project.json `type` -> component. Add new scene templates here. */
export const SCENES: Record<SceneType, React.FC> = {
  hook: HookScene, headline: HeadlineScene, bento: BentoScene, kinetic: KineticPosterScene, split: SplitScene, outro: OutroScene,
  chip: ChipScene, neural: NeuralScene, tunnel: TunnelScene, core: CoreScene,
  stats: StatsScene, timeline: TimelineScene, terminal: TerminalScene,
  footage: FootageScene,
};
