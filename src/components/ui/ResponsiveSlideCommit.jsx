import { useEffect, useRef, useState } from 'react';
import SlideCommit from './SlideCommit';

/**
 * Fluid container wrapper around React Bits SlideCommit that measures available width
 * via ResizeObserver so the slider fits cleanly from 320px phones to wide desktop cards.
 *
 * @param {Object} props
 * @param {number} [props.minWidth=200]
 * @param {string} [props.wrapperClassName]
 */
export default function ResponsiveSlideCommit({
  minWidth = 200,
  wrapperClassName = 'w-full min-w-0 flex justify-center',
  trackColor = '#1B382B', // banned-ok: matches --accent token
  handleColor = '#FFFFFF', // banned-ok: matches --accent-fg token
  successColor = '#2E7D5B', // banned-ok: matches --brand-sage token
  dangerColor = '#DC2626', // banned-ok: matches --danger token
  height = 50,
  radius = 25,
  speed = 50,
  returnBounce = 0.38,
  landingDip = 0.026,
  holdMs = 1100,
  ...rest
}) {
  const containerRef = useRef(null);
  const [sliderWidth, setSliderWidth] = useState(300);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;

    const updateWidth = () => {
      const next = Math.floor(el.getBoundingClientRect().width);
      if (next > 0) setSliderWidth(Math.max(minWidth, next));
    };

    updateWidth();
    if (typeof ResizeObserver === 'undefined') return undefined;

    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, [minWidth]);

  return (
    <div ref={containerRef} className={wrapperClassName}>
      <SlideCommit
        trackColor={trackColor}
        handleColor={handleColor}
        successColor={successColor}
        dangerColor={dangerColor}
        height={height}
        radius={radius}
        speed={speed}
        returnBounce={returnBounce}
        landingDip={landingDip}
        holdMs={holdMs}
        {...rest}
        width={sliderWidth}
      />
    </div>
  );
}
