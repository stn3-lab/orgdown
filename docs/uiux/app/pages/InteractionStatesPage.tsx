
import React, { useState } from 'react';
import SectionShell from '../components/common/SectionShell.tsx';
import { MousePointerClick, Eye, Hand, Accessibility, CheckSquare, XSquare } from 'lucide-react';

interface StateCardProps {
  title: string;
  purpose: string;
  visuals: string[];
  icon: React.ElementType;
  demoElement?: React.ReactNode;
}

const StateCard: React.FC<StateCardProps> = ({ title, purpose, visuals, icon: Icon, demoElement }) => (
  <div className="bg-bg-base dark:bg-slate-950 p-4 rounded-lg border border-border-default dark:border-slate-700 shadow-md">
    <div className="flex items-center mb-2">
      <Icon size={20} className="mr-2 text-brand-primary" />
      <h4 className="text-body font-semibold text-text-primary dark:text-slate-100">{title}</h4>
    </div>
    <p className="text-small text-text-secondary dark:text-slate-400 mb-2"><strong>Purpose:</strong> {purpose}</p>
    <p className="text-small text-text-secondary dark:text-slate-400 mb-1"><strong>Visuals:</strong></p>
    <ul className="list-disc pl-5 text-small text-text-secondary dark:text-slate-400 space-y-1">
      {visuals.map((visual, index) => <li key={index} dangerouslySetInnerHTML={{ __html: visual.replace(/`([^`]+)`/g, '<code class="text-xs p-0.5 bg-bg-subtle dark:bg-slate-900 rounded">$1</code>') }}></li>)}
    </ul>
    {demoElement && (
      <div className="mt-3 pt-3 border-t border-border-subtle dark:border-slate-800">
        <h5 className="text-xs font-semibold text-text-secondary dark:text-slate-400 mb-2">DEMO:</h5>
        <div className="flex items-center space-x-2">
          {demoElement}
        </div>
      </div>
    )}
  </div>
);

const InteractionStatesPage: React.FC = () => {
  const [isSelected, setIsSelected] = useState(false);

  const corePrinciples = [
    "Every user action receives immediate and unambiguous visual response.",
    "Interactions leverage Z-axis model (lift on hover, push on press).",
    "Focus state must be distinct and highly visible for keyboard navigation (critical for accessibility).",
    "Consistent interaction patterns for similar components build intuition.",
    "Respect user's OS preference for reduced motion."
  ];

  const states: Omit<StateCardProps, 'icon'>[] = [
    {
      title: 'A. Default',
      purpose: "The element's normal, resting state.",
      visuals: ["As defined in Visual Style & Effects. Buttons `rounded-full`, cards `rounded-xl`. Resting at Layer 2 (`shadow-md`)."],
      demoElement: (
        <button className="px-4 py-2 bg-brand-primary text-white rounded-full shadow-md text-sm">
          Default Button
        </button>
      )
    },
    {
      title: 'B. Hover',
      purpose: 'To signal interactivity and invite click. Answers "Can I click this?"',
      visuals: [
        "Background: Subtly darkens (e.g., Brand Blue -> darker shade; `bg-subtle` -> `bg-ui`). In dark mode, `dark:bg-slate-900` -> `dark:bg-slate-800`.",
        "Transform: Slight upward translation: `transform: translateY(-2px)`.",
        "Shadow: Grows slightly larger/softer: `shadow-md` -> `shadow-lg`."
      ],
      demoElement: (
        <button
          className="px-4 py-2 bg-brand-primary text-white rounded-full shadow-md text-sm transition-all duration-150 ease-out
                     hover:bg-blue-700 hover:-translate-y-0.5 hover:shadow-lg
                     dark:hover:bg-blue-500" // Example dark mode hover for brand
        >
          Hover Me
        </button>
      )
    },
    {
      title: 'C. Focus',
      purpose: 'Clearly indicate active element for keyboard navigation. Critical for accessibility.',
      visuals: [
        "Outline: 2px solid Brand Blue outline.",
        "Offset: Outline has `outline-offset: 2px` (sits outside element). Dark mode offset from `dark:bg-slate-950` or `dark:bg-slate-900`.",
        "Note: If hovered and focused, displays both hover visuals and focus ring.",
        "Consistency: For elements with existing borders (inputs, secondary buttons), may use thicker/color-changed border instead of double outline."
      ],
      demoElement: (
        <button
          className="px-4 py-2 bg-brand-primary text-white rounded-full shadow-md text-sm
                     focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900"
        >
          Focus Me (Tab)
        </button>
      )
    },
    {
      title: 'D. Active / Pressed',
      purpose: 'Instant confirmation of click/tap registration.',
      visuals: [
        "Background: Becomes its darkest shade.",
        "Transform: Hover 'lift' removed, element slightly pushed down: `transform: translateY(1px)`.",
        "Shadow: Significantly reduced or removed (`shadow-sm` or `shadow-none`) for 'pressed in' effect."
      ],
      demoElement: (
        <button
          className="px-4 py-2 bg-brand-primary text-white rounded-full shadow-md text-sm transition-all duration-100 ease-out
                     active:bg-blue-800 active:translate-y-px active:shadow-sm
                     dark:active:bg-blue-600" // Example dark mode active for brand
        >
          Press Me
        </button>
      )
    },
    {
      title: 'E. Selected / Checked',
      purpose: 'Indicates a persistent, chosen state (e.g., active page, checked item).',
      visuals: [
        "Buttons/Tabs: Remains in 'active' color state (e.g., solid Brand Blue background) without transform/shadow. Text weight may increase to `SemiBold`.",
        "List Items/Cards: Clear visual marker, e.g., 2px vertical Brand Blue accent bar on left. Background may change to subtle light blue (`bg-blue-50 dark:bg-blue-900/[.2]`)."
      ],
      demoElement: (
        <button
          onClick={() => setIsSelected(!isSelected)}
          className={`px-4 py-2 rounded-full shadow-md text-sm font-semibold transition-colors
                     ${isSelected
                       ? 'bg-brand-primary text-white'
                       : 'bg-bg-ui dark:bg-slate-700 text-text-primary dark:text-slate-100'
                     }`}
        >
          {isSelected ? 'Selected' : 'Select Me'}
        </button>
      )
    },
    {
      title: 'F. Disabled',
      purpose: 'Clearly communicate an element is not currently interactive.',
      visuals: [
        "Opacity: Reduced to 0.5.",
        "Cursor: CSS `cursor: not-allowed` applied.",
        "Effects: All hover, focus, active state effects removed. Element is visually and functionally inert."
      ],
      demoElement: (
        <button
          className="px-4 py-2 bg-brand-primary text-white rounded-full shadow-md text-sm opacity-50 cursor-not-allowed"
          disabled
        >
          Disabled Button
        </button>
      )
    },
  ];

  const stateIcons = [Eye, MousePointerClick, Accessibility, Hand, CheckSquare, XSquare];


  return (
    <SectionShell title="Interaction States" description="Visual feedback for UI elements across different states (Guideline Section 9).">

      <div className="p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">Core Principles</h3>
        <ul className="list-disc pl-5 space-y-2 text-body text-text-secondary dark:text-slate-400">
          {corePrinciples.map((principle, index) => <li key={index}>{principle}</li>)}
        </ul>
      </div>

      <div className="mt-8">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-6">State Definitions & Visual Specifications</h3>
        <div className="grid md:grid-cols-2 gap-6">
          {states.map((state, index) => <StateCard key={state.title} {...state} icon={stateIcons[index]} />)}
        </div>
      </div>

       <div className="mt-8 p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">Reduced Motion (Accessibility)</h3>
        <p className="text-body text-text-secondary dark:text-slate-400">
          The system must respect the user's operating system preference for reduced motion. When
          <code className="bg-bg-base dark:bg-slate-950 text-sm p-1 rounded-md mx-1">prefers-reduced-motion</code> is enabled,
          all decorative or non-essential animations (element slide-ins, fades, background transitions) should be disabled.
          Only essential transitions that communicate state changes (e.g., color fades for feedback) should be retained.
          This ensures an inclusive experience for users sensitive to motion.
        </p>
      </div>

    </SectionShell>
  );
};

export default InteractionStatesPage;
