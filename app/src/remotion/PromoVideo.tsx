import { TransitionSeries, linearTiming, springTiming } from '@remotion/transitions';
import { fade } from '@remotion/transitions/fade';
import { slide } from '@remotion/transitions/slide';
import {
  AbsoluteFill,
  Easing,
  Img,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import Footer from '../components/Footer';
import Header from '../components/Header';
import Login from '../components/Login';
import StatsPanel from '../components/StatsPanel';
import TaskPanel from '../components/TaskPanel';
import TimerPanel from '../components/TimerPanel';
import WeeklyGoalCard from '../components/WeeklyGoalCard';
import '../index.css';
import { ensurePromoSeeded } from './promoState';
import './promo.css';

export const PROMO_FPS = 30;

// Total output stays at 60s (1800f at 30fps) because transitions overlap sequences.
const INTRO_DURATION = 360;
const LOGIN_DURATION = 180;
const FOCUS_DURATION = 390;
const TASKS_DURATION = 390;
const STATS_DURATION = 330;
const OUTRO_DURATION = 210;
const TRANSITION_DURATION = 12;

export const PROMO_DURATION_IN_FRAMES = 1800;

const noop = () => undefined;

const introProblemPills = [
  'Too many tabs open',
  'Context switching all day',
  'Tasks and timer disconnected',
];

const introHighlights = [
  'Pomodoro focus cycles with live controls',
  'Task priorities + active task workflow',
  'Weekly pace and mission progress',
  'Stats export in CSV and JSON',
];

const loginHighlights = [
  'Email / password login',
  'Google Sign-In',
  'Private workspace',
  'Mobile-first layout',
];

const focusHighlights = [
  'Live focus ring + cycle tracking',
  'Active task always visible',
  'Weekly target summary + details',
  'Start / pause / reset / skip controls',
];

const taskHighlights = [
  'Create tasks in modal (clean UI)',
  'Priority-first sorting',
  'Set active in one click',
  'Archive / restore / delete',
  'JSON import / export',
];

const statsHighlights = [
  'Day / week / month filters',
  'Focus vs break tracked time',
  'Weekly goal insight with pace status',
  'Session timeline history',
  'Export CSV / JSON',
];

const closingHighlights = [
  'Launching today',
  'GitHub soon',
  'Feedback welcome',
  'Built with React + Firebase + Remotion',
];

type TypewriterLineProps = {
  text: string;
  startFrame?: number;
  charactersPerFrame?: number;
  className?: string;
};

const TypewriterLine = ({
  text,
  startFrame = 0,
  charactersPerFrame = 1.2,
  className = '',
}: TypewriterLineProps) => {
  const frame = useCurrentFrame();
  const reveal = Math.max(0, (frame - startFrame) * charactersPerFrame);
  const visibleChars = Math.floor(
    interpolate(reveal, [0, text.length], [0, text.length], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    }),
  );
  const cursorVisible = Math.floor(frame / 8) % 2 === 0;
  const visibleText = text.slice(0, visibleChars);

  return (
    <p className={`promo-typewriter ${className}`.trim()}>
      {visibleText}
      <span className="promo-typewriter-cursor">{cursorVisible ? '|' : ' '}</span>
    </p>
  );
};

type SceneHeadingProps = {
  eyebrow?: string;
  title: string;
  subtitle: string;
};

const SceneHeading = ({ eyebrow, title, subtitle }: SceneHeadingProps) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({
    frame,
    fps,
    config: { damping: 200 },
    durationInFrames: 36,
  });
  const lift = interpolate(enter, [0, 1], [24, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <div className="promo-heading" style={{ opacity: enter, transform: `translateY(${lift}px)` }}>
      {eyebrow ? <p className="promo-kicker">{eyebrow}</p> : null}
      <h2>{title}</h2>
      <p className="promo-subtitle">{subtitle}</p>
    </div>
  );
};

type FeatureRailProps = {
  items: string[];
  speed?: number;
  centered?: boolean;
};

