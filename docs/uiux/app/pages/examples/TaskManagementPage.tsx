
import React, { useState } from 'react';
import SectionShell from '../../components/common/SectionShell.tsx';
import { Plus, Filter, MoreVertical, CheckSquare, Edit3, Trash2, CalendarDays, AlertTriangle } from 'lucide-react';

// Local DemoButton for this page
const DemoButton: React.FC<any> = ({
  variant = 'primary',
  icon: Icon,
  children,
  className,
  size = 'medium', // 'small' (e.g. 32px height) or 'medium' (40px)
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

// Local ActionButton for item actions (icon-only, small)
const ActionButton: React.FC<any> = ({ icon: Icon, title, onClick, className }) => (
    <button
      className={`h-8 w-8 rounded-full font-semibold flex items-center justify-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-1 dark:focus-visible:ring-offset-slate-900 bg-transparent text-text-secondary dark:text-slate-400 hover:bg-bg-ui-hover dark:hover:bg-slate-700 hover:text-text-primary dark:hover:text-slate-100 ${className}`}
      title={title}
      aria-label={title}
      onClick={onClick}
    >
      {Icon && <Icon size={16} />}
    </button>
  );


type TaskStatus = 'TODO' | 'IN-PROGRESS' | 'DONE' | 'WAITING' | 'CANCELED';
type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH';

interface Task {
  id: string;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate?: string;
  description?: string;
}

// For status badge background
const getStatusColorClass = (status: TaskStatus): string => {
  switch (status) {
    case 'TODO': return 'bg-semantic-todo dark:bg-amber-300';
    case 'IN-PROGRESS': return 'bg-semantic-in-progress dark:bg-blue-400';
    case 'DONE': return 'bg-semantic-done dark:bg-slate-500';
    case 'WAITING': return 'bg-semantic-waiting dark:bg-purple-400';
    case 'CANCELED': return 'bg-semantic-canceled dark:bg-slate-500';
    default: return 'bg-slate-400 dark:bg-slate-600';
  }
};

// For task card left border
const getStatusLeftBorderClass = (status: TaskStatus): string => {
  switch (status) {
    case 'TODO': return 'border-semantic-todo dark:border-amber-300';
    case 'IN-PROGRESS': return 'border-semantic-in-progress dark:border-blue-400';
    case 'DONE': return 'border-semantic-done dark:border-slate-500';
    case 'WAITING': return 'border-semantic-waiting dark:border-purple-400';
    case 'CANCELED': return 'border-semantic-canceled dark:border-slate-500';
    default: return 'border-slate-400 dark:border-slate-600'; // Fallback
  }
};


const getPriorityColorClass = (priority: TaskPriority): string => {
  if (priority === 'HIGH') return 'text-semantic-priority-high dark:text-red-400';
  return '';
};

const TaskItemCard: React.FC<{ task: Task; onUpdateStatus: (id: string, status: TaskStatus) => void }> = ({ task, onUpdateStatus }) => {
  const isOverdue = task.dueDate && new Date(task.dueDate) < new Date() && task.status !== 'DONE' && task.status !== 'CANCELED';

  let statusTextColor = 'text-white';

  if (task.status === 'TODO') {
    statusTextColor = 'text-black';
  } else if (task.status === 'IN-PROGRESS') {
    statusTextColor = 'text-white dark:text-black';
  } else if (task.status === 'WAITING') {
    statusTextColor = 'text-white dark:text-black';
  }

  return (
    <div className={`group relative bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md p-4 mb-3 border-l-4 ${getStatusLeftBorderClass(task.status)}`}>
      <div className="flex justify-between items-start">
        <div>
          <h4 className={`text-body font-medium text-text-primary dark:text-slate-100 ${task.status === 'DONE' || task.status === 'CANCELED' ? 'line-through text-text-disabled dark:text-slate-500' : ''}`}>
            {task.title}
          </h4>
          {task.description && <p className="text-xs text-text-secondary dark:text-slate-400 mt-0.5">{task.description}</p>}
        </div>
        <div className="flex-shrink-0 ml-2">
            <ActionButton icon={MoreVertical} title="Task options" />
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        <span className={`px-2 py-0.5 rounded-full font-semibold ${getStatusColorClass(task.status)} ${statusTextColor}`} style={{fontSize: '10px'}}>
          {task.status.replace('-', ' ')}
        </span>
        {task.priority === 'HIGH' && (
          <span className={`font-semibold ${getPriorityColorClass(task.priority)} flex items-center`}>
            <AlertTriangle size={12} className="mr-0.5" /> HIGH PRIORITY
          </span>
        )}
        {task.dueDate && (
          <span className={`flex items-center ${isOverdue ? 'text-semantic-overdue dark:text-red-500 font-semibold' : 'text-text-secondary dark:text-slate-400'}`}>
            <CalendarDays size={12} className="mr-1" />
            {new Date(task.dueDate).toLocaleDateString()} {isOverdue && "(Overdue)"}
          </span>
        )}
      </div>

      { (task.status !== 'DONE' && task.status !== 'CANCELED') &&
        <button
            onClick={() => onUpdateStatus(task.id, 'DONE')}
            className="absolute bottom-3 right-3 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-150 p-2 rounded-full bg-functional-success hover:bg-green-600 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-500 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-slate-900"
            title="Mark as Done"
            aria-label={`Mark task "${task.title}" as Done`}
            style={{minHeight: '36px', minWidth: '36px'}}
        >
            <CheckSquare size={18} />
        </button>
      }
    </div>
  );
};

const TaskManagementPage: React.FC = () => {
  const [tasks, setTasks] = useState<Task[]>([
    { id: '1', title: 'Draft UI Guidelines Document', status: 'DONE', priority: 'HIGH', dueDate: '2024-07-10', description: "Initial draft for color palette and typography." },
    { id: '2', title: 'Develop Button Component Examples', status: 'IN-PROGRESS', priority: 'MEDIUM', dueDate: '2024-07-25', description: "Implement all button variants and states." },
    { id: '3', title: 'Research Icon Libraries', status: 'TODO', priority: 'MEDIUM', description: "Explore options like Lucide, Feather, etc." },
    { id: '4', title: 'Schedule Design Review Meeting', status: 'WAITING', priority: 'HIGH', dueDate: '2024-07-18', description: "Waiting for team availability." },
    { id: '5', title: 'Implement Old Feature X', status: 'CANCELED', priority: 'LOW', description: "No longer relevant to current scope." },
    { id: '6', title: 'Finalize PRD v1.0', status: 'TODO', priority: 'HIGH', dueDate: '2024-07-20' },
  ]);
  const [newTaskTitle, setNewTaskTitle] = useState('');

  const handleAddTask = () => {
    if (newTaskTitle.trim() === '') return;
    const newTask: Task = {
      id: String(Date.now()),
      title: newTaskTitle.trim(),
      status: 'TODO',
      priority: 'MEDIUM',
    };
    setTasks(prevTasks => [newTask, ...prevTasks]);
    setNewTaskTitle('');
  };

  const handleUpdateStatus = (id: string, status: TaskStatus) => {
    setTasks(tasks.map(task => task.id === id ? { ...task, status } : task));
  };

  return (
    <SectionShell>
      <div className="bg-bg-subtle dark:bg-slate-900 rounded-xl shadow-md">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 p-4 border-b border-border-default dark:border-slate-800">
          <div className="flex items-center bg-bg-base dark:bg-slate-950 border border-border-default dark:border-slate-700 rounded-full h-10 w-full sm:w-auto flex-grow sm:flex-grow-0 max-w-xs">
            <input
              type="text"
              placeholder="Add new task..."
              className="bg-transparent text-sm text-text-primary dark:text-slate-100 placeholder-text-secondary dark:placeholder-slate-500 focus-visible:outline-none flex-grow h-full pl-4 pr-2 rounded-l-full"
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && handleAddTask()}
            />
             <button
                onClick={handleAddTask}
                className="h-8 w-8 mr-1 bg-brand-primary text-white rounded-full flex items-center justify-center hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
                aria-label="Add Task"
            >
                <Plus size={20} />
            </button>
          </div>
          <DemoButton variant="secondary" icon={Filter} size="medium">Filter</DemoButton>
        </div>

        {/* Task List */}
        <div className="p-4">
          {tasks.length === 0 ? (
            <p className="text-center text-text-secondary dark:text-slate-400 py-8">No tasks yet. Add one above!</p>
          ) : (
            <div>
              {tasks.map(task => (
                <TaskItemCard key={task.id} task={task} onUpdateStatus={handleUpdateStatus} />
              ))}
            </div>
          )}
        </div>
      </div>
    </SectionShell>
  );
};

export default TaskManagementPage;
