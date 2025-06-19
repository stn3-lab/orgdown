
import React from 'react';
import SectionShell from '../../components/common/SectionShell.tsx';
import { ZoomIn, ZoomOut, Filter, Maximize2, Minimize2 } from 'lucide-react';

// Local DemoButton for this page
const DemoButton: React.FC<any> = ({
  variant = 'tertiary',
  icon: Icon,
  children,
  className,
  size = 'small', // 'small' (e.g. 32px height) or 'medium' (40px)
  ...props
}) => {
  let baseClasses = "rounded-full text-sm font-semibold flex items-center justify-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950";
  const iconMargin = children ? "mr-1.5" : ""; // Slightly less margin for small buttons

  if (size === 'small') {
    baseClasses += " h-8 px-2";
  } else {
    baseClasses += " h-10 px-4";
  }

  switch (variant) {
    case 'primary':
      baseClasses += " bg-brand-primary text-white hover:bg-blue-700 active:bg-blue-800";
      break;
    case 'secondary':
      baseClasses += " bg-bg-ui dark:bg-slate-800 text-text-primary dark:text-slate-100 border border-border-default dark:border-slate-700 hover:bg-bg-ui-hover dark:hover:bg-slate-700";
      break;
    case 'tertiary':
    default:
      baseClasses += " bg-transparent text-text-secondary dark:text-slate-400 hover:bg-bg-ui-hover dark:hover:bg-slate-700 hover:text-text-primary dark:hover:text-slate-100";
      break;
  }
   if (props.disabled) {
    baseClasses += " opacity-50 cursor-not-allowed";
  }
  return (
    <button className={`${baseClasses} ${className}`} {...props} title={props.title || children}>
      {Icon && <Icon size={16} className={iconMargin} />}
      {children}
    </button>
  );
};

interface GraphNodeProps {
  id: string;
  label: string;
  x: number;
  y: number;
  isCentral?: boolean;
  isAiSuggested?: boolean;
}

const GraphNode: React.FC<GraphNodeProps> = ({ label, x, y, isCentral, isAiSuggested }) => {
  let borderColorClass = 'border-border-default dark:border-slate-700';
  if (isCentral) borderColorClass = 'border-brand-primary dark:border-blue-400 ring-2 ring-brand-primary dark:ring-blue-400 ring-offset-1 dark:ring-offset-slate-950';
  if (isAiSuggested) borderColorClass = 'border-ai-accent dark:border-purple-400';

  return (
    <div
      className={`absolute bg-bg-subtle dark:bg-slate-900 rounded-lg shadow-md p-3 text-xs text-text-primary dark:text-slate-100 border-2 ${borderColorClass} whitespace-nowrap transform -translate-x-1/2 -translate-y-1/2`}
      style={{ left: `${x}%`, top: `${y}%`, minWidth: '80px', textAlign: 'center' }}
    >
      {label}
    </div>
  );
};

interface GraphEdgeProps {
  from: { x: number; y: number };
  to: { x: number; y: number };
  isAiSuggested?: boolean;
}

const GraphEdge: React.FC<GraphEdgeProps> = ({ from, to, isAiSuggested }) => {
  const strokeColor = isAiSuggested ? 'stroke-ai-accent dark:stroke-purple-400' : 'stroke-border-default dark:stroke-slate-600';
  return (
    <line
      x1={`${from.x}%`}
      y1={`${from.y}%`}
      x2={`${to.x}%`}
      y2={`${to.y}%`}
      className={`${strokeColor} opacity-75`}
      strokeWidth="2"
    />
  );
};


const KnowledgeGraphPage: React.FC = () => {
  const nodes: GraphNodeProps[] = [
    { id: 'n1', label: 'UI Design Principles', x: 50, y: 30, isCentral: true },
    { id: 'n2', label: 'Color Theory', x: 30, y: 50 },
    { id: 'n3', label: 'Typography', x: 70, y: 50 },
    { id: 'n4', label: 'User Experience', x: 50, y: 70, isAiSuggested: true },
    { id: 'n5', label: 'Accessibility (WCAG)', x: 20, y: 75 },
    { id: 'n6', label: 'Layout Grids', x: 80, y: 20 },
  ];

  const edges: GraphEdgeProps[] = [
    { from: { x: 50, y: 30 }, to: { x: 30, y: 50 } }, // n1 to n2
    { from: { x: 50, y: 30 }, to: { x: 70, y: 50 } }, // n1 to n3
    { from: { x: 50, y: 30 }, to: { x: 50, y: 70 }, isAiSuggested: true }, // n1 to n4
    { from: { x: 30, y: 50 }, to: { x: 20, y: 75 } }, // n2 to n5
    { from: { x: 70, y: 50 }, to: { x: 80, y: 20 } }, // n3 to n6
  ];

  return (
    <SectionShell>
      <div className="bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md p-2 sm:p-4 md:p-6">
        {/* Mock Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 p-3 mb-4 border-b border-border-default dark:border-slate-700 bg-bg-base dark:bg-slate-950 rounded-t-lg">
          <div className="flex flex-wrap gap-1 sm:gap-2">
            <DemoButton icon={ZoomIn} title="Zoom In" />
            <DemoButton icon={ZoomOut} title="Zoom Out" />
            <DemoButton icon={Maximize2} title="Fit to View" />
          </div>
          <div className="flex flex-wrap gap-1 sm:gap-2">
            <DemoButton icon={Filter}>Filter</DemoButton>
            <DemoButton icon={Minimize2} title="Collapse All" />
          </div>
        </div>

        {/* Graph Canvas */}
        <div className="relative w-full h-[500px] bg-bg-base dark:bg-slate-950 border border-border-default dark:border-slate-700 rounded-lg overflow-hidden">
          <svg width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
            {/* Grid lines (optional visual aid) */}
            {Array.from({ length: 9 }).map((_, i) => (
              <line key={`h-${i}`} x1="0" y1={`${(i + 1) * 10}%`} x2="100%" y2={`${(i + 1) * 10}%`} className="stroke-border-subtle dark:stroke-slate-800 opacity-50" strokeWidth="0.5" />
            ))}
            {Array.from({ length: 9 }).map((_, i) => (
              <line key={`v-${i}`} x1={`${(i + 1) * 10}%`} y1="0" x2={`${(i + 1) * 10}%`} y2="100%" className="stroke-border-subtle dark:stroke-slate-800 opacity-50" strokeWidth="0.5" />
            ))}

            {/* Edges */}
            {edges.map((edge, index) => (
              <GraphEdge key={`e-${index}`} from={edge.from} to={edge.to} isAiSuggested={edge.isAiSuggested} />
            ))}
          </svg>

          {/* Nodes (rendered on top of SVG) */}
          {nodes.map(node => (
            <GraphNode
              key={node.id}
              id={node.id}
              label={node.label}
              x={node.x}
              y={node.y}
              isCentral={node.isCentral}
              isAiSuggested={node.isAiSuggested}
            />
          ))}
        </div>
        <p className="text-xs text-text-secondary dark:text-slate-400 mt-3 text-center">
          This is a static, conceptual representation. Actual implementation would involve dynamic rendering and interactivity.
        </p>
      </div>
    </SectionShell>
  );
};

export default KnowledgeGraphPage;
