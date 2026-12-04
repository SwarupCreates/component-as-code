import { useCallback, useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { motion, useReducedMotion } from 'motion/react';

export interface LanternArtworkProps {
  isLit?: boolean;
  isPulling?: boolean;
  className?: string;
  style?: CSSProperties;
}

/** Original 252 × 346 Pull-Cord Lantern artwork with instance-scoped SVG filter and gradient IDs. */
export function LanternArtwork({
  isLit = false,
  isPulling = false,
  className,
  style,
}: LanternArtworkProps) {
  const instance = useId();
  const reduceMotion = useReducedMotion();
  const id = (name: string) => `${instance}-lantern-${name}`;
  const url = (name: string) => `url(#${id(name)})`;
  const glowTransition = { duration: reduceMotion ? 0 : 0.4 };

  return (
    <svg
      viewBox="0 0 252 346"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      focusable="false"
      className={className}
      style={{ display: 'block', width: '100%', height: 'auto', overflow: 'visible', ...style }}
    >
      <defs>
        {/* Equivalent SourceGraphic blurs preserving original filter regions and color-interpolation space. */}
        <filter
          id={id('lower-halo')}
          x={-0.000389099}
          y={93.9996}
          width={251.2}
          height={251.2}
          filterUnits="userSpaceOnUse"
          colorInterpolationFilters="sRGB"
        >
          <feGaussianBlur in="SourceGraphic" stdDeviation={39.3} />
        </filter>
        <filter
          id={id('upper-halo')}
          x={9.99961}
          y={-0.000389099}
          width={229.2}
          height={229.2}
          filterUnits="userSpaceOnUse"
          colorInterpolationFilters="sRGB"
        >
          <feGaussianBlur in="SourceGraphic" stdDeviation={39.3} />
        </filter>
        <filter
          id={id('downlight-blur')}
          x={69.1545}
          y={170.9}
          width={112.869}
          height={90.4}
          filterUnits="userSpaceOnUse"
          colorInterpolationFilters="sRGB"
        >
          <feGaussianBlur in="SourceGraphic" stdDeviation={7.35} />
        </filter>
        <filter
          id={id('uplight-blur')}
          x={35.2139}
          y={26.5996}
          width={179.271}
          height={148.993}
          filterUnits="userSpaceOnUse"
          colorInterpolationFilters="sRGB"
        >
          <feGaussianBlur in="SourceGraphic" stdDeviation={12} />
        </filter>
        <filter
          id={id('bulb-blur')}
          x={98.0996}
          y={137.1}
          width={55}
          height={55}
          filterUnits="userSpaceOnUse"
          colorInterpolationFilters="sRGB"
        >
          <feGaussianBlur in="SourceGraphic" stdDeviation={5.75} />
        </filter>
        <linearGradient id={id('downlight')} x1={125.6} y1={185.6} x2={125.6} y2={246.6} gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFC779" />
          <stop offset={0.92844} stopColor="#FFC779" stopOpacity={0} />
        </linearGradient>
        <radialGradient
          id={id('uplight')}
          cx={0}
          cy={0}
          r={1}
          gradientUnits="userSpaceOnUse"
          gradientTransform="translate(125.214 134.1) rotate(-90) scale(71.5 64.9462)"
        >
          <stop stopColor="#FFC779" />
          <stop offset={0.92844} stopColor="#FFC779" stopOpacity={0} />
        </radialGradient>
        <linearGradient id={id('stem-light')} x1={126.6} y1={185.6} x2={126.6} y2={235.6} gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFC362" />
          <stop offset={1} stopColor="#793C25" />
        </linearGradient>
      </defs>

      <motion.g initial={false} animate={{ opacity: isLit ? 1 : 0 }} transition={glowTransition}>
        <g filter={url('lower-halo')}>
          <circle cx={125.6} cy={219.6} r={47} fill="#FFC573" />
        </g>
        <g filter={url('upper-halo')}>
          <circle cx={124.6} cy={114.6} r={36} fill="#FFC573" />
        </g>
        <g filter={url('downlight-blur')}>
          <path
            d="M166.323 246.6H84.8551C84.2125 246.6 83.7367 246.002 83.8805 245.376L95.3045 195.6L97.4214 186.376C97.5257 185.922 97.93 185.6 98.3961 185.6H151.779C152.239 185.6 152.64 185.914 152.75 186.36L155.028 195.6L167.294 245.36C167.449 245.991 166.972 246.6 166.323 246.6Z"
            fill={url('downlight')}
          />
        </g>
        <g filter={url('uplight-blur')}>
          <path
            d="M124.099 62.5996C124.398 62.5997 124.666 62.7314 124.849 62.9395C125.033 62.7315 125.3 62.5996 125.599 62.5996H177.483C178.226 62.5996 178.71 63.3811 178.379 64.0459L141.01 139.039C140.839 139.382 140.486 139.597 140.103 139.593L125.589 139.434C125.294 139.43 125.03 139.298 124.849 139.093C124.669 139.299 124.405 139.43 124.11 139.434L109.596 139.593C109.212 139.597 108.86 139.382 108.689 139.039L71.3202 64.0459C70.9889 63.3811 71.472 62.5997 72.2147 62.5996H124.099Z"
            fill={url('uplight')}
          />
        </g>
      </motion.g>

      {/* The pull cord and handle travel 15 SVG units and spring back on release. */}
      <motion.g
        initial={false}
        animate={{ y: isPulling ? 15 : 0 }}
        transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 400, damping: 25, mass: 1 }}
      >
        <path d="M139.6 172.6V202.6" stroke="black" strokeWidth={2} strokeLinecap="round" />
        <path
          d="M137.6 201.6H141.6V215.6C141.6 216.704 140.704 217.6 139.6 217.6V217.6C138.495 217.6 137.6 216.704 137.6 215.6V201.6Z"
          fill="#793C25"
          stroke="black"
          strokeWidth={2}
        />
      </motion.g>

      {/* Stand, shade and base retain the original draw order. */}
      <g>
        <rect x={123.6} y={185.6} width={6} height={50} fill="#793C25" />
        <motion.rect
          x={123.6}
          y={185.6}
          width={6}
          height={50}
          fill={url('stem-light')}
          initial={false}
          animate={{ opacity: isLit ? 1 : 0 }}
          transition={glowTransition}
        />
        <rect x={123.6} y={185.6} width={6} height={50} fill="none" stroke="black" strokeWidth={2} />
        <path
          d="M102.6 187.6L121.448 195.521C121.571 195.573 121.702 195.6 121.836 195.6H130.933C131.077 195.6 131.219 195.569 131.35 195.509L148.6 187.6"
          stroke="black"
          strokeWidth={2}
          strokeLinecap="round"
        />
        <path
          d="M154.373 187.6H95.8097C95.1818 187.6 94.7093 187.028 94.8276 186.411L103.1 143.288L104.611 135.411C104.701 134.94 105.113 134.6 105.593 134.6H143.865C144.339 134.6 144.749 134.933 144.844 135.398L146.47 143.288L155.352 186.398C155.48 187.018 155.006 187.6 154.373 187.6Z"
          fill="#FFC779"
        />
        <path
          d="M103.1 143.288L104.611 135.411C104.701 134.94 105.113 134.6 105.593 134.6H143.865C144.339 134.6 144.749 134.933 144.844 135.398L146.47 143.288M103.1 143.288L94.8276 186.411C94.7093 187.028 95.1818 187.6 95.8097 187.6H154.373C155.006 187.6 155.48 187.018 155.352 186.398L146.47 143.288M103.1 143.288H146.47"
          stroke="black"
          strokeWidth={2}
          strokeLinecap="round"
        />
        <path
          d="M149.659 241.6C152.94 241.6 155.6 244.259 155.6 247.54V247.54C155.6 247.573 155.573 247.6 155.54 247.6L95.659 247.6C95.6262 247.6 95.5996 247.573 95.5996 247.54V247.54C95.5996 244.259 98.2593 241.6 101.54 241.6L149.659 241.6Z"
          fill="#793C25"
          stroke="black"
          strokeWidth={2}
        />
        <path
          d="M142.659 235.6C145.94 235.6 148.6 238.259 148.6 241.54V241.54C148.6 241.573 148.573 241.6 148.54 241.6L102.659 241.6C102.626 241.6 102.6 241.573 102.6 241.54V241.54C102.6 238.259 105.259 235.6 108.54 235.6L142.659 235.6Z"
          fill="#793C25"
          stroke="black"
          strokeWidth={2}
        />
      </g>

      <motion.g initial={false} animate={{ opacity: isLit ? 1 : 0 }} transition={glowTransition}>
        <g filter={url('bulb-blur')}>
          <circle cx={125.6} cy={164.6} r={16} fill="white" />
        </g>
        <circle cx={125.6} cy={164.6} r={8} fill="white" />
      </motion.g>
    </svg>
  );
}

