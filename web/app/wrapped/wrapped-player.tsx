"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import Image from "next/image";
import dynamic from "next/dynamic";
import ArrowForwardRounded from "@mui/icons-material/ArrowForwardRounded";
import { useMeasurement } from "./measurement";
import { ProjectImprint, ProjectLink } from "./project-link";
import CloseRounded from "@mui/icons-material/CloseRounded";
import SearchRounded from "@mui/icons-material/SearchRounded";
import IconButton from "@mui/material/IconButton";
import IosShareRounded from "@mui/icons-material/IosShareRounded";
import GraphicEqRounded from "@mui/icons-material/GraphicEqRounded";
import BlurText from "../../components/BlurText";
import type { GenreSong, WrappedData as Wrapped, WrappedPerson as Person, WrappedResponse } from "../../lib/wrapped";
import { canSearchWrapped, wrappedSearchMinimumMessage } from "../../lib/wrapped-search.mjs";
import { createStories, createSoundtrack } from "./stories";
import { MembershipCard } from "./membership-card";
import { FirstShareCard } from "./first-share-card";
import { GenreMix } from "./genre-mix";
import { resumeBox } from "./figure/recovery";
import { FigureCard, PersonalCard, GroupCard, Crowd, type Pose } from "./figure/card";
import { RankingCard } from "./ranking-card";
import { fadeOutDuration, NowPlaying, StoryAudio, type StoryAudioHandle } from "./story-audio";
import { loadGroup, preloadStories, savingData } from "./preload";
import { artworkFor, recapArtwork, storyPoster } from "./story-assets";
import { PersonalLoading } from "./personal-loading";
import { PickerCopy } from "./picker-copy";
import { playStoryOutro, storyMotionEnabled, waitForStorySplice } from "./story-transition";
import "./wrapped.css";
import "./recap.css";
import { StoryShareSheet, warmStoryImageRenderer } from "./story-share-sheet";
import "./picker.css";
import "./genre-mix.css";
import "./story-print.css";
import "./story-share.css";
import "./figure/figure.css";

const count = (n: number) => n.toLocaleString();
type HeadingBlur = {
  effect: 'blur' | 'zoom' | 'tilt' | 'focus' | 'drift';
  direction: 'top' | 'bottom' | 'left' | 'right';
  blur: number;
  distance: number;
  delay: number;
  stepDuration: number;
  staggerFrom: 'start' | 'end' | 'center' | 'random';
};

export type PreviewDeck = { label: string; data: Wrapped; chapters?: string[] };

const defaultHeadingBlur: HeadingBlur = {
  effect: 'blur',
  direction: 'top',
  blur: 9,
  distance: 18,
  delay: 80,
  stepDuration: 0.19,
  staggerFrom: 'start',
};

// Use the full screen ID, e.g. 'lead-welcome' for the lead-in and 'welcome' for the result.
const storyHeadingBlur: Record<'personal' | 'group', Record<string, Partial<HeadingBlur>>> = {
  personal: {},
  group: {},
};

function Logo({ large = false, exporting = false }: { large?: boolean; exporting?: boolean }) {
  const size = large ? 160 : exporting ? 60 : 56;
  return <Image className={`cw-logo${large ? " cw-logo-large" : ""}`} src="/compusic-logo-no-bg.png" alt="Compusic"
    width={size} height={size} unoptimized={exporting} priority />;
}
function RevealText({ text, className, animate, startDelay, wholeLine = false, settings = defaultHeadingBlur }: {
  text: string;
  className?: string;
  animate: boolean;
  startDelay: number;
  wholeLine?: boolean;
  settings?: HeadingBlur;
}) {
  if (!animate) return <span className={className}>{text}</span>;
  return <BlurText as="span" text={text} className={className} trigger="load" startDelay={startDelay} animateBy={wholeLine ? 'text' : 'words'} {...settings} />;
}

function StoryHeading({ lines, className, animate, settings }: {
  lines: string[];
  className: string;
  animate: boolean;
  settings: HeadingBlur;
}) {
  return <h1 aria-label={lines.join(' ')}>
    {lines.map((line, i) => <RevealText key={i} text={line} className={className} animate={animate}
      startDelay={i * settings.stepDuration * 2000} wholeLine={lines.length > 1} settings={settings} />)}
  </h1>;
}

const HomeMotion = dynamic(() => import("../../components/wrapped-covers-motion"), { ssr: false });
const PeopleMotion = dynamic(() => import("../../components/wrapped-people-motion"), { ssr: false });

const RecapMotion = dynamic(() => import("../../components/wrapped-recap-motion"), { ssr: false });
const personalLoadingMinimum = 4000;
const personalLoadingMaximum = 10000;
const personalLoadingFade = 220;

async function preparePersonalRecap(signal: AbortSignal) {
  const motion = storyMotionEnabled();
  async function loadAsset(url: string) {
    try {
      const response = await fetch(url, { signal });
      if (response.ok) return await response.arrayBuffer();
    } catch { /* The story can continue with its built-in background. */ }
  }
  const [, buffer] = await Promise.all([loadAsset(storyPoster('welcome')), motion ? loadAsset(recapArtwork) : undefined]);
  return { buffer, fallback: motion && !buffer };
}

function waitForTimeout(duration: number, signal: AbortSignal) {
  if (duration <= 0 || signal.aborted) return Promise.resolve();
  return new Promise<void>(resolve => {
    const timer = window.setTimeout(finish, duration);
    function finish() {
      window.clearTimeout(timer);
      signal.removeEventListener('abort', finish);
      resolve();
    }
    signal.addEventListener('abort', finish, { once: true });
  });
}

function genrePreviews(songs?: GenreSong[]) {
  return (songs ?? []).flatMap(song => song.deezerId ? [{ deezerId: song.deezerId, title: song.title }] : []);
}