const FeatureRail = ({ items, speed = 1.9, centered = false }: FeatureRailProps) => {
  const frame = useCurrentFrame();
  const itemWidth = 420;
  const cycleWidth = Math.max(itemWidth, items.length * itemWidth);
  const offset = (frame * speed) % cycleWidth;
  const repeatedItems = [...items, ...items, ...items];
  const shimmer = interpolate(Math.sin(frame / 18), [-1, 1], [0.22, 0.68]);

  return (
    <div className={`promo-rail ${centered ? 'promo-rail-centered' : ''}`}>
      <span className="promo-rail-sheen" style={{ opacity: shimmer }} aria-hidden="true" />
      <div className="promo-rail-track" style={{ transform: `translateX(-${offset}px)` }}>
        {repeatedItems.map((item, index) => (
          <div className="promo-rail-item" key={`${item}-${index}`}>
            <span className="promo-rail-dot" aria-hidden="true" />
            <span>{item}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

type ChipRowProps = {
  items: string[];
  startFrame?: number;
  className?: string;
};

const ChipRow = ({ items, startFrame = 0, className = '' }: ChipRowProps) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  return (
    <div className={`promo-chip-row ${className}`.trim()}>
      {items.map((item, index) => {
        const localFrame = Math.max(0, frame - startFrame - index * 8);
        const enter = spring({
          frame: localFrame,
          fps,
          config: { damping: 220 },
          durationInFrames: 28,
        });
        const rise = interpolate(enter, [0, 1], [10, 0], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        });

        return (
          <div
            className="promo-chip"
            key={item}
            style={{ opacity: enter, transform: `translateY(${rise}px) scale(${0.95 + enter * 0.05})` }}
          >
            <span className="promo-chip-dot" aria-hidden="true" />
            <span>{item}</span>
          </div>
        );
      })}
    </div>
  );
};

const LaunchBadge = ({ label }: { label: string }) => {
  const frame = useCurrentFrame();
  const pulse = interpolate(Math.sin(frame / 14), [-1, 1], [0.94, 1.02]);

  return (
    <div className="promo-launch-badge" style={{ transform: `scale(${pulse})` }}>
      <span className="promo-launch-badge-dot" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
};

const HookScene = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const questionEnter = spring({
    frame,
    fps,
    config: { damping: 200 },
    durationInFrames: 44,
  });
  const revealEnter = spring({
    frame: Math.max(0, frame - 130),
    fps,
    config: { damping: 220 },
    durationInFrames: 44,
  });
  const logoPulse = interpolate(Math.sin(frame / 16), [-1, 1], [0.98, 1.03]);
  const drift = interpolate(frame, [0, INTRO_DURATION], [8, -8], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.sin),
  });

  return (
    <AbsoluteFill className="promo-scene promo-hook-scene">
      <div className="promo-hook-orb promo-hook-orb-left" aria-hidden="true" />
      <div className="promo-hook-orb promo-hook-orb-right" aria-hidden="true" />

      <div className="promo-hook-layout">
        <div
          className="promo-hook-copy-shell"
          style={{
            opacity: questionEnter,
            transform: `translateY(${interpolate(questionEnter, [0, 1], [24, 0])}px)`,
          }}
        >
          <LaunchBadge label="Launching today" />
          <p className="promo-kicker">FOCUS PROBLEM</p>
          <h1 className="promo-hook-question">
            Have you ever had trouble focusing on one thing at a time?
          </h1>
          <p className="promo-hook-copy">
            Same here. That is why I built a workspace that brings timer, tasks, and progress into one flow.
          </p>
          <ChipRow items={introProblemPills} startFrame={24} className="promo-chip-row-wide" />
        </div>

        <div
          className="promo-hook-reveal-card surface"
          style={{
            opacity: revealEnter,
            transform: `translateY(${interpolate(revealEnter, [0, 1], [22, 0])}px) scale(${0.96 + revealEnter * 0.04})`,
          }}
        >
          <div className="promo-logo-shell promo-logo-shell--hero" style={{ transform: `translateY(${drift}px) scale(${logoPulse})` }}>
            <Img src={staticFile('icons/icon.png')} className="promo-logo" />
          </div>
          <div className="promo-hook-reveal-copy">
            <p className="promo-kicker">Temporal Horizon</p>
            <h2>Pomodoro timer + task management + stats</h2>
            <p className="promo-subtitle">
              Sci-fi UI, practical workflow, and real components from my app.
            </p>
          </div>
        </div>
      </div>

      <div className="promo-bottom-stack">
        <TypewriterLine
          text="Simple idea: less friction, more real focus."
          startFrame={36}
          charactersPerFrame={1.35}
          className="promo-typewriter-center"
        />
        <FeatureRail items={introHighlights} speed={1.25} centered />
      </div>
    </AbsoluteFill>
  );
};

const LoginScene = () => {
  const frame = useCurrentFrame();
  const drift = interpolate(frame, [0, LOGIN_DURATION], [8, -8], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.sin),
  });
  const zoom = interpolate(frame, [0, LOGIN_DURATION], [0.93, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill className="promo-scene promo-panel-scene">
      <SceneHeading
        eyebrow="Quick Start"
        title="Quick access to your workspace"
        subtitle="Email/password or Google Sign-In to get into your focus workspace instantly."
      />

      <div className="promo-device promo-device-login" style={{ transform: `translateY(${drift}px) scale(${zoom})` }}>
        <Login />
      </div>

      <div className="promo-bottom-stack">
        <ChipRow items={loginHighlights} startFrame={20} />
        <TypewriterLine
          text="Open the app, choose a task, press Start."
          startFrame={28}
          charactersPerFrame={1.45}
        />
      </div>
    </AbsoluteFill>
  );
};

