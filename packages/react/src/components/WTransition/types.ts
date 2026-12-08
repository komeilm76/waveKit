export const transitionPresets = [
  'fade',
  'fade-up',
  'fade-down',
  'fade-left',
  'fade-right',
  'scale',
  'zoom',
  'blur',
  'flip-x',
  'flip-y',
  'rotate',
  'slide-up',
  'slide-down',
  'slide-left',
  'slide-right',
] as const
export type TransitionPreset = (typeof transitionPresets)[number]
