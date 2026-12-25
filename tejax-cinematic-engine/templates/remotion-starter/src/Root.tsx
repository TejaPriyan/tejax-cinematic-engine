import React from 'react';
import {Composition} from 'remotion';
import {TejaxReel} from './TejaxReel';
import type {AudioAnalysis, ProjectSpec, ReelProps} from './lib/types';
import sampleProject from './sample/project.json';
import sampleAnalysis from './sample/analysis.json';

export const Root: React.FC = () => (
  <Composition
    id="TejaxReel"
    component={TejaxReel}
    width={1080}
    height={1920}
    fps={30}
    durationInFrames={1350}
    defaultProps={{project: sampleProject as unknown as ProjectSpec, analysis: sampleAnalysis as unknown as AudioAnalysis} satisfies ReelProps}
    calculateMetadata={({props}) => ({
      durationInFrames: Math.max(1, Math.round(props.project.meta.durationSeconds * props.project.meta.fps)),
      fps: props.project.meta.fps,
      width: props.project.meta.width,
      height: props.project.meta.height,
    })}
  />
);
