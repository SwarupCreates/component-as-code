import { useState } from 'react';
import { LanternToggle } from './LanternToggle';
import { AdaptivePreviewArt } from '../AdaptivePreviewArt';

// Lantern body, base and cord over the complete pull. Glow can extend beyond this
// optical envelope and is clipped only at the card edge.
const lanternBounds = { x: 93, y: 133, width: 64, height: 116 };

function SpeakerIcon({ muted }: { muted: boolean }) {
  return (
    <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" fillOpacity={0.14} />
      {muted ? (
        <>
          <line x1={22} y1={9} x2={16} y2={15} />
          <line x1={16} y1={9} x2={22} y2={15} />
        </>
      ) : (
        <>
          <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
          <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
        </>
      )}
    </svg>
  );
}

/**
 * Isolated light/dark interactive stage for Pull-Cord Lantern inside the Library.
 * The stage follows only the committed toggle state, independently of CAC's theme.
 */
export function LanternLibraryPreview({ size = 'card' }: { size?: 'card' | 'detail' }) {
  const [committedDark, setCommittedDark] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);

  const isLit = committedDark;
  const statusText = committedDark ? 'Lit (On)' : 'Off';

  return (
    <div
      className={'lantern-stage' + (isLit ? ' is-lit' : '') + (size === 'detail' ? ' is-detail' : '')}
      data-stage-lit={isLit ? 'true' : 'false'}
      data-committed-dark={committedDark ? 'true' : 'false'}
      style={{
        backgroundColor: isLit ? '#0c0d11' : '#f4f3ef',
        color: isLit ? '#f4efe6' : '#242522',
      }}
    >
      <div
        className="lantern-stage-chrome"
        onPointerDown={e => e.stopPropagation()}
        onClick={e => e.stopPropagation()}
      >
        <span className="lantern-stage-pill" aria-live="polite">
          {statusText}
        </span>
        <button
          type="button"
          className={'lantern-sound-btn' + (soundEnabled ? ' is-enabled' : '')}
          aria-pressed={soundEnabled}
          aria-label={soundEnabled ? 'Mute pull-cord click sound' : 'Unmute pull-cord click sound'}
          title={soundEnabled ? 'Mute click sound' : 'Enable click sound'}
          onClick={() => setSoundEnabled(prev => !prev)}
        >
          <SpeakerIcon muted={!soundEnabled} />
          <span>{soundEnabled ? 'Sound on' : 'Muted'}</span>
        </button>
      </div>

      <AdaptivePreviewArt bounds={lanternBounds}>
        <LanternToggle
          isDark={committedDark}
          onDarkChange={setCommittedDark}
          previewOnHover={false}
          sound={soundEnabled}
          aria-label="Pull-Cord Lantern preview toggle"
          className="lib-lantern-art"
          style={{ position: 'absolute', left: lanternBounds.x, top: lanternBounds.y,
            width: lanternBounds.width, height: lanternBounds.height, maxWidth: 'none' }}
        />
      </AdaptivePreviewArt>
    </div>
  );
}

export default LanternLibraryPreview;
