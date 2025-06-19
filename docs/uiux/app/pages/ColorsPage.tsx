
import React from 'react';
import SectionShell from '../components/common/SectionShell.tsx';
import ColorSwatch from '../components/common/ColorSwatch.tsx';

const ColorsPage: React.FC = () => {
  const brandColors = [
    { name: 'Brand Primary', colorClass: 'bg-brand-primary', hexLight: '#2563EB', tailwindClass: 'brand.primary', description: 'Core CTAs, active primary navigation, important selections, global focus indicators.' },
    { name: 'AI Accent', colorClass: 'bg-ai-accent', hexLight: '#8B5CF6', tailwindClass: 'ai.accent', description: 'Exclusively for AI-generated or suggested content.' },
  ];

  const neutralColorsData = [
    { name: 'Base Background', lightClass: 'bg-bg-base', darkClass: 'dark:bg-slate-950', lightHex: '#F8FAFC', darkHex: '#020617', tw: 'bg.base', desc: 'Lowest layer background.', tcLight: 'text-black', tcDark: 'text-white' },
    { name: 'Subtle Background', lightClass: 'bg-bg-subtle', darkClass: 'dark:bg-slate-900', lightHex: '#F1F5F9', darkHex: '#0F172A', tw: 'bg.subtle', desc: 'Cards, distinct sections.', tcLight: 'text-black', tcDark: 'text-white' },
    { name: 'UI Background', lightClass: 'bg-bg-ui', darkClass: 'dark:bg-slate-800', lightHex: '#E2E8F0', darkHex: '#1E293B', tw: 'bg.ui', desc: 'Buttons, input fields.', tcLight: 'text-black', tcDark: 'text-white' },
    { name: 'UI Hover', lightClass: 'bg-bg-ui-hover', darkClass: 'dark:bg-slate-700', lightHex: '#CBD5E1', darkHex: '#334155', tw: 'bg.ui-hover', desc: 'Hover state for UI elements.', tcLight: 'text-black', tcDark: 'text-white' },
    
    { name: 'Subtle Border', type: 'border', lightClass: 'border-border-subtle', darkClass: 'dark:border-slate-800', lightHex: '#E2E8F0', darkHex: '#1E293B', tw: 'border.subtle', desc: 'Less prominent dividers.' },
    { name: 'Default Border', type: 'border', lightClass: 'border-border-default', darkClass: 'dark:border-slate-700', lightHex: '#CBD5E1', darkHex: '#334155', tw: 'border.default', desc: 'Standard borders (inputs).' },
    
    { name: 'Primary Text', type: 'text', lightClass: 'text-text-primary', darkClass: 'dark:text-slate-100', lightHex: '#1E293B', darkHex: '#F1F5F9', tw: 'text.primary', desc: 'Main text color.' },
    { name: 'Secondary Text', type: 'text', lightClass: 'text-text-secondary', darkClass: 'dark:text-slate-400', lightHex: '#64748B', darkHex: '#94A3B8', tw: 'text.secondary', desc: 'Helper text, captions.' },
    { name: 'Disabled Text', type: 'text', lightClass: 'text-text-disabled', darkClass: 'dark:text-slate-600', lightHex: '#94A3B8', darkHex: '#475569', tw: 'text.disabled', desc: 'For disabled elements.' },
  ];

  const functionalColors = [
    { name: 'Success', lightClass: 'bg-functional-success', darkClass: 'dark:bg-green-500', hexLight: '#16A34A', hexDark: '#22C55E', tailwindClass: 'functional.success', description: 'Success messages, confirmations.' },
    { name: 'Error', lightClass: 'bg-functional-error', darkClass: 'dark:bg-red-500', hexLight: '#DC2626', hexDark: '#EF4444', tailwindClass: 'functional.error', description: 'Error messages, destructive actions warning.' },
    { name: 'Warning', lightClass: 'bg-functional-warning', darkClass: 'dark:bg-amber-500', hexLight: '#D97706', hexDark: '#F59E0B', tailwindClass: 'functional.warning', description: 'Warning messages, potential issues.', tcLight: 'text-black', tcDark: 'text-black' },
  ];

  const semanticColors = [
    { name: 'TODO', lightClass: 'bg-semantic-todo', darkClass: 'dark:bg-amber-300', hexLight: '#F59E0B', hexDark: '#FCD34D', tailwindClass: 'semantic.todo', description: 'New, unstarted tasks.', tcLight: 'text-black', tcDark: 'text-black' },
    { name: 'IN-PROGRESS', lightClass: 'bg-semantic-in-progress', darkClass: 'dark:bg-blue-400', hexLight: '#3B82F6', hexDark: '#60A5FA', tailwindClass: 'semantic.in-progress', description: 'Tasks in progress.' },
    { name: 'DONE', lightClass: 'bg-semantic-done', darkClass: 'dark:bg-slate-500', hexLight: '#64748B', hexDark: '#64748B', tailwindClass: 'semantic.done', description: 'Completed tasks.' },
    { name: 'WAITING', lightClass: 'bg-semantic-waiting', darkClass: 'dark:bg-purple-400', hexLight: '#A855F7', hexDark: '#C084FC', tailwindClass: 'semantic.waiting', description: 'Tasks blocked or waiting.' },
    { name: 'CANCELED', lightClass: 'bg-semantic-canceled', darkClass: 'dark:bg-slate-500', hexLight: '#64748B', hexDark: '#64748B', tailwindClass: 'semantic.canceled', description: 'Canceled tasks.' },
    { name: 'Priority HIGH', lightClass: 'bg-semantic-priority-high', darkClass: 'dark:bg-red-400', hexLight: '#EF4444', hexDark: '#F87171', tailwindClass: 'semantic.priority-high', description: 'High-priority tasks.' },
    { name: 'Overdue', lightClass: 'bg-semantic-overdue', darkClass: 'dark:bg-red-500', hexLight: '#DC2626', hexDark: '#EF4444', tailwindClass: 'semantic.overdue', description: 'Tasks past their due date.' },
  ];
  
  const accentColors = [ // Accents typically don't have dark variants defined in guidelines, so darkClass is same as lightClass
     { name: 'Accent Teal', lightClass: 'bg-accents-teal', darkClass: 'dark:bg-accents-teal', hexLight: '#14B8A6', tailwindClass: 'accents.teal', description: 'Data visualization, categorization tags.' },
     { name: 'Accent Amber', lightClass: 'bg-accents-amber', darkClass: 'dark:bg-accents-amber', hexLight: '#F59E0B', tailwindClass: 'accents.amber', description: 'Data visualization, categorization tags.', tcLight: 'text-black', tcDark: 'text-black' },
     { name: 'Accent Pink', lightClass: 'bg-accents-pink', darkClass: 'dark:bg-accents-pink', hexLight: '#EC4899', tailwindClass: 'accents.pink', description: 'Data visualization, categorization tags.' },
  ];


  return (
    <SectionShell title="Color Palette" description="The core color palette for OrgDown, designed for clarity, focus, and accessibility.">
      
      <div>
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4">Brand & Identity Colors</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {brandColors.map(color => <ColorSwatch key={color.name} {...color} />)}
        </div>
      </div>

      <div>
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4 mt-8">Neutral Scale</h3>
        <p className="text-sm text-text-secondary dark:text-slate-400 mb-4">Neutral colors form the backbone of the interface. Text and border colors are shown with a sample background.</p>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {neutralColorsData.map(color => {
            let displayClass = `${color.lightClass} ${color.darkClass}`;
            let swatchTextColorLight = color.tcLight || 'text-text-primary'; // Default for borders
            let swatchTextColorDark = color.tcDark || 'dark:text-slate-100'; // Default for borders
            
            if (color.type === 'text') {
              // For text colors, swatch BG is UI color, text ON swatch is the color being demoed
              displayClass = `bg-bg-ui dark:bg-slate-800 ${color.lightClass} ${color.darkClass}`;
              swatchTextColorLight = ''; // The classPrefix IS the text color
              swatchTextColorDark = '';
            } else if (color.type === 'border') {
              // For border colors, swatch BG is UI color, border is the color being demoed
              displayClass = `bg-bg-ui dark:bg-slate-800 border-4 ${color.lightClass} ${color.darkClass}`;
            }

            return (
              <ColorSwatch 
                key={color.name} 
                name={color.name}
                colorClass={displayClass}
                hexLight={color.lightHex}
                hexDark={color.darkHex}
                tailwindClass={color.tw}
                description={color.desc}
                textColorClassLight={swatchTextColorLight}
                textColorClassDark={swatchTextColorDark}
              />
            );
          })}
        </div>
      </div>

      <div>
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4 mt-8">Standard Functional Colors</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {functionalColors.map(color => 
            <ColorSwatch 
              key={color.name} 
              name={color.name}
              colorClass={`${color.lightClass} ${color.darkClass}`}
              hexLight={color.hexLight}
              hexDark={color.hexDark}
              tailwindClass={color.tailwindClass}
              description={color.description}
              textColorClassLight={color.tcLight}
              textColorClassDark={color.tcDark}
            />
          )}
        </div>
      </div>
      
      <div>
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4 mt-8">Semantic & Status Colors</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {semanticColors.map(color => 
            <ColorSwatch 
              key={color.name} 
              name={color.name} 
              colorClass={`${color.lightClass} ${color.darkClass}`} 
              hexLight={color.hexLight} 
              hexDark={color.hexDark} 
              tailwindClass={color.tailwindClass} 
              description={color.description} 
              textColorClassLight={color.tcLight} 
              textColorClassDark={color.tcDark} 
            />
          )}
        </div>
      </div>

      <div>
        <h3 className="text-h3-m md:text-h3-d font-semibold text-text-primary dark:text-slate-100 mb-4 mt-8">Secondary Accent Colors</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {accentColors.map(color => 
            <ColorSwatch 
              key={color.name} 
              name={color.name} 
              colorClass={`${color.lightClass} ${color.darkClass}`} 
              hexLight={color.hexLight} 
              tailwindClass={color.tailwindClass} 
              description={color.description} 
              textColorClassLight={color.tcLight}
              textColorClassDark={color.tcDark}
            />
          )}
        </div>
      </div>

    </SectionShell>
  );
};

export default ColorsPage;