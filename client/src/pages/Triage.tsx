import { useEffect, useState, useCallback } from 'react';
import { useProjectStore } from '../store/projectStore';
import * as Y from 'yjs';
import YPartyKitProvider from 'y-partykit/provider';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import type { DropResult } from '@hello-pangea/dnd';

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
}

export default function Triage() {
  const { currentProject } = useProjectStore();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [columns, setColumns] = useState<Column[]>([]);
  const [ydoc, setYdoc] = useState<Y.Doc | null>(null);
  
  useEffect(() => {
    if (!currentProject) return;
    
    // Connect to Yjs PartyServer Room
    const doc = new Y.Doc();
    const provider = new YPartyKitProvider(
      import.meta.env.VITE_API_URL?.replace('http', 'ws') || 'ws://localhost:8787',
      `board-${currentProject.id}`,
      doc,
      { party: 'BoardServer' } // Connects to the BoardServer DO
    );

    const yTasks = doc.getArray<Task>('tasks');
    
    // Listen for CRDT changes
    yTasks.observe(() => {
      setTasks(yTasks.toArray());
    });

    // Initial load from DB (if Yjs is empty, we'd populate it, but let's just do a basic fetch for columns)
    fetch(`${import.meta.env.VITE_API_URL}/api/features`)
      .then(res => res.json())
      .then(data => {
        // Here we'd map features to tasks. For simplicity we mock columns
        setColumns([
          { id: 'triage', name: 'Triage', order: 0 },
          { id: 'under_review', name: 'Under Review', order: 1 },
          { id: 'planned', name: 'Planned', order: 2 },
        ]);
        
        // If Yjs is empty, initialize it with DB data
        if (yTasks.length === 0 && data.length > 0) {
          doc.transact(() => {
            data.forEach((feature: any) => {
              yTasks.push([{
                id: feature.id,
                title: feature.title,
                description: feature.description,
                status: feature.status,
                columnId: 'triage', // Default for now
                order: 0
              }]);
            });
          });
        }
      });

    setYdoc(doc);

    return () => {
      provider.destroy();
      doc.destroy();
    };
  }, [currentProject]);

  const onDragEnd = useCallback((result: DropResult) => {
    if (!result.destination || !ydoc) return;
    
    const { source, destination, draggableId } = result;
    if (source.droppableId === destination.droppableId && source.index === destination.index) return;

    const yTasks = ydoc.getArray<Task>('tasks');
    const taskArray = yTasks.toArray();
    
    const taskIndex = taskArray.findIndex(t => t.id === draggableId);
    if (taskIndex === -1) return;
    
    const task = taskArray[taskIndex];
    
    ydoc.transact(() => {
      // Create new updated task
      const updatedTask = { ...task, columnId: destination.droppableId };
      // Delete old task
      yTasks.delete(taskIndex, 1);
      // Insert new task at end (in a real app we'd handle exact order sorting)
      yTasks.push([updatedTask]);
    });
    
    // Optimistically update DB
    // fetch(`/api/tasks/${task.id}`, { method: 'PUT', body: JSON.stringify({ columnId: destination.droppableId }) })

  }, [ydoc]);

  if (!currentProject) return null;

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Triage Board</h1>
          <p className="text-secondary-foreground mt-1">Real-time collaborative PM triage for {currentProject.name}.</p>
        </div>
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-wash border border-emerald-glow text-emerald-vibrant font-label-xs text-[12px] font-semibold">
          <span className="w-2 h-2 rounded-full bg-emerald-vibrant animate-pulse" />
          Live Sync Active
        </div>
      </div>

      <DragDropContext onDragEnd={onDragEnd}>
        <div className="flex gap-6 h-full overflow-x-auto pb-4">
          {columns.map(column => (
            <div key={column.id} className="flex flex-col w-[350px] shrink-0 bg-surface-subtle border border-surface-border rounded-xl">
              <div className="p-4 border-b border-surface-border flex items-center justify-between">
                <h3 className="font-semibold text-text-primary">{column.name}</h3>
                <span className="text-xs font-medium px-2 py-1 bg-surface-muted rounded text-text-muted">
                  {tasks.filter(t => t.columnId === column.id).length}
                </span>
              </div>
              
              <Droppable droppableId={column.id}>
                {(provided, snapshot) => (
                  <div 
                    ref={provided.innerRef}
                    {...provided.droppableProps}
                    className={`flex-1 p-3 flex flex-col gap-3 min-h-[150px] transition-colors ${
                      snapshot.isDraggingOver ? 'bg-surface-muted/50' : ''
                    }`}
                  >
                    {tasks.filter(t => t.columnId === column.id).map((task, index) => (
                      <Draggable key={task.id} draggableId={task.id} index={index}>
                        {(provided, snapshot) => (
                          <div
                            ref={provided.innerRef}
                            {...provided.draggableProps}
                            {...provided.dragHandleProps}
                            className={`p-4 bg-surface border border-surface-border rounded-lg shadow-sm ${
                              snapshot.isDragging ? 'shadow-lg border-primary ring-2 ring-primary/20 rotate-1' : 'hover:border-surface-border-subtle'
                            }`}
                          >
                            <h4 className="font-medium text-text-primary mb-1">{task.title}</h4>
                            <p className="text-xs text-text-secondary line-clamp-2">{task.description}</p>
                          </div>
                        )}
                      </Draggable>
                    ))}
                    {provided.placeholder}
                  </div>
                )}
              </Droppable>
            </div>
          ))}
        </div>
      </DragDropContext>
    </div>
  );
}
