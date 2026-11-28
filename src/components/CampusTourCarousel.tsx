import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Compass,
  Maximize2,
  X,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import { Facility, Institution } from '../types';
import { MEDIA_ASSETS, resolveImageUrl } from '../lib/media';

interface TourStop {
  id: string;
  title: string;
  categoryLabel: string;
  imageUrl: string;
  description: string;
  isVerifiedFacility: boolean;
  highlightLocation: string;
}

interface CampusTourCarouselProps {
  institution: Institution;
}

const CATEGORY_IMAGE_MAP: Record<Facility['category'], string[]> = {
  Library: [MEDIA_ASSETS.libraryStudents, MEDIA_ASSETS.campusBuilding],
  Laboratory: [MEDIA_ASSETS.tourEngineeringLab, MEDIA_ASSETS.studentResearcher],
  ICT: [MEDIA_ASSETS.studentResearcher, MEDIA_ASSETS.tourEngineeringLab],
  Auditorium: [MEDIA_ASSETS.tourLectureAuditorium, MEDIA_ASSETS.campusBuilding],
  Sports: [MEDIA_ASSETS.tourSportsComplex, MEDIA_ASSETS.tourStudentQuad],
  Medical: [MEDIA_ASSETS.studentResearcher, MEDIA_ASSETS.campusBuilding],
  Hostel: [MEDIA_ASSETS.tourStudentQuad, MEDIA_ASSETS.heroCampus],
};

function buildCampusTourStops(institution: Institution): TourStop[] {
  const shortName = institution.acronym || institution.name;
  const locationText =
    institution.state && institution.state !== 'Unspecified'
      ? `${institution.city ? `${institution.city}, ` : ''}${
          institution.state === 'FCT Abuja' ? 'FCT Abuja' : `${institution.state} State`
        }`
      : 'Nigeria';

  const isSecondary =
    institution.category === 'secondary_school' ||
    institution.category === 'primary_school' ||
    institution.level === 'secondary' ||
    institution.level === 'primary';

  const isTechnicalOrPoly =
    institution.category === 'polytechnic' ||
    institution.category === 'monotechnic' ||
    institution.category === 'technical_vocational' ||
    institution.level === 'polytechnic' ||
    institution.level === 'monotechnic' ||
    institution.level === 'vocational';

  const usedImages = new Set<string>();
  const stops: TourStop[] = [];

  const pickUnusedImage = (candidates: string[], fallback: string): string => {
    for (const img of candidates) {
      if (!usedImages.has(img)) {
        usedImages.add(img);
        return img;
      }
    }
    usedImages.add(fallback);
    return fallback;
  };

  // 1. Map any verified institutional facility records first so they lead the tour
  if (institution.facilities && institution.facilities.length > 0) {
    for (const fac of institution.facilities) {
      const candidates = CATEGORY_IMAGE_MAP[fac.category] || [MEDIA_ASSETS.campusBuilding];
      const imageUrl = pickUnusedImage(candidates, candidates[0]);
      stops.push({
        id: `fac-${fac.id}`,
        title: fac.name,
        categoryLabel: fac.category,
        imageUrl,
        description: fac.description,
        isVerifiedFacility: fac.verified,
        highlightLocation: `${shortName} · ${locationText}`,
      });
    }
  }

  // 2. Build sector-tailored campus tour stops to guarantee a rich 6-stop walkthrough
  const coverImage = resolveImageUrl(institution.coverImageUrl, MEDIA_ASSETS.heroCampus);

  const defaultCatalog: Array<{
    key: string;
    title: string;
    categoryLabel: string;
    candidates: string[];
    description: string;
  }> = [
    {
      key: 'quadrangle',
      title: isSecondary
        ? 'Main School Quadrangle & Administrative Block'
        : 'Central Campus Quadrangle & Student Plaza',
      categoryLabel: 'Campus Grounds',
      candidates: [MEDIA_ASSETS.tourStudentQuad, coverImage],
      description: `Tree-lined walkways, central assembly courtyard, and student services concourse serving the ${shortName} community in ${locationText}.`,
    },
    {
      key: 'library',
      title: isSecondary
        ? 'Academic Library & Reading Resource Hall'
        : 'Central Research & Digital E-Library',
      categoryLabel: 'Library',
      candidates: [MEDIA_ASSETS.libraryStudents],
      description: isSecondary
        ? `Quiet study tables, textbook archives, and supervised WAEC/NECO reference collections for ${shortName} students.`
        : `Multi-level reading gallery equipped with digital journal workstations, thesis archives, and collaborative study bays.`,
    },
    {
      key: 'engineering-lab',
      title: isSecondary
        ? 'Science, Physics & Technical Workshop Lab'
        : isTechnicalOrPoly
        ? 'Engineering Fabrication & Applied Technology Lab'
        : 'Engineering, Electronics & Applied Science Lab',
      categoryLabel: 'Laboratory',
      candidates: [MEDIA_ASSETS.tourEngineeringLab],
      description: isSecondary
        ? `Practical workbench stations for Physics, Chemistry, and Introductory Technology experiments supporting senior secondary curricula.`
        : `Hands-on instrumentation benches, power electronics rigs, and solar engineering testbeds aligned with NBTE/NUC practical standards.`,
    },
    {
      key: 'auditorium',
      title: isSecondary
        ? 'Multi-Purpose Assembly & Lecture Hall'
        : 'Tiered Lecture Theatre & Convocation Auditorium',
      categoryLabel: 'Auditorium',
      candidates: [MEDIA_ASSETS.tourLectureAuditorium],
      description: `Acoustic timber-panelled tiered seating designed for plenary lectures, academic symposia, matriculation ceremonies, and departmental seminars.`,
    },
    {
      key: 'research-ict',
      title: isSecondary
        ? 'Biology & Computer-Based Testing (CBT) Lab'
        : 'Biosciences Research & ICT Innovation Studio',
      categoryLabel: 'ICT & Research',
      candidates: [MEDIA_ASSETS.studentResearcher],
      description: isSecondary
        ? `Dedicated workstation and laboratory suite preparing candidates for JAMB UTME CBT assessments and science practicals.`
        : `Precision microscopy, computational modelling workstations, and accredited laboratory suites supporting undergraduate and postgraduate research.`,
    },
    {
      key: 'sports',
      title: 'Athletics Track & Collegiate Sports Complex',
      categoryLabel: 'Sports & Recreation',
      candidates: [MEDIA_ASSETS.tourSportsComplex],
      description: `Regulation turf football pitch, multi-lane athletics running track, and shaded spectator pavilion for inter-house and collegiate competitions.`,
    },
    {
      key: 'faculty-walk',
      title: `${shortName} Academic Faculty Wing`,
      categoryLabel: 'Academic Block',
      candidates: [MEDIA_ASSETS.campusBuilding, MEDIA_ASSETS.heroCampus],
      description: `Primary academic faculty building housing teaching suites, departmental offices, and seminar rooms in ${locationText}.`,
    },
  ];

  for (const item of defaultCatalog) {
    if (stops.length >= 6) break;
    // Skip if an image from this item's primary candidate is already represented
    const primaryImg = item.candidates[0];
    if (usedImages.has(primaryImg)) continue;

    usedImages.add(primaryImg);
    stops.push({
      id: `${institution.id}-${item.key}`,
      title: item.title,
      categoryLabel: item.categoryLabel,
      imageUrl: primaryImg,
      description: item.description,
      isVerifiedFacility: false,
      highlightLocation: `${shortName} · ${locationText}`,
    });
  }

  return stops.slice(0, 6);
}