const FocusScene = () => {
  const frame = useCurrentFrame();
  const dashboardFloat = interpolate(frame, [0, FOCUS_DURATION], [10, -10], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.sin),
  });

  return (
    <AbsoluteFill className="promo-scene promo-panel-scene">
      <SceneHeading
        eyebrow="Focus Engine"
        title="Timer + active task + weekly mission"
        subtitle="The core workflow: live session, selected task, and weekly pace always visible."
      />

      <div className="promo-dashboard-frame" style={{ transform: `translateY(${dashboardFloat}px)` }}>
        <div className="promo-dashboard-shell">
          <Header view="focus" onOpenSettings={noop} onOpenStats={noop} onOpenFocus={noop} />
          <main className="main-grid promo-main-grid">
            <section className="panel surface panel-focus">
              <div className="focus-stack">
                <TimerPanel />
                <WeeklyGoalCard />
              </div>
            </section>
          </main>
        </div>
      </div>

      <div className="promo-bottom-stack">
        <ChipRow
          items={[
            'Focus mode + cycle count',
            'Active task linked',
            'Weekly pace status',
          ]}
          startFrame={18}
        />
        <FeatureRail items={focusHighlights} speed={1.35} />
      </div>
    </AbsoluteFill>
  );
};

const TasksScene = () => {
  const frame = useCurrentFrame();
  const panY = interpolate(frame, [0, TASKS_DURATION], [22, -14], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.sin),
  });

  return (
    <AbsoluteFill className="promo-scene promo-panel-scene">
      <SceneHeading
        eyebrow="Task Command Center"
        title="Organize tasks without cluttering the UI"
        subtitle="Priorities, active task, archive, and JSON import/export in one panel."
      />

      <div className="promo-dashboard-frame">
        <div className="promo-dashboard-shell">
          <Header view="focus" onOpenSettings={noop} onOpenStats={noop} onOpenFocus={noop} />
          <main className="main-grid promo-main-grid promo-main-grid-single">
            <section className="panel surface panel-tasks" style={{ transform: `translateY(${panY}px)` }}>
              <TaskPanel />
            </section>
          </main>
        </div>
      </div>

      <div className="promo-bottom-stack">
        <ChipRow items={['New task modal', 'Priority badges', 'Set active / Archive flow']} startFrame={18} />
        <FeatureRail items={taskHighlights} speed={1.45} />
      </div>
    </AbsoluteFill>
  );
};