export interface LanternToggleProps {
  /** Supply to control the committed theme/light state externally. */
  isDark?: boolean;
  defaultDark?: boolean;
  onDarkChange?: (dark: boolean) => void;
  /** Optional temporary hover illumination; does not commit a state change. */
  previewOnHover?: boolean;
  onHoverChange?: (hovered: boolean) => void;
  sound?: boolean;
  disabled?: boolean;
  className?: string;
  style?: CSSProperties;
  'aria-label'?: string;
}

function useClickSound(enabled: boolean) {
  const audioRef = useRef<AudioContext | null>(null);

  const closeAudio = useCallback(() => {
    const context = audioRef.current;
    audioRef.current = null;
    if (context && context.state !== 'closed') {
      void context.close().catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (!enabled) closeAudio();
    return closeAudio;
  }, [enabled, closeAudio]);

  return useCallback(() => {
    if (!enabled || typeof window === 'undefined') return;
    try {
      const AudioCtor =
        window.AudioContext ??
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      if (!audioRef.current || audioRef.current.state === 'closed') {
        audioRef.current = new AudioCtor();
      }
      const context = audioRef.current;
      const tick = () => {
        if (audioRef.current !== context || context.state !== 'running') return;
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        const now = context.currentTime;
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(800, now);
        oscillator.frequency.exponentialRampToValueAtTime(100, now + 0.03);
        gain.gain.setValueAtTime(0.1, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.onended = () => {
          oscillator.disconnect();
          gain.disconnect();
        };
        oscillator.start(now);
        oscillator.stop(now + 0.03);
      };
      if (context.state === 'running') {
        tick();
      } else {
        void context.resume().then(tick).catch(() => {});
      }
    } catch {
      // Blocked or unsupported Web Audio must never prevent button activation.
    }
  }, [enabled]);
}

/** Self-contained interactive Pull-Cord Lantern switch: no document mutations, storage, or fixed positioning. */
export function LanternToggle({
  isDark: controlledDark,
  defaultDark = false,
  onDarkChange,
  previewOnHover = false,
  onHoverChange,
  sound = true,
  disabled = false,
  className,
  style,
  'aria-label': ariaLabel = 'Toggle theme',
}: LanternToggleProps) {
  const [internalDark, setInternalDark] = useState(defaultDark);
  const [pulling, setPulling] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focusVisible, setFocusVisible] = useState(false);
  const activePointer = useRef<number | null>(null);
  const cancelledPointer = useRef(false);
  const hoveredRef = useRef(false);

  const dark = controlledDark ?? internalDark;
  const isLit = dark || (!disabled && previewOnHover && hovered);
  const isPulling = !disabled && pulling;
  const playClick = useClickSound(sound);

  const updateHover = useCallback(
    (next: boolean) => {
      if (hoveredRef.current === next) return;
      hoveredRef.current = next;
      setHovered(next);
      onHoverChange?.(next);
    },
    [onHoverChange],
  );

  const cancelPull = useCallback(() => {
    if (activePointer.current !== null) cancelledPointer.current = true;
    activePointer.current = null;
    setPulling(false);
  }, []);

  useEffect(() => {
    if (disabled) {
      activePointer.current = null;
      cancelledPointer.current = true;
      setPulling(false);
      setFocusVisible(false);
      updateHover(false);
    }
  }, [disabled, updateHover]);

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      aria-pressed={dark}
      data-lit={isLit ? 'true' : 'false'}
      data-pulling={isPulling ? 'true' : 'false'}
      disabled={disabled}
      className={className}
      style={{
        display: 'inline-flex',
        width: 252,
        maxWidth: '100%',
        padding: 0,
        border: 0,
        borderRadius: 12,
        background: 'transparent',
        cursor: disabled ? 'default' : 'pointer',
        touchAction: 'manipulation',
        WebkitTapHighlightColor: 'transparent',
        boxShadow: focusVisible ? '0 0 0 3px rgba(255, 199, 121, 0.85)' : undefined,
        ...style,
      }}
      onPointerEnter={event => {
        if (!disabled && event.pointerType !== 'touch') updateHover(true);
      }}
      onPointerDown={event => {
        if (disabled || !event.isPrimary || event.button !== 0) return;
        cancelledPointer.current = false;
        activePointer.current = event.pointerId;
        setPulling(true);
      }}
      onPointerUp={event => {
        if (activePointer.current !== event.pointerId) return;
        const box = event.currentTarget.getBoundingClientRect();
        if (
          event.clientX < box.left ||
          event.clientX > box.right ||
          event.clientY < box.top ||
          event.clientY > box.bottom
        ) {
          cancelledPointer.current = true;
        }
        activePointer.current = null;
        setPulling(false);
      }}
      onPointerLeave={() => {
        updateHover(false);
        cancelPull();
      }}
      onPointerCancel={() => {
        updateHover(false);
        cancelPull();
      }}
      onLostPointerCapture={cancelPull}
      onFocus={event => {
        try {
          setFocusVisible(event.currentTarget.matches(':focus-visible'));
        } catch {
          setFocusVisible(true);
        }
      }}
      onBlur={() => {
        setFocusVisible(false);
        cancelPull();
      }}
      onKeyDown={event => {
        if (event.key !== ' ' && event.key !== 'Enter') return;
        if (event.repeat) {
          event.preventDefault();
          return;
        }
        setPulling(true);
      }}
      onKeyUp={event => {
        if (event.key === ' ' || event.key === 'Enter') setPulling(false);
      }}
      onClick={event => {
        if (disabled) return;
        if (event.detail > 0 && cancelledPointer.current) {
          cancelledPointer.current = false;
          return;
        }
        cancelledPointer.current = false;
        const next = !dark;
        if (controlledDark === undefined) setInternalDark(next);
        onDarkChange?.(next);
        playClick();
      }}
    >
      <LanternArtwork isLit={isLit} isPulling={isPulling} style={{ pointerEvents: 'none' }} />
    </button>
  );
}

export default LanternToggle;