export const CampusTourCarousel: React.FC<CampusTourCarouselProps> = ({ institution }) => {
  const tourStops = useMemo(() => buildCampusTourStops(institution), [institution]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [dragOffsetPx, setDragOffsetPx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);

  const dragStartXRef = useRef<number | null>(null);
  const dragStartYRef = useRef<number | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  // Reset slide when viewing a different institution
  useEffect(() => {
    setActiveIndex(0);
    setDragOffsetPx(0);
    setIsDragging(false);
    setIsLightboxOpen(false);
  }, [institution.id]);

  // Escape closes expanded lightbox
  useEffect(() => {
    if (!isLightboxOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsLightboxOpen(false);
      } else if (e.key === 'ArrowRight') {
        setActiveIndex((prev) => (prev + 1) % tourStops.length);
      } else if (e.key === 'ArrowLeft') {
        setActiveIndex((prev) => (prev - 1 + tourStops.length) % tourStops.length);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isLightboxOpen, tourStops.length]);

  const currentStop = tourStops[activeIndex] || tourStops[0];

  const goToIndex = (index: number) => {
    const wrapped = ((index % tourStops.length) + tourStops.length) % tourStops.length;
    setActiveIndex(wrapped);
    setDragOffsetPx(0);
  };

  const handleNext = () => goToIndex(activeIndex + 1);
  const handlePrev = () => goToIndex(activeIndex - 1);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Only track primary mouse button or touch/pen
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    dragStartXRef.current = e.clientX;
    dragStartYRef.current = e.clientY;
    activePointerIdRef.current = e.pointerId;
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || dragStartXRef.current === null || dragStartYRef.current === null) return;
    if (activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) return;

    const deltaX = e.clientX - dragStartXRef.current;
    const deltaY = e.clientY - dragStartYRef.current;

    // Ignore predominantly vertical scroll gestures
    if (Math.abs(deltaY) > Math.abs(deltaX) && Math.abs(deltaX) < 12) {
      return;
    }

    const clamped = Math.max(-140, Math.min(140, deltaX));
    setDragOffsetPx(clamped);
  };

  const finishSwipe = (clientX?: number) => {
    if (!isDragging || dragStartXRef.current === null) {
      setIsDragging(false);
      setDragOffsetPx(0);
      return;
    }

    const delta = clientX !== undefined ? clientX - dragStartXRef.current : dragOffsetPx;
    const threshold = 40;

    if (delta <= -threshold) {
      handleNext();
    } else if (delta >= threshold) {
      handlePrev();
    }

    dragStartXRef.current = null;
    dragStartYRef.current = null;
    activePointerIdRef.current = null;
    setIsDragging(false);
    setDragOffsetPx(0);
  };

  const handleRegionKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      handleNext();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      handlePrev();
    } else if (e.key === 'Home') {
      e.preventDefault();
      goToIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      goToIndex(tourStops.length - 1);
    }
  };

  return (
    <div
      className="bg-slate-950 text-white rounded-xl border border-slate-800 overflow-hidden shadow-sm"
      role="region"
      aria-roledescription="carousel"
      aria-label={`Virtual campus tour for ${institution.name}`}
      tabIndex={0}
      onKeyDown={handleRegionKeyDown}
    >
      {/* Top Carousel Header */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-slate-800/90 flex flex-wrap items-center justify-between gap-3 bg-slate-900/70">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-teal-500/15 border border-teal-500/30 flex items-center justify-center text-teal-300 shrink-0">
            <Compass className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-white truncate">
              Virtual Campus Tour — {institution.acronym || institution.name}
            </h3>
            <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1 text-teal-300 font-medium">
                <Sparkles className="w-3 h-3" />
                AI Campus Preview
              </span>
              <span aria-hidden="true">·</span>
              <span>Swipe or use arrows to explore {tourStops.length} facility stops</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="font-mono text-xs tabular-nums text-slate-300">
            Stop {activeIndex + 1} / {tourStops.length}
          </span>
          <button
            type="button"
            onClick={() => setIsLightboxOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
            aria-label="Expand virtual campus tour viewer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Expand</span>
          </button>
        </div>
      </div>

      {/* Main Swipeable Viewport */}
      <div
        ref={stageRef}
        className="relative w-full aspect-[16/9] max-h-[460px] bg-slate-900 overflow-hidden select-none touch-pan-y cursor-grab active:cursor-grabbing"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishSwipe(e.clientX)}
        onPointerCancel={() => finishSwipe()}
        onPointerLeave={() => {
          if (isDragging) finishSwipe();
        }}
      >
        <div
          className={`flex h-full w-full ${
            isDragging ? '' : 'transition-transform duration-300 ease-out motion-reduce:transition-none'
          }`}
          style={{
            transform: `translate3d(calc(-${activeIndex * 100}% + ${dragOffsetPx}px), 0, 0)`,
          }}
        >
          {tourStops.map((stop, idx) => (
            <div key={stop.id} className="w-full h-full shrink-0 relative bg-slate-900">
              <img
                src={stop.imageUrl}
                alt={`${institution.name} — ${stop.title}`}
                draggable={false}
                loading={idx === 0 ? 'eager' : 'lazy'}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  if (e.currentTarget.src !== MEDIA_ASSETS.campusBuilding) {
                    e.currentTarget.src = MEDIA_ASSETS.campusBuilding;
                  }
                }}
                className="w-full h-full object-cover pointer-events-none"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/35 to-transparent pointer-events-none" />
            </div>
          ))}
        </div>

        {/* Left / Right Navigation Arrows */}
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={handlePrev}
          aria-label="Previous campus facility photo"
          className="absolute left-3 top-1/2 -translate-y-1/2 z-10 w-10 h-10 sm:w-11 sm:h-11 rounded-lg bg-slate-950/75 hover:bg-slate-900 text-white border border-white/15 backdrop-blur-sm flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={handleNext}
          aria-label="Next campus facility photo"
          className="absolute right-3 top-1/2 -translate-y-1/2 z-10 w-10 h-10 sm:w-11 sm:h-11 rounded-lg bg-slate-950/75 hover:bg-slate-900 text-white border border-white/15 backdrop-blur-sm flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
        >
          <ChevronRight className="w-5 h-5" />
        </button>

        {/* Bottom Caption Overlay */}
        <div className="absolute inset-x-0 bottom-0 z-10 p-4 sm:p-6 pointer-events-none">
          <div className="max-w-3xl space-y-1.5">
            <div className="flex items-center flex-wrap gap-x-2.5 gap-y-1 text-[11px] font-medium text-teal-300">
              <span className="uppercase tracking-wider font-semibold">{currentStop.categoryLabel}</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span className="text-slate-300">{currentStop.highlightLocation}</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              {currentStop.isVerifiedFacility ? (
                <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                  <CheckCircle2 className="w-3 h-3" />
                  Verified Institutional Facility
                </span>
              ) : (
                <span className="text-slate-300">AI Architectural Preview</span>
              )}
            </div>
            <h4 className="text-base sm:text-xl font-bold text-white leading-snug">
              {currentStop.title}
            </h4>
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed line-clamp-2">
              {currentStop.description}
            </p>
          </div>
        </div>
      </div>

      {/* Progress Dots + Thumbnail Selector Strip */}
      <div className="p-3.5 sm:p-4 bg-slate-900/90 border-t border-slate-800 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5" role="tablist" aria-label="Campus tour stops">
            {tourStops.map((stop, idx) => {
              const isActive = idx === activeIndex;
              return (
                <button
                  key={stop.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-label={`Jump to stop ${idx + 1}: ${stop.title}`}
                  onClick={() => goToIndex(idx)}
                  className={`h-2 rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 ${
                    isActive ? 'w-7 bg-teal-400' : 'w-2 bg-slate-600 hover:bg-slate-400'
                  }`}
                />
              );
            })}
          </div>
          <span className="text-[11px] text-slate-400">
            Tip: Swipe left/right or click a thumbnail below
          </span>
        </div>

        {/* Thumbnail Strip */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
          {tourStops.map((stop, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={stop.id}
                type="button"
                onClick={() => goToIndex(idx)}
                className={`group text-left rounded-lg overflow-hidden border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 ${
                  isActive
                    ? 'border-teal-400 ring-2 ring-teal-400/25 bg-slate-800'
                    : 'border-slate-700/80 bg-slate-900 hover:border-slate-500 opacity-80 hover:opacity-100'
                }`}
              >
                <div className="aspect-[16/10] w-full overflow-hidden bg-slate-800 relative">
                  <img
                    src={stop.imageUrl}
                    alt={stop.title}
                    draggable={false}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      if (e.currentTarget.src !== MEDIA_ASSETS.campusBuilding) {
                        e.currentTarget.src = MEDIA_ASSETS.campusBuilding;
                      }
                    }}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <span className="absolute top-1 left-1.5 font-mono text-[10px] font-bold text-white/95 drop-shadow">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                </div>
                <div className="px-2 py-1.5">
                  <div className="text-[11px] font-semibold text-slate-100 truncate">
                    {stop.categoryLabel}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <p className="text-[11px] text-slate-400 leading-relaxed pt-1 border-t border-slate-800/80">
          AI-generated visual campus walkthrough illustrating representative Nigerian campus facilities for {institution.name}. Verified institutional facility inventory is listed below.
        </p>
      </div>

      {/* Expanded Lightbox Modal */}
      {isLightboxOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/95 backdrop-blur-sm flex flex-col justify-between p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`Expanded campus tour view: ${currentStop.title}`}
        >
          <div className="flex items-center justify-between gap-4 text-white">
            <div className="min-w-0">
              <div className="text-xs text-teal-300 font-semibold uppercase tracking-wider">
                {currentStop.categoryLabel} · Stop {activeIndex + 1} of {tourStops.length}
              </div>
              <h4 className="text-base sm:text-lg font-bold truncate">{currentStop.title}</h4>
            </div>
            <button
              type="button"
              onClick={() => setIsLightboxOpen(false)}
              aria-label="Close expanded tour view"
              className="w-10 h-10 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="relative flex-1 flex items-center justify-center my-4 min-h-0">
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Previous slide"
              className="absolute left-2 sm:left-4 z-10 w-11 h-11 rounded-lg bg-slate-900/85 hover:bg-slate-800 text-white border border-white/15 flex items-center justify-center transition-colors"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>

            <img
              src={currentStop.imageUrl}
              alt={`${institution.name} — ${currentStop.title}`}
              referrerPolicy="no-referrer"
              className="max-h-full max-w-full object-contain rounded-xl border border-slate-800 shadow-2xl"
            />

            <button
              type="button"
              onClick={handleNext}
              aria-label="Next slide"
              className="absolute right-2 sm:right-4 z-10 w-11 h-11 rounded-lg bg-slate-900/85 hover:bg-slate-800 text-white border border-white/15 flex items-center justify-center transition-colors"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          </div>

          <div className="max-w-3xl mx-auto text-center space-y-1">
            <p className="text-xs sm:text-sm text-slate-200">{currentStop.description}</p>
            <p className="text-[11px] text-slate-400">
              Use Left / Right arrow keys to switch stops · Press Esc to close
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
