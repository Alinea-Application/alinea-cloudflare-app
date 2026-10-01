import { useEffect, useState, useCallback } from 'react';
import { useProjectStore } from '../store/projectStore';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import type { DropResult } from '@hello-pangea/dnd';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '../components/ui/dialog';
import { Plus, GripVertical } from 'lucide-react';

interface Task {
  id: string;
  title: string;
  description: string;
  status: string;
  columnId: string;
  order: number;
}

interface Column {
  id: string;
  name: string;
  order: number;
  color: string;
}

const DEFAULT_COLUMNS: Column[] = [
  { id: 'triage', name: 'Triage', order: 0, color: 'text-[#fbbf24] bg-[rgba(251,191,36,0.12)] border-[rgba(251,191,36,0.25)]' },
  { id: 'under_review', name: 'Under Review', order: 1, color: 'text-[#818cf8] bg-[rgba(129,140,248,0.12)] border-[rgba(129,140,248,0.25)]' },
  { id: 'planned', name: 'Planned', order: 2, color: 'text-primary bg-primary-container border-primary/25' },
  { id: 'done', name: 'Done', order: 3, color: 'text-primary bg-primary-container border-primary/25' },
];

export default function Triage() {
  const { currentProject } = useProjectStore();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [addToColumn, setAddToColumn] = useState('triage');

  // Load features from the DB and map them to board tasks
  useEffect(() => {
    if (!currentProject) return;
    
    fetch(`${import.meta.env.VITE_API_URL}/api/features`, { credentials: 'include' })
      .then(res => res.json())
      .then((data: any[]) => {
        if (Array.isArray(data)) {
          const mapped: Task[] = data.map((f, i) => ({
            id: f.id,
            title: f.title,
            description: f.description || '',
            status: f.status || 'Trending',
            columnId: mapStatusToColumn(f.status),
            order: i,
          }));
          setTasks(mapped);
        }
      })
      .catch(console.error);
  }, [currentProject]);

  const mapStatusToColumn = (status: string): string => {
    switch (status) {
      case 'Trending': return 'triage';
      case 'Under Review': return 'under_review';
      case 'Planned': return 'planned';
      case 'Released': return 'done';
      default: return 'triage';
    }
  };

  const onDragEnd = useCallback((result: DropResult) => {
    if (!result.destination) return;
    
    const { source, destination, draggableId } = result;
    if (source.droppableId === destination.droppableId && source.index === destination.index) return;

    setTasks(prev => {
      const updated = prev.map(t => 
        t.id === draggableId ? { ...t, columnId: destination.droppableId } : t
      );
      return updated;
    });
  }, []);

  const handleAddTask = () => {
    if (!newTitle.trim()) return;
    
    const newTask: Task = {
      id: crypto.randomUUID(),
      title: newTitle,
      description: newDescription,
      status: 'triage',
      columnId: addToColumn,
      order: tasks.length,
    };
    
    setTasks(prev => [...prev, newTask]);
    setNewTitle('');
    setNewDescription('');
    setIsAddOpen(false);

    // Persist to DB
    fetch(`${import.meta.env.VITE_API_URL}/api/features`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ title: newTitle, description: newDescription }),
    }).catch(console.error);
  };

  if (!currentProject) return null;

  return (
    <div className="flex flex-col h-[calc(100vh-64px-48px)]">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-[24px] font-bold tracking-[-0.02em] text-foreground">Triage Board</h1>
          <p className="text-[14px] text-secondary-foreground mt-1">
            Drag and drop to prioritize features for <span className="font-semibold text-foreground">{currentProject.name}</span>.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button onClick={() => setIsAddOpen(true)}>
            <Plus className="w-4 h-4" />
            Add Task
          </Button>
        </div>
      </div>

      {/* Kanban Board */}
      <DragDropContext onDragEnd={onDragEnd}>
        <div className="flex gap-4 flex-1 overflow-x-auto pb-4">
          {DEFAULT_COLUMNS.map(column => {
            const columnTasks = tasks.filter(t => t.columnId === column.id);
            return (
              <div key={column.id} className="flex flex-col w-[320px] shrink-0 bg-surface border border-border rounded-xl overflow-hidden">
                {/* Column Header */}
                <div className="p-4 border-b border-border flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-[14px] text-foreground">{column.name}</h3>
                    <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${column.color}`}>
                      {columnTasks.length}
                    </span>
                  </div>
                  <Button 
                    variant="ghost" 
                    size="icon" 
                    className="h-7 w-7 text-secondary-foreground hover:text-foreground"
                    onClick={() => { setAddToColumn(column.id); setIsAddOpen(true); }}
                  >
                    <Plus className="w-4 h-4" />
                  </Button>
                </div>
                
                {/* Droppable Area */}
                <Droppable droppableId={column.id}>
                  {(provided, snapshot) => (
                    <div 
                      ref={provided.innerRef}
                      {...provided.droppableProps}
                      className={`flex-1 p-3 flex flex-col gap-2 min-h-[150px] transition-colors ${
                        snapshot.isDraggingOver ? 'bg-primary-container/30' : ''
                      }`}
                    >
                      {columnTasks.map((task, index) => (
                        <Draggable key={task.id} draggableId={task.id} index={index}>
                          {(provided, snapshot) => (
                            <div
                              ref={provided.innerRef}
                              {...provided.draggableProps}
                              className={`p-3 bg-surface-canvas border border-border rounded-lg group transition-shadow ${
                                snapshot.isDragging ? 'shadow-lg border-primary ring-2 ring-primary/20' : 'hover:shadow-sm hover:border-ring'
                              }`}
                            >
                              <div className="flex items-start gap-2">
                                <div 
                                  {...provided.dragHandleProps}
                                  className="mt-0.5 text-secondary-foreground opacity-0 group-hover:opacity-100 transition-opacity cursor-grab active:cursor-grabbing"
                                >
                                  <GripVertical className="w-4 h-4" />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <h4 className="font-medium text-[13px] text-foreground mb-0.5 leading-tight">{task.title}</h4>
                                  {task.description && (
                                    <p className="text-[12px] text-secondary-foreground line-clamp-2 leading-relaxed">{task.description}</p>
                                  )}
                                </div>
                              </div>
                            </div>
                          )}
                        </Draggable>
                      ))}
                      {provided.placeholder}
                      
                      {/* Empty state */}
                      {columnTasks.length === 0 && !snapshot.isDraggingOver && (
                        <div className="flex-1 flex items-center justify-center text-[12px] text-secondary-foreground py-8">
                          Drop items here
                        </div>
                      )}
                    </div>
                  )}
                </Droppable>
              </div>
            );
          })}
        </div>
      </DragDropContext>

      {/* Add Task Dialog (Radix) */}
      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent className="bg-surface border-border">
          <DialogHeader>
            <DialogTitle>Add New Task</DialogTitle>
            <DialogDescription>
              Create a new task for the triage board.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4 py-2">
            <div className="flex flex-col gap-1.5">
              <label className="text-[12px] font-semibold text-secondary-foreground tracking-[0.01em]">Title</label>
              <Input 
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g. Add dark mode support"
                autoFocus
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[12px] font-semibold text-secondary-foreground tracking-[0.01em]">Description (optional)</label>
              <textarea
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Describe what this task involves..."
                rows={3}
                className="w-full bg-surface-highest border border-border rounded-md px-4 py-3 text-foreground focus:outline-none focus:border-ring transition-colors text-[14px] resize-none"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsAddOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleAddTask} disabled={!newTitle.trim()}>
              Add Task
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
