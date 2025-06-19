
import React from 'react';
import SectionShell from '../components/common/SectionShell.tsx';
import { Save, X, Trash2, PlusCircle, ArrowRight } from 'lucide-react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'tertiary' | 'destructive';
  icon?: React.ElementType;
  iconPosition?: 'left' | 'right';
}

const DemoButton: React.FC<ButtonProps> = ({
  variant = 'primary',
  icon: Icon,
  iconPosition = 'left',
  children,
  className,
  ...props
}) => {
  let baseClasses = "h-10 px-6 rounded-full text-sm font-semibold flex items-center justify-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950";
  const iconMargin = children ? (iconPosition === 'left' ? "mr-2" : "ml-2") : "";

  switch (variant) {
    case 'primary':
      baseClasses += " bg-brand-primary text-white hover:bg-blue-700 active:bg-blue-800 hover:shadow-lg active:shadow-sm hover:-translate-y-0.5 active:translate-y-px";
      // No specific dark classes needed if brand-primary is the same in both modes & hover/active are direct color values
      break;
    case 'secondary':
      baseClasses += " bg-bg-ui dark:bg-slate-800 text-text-primary dark:text-slate-100 border border-border-default dark:border-slate-700 hover:bg-bg-ui-hover dark:hover:bg-slate-700 hover:border-slate-400 dark:hover:border-slate-500 active:bg-slate-300 dark:active:bg-slate-600 hover:shadow-lg active:shadow-sm hover:-translate-y-0.5 active:translate-y-px";
      break;
    case 'tertiary':
      baseClasses += " bg-transparent text-text-primary dark:text-slate-100 hover:bg-bg-ui-hover dark:hover:bg-slate-700 active:bg-slate-300 dark:active:bg-slate-600 px-4 hover:shadow-lg active:shadow-sm hover:-translate-y-0.5 active:translate-y-px";
      break;
    case 'destructive':
      // Functional error color might have dark variant defined in guidelines (e.g. text-red-500 dark:text-red-400)
      baseClasses += " bg-transparent text-functional-error dark:text-red-500 border border-functional-error dark:border-red-500 hover:bg-red-50 dark:hover:bg-red-900/[.2] active:bg-red-100 dark:active:bg-red-900/[.3] hover:shadow-lg active:shadow-sm hover:-translate-y-0.5 active:translate-y-px";
      break;
  }

  if (props.disabled) {
    baseClasses += " opacity-50 cursor-not-allowed !shadow-none !transform-none";
    // Ensure disabled text color is also applied for dark mode if not covered by general text-text-disabled
    if (variant === 'primary') {
        baseClasses += " text-slate-100 dark:text-slate-400"; // Example if primary button's disabled text needs specific dark color
    } else {
        baseClasses += " text-text-disabled dark:text-slate-600";
    }

  }

  return (
    <button className={`${baseClasses} ${className}`} {...props}>
      {Icon && iconPosition === 'left' && <Icon size={20} className={iconMargin} />}
      {children}
      {Icon && iconPosition === 'right' && <Icon size={20} className={iconMargin} />}
    </button>
  );
};