const StatsScene = () => {
  const frame = useCurrentFrame();
  const floatY = interpolate(frame, [0, STATS_DURATION], [10, -8], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.sin),
  });

  return (
    <AbsoluteFill className="promo-scene promo-panel-scene">
      <SceneHeading
        eyebrow="Stats That Matter"
        title="Useful data, not just numbers"
        subtitle="Review sessions by day, week, or month and export logs as CSV or JSON."
      />

      <div className="promo-dashboard-frame" style={{ transform: `translateY(${floatY}px)` }}>
        <div className="promo-dashboard-shell">
          <Header view="stats" onOpenSettings={noop} onOpenStats={noop} onOpenFocus={noop} />
          <main className="stats-page promo-stats-page">
            <section className="panel surface stats-page-panel panel-stats">
              <StatsPanel />
            </section>
          </main>
        </div>
      </div>

      <div className="promo-bottom-stack">
        <ChipRow
          items={[
            'Day / Week / Month filters',
            'Weekly goal insight',
            'Timeline + exports',
          ]}
          startFrame={18}
        />
        <FeatureRail items={statsHighlights} speed={1.4} />
      </div>
    </AbsoluteFill>
  );
};

const OutroScene = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({
    frame,
    fps,
    config: { damping: 200 },
    durationInFrames: 40,
  });
  const rise = interpolate(enter, [0, 1], [20, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill className="promo-scene promo-outro-scene">
      <div className="promo-outro-card surface" style={{ opacity: enter, transform: `translateY(${rise}px)` }}>
        <LaunchBadge label="Today I am sharing it" />
        <Img src={staticFile('icons/icon.png')} className="promo-outro-logo" />
        <h2>Temporal Horizon</h2>
        <p className="promo-subtitle">
          I built this app to focus better on one task at a time.
        </p>
        <ChipRow items={closingHighlights} startFrame={10} className="promo-chip-row-center" />
        <TypewriterLine
          text="GitHub soon. If you try it, I would love your feedback."
          startFrame={18}
          charactersPerFrame={1.45}
          className="promo-typewriter-center"
        />
      </div>

      <div className="promo-footer-frame">
        <Footer />
      </div>
    </AbsoluteFill>
  );
};

const softTiming = linearTiming({ durationInFrames: TRANSITION_DURATION });
const glideTiming = springTiming({
  durationInFrames: TRANSITION_DURATION,
  config: { damping: 200 },
});

ensurePromoSeeded();

export const PromoVideo = () => {
  return (
    <AbsoluteFill className="promo-root">
      <TransitionSeries>
        <TransitionSeries.Sequence durationInFrames={INTRO_DURATION} premountFor={PROMO_FPS}>
          <HookScene />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition presentation={fade()} timing={softTiming} />

        <TransitionSeries.Sequence durationInFrames={LOGIN_DURATION} premountFor={PROMO_FPS}>
          <LoginScene />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={slide({ direction: 'from-right' })}
          timing={glideTiming}
        />

        <TransitionSeries.Sequence durationInFrames={FOCUS_DURATION} premountFor={PROMO_FPS}>
          <FocusScene />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition presentation={fade()} timing={softTiming} />

        <TransitionSeries.Sequence durationInFrames={TASKS_DURATION} premountFor={PROMO_FPS}>
          <TasksScene />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={slide({ direction: 'from-left' })}
          timing={glideTiming}
        />

        <TransitionSeries.Sequence durationInFrames={STATS_DURATION} premountFor={PROMO_FPS}>
          <StatsScene />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition presentation={fade()} timing={softTiming} />

        <TransitionSeries.Sequence durationInFrames={OUTRO_DURATION} premountFor={PROMO_FPS}>
          <OutroScene />
        </TransitionSeries.Sequence>
      </TransitionSeries>
    </AbsoluteFill>
  );
};
