
import React, { useState } from 'react';
import SectionShell from '../../components/common/SectionShell.tsx';
import { CalendarDays, Save, Edit2, Smile, CloudSun, Meh, Frown, SunMoon } from 'lucide-react';

// Local DemoButton for this page
const DemoButton: React.FC<any> = ({
  variant = 'primary',
  icon: Icon,
  children,
  className,
  size = 'medium', // 'small' (32px height) or 'medium' (40px)
  ...props
}) => {
  let baseClasses = "rounded-full text-sm font-semibold flex items-center justify-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950";
  const iconMargin = children ? "mr-2" : "";

  if (size === 'small') {
    baseClasses += " h-8 px-3";
  } else {
    baseClasses += " h-10 px-6";
  }

  switch (variant) {
    case 'primary': baseClasses += " bg-brand-primary text-white hover:bg-blue-700 active:bg-blue-800"; break;
    case 'secondary': baseClasses += " bg-bg-ui dark:bg-slate-800 text-text-primary dark:text-slate-100 border border-border-default dark:border-slate-700 hover:bg-bg-ui-hover dark:hover:bg-slate-700"; break;
    case 'tertiary': baseClasses += ` bg-transparent text-text-secondary dark:text-slate-400 hover:bg-bg-ui-hover dark:hover:bg-slate-700 hover:text-text-primary dark:hover:text-slate-100 ${size === 'small' ? 'px-2' : 'px-4'}`; break;
  }
  if (props.disabled) baseClasses += " opacity-50 cursor-not-allowed";
  return (
    <button className={`${baseClasses} ${className}`} {...props}>
      {Icon && <Icon size={size === 'small' ? 16 : 20} className={iconMargin} />}
      {children}
    </button>
  );
};

const MoodButton: React.FC<{icon: React.ElementType, label: string, selected: boolean, onClick: () => void}> = ({icon: Icon, label, selected, onClick}) => (
    <button
        onClick={onClick}
        title={label}
        aria-label={label}
        className={`p-2 rounded-full transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-1 dark:focus-visible:ring-offset-slate-900
                    ${selected
                        ? 'bg-amber-400 text-black dark:bg-amber-500 dark:text-white'
                        : 'bg-bg-ui dark:bg-slate-800 text-text-secondary dark:text-slate-400 hover:bg-bg-ui-hover dark:hover:bg-slate-700'
                    }`}
    >
        <Icon size={20} />
    </button>
);


const DailyJournalPage: React.FC = () => {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [journalEntry, setJournalEntry] = useState(
    "Today was a productive day. I managed to outline the main sections for the new UI guidelines document and started drafting the color palette specifications.\n\nKey achievements:\n- Finalized primary and secondary brand colors.\n- Defined the neutral color scale for backgrounds and text.\n- Researched accessibility considerations for color contrast.\n\nFeeling good about the progress!"
  );
  const [mood, setMood] = useState<'great' | 'good' | 'okay' | 'bad' | null>('good');

  const formattedDate = currentDate.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const moodOptions = [
    { label: 'Great', icon: Smile, value: 'great' as const},
    { label: 'Good', icon: CloudSun, value: 'good' as const },
    { label: 'Okay', icon: Meh, value: 'okay' as const },
    { label: 'Bad', icon: Frown, value: 'bad' as const },
  ];

  return (
    <SectionShell>
      <div className="flex flex-col h-full bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md overflow-hidden">
        {/* Header/Toolbar */}
        <div className="flex flex-wrap items-center justify-between p-4 border-b border-border-default dark:border-slate-700 bg-bg-base dark:bg-slate-950">
          <div className="flex items-center">
            <CalendarDays size={24} className="mr-2 text-brand-primary" />
            <h2 className="text-h3-d font-semibold text-text-primary dark:text-slate-100">{formattedDate}</h2>
          </div>
          <div className="flex items-center space-x-2">
            <DemoButton variant="secondary" icon={SunMoon} size="small">Templates</DemoButton>
            <DemoButton variant="primary" icon={Save} size="small">Save Entry</DemoButton>
          </div>
        </div>

        {/* Journal Entry Area */}
        <div className="flex-grow p-4 md:p-6 overflow-y-auto">
          <textarea
            value={journalEntry}
            onChange={(e) => setJournalEntry(e.target.value)}
            placeholder="What's on your mind today?"
            className="w-full h-full min-h-[300px] p-3 rounded-lg bg-bg-base dark:bg-slate-950 text-text-primary dark:text-slate-100 border border-border-default dark:border-slate-700 text-body font-content focus-visible:outline-none focus-visible:border-brand-primary focus-visible:ring-1 focus-visible:ring-brand-primary resize-none"
            aria-label="Journal entry"
          />
        </div>

        {/* Footer/Meta Area */}
        <div className="p-4 border-t border-border-default dark:border-slate-700 bg-bg-base dark:bg-slate-950">
            <div className="flex items-center justify-between">
                <p className="text-xs text-text-secondary dark:text-slate-400">Word count: {journalEntry.split(/\s+/).filter(Boolean).length}</p>
                 <div className="flex items-center space-x-2">
                    <span className="text-sm text-text-secondary dark:text-slate-400">Mood:</span>
                    {moodOptions.map(opt => (
                        <MoodButton
                            key={opt.value}
                            icon={opt.icon}
                            label={opt.label}
                            selected={mood === opt.value}
                            onClick={() => setMood(opt.value)}
                        />
                    ))}
                </div>
            </div>
        </div>
      </div>
    </SectionShell>
  );
};

export default DailyJournalPage;
