import type { IconName } from '../components/iconRegistry';
import type { InteractionAction, InteractionTrigger, StateInteraction } from './types';

type Metadata = { label: string; short: string; icon: IconName; description: string };

export const triggers: Record<InteractionTrigger, Metadata> = {
  none: { label: 'None', short: 'Add interaction', icon: 'add', description: 'Inactive until a trigger is chosen' },
  'on-click': { label: 'On click', short: 'Click', icon: 'activate', description: 'Click or tap the component' },
  'on-drag': { label: 'On drag', short: 'Drag', icon: 'drag', description: 'Drag along the configured axis' },
  'while-hovering': { label: 'While hovering', short: 'Hover', icon: 'pointer', description: 'Keep the pointer over the component' },
  'while-pressing': { label: 'While pressing', short: 'Press', icon: 'press', description: 'Hold the pointer or finger down' },
  'key-gamepad': { label: 'Key / Gamepad', short: 'Key / Pad', icon: 'keyboard', description: 'Press the assigned key or gamepad button' },
  'mouse-enter': { label: 'Mouse enter', short: 'Enter', icon: 'enter', description: 'Move the pointer onto the component' },
  'mouse-leave': { label: 'Mouse leave', short: 'Leave', icon: 'leave', description: 'Move the pointer off the component' },
  'mouse-down': { label: 'Mouse down', short: 'Down', icon: 'arrowDown', description: 'Press the pointer button' },
  'mouse-up': { label: 'Mouse up', short: 'Up', icon: 'arrowUp', description: 'Release the pointer button' },
  'after-delay': { label: 'After delay', short: 'Delay', icon: 'delay', description: 'Wait for the configured delay' },
};

export const actions: Record<InteractionAction, Metadata> = {
  'change-to': { label: 'Change to', short: 'Change to', icon: 'changeTo', description: 'Switch to a destination variant' },
  back: { label: 'Back', short: 'Back', icon: 'arrowBack', description: 'Return to the previous variant' },
  'play-pause': { label: 'Play / Pause animation', short: 'Play/Pause', icon: 'playPause', description: 'Toggle playback' },
  'open-link': { label: 'Open link', short: 'Link', icon: 'openInNew', description: 'Open an HTTP or HTTPS link' },
  none: { label: 'None', short: 'None', icon: 'remove', description: 'Do nothing' },
};

export function triggerInfo(rule: Pick<StateInteraction, 'trigger' | 'gamepadButton' | 'key'>): Metadata {
  const info = triggers[rule.trigger];
  if (rule.trigger !== 'key-gamepad') return info;
  if (rule.gamepadButton !== undefined) return { ...info, icon: 'gamepad', short: 'Pad B' + rule.gamepadButton };
  return { ...info, short: rule.key ? 'Key ' + rule.key : info.short };
}