const ButtonsPage: React.FC = () => {
  const buttonSpecs = [
    { property: 'Height', value: '40px' },
    { property: 'Border Radius', value: 'rounded-full (9999px)' },
    { property: 'Font Style', value: '14px SemiBold (text-small font-semibold)' },
    { property: 'Icon Size', value: '20px (if present)' },
    { property: 'Icon Margin', value: '8px (space-2, Tailwind: mr-2/ml-2)' },
    { property: 'Padding (Primary, Secondary, Destructive)', value: 'px-6 (24px)' },
    { property: 'Padding (Tertiary)', value: 'px-4 (16px)' },
  ];

  const interactionNotes = [
    "Hover: Lifts up (translateY(-2px)) with shadow-lg and darker background.",
    "Focus: Displays a 2px Brand Blue focus ring with a 2px offset (`focus-visible:ring-brand-primary focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950`).",
    "Active/Pressed: Pushes down (translateY(1px)) with shadow-sm or shadow-none and darkest background shade.",
    "Disabled: Opacity 0.5, cursor: not-allowed. All hover/focus/active effects removed."
  ];

  return (
    <SectionShell title="Buttons" description="Specifications for different button variants and their interaction states (Guideline Section 10.1).">

      <div className="p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">Button Variants & Interaction Demo</h3>
        <p className="text-small text-text-secondary dark:text-slate-400 mb-6">
          Click, hover, and use Tab key to focus on buttons to observe interaction states.
        </p>

        {/* Primary Buttons */}
        <div className="mb-8">
          <h4 className="text-body font-semibold text-text-primary dark:text-slate-100 mb-3">Primary Button</h4>
          <p className="text-xs text-text-secondary dark:text-slate-400 mb-3">Usage: Most important, positive action. Typically one per view. (BG: Brand Blue, Text: White)</p>
          <div className="flex flex-wrap gap-4 items-center">
            <DemoButton variant="primary">Save Changes</DemoButton>
            <DemoButton variant="primary" icon={Save}>Save Icon Left</DemoButton>
            <DemoButton variant="primary" icon={ArrowRight} iconPosition="right">Next Step</DemoButton>
            <DemoButton variant="primary" disabled>Primary Disabled</DemoButton>
          </div>
        </div>

        {/* Secondary Buttons */}
        <div className="mb-8">
          <h4 className="text-body font-semibold text-text-primary dark:text-slate-100 mb-3">Secondary Button</h4>
          <p className="text-xs text-text-secondary dark:text-slate-400 mb-3">Usage: Secondary actions, alternatives. (BG: bg-ui, Text: text-primary, Border: border-default)</p>
          <div className="flex flex-wrap gap-4 items-center">
            <DemoButton variant="secondary">Cancel</DemoButton>
            <DemoButton variant="secondary" icon={X}>Cancel Icon Left</DemoButton>
            <DemoButton variant="secondary" disabled>Secondary Disabled</DemoButton>
          </div>
        </div>

        {/* Tertiary/Ghost Buttons */}
        <div className="mb-8">
          <h4 className="text-body font-semibold text-text-primary dark:text-slate-100 mb-3">Tertiary / Ghost Button</h4>
          <p className="text-xs text-text-secondary dark:text-slate-400 mb-3">Usage: Low-emphasis actions, toolbars. (BG: transparent, Text: text-primary)</p>
          <div className="flex flex-wrap gap-4 items-center">
            <DemoButton variant="tertiary">More Options</DemoButton>
            <DemoButton variant="tertiary" icon={PlusCircle}>Add Filter</DemoButton>
            <DemoButton variant="tertiary" disabled>Tertiary Disabled</DemoButton>
          </div>
        </div>

        {/* Destructive Buttons */}
        <div>
          <h4 className="text-body font-semibold text-text-primary dark:text-slate-100 mb-3">Destructive Button</h4>
           <p className="text-xs text-text-secondary dark:text-slate-400 mb-3">Usage: Dangerous/irreversible actions. (BG: transparent, Text: Error Red, Border: Error Red)</p>
          <div className="flex flex-wrap gap-4 items-center">
            <DemoButton variant="destructive">Delete Item</DemoButton>
            <DemoButton variant="destructive" icon={Trash2}>Delete Icon Left</DemoButton>
            <DemoButton variant="destructive" disabled>Destructive Disabled</DemoButton>
          </div>
        </div>
      </div>

      <div className="mt-8 p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">General Specifications</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-small">
            <thead className="text-label text-text-secondary dark:text-slate-400 uppercase">
              <tr><th className="py-2 px-3 font-medium">Property</th><th className="py-2 px-3 font-medium">Value</th></tr>
            </thead>
            <tbody className="text-text-primary dark:text-slate-100">
              {buttonSpecs.map(spec => (
                <tr key={spec.property} className="border-t border-border-subtle dark:border-slate-800">
                  <td className="py-2 px-3 font-medium">{spec.property}</td>
                  <td className="py-2 px-3"><code className="text-xs p-0.5 bg-bg-base dark:bg-slate-950 rounded">{spec.value}</code></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="mt-8 p-6 bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">Interaction States Summary</h3>
        <ul className="list-disc pl-5 space-y-2 text-small text-text-secondary dark:text-slate-400">
          {interactionNotes.map(note => <li key={note} dangerouslySetInnerHTML={{ __html: note.replace(/`([^`]+)`/g, '<code class="text-xs p-0.5 bg-bg-base dark:bg-slate-950 rounded">$1</code>') }}></li>)}
        </ul>
         <p className="text-xs text-text-secondary dark:text-slate-400 mt-3">
            Note on Primary Button hover/active colors: Specific darker shades of Brand Blue should be defined in a full theme. Current demo uses generic darker blue shades for `hover:bg-blue-700 active:bg-blue-800`.
        </p>
      </div>

    </SectionShell>
  );
};

export default ButtonsPage;
