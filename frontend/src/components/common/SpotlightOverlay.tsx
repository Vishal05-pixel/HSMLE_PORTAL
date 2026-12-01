import React, { useEffect, useRef } from 'react';

interface SpotlightOverlayProps {
  className?: string;
  radius?: number;     // Spotlight radius in pixels (default 650)
  intensity?: number;  // Peak gold opacity 0-1 (default 0.08)
}

/**
 * HSMLE India Corporation — Cursor-Reactive Gold Spotlight Overlay
 * 
 * Creates a subtle, mouse-following radial gold glow over dark sections.
 * - Hardware-accelerated CSS radial gradient with zero React state re-renders
 * - Attaches passively to parent container
 * - Smooth fade-in on enter, fade-out on leave
 * - Respects prefers-reduced-motion and pointer: coarse
 * - pointer-events: none ensures all interactions pass through unhindered
 */
export const SpotlightOverlay: React.FC<SpotlightOverlayProps> = ({
  className = '',
  radius = 650,
  intensity = 0.08,
}) => {
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const parent = overlayRef.current?.parentElement;
    if (!parent) return;

    // Accessibility check: disable for reduced-motion or coarse pointer
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const hasCoarsePointer = window.matchMedia('(pointer: coarse)').matches;
    if (prefersReducedMotion || hasCoarsePointer) {
      return;
    }

    const onMouseMove = (e: MouseEvent) => {
      if (!overlayRef.current) return;
      const rect = parent.getBoundingClientRect();
      const x = Math.round(e.clientX - rect.left);
      const y = Math.round(e.clientY - rect.top);

      overlayRef.current.style.opacity = '1';
      overlayRef.current.style.background = `radial-gradient(${radius}px circle at ${x}px ${y}px, rgba(225, 199, 85, ${intensity}), transparent 75%)`;
    };

    const onMouseEnter = () => {
      if (overlayRef.current) overlayRef.current.style.opacity = '1';
    };

    const onMouseLeave = () => {
      if (overlayRef.current) overlayRef.current.style.opacity = '0';
    };

    parent.addEventListener('mousemove', onMouseMove, { passive: true });
    parent.addEventListener('mouseenter', onMouseEnter);
    parent.addEventListener('mouseleave', onMouseLeave);

    return () => {
      parent.removeEventListener('mousemove', onMouseMove);
      parent.removeEventListener('mouseenter', onMouseEnter);
      parent.removeEventListener('mouseleave', onMouseLeave);
    };
  }, [radius, intensity]);

  return (
    <div
      ref={overlayRef}
      className={`pointer-events-none absolute inset-0 z-0 transition-opacity duration-500 ease-out opacity-0 ${className}`}
      aria-hidden="true"
    />
  );
};