export default function WrappedPlayer({ preview }: { preview?: PreviewDeck[] }) {
  const [screen, setScreen] = useState<'home' | 'search'>('home');
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [pendingPerson, setPendingPerson] = useState<Person | null>(null);
  const [openingPreviewId, setOpeningPreviewId] = useState<number>();
  const storyAudio = useRef<StoryAudioHandle>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [searchError, setSearchError] = useState("");
  const [candidates, setCandidates] = useState<Person[]>([]);
  const [active, setActive] = useState(-1);
  const [selectedData, setData] = useState<Wrapped | null>(null);
  const [entering, setEntering] = useState(false);
  const [pickerEntranceStarted, setPickerEntranceStarted] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [readyBackground, setReadyBackground] = useState<string | null>(null);
  const [backgroundFailed, setBackgroundFailed] = useState(false);
  const [recapBuffer, setRecapBuffer] = useState<ArrayBuffer>();
  const previewGroups = useMemo(() => {
    let start = 0;
    return preview?.map(({ label, data, chapters }) => {
      const stories = createStories(data).filter(story =>
        !chapters || chapters.includes("leadsTo" in story ? story.leadsTo : story.id));
      const group = { label, data, stories, start };
      start += stories.length;
      return group;
    }) ?? [];
  }, [preview]);
  const previewStories = useMemo(() => previewGroups.flatMap(group => group.stories.map(story => ({ group, story }))), [previewGroups]);
  const [step, setStep] = useState(0);
  const [genreIndex, setGenreIndex] = useState(0);
  const previewStory = previewStories[step];
  const data = previewStory?.group.data ?? selectedData;
  const stories = useMemo(() => selectedData ? createStories(selectedData) : [], [selectedData]);
  const story = previewStory?.story ?? stories[step];
  const storyId = previewStory ? `${previewStory.group.label}/${story.id}` : story?.id;
  const total = previewStories.length || stories.length;
  const progressStories = previewStory?.group.stories ?? stories;
  const progressStart = previewStory?.group.start ?? 0;
  const [pose, setPose] = useState<Pose>();
  const [editing, setEditing] = useState(false);
  const figureAction = useRef<HTMLButtonElement>(null);
  const personalFinale = story?.id === "recap" && Boolean(data?.figure);
  const groupFinale = story?.id === "recap" && data?.scope === "group";
  const currentPose = pose?.data === data ? pose : undefined;
  const [shareOpen, setShareOpen] = useState(false);
  const pointer = useRef<{ id: number; x: number; y: number } | null>(null);
  const deck = useRef<HTMLElement>(null);
  const storyContent = useRef<HTMLDivElement>(null);
  const openShare = () => setShareOpen(true);
  const storyNavigation = useRef<{ controller: AbortController; target: number } | null>(null);
  const closingStory = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const app = useRef<HTMLElement>(null);
  const artwork = useRef<HTMLDivElement>(null);
  const selection = useRef<AbortController | null>(null);
  const groupRequest = useRef<{ controller: AbortController; result: Promise<Wrapped> } | null>(null);
  const searchVersion = useRef(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [homeDeparting, setHomeDeparting] = useState(false);
  const [artworkVersion, setArtworkVersion] = useState(0);
  const [transitionFrame, setTransitionFrame] = useState<{ width: number; height: number } | null>(null);
  const [fontState, setFontState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [storyFontsSettled, setStoryFontsSettled] = useState(false);
  const [motionState, setMotionState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [posterSettled, setPosterSettled] = useState(false);
  const [resuming, setResuming] = useState(!preview);
  const [resumedBox, setResumedBox] = useState<Wrapped>();
  const [openingComplete, setOpeningComplete] = useState(Boolean(preview));
  const [openingExpired, setOpeningExpired] = useState(false);
  const fallbackFont = !preview && openingComplete && fontState !== 'ready';
  const motionPrepared = useCallback(() => setMotionState('ready'), []);
  const motionFailed = useCallback(() => setMotionState('failed'), []);
  const recapFailed = useCallback(() => setBackgroundFailed(true), []);
  const startPickerEntrance = useCallback(() => setPickerEntranceStarted(true), []);
  const focusSearchAfterEntrance = useCallback(() => {
    // Keep touch keyboards closed, and do not steal focus after another interaction.
    if (navigator.maxTouchPoints === 0 && matchMedia('(hover: hover) and (pointer: fine)').matches && document.activeElement === document.body) {
      input.current?.focus({ preventScroll: true });
    }
  }, []);

  useEffect(() => {
    if (preview) return;
    let active = true;
    const styles = getComputedStyle(document.documentElement);
    const allo = styles.getPropertyValue('--font-allo');
    const alloItalic = styles.getPropertyValue('--font-allo-italic');
    const anton = styles.getPropertyValue('--font-anton');
    Promise.all([document.fonts.load(`400 24px ${allo}`, 'Compusic'), document.fonts.load(`850 32px ${allo}`, 'Wrapped')])
      .then(faces => { if (active) setFontState(faces.every(match => match.length > 0) ? 'ready' : 'failed'); })
      .catch(() => { if (active) setFontState('failed'); });
    void Promise.allSettled([
      document.fonts.load(`italic 400 24px ${alloItalic}`, 'Wrapped'),
      document.fonts.load(`400 32px ${anton}`, 'Wrapped 2025'),
      document.fonts.load('400 14px "DM Mono"', '2025'),
      document.fonts.load('500 14px "DM Mono"', '2025'),
    ]).then(() => { if (active) setStoryFontsSettled(true); });
    // Count from navigation, including hydration, so a failed asset cannot trap the user.
    const deadline = setTimeout(() => setOpeningExpired(true), Math.max(0, 12000 - performance.now()));
    return () => { active = false; clearTimeout(deadline); };
  }, [preview]);
  useEffect(() => {
    if (preview) return;
    const controller = new AbortController();
    const { signal } = controller;
    // Defer reading the one-use marker until after Strict Mode's effect replay.
    queueMicrotask(async () => {
      if (signal.aborted) return;
      const wrapped = await resumeBox(signal).catch(() => undefined);
      if (signal.aborted) return;
      setResuming(false);
      if (!wrapped) return;
      const recap = createStories(wrapped).findIndex(story => story.id === "recap");
      if (recap < 0) return;
      setResumedBox(wrapped);
      setData(wrapped);
      setStep(recap);
      setOpeningComplete(true);
    });
    return () => controller.abort();
  }, [preview]);

  useEffect(() => {
    if (openingComplete || resuming) return;
    const visualReady = reducedMotion ? posterSettled : motionState === 'ready' || (motionState === 'failed' && posterSettled);
    if (openingExpired || (fontState !== 'loading' && storyFontsSettled && visualReady)) {
      setOpeningComplete(true);
    }
  }, [openingComplete, resuming, openingExpired, fontState, storyFontsSettled, motionState, reducedMotion, posterSettled]);

  useEffect(() => {
    const viewport = window.visualViewport;
    let fullHeight = window.innerHeight;
    let width = window.innerWidth;
    const update = () => {
      if (width !== window.innerWidth) { width = window.innerWidth; fullHeight = window.innerHeight; }
      fullHeight = Math.max(fullHeight, window.innerHeight);
      const height = viewport?.height ?? window.innerHeight;
      app.current?.style.setProperty('--cw-viewport-top', `${viewport?.offsetTop ?? 0}px`);
      app.current?.style.setProperty('--cw-viewport-height', `${height}px`);
      app.current?.toggleAttribute('data-keyboard', fullHeight - height > 140 && document.activeElement === input.current);
    };
    update(); viewport?.addEventListener('resize', update);
    viewport?.addEventListener('scroll', update);
    window.addEventListener('resize', update);
    document.addEventListener('focusin', update); document.addEventListener('focusout', update);
    return () => {
      viewport?.removeEventListener('scroll', update);
      viewport?.removeEventListener('resize', update); window.removeEventListener('resize', update);
      document.removeEventListener('focusin', update); document.removeEventListener('focusout', update);
    };
  }, []);
  useEffect(() => {
    if (!preview && openingComplete && !reducedMotion) void import('../../components/wrapped-people-motion');
  }, [preview, openingComplete, reducedMotion]);
  useEffect(() => {
    if (active >= 0) document.getElementById(`cw-member-${active}`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(media.matches);
    update(); media.addEventListener('change', update);
    return () => {
      media.removeEventListener('change', update);
      selection.current?.abort();
      storyNavigation.current?.controller.abort();
    };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    const version = searchVersion.current;
    if (!canSearchWrapped(name) || data || screen !== 'search') return;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const response = await fetch(`/api/wrapped?search=1&q=${encodeURIComponent(name.trim())}`, { signal: controller.signal });
        if (!response.ok) throw new Error('Search is unavailable. Try typing your name again.');
        const result: WrappedResponse = await response.json();
        if (controller.signal.aborted || version !== searchVersion.current) return;
        if (result.status === 'choose') setCandidates(result.candidates);
        else if (result.status === 'not_found') setSearchError(result.message);
      } catch (e) {
        if (!controller.signal.aborted && version === searchVersion.current) setSearchError(e instanceof Error ? e.message : 'Search is unavailable. Try again.');
      } finally { if (!controller.signal.aborted && version === searchVersion.current) setSearching(false); }
    }, 200);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [name, data, screen]);
  useEffect(() => {
    if (data && !entering && !preview) deck.current?.focus({ preventScroll: true });
  }, [data, entering, preview]);
  useLayoutEffect(() => {
    const player = app.current;
    const frame = deck.current;
    if (!data || entering || preview || !player || !frame) return;
    // Safari 26 samples the document beyond the visible viewport for its glass
    // bars. Give it artwork to sample without resizing the story or its controls.
    if (!/iPhone.*Version\/26\..*Mobile.*Safari\//.test(navigator.userAgent)
      || !matchMedia("(display-mode: browser)").matches) return;

    const reset = () => {
      player.removeAttribute("data-safari-bleed");
      player.style.removeProperty("--cw-bleed");
    };
    const update = () => {
      const gap = window.screen.height - frame.clientHeight;
      if (window.innerWidth >= window.innerHeight || gap < 1 || gap > 240) {
        reset();
        return;
      }
      // Safari exposes the combined gap, not the individual bar heights.
      // Allow the taller bar to occupy up to 70% at either edge.
      const bleed = Math.ceil(gap * .7);
      player.style.setProperty("--cw-bleed", `${bleed}px`);
      player.setAttribute("data-safari-bleed", "");
      window.scrollTo({ top: bleed, behavior: "instant" });
      // Some embedded browsers lock the document at the origin.
      if (Math.abs(window.scrollY - bleed) > 1) reset();
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(frame);
    return () => {
      observer.disconnect();
      reset();
    };
  }, [data, entering, preview]);
  useLayoutEffect(() => {
    setGenreIndex(0);
  }, [step, data]);
  useLayoutEffect(() => {
    const layout = storyContent.current;
    const viewport = layout?.parentElement;
    if (!layout || !viewport) return;

    // Transforms keep the story's layout width and container queries stable while it fits.
    const fit = () => {
      const height = layout.scrollHeight;
      const available = viewport.clientHeight;
      const scale = height > available && available ? String(available / height) : "1";
      if (layout.style.getPropertyValue("--story-scale") !== scale) {
        layout.style.setProperty("--story-scale", scale);
      }
    };
    const observer = new ResizeObserver(fit);
    observer.observe(viewport);
    for (const part of layout.children) observer.observe(part, { box: "border-box" });
    fit();
    return () => observer.disconnect();
  });
  useLayoutEffect(() => {
    setReadyBackground(null);
  }, [step, data, reducedMotion]);
  function storyParts() {
    return Array.from(storyContent.current?.children ?? []);
  }
  function goToStory(index: number) {
    if (shareOpen || entering || closingStory.current || !total) return;
    // The box and pose editor share one story. Follow their primary button,
    // including its disabled state during loading and the pop-out animation.
    if (index === step + 1 && figureAction.current) {
      figureAction.current.click();
      return;
    }
    const target = Math.max(0, Math.min(total - 1, index));
    if (storyNavigation.current) {
      storyNavigation.current.target = target;
      return;
    }
    if (target === step) return;
    if (!storyMotionEnabled() || document.hidden) {
      setStep(target);
      return;
    }
    const navigation = { controller: new AbortController(), target };
    storyNavigation.current = navigation;
    const signal = navigation.controller.signal;
    void (async () => {
      let shown = step;
      try {
        while (!signal.aborted && shown !== navigation.target) {
          await playStoryOutro(storyParts(), signal, 220);
          if (signal.aborted) return;
          const next = navigation.target;
          if (next === shown) break;
          flushSync(() => setStep(next));
          shown = next;
          await waitForStorySplice(signal);
        }
      } finally {
        if (storyNavigation.current === navigation) storyNavigation.current = null;
      }
    })();
  }
  function move(direction: number) {
    const from = storyNavigation.current?.target ?? step;
    // Rapid taps can queue the next story before the box has even mounted.
    if (direction > 0 && from > step && data?.figure && (!currentPose || editing)
      && progressStories[from - progressStart]?.id === "recap") return;
    goToStory(from + direction);
  }
  async function close() {
    if (entering) { home(); return; }
    if (closingStory.current) return;
    closingStory.current = true;
    storyNavigation.current?.controller.abort();
    const navigation = { controller: new AbortController(), target: step };
    storyNavigation.current = navigation;
    const animateStory = !document.hidden && storyMotionEnabled();
    const audio = deck.current?.querySelector('audio');
    const fadeOnly = !document.hidden && audio && !audio.paused && audio.volume > 0 && audio.volume < 1;
    if (animateStory || fadeOnly) {
      flushSync(() => setLeaving(true));
      if (animateStory) await playStoryOutro(storyParts(), navigation.controller.signal);
      else await waitForTimeout(fadeOutDuration + 40, navigation.controller.signal);
    }
    if (navigation.controller.signal.aborted) return;
    storyNavigation.current = null;
    closingStory.current = false;
    setLeaving(false);
    setBackgroundFailed(false);
    setRecapBuffer(undefined);
    selection.current?.abort(); setEntering(false); setLoading(false); setData(null);
    if (screen === 'search') setTimeout(focusSearchAfterEntrance, 0);
  }
  useEffect(() => {
    if (!data || shareOpen) return;
    function key(e: KeyboardEvent) {
      if (e.target instanceof HTMLSelectElement) return;
      if (entering) { if (e.key === 'Escape') close(); return; }
      if (e.key === "ArrowRight") { e.preventDefault(); if (!e.repeat || !personalFinale) move(1); }
      if (e.key === "ArrowLeft") { e.preventDefault(); move(-1); }
      if (e.key === 'Escape' && !preview) close();
    }
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  }, [data, total, entering, step, preview, shareOpen, currentPose, editing]);
  async function enterFromPicker(wrapped: Wrapped, signal: AbortSignal, artwork: { buffer?: ArrayBuffer; fallback: boolean }) {
    await fadePersonalLoading(signal);
    if (signal.aborted) return;
    flushSync(() => {
      input.current?.blur();
      setPendingPerson(null);
      setPickerEntranceStarted(false);
      setRecapBuffer(artwork.buffer);
      setBackgroundFailed(artwork.fallback);
      setPose(undefined);
      setEditing(false);
      setData(wrapped);
      setStep(0);
    });
  }
  function focusMember(person: Person) {
    const index = candidates.findIndex(candidate => candidate.id === person.id);
    requestAnimationFrame(() => document.getElementById(`cw-member-${index}`)?.querySelector('button')?.focus());
  }
  function fadePersonalLoading(signal: AbortSignal) {
    const content = deck.current?.querySelector('.cw-person-loading');
    return playStoryOutro(content ? [content] : [], signal, personalLoadingFade);
  }
  async function returnToPicker(person: Person, signal: AbortSignal) {
    await fadePersonalLoading(signal);
    if (signal.aborted) return;
    flushSync(() => { setPendingPerson(null); setLoading(false); });
    focusMember(person);
  }
  function cancelLookup() {
    if (!pendingPerson) return;
    selection.current?.abort();
    setOpeningPreviewId(undefined);
    const controller = new AbortController(); selection.current = controller;
    void returnToPicker(pendingPerson, controller.signal);
  }
  async function lookup(person: Person) {
    selection.current?.abort();
    const controller = new AbortController(); selection.current = controller;
    const startedAt = performance.now();
    const preparationBudget = personalLoadingMaximum - (storyMotionEnabled() ? personalLoadingFade : 0);
    const deadline = AbortSignal.timeout(preparationBudget);
    const preparationSignal = AbortSignal.any([controller.signal, deadline]);
    input.current?.blur();
    flushSync(() => {
      setOpeningPreviewId(undefined);
      setPendingPerson(person);
      setLoading(true); setError('');
    });
    storyAudio.current?.prime();
    if (storyMotionEnabled()) void import("../../components/wrapped-recap-motion").catch(() => {});
    let opened = false;
    try {
      const response = await fetch(`/api/wrapped?id=${encodeURIComponent(person.id)}`, { signal: preparationSignal });
      if (!response.ok) throw new Error('Couldn’t load your Wrapped. Select your name to try again.');
      const result: WrappedResponse = await response.json();
      if (controller.signal.aborted) return;
      if (result.status === 'ok') {
        void preloadStories(result.wrapped, controller.signal);
        if (result.wrapped.figure && !savingData()) void import('./figure/stage').catch(() => {});
        const previewId = createSoundtrack(result.wrapped, createStories(result.wrapped))[0]?.deezerId;
        setOpeningPreviewId(previewId);
        const artwork = await preparePersonalRecap(preparationSignal);
        await waitForTimeout(personalLoadingMinimum - (performance.now() - startedAt), controller.signal);
        if (controller.signal.aborted) return;
        if (previewId) await Promise.race([
          storyAudio.current?.playOpening(previewId),
          waitForTimeout(preparationBudget - (performance.now() - startedAt), preparationSignal),
        ]);
        if (controller.signal.aborted) return;
        await enterFromPicker(result.wrapped, controller.signal, artwork);
        opened = true;
      }
      else if ('message' in result) setError(result.message);
    } catch (e) {
      if (!controller.signal.aborted) setError(deadline.aborted
        ? 'Your Wrapped took too long to load. Select your name to try again.'
        : e instanceof Error ? e.message : 'Please try again.');
    }
    finally {
      if (!controller.signal.aborted) {
        if (opened) setLoading(false);
        else await returnToPicker(person, controller.signal);
      }
    }
  }
  async function enterFromHome(wrapped?: Wrapped, activeSelection?: AbortController) {
    if (!activeSelection) selection.current?.abort();
    const controller = activeSelection ?? new AbortController(); selection.current = controller;
    setError('');
    const reveal = () => {
      if (wrapped) { setData(wrapped); setStep(0); }
      else setScreen('search');
    };
    const focusDestination = () => {
      if (!wrapped && matchMedia('(prefers-reduced-motion: reduce)').matches) focusSearchAfterEntrance();
    };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      reveal();
      setTimeout(focusDestination, 0);
      return;
    }
    const ghosts: HTMLElement[] = [];
    function snapshot(source: HTMLElement) {
      const rect = source.getBoundingClientRect();
      const ghost = source.cloneNode(true) as HTMLElement;
      // Freeze descendants too: the edition label has its own typography in the home layout.
      const originals = [source, ...source.querySelectorAll<HTMLElement>('*')];
      const copies = [ghost, ...ghost.querySelectorAll<HTMLElement>('*')];
      originals.forEach((element, index) => {
        const computed = getComputedStyle(element);
        for (const property of computed) copies[index].style.setProperty(property, computed.getPropertyValue(property));
        copies[index].removeAttribute('id');
        copies[index].style.animation = 'none';
        copies[index].style.transition = 'none';
      });
      ghost.setAttribute('aria-hidden', 'true'); ghost.setAttribute('inert', '');
      Object.assign(ghost.style, {
        position: 'fixed', zIndex: '50', pointerEvents: 'none', visibility: 'visible', margin: '0', left: '0', top: '0',
        width: `${rect.width}px`, height: `${rect.height}px`, transformOrigin: 'top left',
        transform: `translate(${rect.left}px, ${rect.top}px)`,
      });
      app.current!.append(ghost); ghosts.push(ghost);
      return { ghost, rect };
    }
    const brand = ['.cw-logo', '.cw-brand-title'].map(selector => snapshot(app.current!.querySelector<HTMLElement>(selector)!));
    const supporting = ['.cw-home-description', '.cw-home-actions'].map(selector => snapshot(app.current!.querySelector<HTMLElement>(selector)!));
    const rect = artwork.current!.getBoundingClientRect();
    const frame = { width: window.innerWidth, height: window.innerHeight };
    const animations: Animation[] = [];
    const cancel = () => animations.forEach(animation => animation.cancel());
    controller.signal.addEventListener('abort', cancel, { once: true });
    try {
      // Keep the same Rive instance mounted while the destination is prepared behind it.
      flushSync(() => {
        setTransitionFrame(frame);
        setHomeDeparting(true); setEntering(true); reveal();
      });
      const timing = { duration: 1280, easing: 'cubic-bezier(.65, 0, .2, 1)', fill: 'forwards' as const };
      // Size the canvas once. The transform moves its centered composition without reallocating the backing buffer.
      const scale = Math.min(rect.width, rect.height) / Math.min(frame.width, frame.height);
      const x = rect.left + rect.width / 2 - frame.width / 2;
      const y = rect.top + rect.height / 2 - frame.height / 2;
      const clipX = Math.max(0, (frame.width - rect.width / scale) / 2);
      const clipY = Math.max(0, (frame.height - rect.height / scale) / 2);
      animations.push(artwork.current!.animate([
        { transform: `translate(${x}px, ${y}px) scale(${scale})`, clipPath: `inset(${clipY}px ${clipX}px)` },
        { transform: 'translate(0, 0) scale(1)', clipPath: 'inset(0px)' },
      ], timing));
      if (!wrapped) animations.push(artwork.current!.animate([
        { opacity: 1 }, { offset: .48, opacity: 1 }, { opacity: 0 },
      ], timing));
      brand.forEach(({ ghost, rect: source }, index) => {
        const target = app.current!.querySelector<HTMLElement>(`.cw-story-toolbar ${index === 0 ? '.cw-logo' : '.cw-brand-title'}`)!;
        const destination = target.getBoundingClientRect();
        const from = `translate(${source.left}px, ${source.top}px)`;
        const to = `translate(${destination.left}px, ${destination.top}px) scale(${destination.width / source.width}, ${destination.height / source.height})`;
        animations.push(ghost.animate([
          { transform: from, opacity: 1 },
          { offset: .28, transform: `translate(${source.left}px, ${Math.max(12, source.top - 20)}px) scale(.96)`, opacity: index === 0 ? 1 : .65 },
          ...(index === 1 ? [{ offset: .62, opacity: 0 }] : []),
          { transform: to, opacity: index === 0 ? 1 : 0 },
        ], timing));
        if (index === 1) {
          const { ghost: wordmark } = snapshot(target);
          animations.push(wordmark.animate([
            { transform: `translate(${destination.left}px, ${destination.top + 10}px)`, opacity: 0 },
            { offset: .65, opacity: 0 },
            { transform: `translate(${destination.left}px, ${destination.top}px)`, opacity: 1 },
          ], timing));
        }
      });
      supporting.forEach(({ ghost, rect: source }) => animations.push(ghost.animate([
        { transform: `translate(${source.left}px, ${source.top}px)`, opacity: 1 },
        { transform: `translate(${source.left}px, ${source.top - 12}px)`, opacity: 0 },
      ], { duration: 240, easing: 'ease-out', fill: 'forwards' })));
      await Promise.all(animations.map(animation => animation.finished.catch(() => {})));
    } finally {
      controller.signal.removeEventListener('abort', cancel);
      ghosts.forEach(ghost => ghost.remove());
      if (!controller.signal.aborted) {
        flushSync(() => { setEntering(false); setTransitionFrame(null); setHomeDeparting(false); });
        focusDestination();
      }
    }
  }
  useEffect(() => {
    if (!entering || data) return;
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') home(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [entering, data]);
  function home() {
    storyNavigation.current?.controller.abort();
    storyNavigation.current = null;
    closingStory.current = false;
    setLeaving(false);
    setBackgroundFailed(false);
    setRecapBuffer(undefined);
    setPendingPerson(null);
    selection.current?.abort(); setEntering(false); setLoading(false); setData(null);
    setHomeDeparting(false);
    setPickerEntranceStarted(false);
    setTransitionFrame(null);
    setArtworkVersion(version => version + 1);
    setScreen('home'); setError('');
  }
  const prepareGroup = useCallback(() => {
    const cached = groupRequest.current;
    if (cached && !cached.controller.signal.aborted) return cached;
    selection.current?.abort();
    const controller = new AbortController();
    selection.current = controller;
    const request = { controller, result: loadGroup(controller.signal) };
    groupRequest.current = request;
    void request.result.catch(() => {
      if (groupRequest.current === request) groupRequest.current = null;
    });
    return request;
  }, []);
  useEffect(() => {
    if (preview || !openingComplete || data || screen !== 'home' || savingData()) return;
    prepareGroup();
    warmStoryImageRenderer();
  }, [preview, openingComplete, data, screen, prepareGroup]);

  async function groupWrapped() {
    const { controller, result } = prepareGroup();
    flushSync(() => { setLoading(true); setError(''); });
    storyAudio.current?.prime();
    try {
      const wrapped = await result;
      if (controller.signal.aborted) return;
      void preloadStories(wrapped, controller.signal, "remaining");
      await enterFromHome(wrapped, controller);
    } catch (e) { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'Please try again.'); }
    finally { if (!controller.signal.aborted) setLoading(false); }
  }
  function changeName(value: string) {
    searchVersion.current++; selection.current?.abort();
    setPendingPerson(null);
    setName(value); setCandidates([]); setActive(-1);
    setError(''); setSearchError(''); setLoading(false); setSearching(canSearchWrapped(value));
  }
  function clearSearch() {
    if (matchMedia('(width <= 700px), (pointer: coarse)').matches) input.current?.blur();
    else input.current?.focus();
    changeName('');
  }
  const lead = story && "leadsTo" in story ? story : null;
  const result = story && "share" in story ? story : null;
  const chapterId = lead?.leadsTo ?? result?.id;
  const genreMix = result && 'genreMix' in result;
  const soundtrack = useMemo(() => data ? createSoundtrack(data, progressStories) : [], [data, progressStories]);
  const soundtrackCursor = useRef<{ plan: typeof soundtrack; index: number } | null>(null);
  const soundtrackIndex = Math.max(step - progressStart, soundtrackCursor.current?.plan === soundtrack
    ? soundtrackCursor.current.index : 0);
  useLayoutEffect(() => {
    // Browsing backward must not restart a song from an earlier block.
    soundtrackCursor.current = { plan: soundtrack, index: soundtrackIndex };
  }, [soundtrack, soundtrackIndex]);
  // The needle controls playback only on the wheel. Keep the story cursor for when we leave.
  const wheelTracks = useMemo(() => genreMix ? genrePreviews(data?.genres[genreIndex]?.topSongs) : undefined,
    [genreMix, data, genreIndex]);
  const currentTrack = wheelTracks ? wheelTracks[0] ?? null : soundtrack[soundtrackIndex] ?? null;
  const nextGenre = genreMix && data ? (genreIndex + 1) % data.genres.length : 0;
  const nextTrackId = genreMix || lead?.leadsTo === "genres"
    ? genrePreviews(data?.genres[nextGenre]?.topSongs)[0]?.deezerId
    : soundtrack.slice(soundtrackIndex + 1).find(track => track && track.deezerId !== currentTrack?.deezerId)?.deezerId;
  const membership = result && 'membership' in result ? result.membership : null;
  const firstShare = result && 'firstShare' in result ? result.firstShare : null;
  const ranking = result && 'ranking' in result ? result.ranking : null;
  const standardResult = result && 'title' in result ? result : null;
  const storyLines = lead?.beats ?? (typeof standardResult?.title === 'string' ? standardResult.title.split('\n') : null);
  const artworkId = artworkFor(chapterId, Boolean(lead));
  const waitingForBackground = entering || (!reducedMotion && !backgroundFailed && readyBackground !== storyId);
  const stats = useMeasurement(data, stories, story?.id ?? "", waitingForBackground || leaving, shareOpen, !!preview);
  const animateStoryText = !waitingForBackground && !reducedMotion;
  const revealPickerTitle = !reducedMotion && pickerEntranceStarted;
  const feature = Boolean(ranking || membership) || chapterId === 'welcome' || chapterId === 'membership' || chapterId === 'shares' || chapterId === 'standout' || chapterId === 'credits'
    || (chapterId === 'received' && data?.scope === 'group');
  const layoutClass = `liner-layout ${lead ? 'liner-lead' : feature ? 'liner-feature' : 'liner-notes'} liner-${story?.id}${membership && story?.id !== 'membership' ? ' liner-membership' : ''}`;
  function renderStory(animate: boolean, waiting: boolean, exporting = false) {
    if (personalFinale && data) {
      if (currentPose && !editing) return <PersonalCard pose={currentPose}
        onStyle={scene => setPose({ ...currentPose, scene })}
        edit={() => setEditing(true)} share={openShare} />;
      return <FigureCard key={data.person.id} allowRefresh={!preview && data !== resumedBox} actionRef={figureAction} data={data} previous={currentPose} onPose={next => {
        setPose(next);
        setEditing(false);
      }} />;
    }
    if (result?.id === "crowd") return <Crowd />;
    if (groupFinale && data) return <GroupCard data={data} />;
    if (genreMix && data) return !waiting && <GenreMix key={storyId} data={data} animate={animate && !shareOpen}
      index={genreIndex} onChange={setGenreIndex} />;
    if (membership) return <MembershipCard key={storyId} content={membership} />;
    if (firstShare) return !waiting && <FirstShareCard key={`${storyId}-${animate}`} content={firstShare} animate={animate} />;
    if (ranking) return <RankingCard key={`${storyId}-${animate}`} content={ranking} animate={animate} staticArtwork={exporting} />;
    return <>
      {(storyLines || standardResult?.title) && <div className="liner-heading" key={'heading-' + storyId}>
        {storyLines ? <StoryHeading lines={storyLines}
          className={lead ? 'liner-beat' : result?.id === 'persona' ? 'liner-title-line cw-persona-title' : 'liner-title-line'}
          settings={{ ...defaultHeadingBlur, ...storyHeadingBlur[data?.scope ?? 'personal'][story?.id ?? ''] }}
          animate={animate} />
          : <h1 className="liner-stat-heading">{standardResult?.title}</h1>}
      </div>}
      {standardResult?.body && <div className="liner-body" key={'body-' + storyId}>{standardResult.body}</div>}
    </>;
  }
  return <main className={`cw-app${!data && screen === 'home' ? ' cw-home cw-home-collection' : data ? ' cw-deck' : ' cw-deck cw-picker-deck'}${pendingPerson ? ' cw-preparing' : ''}${entering ? ' cw-cinema' : ''}${openingComplete ? ' cw-opening-ready' : ' cw-opening-pending'}${fallbackFont ? ' cw-font-fallback' : ''}`} ref={app} aria-busy={!openingComplete} data-ready={openingComplete}>
    <link rel="preload" href="/rive/rive.wasm" as="fetch" type="application/wasm" crossOrigin="anonymous" media="(prefers-reduced-motion: no-preference)" />
    {!preview && <link rel="preload" href="/rive/wrapped-covers.riv" as="fetch" crossOrigin="anonymous" media="(prefers-reduced-motion: no-preference)" />}
    {((!data && screen === 'home') || entering) && <div ref={artwork} className="cw-home-art" aria-hidden="true" style={transitionFrame ? { position: 'fixed', ...transitionFrame, left: 0, top: 0, right: 'auto', transform: 'none', zIndex: 40, pointerEvents: 'none' } : undefined}>
      <Image src="/rive/wrapped-covers-still.png" alt="" width={950} height={950} priority className="cw-home-poster" onLoad={() => setPosterSettled(true)} onError={() => setPosterSettled(true)} />
      {!reducedMotion && <HomeMotion key={artworkVersion} departing={homeDeparting} start={openingComplete} onReady={motionPrepared} onError={motionFailed} />}
    </div>}
    <div className="cw-opening" aria-hidden={openingComplete}>
      <div className="cw-opening-top" aria-hidden="true" />
      <div className="cw-opening-bottom" aria-hidden="true" />
      <span className="cw-opening-status" role="status">Preparing your Wrapped</span>
    </div>
    <section
      ref={deck}
      tabIndex={data ? -1 : undefined}
      inert={!openingComplete}
      data-preview={preview ? '' : undefined}
      className={`cw-story ${story ? `story-${chapterId}${lead ? ' story-lead' : ''}${entering ? ' cw-entering' : ''}` : pendingPerson ? 'cw-person-loading-page' : screen === 'home' ? 'cw-entry' : `cw-search-page${entering ? ' cw-entering' : ''}`}`}
      onPointerDown={event => {
        if (!event.isPrimary) return;
        pointer.current = null;
        if (!data || shareOpen || entering || event.button !== 0 || (event.target as Element).closest('button, a, label, select')) return;
        pointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
      }}
      onPointerCancel={() => { pointer.current = null; }}
      onPointerUp={event => {
        const start = pointer.current;
        if (!start || start.id !== event.pointerId) return;
        pointer.current = null;
        if (entering || (event.target as Element).closest('button, a, label, select')) return;
        const dx = event.clientX - start.x;
        const dy = event.clientY - start.y;
        if (event.pointerType === 'touch' && Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
          move(dx < 0 ? 1 : -1);
        } else if (Math.hypot(dx, dy) < 12) {
          const bounds = event.currentTarget.getBoundingClientRect();
          const position = (event.clientX - bounds.left) / bounds.width;
          if (position < 1 / 3) move(-1);
          else if (position > 2 / 3) move(1);
        }
      }}
      aria-label={data ? `${data.person.name}’s Wrapped` : pendingPerson ? 'Preparing your Wrapped' : 'Find your Compusic Wrapped'}
    >
      <StoryAudio key={data?.scope === 'group' ? 'group' : data?.person.id ?? pendingPerson?.id ?? (loading ? 'group' : undefined)}
        track={currentTrack} wheelTracks={wheelTracks} nextTrackId={nextTrackId} ref={storyAudio}
        preparing={loading && !data} preloadId={pendingPerson ? openingPreviewId : undefined}
        storyId={genreMix ? `${storyId}/${genreIndex}` : storyId} suspended={entering || leaving}>
      {data && story ? <>
        <div className="liner-background" data-background={story.id} data-leaving={leaving} aria-hidden="true">
          <div className="liner-poster" style={{ backgroundImage: `url("${storyPoster(artworkId)}")` }} />
          {!reducedMotion && !backgroundFailed && <RecapMotion buffer={recapBuffer} paused={entering} leaving={leaving} storyId={storyId!} artworkId={artworkId}
            onIntroComplete={setReadyBackground} onError={recapFailed} />}
        </div>
        {preview && <label className="cw-preview-control">
          Story preview
          <select value={step} onChange={event => goToStory(Number(event.target.value))}>
            {previewGroups.map(({ label, stories, start }) => <optgroup key={label} label={label}>
              {stories.map(({ id }, i) => <option key={id} value={start + i}>{label} / {id}</option>)}
            </optgroup>)}
          </select>
        </label>}
        <nav className="cw-story-progress" aria-label="Stories">
          {progressStories.map(({ id }, i) => <button key={id} aria-label={`Go to story ${i + 1} of ${progressStories.length}`} aria-current={step === progressStart + i ? 'step' : undefined} onClick={() => goToStory(progressStart + i)}><span data-complete={progressStart + i < step} /></button>)}
        </nav>
        <header className="cw-story-toolbar">
          <a href="/" className="cw-brand" aria-label="Compusic home"><Logo /><span className="cw-brand-title">Compusic</span></a>
          {!entering && (wheelTracks?.length === 0 ? <span className="cw-now-playing">No preview available</span> : <NowPlaying />)}
          <IconButton className="cw-story-share" aria-label="Share this story" aria-haspopup="dialog"
            disabled={entering || leaving || (personalFinale && (!currentPose || editing))}
            onPointerEnter={warmStoryImageRenderer} onFocus={warmStoryImageRenderer}
            onClick={() => { if (!storyNavigation.current) openShare(); }}>
            <IosShareRounded />
          </IconButton>
        </header>
        <div className="cw-story-viewport">
          <div ref={storyContent} className={`cw-story-content ${layoutClass}`} data-paused={waitingForBackground} aria-live="polite">
            {renderStory(animateStoryText, waitingForBackground)}
          </div>
        </div>
        <StoryShareSheet key={`${data.person.id}/${storyId}/${genreMix ? genreIndex : ""}`}
          revision={personalFinale ? currentPose : data} open={shareOpen} onClose={() => setShareOpen(false)}
          source={storyContent}
          filename={`compusic-${data.scope === 'group' ? 'group-' : ''}${story.id}.png`}
          artwork={result?.id === "crowd" ? <div className="cw-share-crowd"><div className="cg-poster-frame"><img className="cg-poster" src="/figures/crowd.webp" width={2500} height={1855} alt="All 420 Compusic figures standing together" /></div><ProjectImprint /></div> :
            <div className={`cw-share-artwork story-${chapterId}${lead ? " story-lead" : ""}`}>
            {(personalFinale && currentPose) || groupFinale ? <div className="cg-sleeve" data-scene={groupFinale ? (data.crowd ? "Midnight" : "Afterglow") : currentPose?.scene} /> :
            <div className="liner-background">
              <div className="liner-poster" style={{ backgroundImage: `url("${storyPoster(artworkId)}")` }} />
            </div>}
            <div className="cw-share-artwork-brand"><Logo exporting /><span>Compusic</span></div>
            <div className={layoutClass}>{personalFinale && currentPose ? <PersonalCard pose={currentPose} /> : renderStory(false, false, true)}</div>
            <ProjectImprint />
          </div>} />
      </> : pendingPerson ? <PersonalLoading name={pendingPerson.name} onCancel={cancelLookup} /> : screen === 'home' ? <div className="cw-entry-content">
        <header className="cw-home-header">
          <div className="cw-home-brand"><Logo large /><span>Compusic</span></div>
          <ProjectLink />
        </header>
        <div className="cw-home-copy">
          <h1 className="cw-brand-title"><span>All Time</span><br />Wrapped</h1>
          <p className="cw-home-description">Whose music do you want to explore?</p>
          <div className="cw-home-actions">
            <button className="cw-primary-button" disabled={loading || entering || homeDeparting} onClick={() => void enterFromHome()}>Get your wrapped<ArrowForwardRounded /></button>
            <button className="cw-secondary-button" disabled={loading || entering || homeDeparting} onClick={() => void groupWrapped()}>{loading ? 'Unwrapping the group…' : "Compusic’s Wrapped"}</button>
            {error && <p className="cw-error" role="alert">{error}</p>}
          </div>
          {stats.enabled !== null && <button className="cw-stats-choice" onClick={stats.toggle}>
            {!stats.enabled ? "Analytics off · Turn on" : stats.delivery === "unavailable"
              ? "Analytics unavailable · Turn off" : stats.countOnly
              ? "Anonymous recap counts only · Turn off" : "Recap views & slide timing on · Turn off"}
          </button>}
        </div>
      </div> : <>
        <header className="cw-story-toolbar"><a href="/" className="cw-brand" aria-label="Compusic home" onClick={e => { e.preventDefault(); home(); }}><Logo /><span className="cw-brand-title">Compusic</span></a></header>
        <div className="cw-picker-layout">
          <PickerCopy entering={entering}>
            <h1 data-waiting={!reducedMotion && !pickerEntranceStarted ? "" : undefined}>
              <RevealText text="Get Your" className="cw-picker-title-prefix" animate={revealPickerTitle} startDelay={0} wholeLine />
              <br />
              <RevealText text="Wrapped." animate={revealPickerTitle} startDelay={defaultHeadingBlur.stepDuration * 2000} wholeLine />
            </h1>
            <div className="cw-search-content">
              <form className="cw-search" autoComplete="off" onSubmit={e => { e.preventDefault(); if (active >= 0 && candidates[active]) void lookup(candidates[active]); }}>
                <div className="cw-input"><SearchRounded /><input ref={input} id="telegram-name" aria-label="Name on Telegram" type="text" role="combobox" aria-autocomplete="list" aria-expanded={candidates.length > 0} aria-controls="cw-members" aria-activedescendant={active >= 0 ? `cw-member-${active}` : undefined} aria-describedby="cw-search-status" autoComplete="off" autoCapitalize="none" spellCheck={false} value={name} onChange={e => changeName(e.target.value)} onKeyDown={e => {
                  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(0, Math.min(candidates.length - 1, a + (e.key === 'ArrowDown' ? 1 : -1)))); }
                  if (e.key === 'Escape') { changeName(''); }
                }} placeholder="Telegram display name" maxLength={100} />{name && <button type="button" className="cw-icon-button" aria-label="Clear search" onClick={clearSearch}><CloseRounded /></button>}</div>
                <div className="cw-search-results">
                  <div className="cw-picker-results-body">
                    <p id="cw-search-status" className="cw-search-status" role="status">{loading ? 'Unwrapping your history…' : searching ? 'Finding your name…' : searchError || (name.trim() && !canSearchWrapped(name) ? wrappedSearchMinimumMessage : '')}</p>
                    <ul id="cw-members" role="listbox" aria-label="Matching members" aria-busy={searching || loading}>{candidates.map((person, i) => <li key={person.id} id={`cw-member-${i}`} role="option" aria-selected={active === i} onMouseDown={e => e.preventDefault()}><button type="button" className={active === i ? 'is-active' : ''} disabled={loading} onClick={() => void lookup(person)}><span className="cw-avatar" aria-hidden="true"><GraphicEqRounded /></span><span className="cw-member-copy"><strong dir="auto" data-has-username={person.username ? "" : undefined}><bdi>{person.name}</bdi>{person.username && <> <bdi dir="ltr">(@{person.username})</bdi></>}</strong><small>{person.sharedCount ? `${count(person.sharedCount)} music ${person.sharedCount === 1 ? 'share' : 'shares'} all time` : 'No music shares'}</small></span><ArrowForwardRounded /></button></li>)}</ul>
                    {error && <p className="cw-error" role="alert">{error}</p>}
                  </div>
                </div>
              </form>
            </div>
          </PickerCopy>
          <div className="cw-picker-art" aria-hidden="true">
            {reducedMotion
              ? <img className="cw-people-poster" src={process.env.NEXT_PUBLIC_WRAPPED_PEOPLE_POSTER || "/rive/wrapped-people-still.png"} alt="" />
              : <PeopleMotion arriving={entering} onEntranceStart={startPickerEntrance} onEntranceComplete={focusSearchAfterEntrance} />}
          </div>
        </div>
      </>}
      </StoryAudio>
    </section>
  </main>;
}
