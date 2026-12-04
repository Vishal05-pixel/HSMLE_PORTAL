import React, { useEffect, useState, useRef } from 'react';

/**
 * HSMLE India Corporation — Custom Signature-Gold Cursor Follower
 * 
 * Features:
 * - Signature Gold (#E1C755) subtle ring & precise centre dot
 * - 60fps/120fps smooth lerp physics via requestAnimationFrame
 * - Expands dynamically on interactive elements (buttons, links, product cards)
 * - Restrained, elegant gold glow
 * - Non-intrusive: pointer-events: none, preserves native text selection and input carets
 * - Auto-disabled on touch devices, mobile screens (<768px), and prefers-reduced-motion
 */
export const CustomCursor: React.FC = () => {
  const [enabled, setEnabled] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const [isHovering, setIsHovering] = useState(false);
  const [isTextInput, setIsTextInput] = useState(false);
  const [isClicking, setIsClicking] = useState(false);

  // Direct DOM references for zero-lag hardware-accelerated transforms
  const followerRef = useRef<HTMLDivElement>(null);
  const dotRef = useRef<HTMLDivElement>(null);

  // Positions
  const mousePos = useRef({ x: -100, y: -100 });
  const followerPos = useRef({ x: -100, y: -100 });
  const animFrameId = useRef<number | null>(null);
  const isVisibleRef = useRef(false);

  useEffect(() => {
    // 1. Accessibility & Device Detection
    const hasCoarsePointer = window.matchMedia('(pointer: coarse)').matches;
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isSmallScreen = window.innerWidth < 768;

    if (hasCoarsePointer || prefersReducedMotion || isSmallScreen) {
      setEnabled(false);
      return;
    }

    setEnabled(true);

    // 2. Mouse Movement Tracking
    const handleMouseMove = (e: MouseEvent) => {
      mousePos.current = { x: e.clientX, y: e.clientY };
      if (!isVisibleRef.current) {
        isVisibleRef.current = true;
        setIsVisible(true);
      }

      // Instantly position the center dot
      if (dotRef.current) {
        dotRef.current.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
      }
    };

    const handleMouseEnter = () => {
      isVisibleRef.current = true;
      setIsVisible(true);
    };
    const handleMouseLeave = () => {
      isVisibleRef.current = false;
      setIsVisible(false);
    };
    const handleMouseDown = () => setIsClicking(true);
    const handleMouseUp = () => setIsClicking(false);

    // 3. Hover Target Detection
    const handleMouseOver = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      const interactiveSelector = 'a, button, [role="button"], [data-cursor-hover], .card-interactive-elevate, .btn, .hover-gold-text, summary';
      const textInputSelector = 'input[type="text"], input[type="email"], input[type="tel"], input[type="password"], input[type="search"], textarea';

      const isInteractive = Boolean(target.closest(interactiveSelector));
      const isInput = Boolean(target.closest(textInputSelector));

      setIsHovering(isInteractive);
      setIsTextInput(isInput);
    };

    // 4. Smooth Lerp Animation Loop (requestAnimationFrame)
    const animate = () => {
      // Lerp factor: 0.16 produces smooth, natural organic trailing
      const ease = 0.16;
      followerPos.current.x += (mousePos.current.x - followerPos.current.x) * ease;
      followerPos.current.y += (mousePos.current.y - followerPos.current.y) * ease;

      if (followerRef.current) {
        followerRef.current.style.transform = `translate3d(${followerPos.current.x}px, ${followerPos.current.y}px, 0)`;
      }

      animFrameId.current = requestAnimationFrame(animate);
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('mouseenter', handleMouseEnter);
    window.addEventListener('mouseleave', handleMouseLeave);
    window.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('mouseup', handleMouseUp);
    document.addEventListener('mouseover', handleMouseOver, { passive: true });

    animFrameId.current = requestAnimationFrame(animate);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseenter', handleMouseEnter);
      window.removeEventListener('mouseleave', handleMouseLeave);
      window.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('mouseup', handleMouseUp);
      document.removeEventListener('mouseover', handleMouseOver);
      if (animFrameId.current) cancelAnimationFrame(animFrameId.current);
    };
  }, []);

  if (!enabled) return null;

  return (
    <div
      className={`fixed inset-0 pointer-events-none z-[9999] transition-opacity duration-300 ${
        isVisible && !isTextInput ? 'opacity-100' : 'opacity-0'
      }`}
      aria-hidden="true"
    >
      {/* Outer Eased Follower Ring */}
      <div
        ref={followerRef}
        style={{ willChange: 'transform' }}
        className={`fixed top-0 left-0 -translate-x-1/2 -translate-y-1/2 rounded-full pointer-events-none transition-[width,height,background-color,border-color,box-shadow] duration-200 ease-out ${
          isHovering
            ? 'w-12 h-12 border-1.5 border-[#E1C755] bg-[#E1C755]/15 shadow-[0_0_24px_rgba(225,199,85,0.45)]'
            : isClicking
            ? 'w-6 h-6 border-2 border-[#E1C755] bg-[#E1C755]/25 shadow-[0_0_16px_rgba(225,199,85,0.35)]'
            : 'w-8 h-8 border border-[#E1C755]/70 bg-[#E1C755]/[0.06] shadow-[0_0_14px_rgba(225,199,85,0.22)]'
        }`}
      />

      {/* Center Precision Dot */}
      <div
        ref={dotRef}
        style={{ willChange: 'transform' }}
        className={`fixed top-0 left-0 -translate-x-1/2 -translate-y-1/2 rounded-full pointer-events-none transition-all duration-150 ${
          isHovering
            ? 'w-2 h-2 bg-[#E1C755] shadow-[0_0_8px_#E1C755]'
            : isClicking
            ? 'w-1 h-1 bg-[#FFFFFF]'
            : 'w-1.5 h-1.5 bg-[#E1C755]'
        }`}
      />
    </div>
  );
};
