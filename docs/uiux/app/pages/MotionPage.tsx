
import React, { useState } from 'react';
import SectionShell from '../components/common/SectionShell.tsx';
import { PlayCircle, Zap } from 'lucide-react';

const AnimatedBox: React.FC<{ animationClass: string, text: string, triggerKey: number }> = ({ animationClass, text, triggerKey }) => {
  return (
    <div key={triggerKey} className={`w-24 h-16 bg-brand-primary text-white flex items-center justify-center rounded-md text-xs p-2 ${animationClass}`}>
      {text}
    </div>
  );
};

const MotionPage: React.FC = () => {
  const [triggerAppear, setTriggerAppear] = useState(0);
  const [triggerModal, setTriggerModal] = useState(0);

  const corePrinciples = [
    "Purposeful & Informative: Animations guide focus, provide feedback, illustrate hierarchy, and enhance spatial awareness.",
    "Responsive & Performant: Motion feels immediate and fluid (60 FPS), prioritizing CSS transforms.",
    "Subtle & Swift: Animations enhance, not distract. Quick and subtle, avoiding overly long or flashy effects.",
    "Consistent & Predictable: Similar interactions use same animation patterns, building user intuition.",
    "Accessibility & Reduced Motion: Respects user's OS preference (`prefers-reduced-motion`). Disables non-essential animations, retains essential state change transitions."
  ];

  const timingScale = [
    { name: 'Short (Fast)', duration: '100ms - 150ms', usage: 'Reactive feedback (buttons, toggles), color fades.' },
    { name: 'Medium (Default)', duration: '200ms - 300ms', usage: 'Standard component transitions (expand/collapse, new card appearing).' },
    { name: 'Long (Deliberate)', duration: '300ms - 400ms', usage: 'Large-scale screen transitions (modals, sidebars).' },
  ];

  const easingFunctions = [
    { name: 'Default Easing', value: 'ease-in-out (0.4, 0, 0.2, 1)', usage: 'Most animations (movement, size changes) for natural acceleration/deceleration.' },
    { name: 'Exit Easing', value: 'ease-out (0, 0, 0.2, 1)', usage: 'Elements exiting screen (notifications). Starts fast, slows down.' },
    { name: 'Entrance Easing', value: 'ease-in (0.4, 0, 1, 1)', usage: 'Elements entering screen. Starts slow, accelerates.' },
  ];

  const commonPatterns = [
    {
      name: 'State Transitions (e.g., Hover, Press)',
      description: 'Changes to `transform` (for lifting/pressing) and `box-shadow`. Uses Short (150ms) duration and `ease-out` easing for responsive feedback.',
      demo: (
        <button className="h-10 px-6 rounded-full text-sm font-semibold bg-brand-primary text-white transition-all duration-150 ease-out hover:shadow-lg hover:-translate-y-0.5 active:shadow-sm active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950">
          Hover/Press Me
        </button>
      )
    },
    {
      name: 'Element Appearance / Disappearance',
      description: 'Combination of `opacity` (fade in/out) and subtle `transform: translateY(16px)` (slide up from below). Uses Medium (250ms) duration and `ease-in-out` easing for gentle arrival.',
      demoKey: 'appear',
      demoComponent: triggerKey => <AnimatedBox triggerKey={triggerKey} animationClass="animate-fadeInUp" text="Appears!" />,
      triggerAction: () => setTriggerAppear(prev => prev + 1)
    },
    {
      name: 'Modal & Sidebar Transitions',
      description: 'Modal: `opacity` & `transform: scale(0.95)` to `scale(1)`. Sidebar: `transform: translateX()`. Uses Long (350ms) duration and `ease-in-out` easing for comfortable context change.',
      demoKey: 'modal',
      demoComponent: triggerKey => (
         <div key={triggerKey} className="w-40 h-24 bg-bg-base dark:bg-slate-950 rounded-xl shadow-xl flex flex-col items-center justify-center p-2 animate-scaleIn text-center">
            <p className="text-xs text-text-primary dark:text-slate-100">Modal-like</p>
            <button className="mt-2 text-xs px-2 py-1 bg-brand-primary text-white rounded-md">OK</button>
        </div>
      ),
      triggerAction: () => setTriggerModal(prev => prev + 1)
    },
     {
      name: 'List Reordering (e.g., Drag and Drop)',
      description: 'Items smoothly animate to new positions. Crucial for intuitive drag-and-drop. Uses Medium (250ms) duration and `ease-in-out` easing.',
      demo: <p className="text-small text-text-secondary dark:text-slate-400 italic">(Conceptual: Requires more complex state management for a live demo here)</p>
    }
  ];

  const animationStyles = `
    @keyframes fadeInUp {
      from { opacity: 0; transform: translateY(16px); }
      to { opacity: 1; transform: translateY(0); }
    }
    .animate-fadeInUp { animation: fadeInUp 0.25s ease-in-out; }

    @keyframes scaleIn {
      from { opacity: 0; transform: scale(0.95); }
      to { opacity: 1; transform: scale(1); }
    }
    .animate-scaleIn { animation: scaleIn 0.35s ease-in-out; }
  `;


  return (
    <SectionShell title="Motion & Animation Principles" description="Guiding principles for UI animations and transitions in OrgDown (Guideline Section 11).">
      <style>{animationStyles}</style>
      <div className="p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">Core Principles</h3>
        <ul className="list-disc pl-5 space-y-2 text-body text-text-secondary dark:text-slate-400">
          {corePrinciples.map(principle => <li key={principle} dangerouslySetInnerHTML={{ __html: principle.replace(/`([^`]+)`/g, '<code class="text-xs p-0.5 bg-bg-base dark:bg-slate-950 rounded">$1</code>') }}></li>)}
        </ul>
      </div>

      <div className="mt-8 p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">Animation Parameters (The "Physics" of the UI)</h3>

        <h4 className="text-body font-semibold text-text-primary dark:text-slate-100 mb-2 mt-4">Timing Scale (Duration)</h4>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-small mb-4">
            <thead className="text-label text-text-secondary dark:text-slate-400 uppercase">
              <tr>
                <th className="py-2 px-3 font-medium">Name</th>
                <th className="py-2 px-3 font-medium">Duration</th>
                <th className="py-2 px-3 font-medium">Usage</th>
              </tr>
            </thead>
            <tbody className="text-text-primary dark:text-slate-100">
              {timingScale.map(item => (
                <tr key={item.name} className="border-t border-border-subtle dark:border-slate-800">
                  <td className="py-2 px-3 font-medium">{item.name}</td>
                  <td className="py-2 px-3">{item.duration}</td>
                  <td className="py-2 px-3">{item.usage}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h4 className="text-body font-semibold text-text-primary dark:text-slate-100 mb-2 mt-6">Easing Functions</h4>
         <div className="overflow-x-auto">
          <table className="w-full text-left text-small">
            <thead className="text-label text-text-secondary dark:text-slate-400 uppercase">
              <tr>
                <th className="py-2 px-3 font-medium">Name</th>
                <th className="py-2 px-3 font-medium">Value (Cubic Bezier)</th>
                <th className="py-2 px-3 font-medium">Usage</th>
              </tr>
            </thead>
            <tbody className="text-text-primary dark:text-slate-100">
              {easingFunctions.map(item => (
                <tr key={item.name} className="border-t border-border-subtle dark:border-slate-800">
                  <td className="py-2 px-3 font-medium">{item.name}</td>
                  <td className="py-2 px-3 font-mono text-xs">{item.value}</td>
                  <td className="py-2 px-3">{item.usage}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="mt-8 p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">Common Animation Patterns</h3>
        <div className="space-y-8">
          {commonPatterns.map(pattern => (
            <div key={pattern.name} className="p-4 border border-border-default dark:border-slate-700 rounded-lg bg-bg-base dark:bg-slate-950">
              <h4 className="text-body font-semibold text-text-primary dark:text-slate-100 mb-2">{pattern.name}</h4>
              <p className="text-small text-text-secondary dark:text-slate-400 mb-3" dangerouslySetInnerHTML={{ __html: pattern.description.replace(/`([^`]+)`/g, '<code class="text-xs p-0.5 bg-bg-subtle dark:bg-slate-900 rounded">$1</code>') }} />
              <div className="min-h-[70px] flex items-center">
                {pattern.demo && pattern.demo}
                {pattern.demoComponent && pattern.triggerAction && (
                  <div className="flex items-center space-x-4">
                    <button
                      onClick={pattern.triggerAction}
                      className="p-2 rounded-md bg-brand-primary text-white hover:bg-blue-700 text-sm flex items-center"
                      aria-label={`Trigger ${pattern.name} animation`}
                    >
                      <PlayCircle size={16} className="mr-1" /> Replay
                    </button>
                    {pattern.demoKey === 'appear' && pattern.demoComponent(triggerAppear)}
                    {pattern.demoKey === 'modal' && pattern.demoComponent(triggerModal)}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-8 p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <div className="flex items-start">
            <Zap size={24} className="text-ai-accent mr-3 flex-shrink-0 mt-1" />
            <div>
                <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-2">A Note on Implementation</h3>
                <p className="text-body text-text-secondary dark:text-slate-400">
                    The animation examples on this page (fadeInUp, scaleIn) are implemented using simple CSS keyframes injected via a style tag for demonstration purposes. In a full application, these would be partof the global CSS or managed by a CSS-in-JS solution and integrated with Tailwind CSS utility classes (e.g., via `tailwind.config.js` animation extensions).
                    The goal here is to illustrate the *principles* and *intended feel* of the motion rather than to provide a production-ready animation library.
                </p>
            </div>
        </div>
      </div>

    </SectionShell>
  );
};

export default MotionPage;
