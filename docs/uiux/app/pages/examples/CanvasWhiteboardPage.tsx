
import React, { useState } from 'react';
import SectionShell from '../../components/common/SectionShell.tsx';
import { Type, Image as ImageIconLucide, Link2, List, Move, PlusCircle, Maximize2, Palette as PaletteIcon } from 'lucide-react';

// Local DemoButton for this page (similar to KnowledgeGraphPage)
const DemoButton: React.FC<any> = ({ icon: Icon, children, title, className, ...props }) => (
  <button
    className={`h-8 px-2 rounded-full text-sm font-semibold flex items-center justify-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950 bg-transparent text-text-secondary dark:text-slate-400 hover:bg-bg-ui-hover dark:hover:bg-slate-700 hover:text-text-primary dark:hover:text-slate-100 ${className}`}
    title={title || (typeof children === 'string' ? children : '')}
    {...props}
  >
    {Icon && <Icon size={16} className={children ? "mr-1.5" : ""} />}
    {children}
  </button>
);

interface CanvasBlockProps {
  id: string;
  type: 'text' | 'image' | 'link' | 'list';
  content: string | string[]; // string for text/link/image-src, string[] for list
  x: number; // percentage
  y: number; // percentage
  width: number; // pixels
  height: number; // pixels
  colorClass?: string; // e.g., 'bg-accents-teal'
}

const CanvasBlock: React.FC<CanvasBlockProps> = ({ type, content, x, y, width, height, colorClass }) => {
  const baseBg = colorClass ? `${colorClass} text-white` : 'bg-bg-ui dark:bg-slate-800 text-text-primary dark:text-slate-100';

  let icon = null;
  if(type === 'text') icon = <Type size={14} className="opacity-50 mr-1"/>
  if(type === 'image') icon = <ImageIconLucide size={14} className="opacity-50 mr-1"/>
  if(type === 'link') icon = <Link2 size={14} className="opacity-50 mr-1"/>
  if(type === 'list') icon = <List size={14} className="opacity-50 mr-1"/>

  return (
    <div
      className={`absolute ${baseBg} rounded-lg shadow-lg p-3 border border-border-default dark:border-slate-700 group cursor-grab active:cursor-grabbing transform -translate-x-1/2 -translate-y-1/2 flex flex-col`}
      style={{ left: `${x}%`, top: `${y}%`, width: `${width}px`, height: `${height}px` }}
      aria-label={`Canvas block: ${type}`}
    >
        <div className="flex items-center text-xs opacity-75 mb-1 flex-shrink-0">
            {icon}
            <span className="capitalize">{type} Block</span>
            <Move size={12} className="ml-auto opacity-0 group-hover:opacity-50 transition-opacity"/>
        </div>

        {type === 'text' && <p className="text-sm overflow-hidden flex-grow">{content}</p>}
        {type === 'image' && <div className="flex-grow bg-cover bg-center rounded" style={{backgroundImage: `url(${content})`}}><span className="sr-only">Image: {content}</span></div>}
        {type === 'link' && <a href={typeof content === 'string' ? content : '#'} target="_blank" rel="noopener noreferrer" className="text-sm text-brand-primary hover:underline overflow-hidden break-all flex-grow">{content}</a>}
        {type === 'list' && (
            <ul className="list-disc pl-4 text-sm space-y-0.5 overflow-y-auto flex-grow">
            {(content as string[]).map((item, index) => <li key={index}>{item}</li>)}
            </ul>
        )}
    </div>
  );
};


const CanvasWhiteboardPage: React.FC = () => {
  const initialBlocks: CanvasBlockProps[] = [
    { id: 'b1', type: 'text', content: 'Central Idea: UI/UX for OrgDown', x: 50, y: 30, width: 200, height: 100, colorClass: 'bg-brand-primary dark:bg-blue-600' },
    { id: 'b2', type: 'image', content: 'https://placehold.co/400x300/E2E8F0/1E293B?text=Moodboard+Image', x: 25, y: 55, width: 180, height: 120 },
    { id: 'b3', type: 'list', content: ['User Personas', 'Key Features', 'Accessibility Notes'], x: 75, y: 60, width: 220, height: 130, colorClass: 'bg-accents-teal dark:bg-teal-600'},
    { id: 'b4', type: 'link', content: 'https://lucide.dev', x: 50, y: 80, width: 160, height: 60, colorClass: 'bg-accents-amber dark:bg-amber-600' },
  ];

  return (
    <SectionShell>
      <div className="bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md p-2 sm:p-4 md:p-6 flex flex-col h-full">
        {/* Mock Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 p-3 mb-4 border-b border-border-default dark:border-slate-700 bg-bg-base dark:bg-slate-950 rounded-t-lg flex-shrink-0">
          <div className="flex flex-wrap gap-1 sm:gap-2">
            <DemoButton icon={Type} title="Add Text Block">Text</DemoButton>
            <DemoButton icon={ImageIconLucide} title="Add Image Block">Image</DemoButton>
            <DemoButton icon={Link2} title="Add Link Block">Link</DemoButton>
            <DemoButton icon={List} title="Add List Block">List</DemoButton>
          </div>
          <div className="flex flex-wrap gap-1 sm:gap-2">
            <DemoButton icon={PaletteIcon} title="Change Background" />
            <DemoButton icon={Maximize2} title="Zoom to Fit" />
            <DemoButton icon={PlusCircle} title="New Canvas" />
          </div>
        </div>

        {/* Canvas Area */}
        <div className="relative w-full flex-grow bg-bg-base dark:bg-slate-950 border border-border-default dark:border-slate-700 rounded-b-lg overflow-hidden">
          {/* Optional: Grid background */}
           <svg width="100%" height="100%" className="absolute inset-0 pointer-events-none">
            <defs>
              <pattern id="smallGrid" width="16" height="16" patternUnits="userSpaceOnUse">
                <circle cx="1" cy="1" r="0.5" className="fill-current text-border-subtle dark:text-slate-800 opacity-50" />
              </pattern>
              <pattern id="grid" width="80" height="80" patternUnits="userSpaceOnUse">
                <rect width="80" height="80" fill="url(#smallGrid)"/>
                <path d="M 80 0 L 0 0 0 80" fill="none" className="stroke-current text-border-default dark:text-slate-700 opacity-30" strokeWidth="1"/>
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#grid)" />
          </svg>

          {/* Render Blocks */}
          {initialBlocks.map(block => (
            <CanvasBlock key={block.id} {...block} />
          ))}
        </div>
        <p className="text-xs text-text-secondary dark:text-slate-400 mt-3 text-center flex-shrink-0">
          This is a static, conceptual representation of a canvas/whiteboard. Actual implementation would involve drag & drop, zooming, panning, and dynamic block creation.
        </p>
      </div>
    </SectionShell>
  );
};

export default CanvasWhiteboardPage;
