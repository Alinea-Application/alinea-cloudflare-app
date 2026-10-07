import { useEffect, useState, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useProjectStore } from '../store/projectStore';
import * as Y from 'yjs';
import YPartyKitProvider from 'y-partyserver/provider';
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../components/ui/dropdown-menu';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Textarea } from '../components/ui/textarea';
import { Skeleton } from '../components/ui/skeleton';
import { Plus, GripVertical, GripHorizontal, KanbanSquare, MoreHorizontal, MoreVertical, Trash2, Settings } from 'lucide-react';
import { toast } from 'sonner';

interface Task {
  id: string;
  title: string;
  description: string;
  columnId: string;
  order: number;
}

interface Column {
  id: string;
  name: string;
  order: number;
  color: string;
}

interface BoardType {
  id: string;
  name: string;
  columns: Column[];
}

export default function Board() {
  const { currentProject } = useProjectStore();
  const projectId = currentProject?.id;
  const queryClient = useQueryClient();
  
  const [selectedBoard, setSelectedBoard] = useState<BoardType | null>(null);
  
  const [tasks, setTasks] = useState<Task[]>([]);
  const [connected, setConnected] = useState(false);
  const [peerCount, setPeerCount] = useState(0);
  
  // Dialogs
  const [isAddTaskOpen, setIsAddTaskOpen] = useState(false);
  const [isAddBoardOpen, setIsAddBoardOpen] = useState(false);
  const [isAddColumnOpen, setIsAddColumnOpen] = useState(false);
  
  // Forms
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');

  // Inline Quick Add Task State
  const [inlineAddingColumn, setInlineAddingColumn] = useState<string | null>(null);
  const [inlineTaskTitle, setInlineTaskTitle] = useState('');
  
  // Inline Quick Add Column State
  const [isInlineAddingColumn, setIsInlineAddingColumn] = useState(false);
  const [inlineColumnName, setInlineColumnName] = useState('');
  const [addToColumn, setAddToColumn] = useState('');
  const [newBoardName, setNewBoardName] = useState('');
  const [newColumnName, setNewColumnName] = useState('');

  // Column Renaming State
  const [editingColumnId, setEditingColumnId] = useState<string | null>(null);
  const [editColumnName, setEditColumnName] = useState('');
  
  const ydocRef = useRef<Y.Doc | null>(null);
  const providerRef = useRef<YPartyKitProvider | null>(null);
  const selectedBoardRef = useRef<BoardType | null>(selectedBoard);

  useEffect(() => {
    selectedBoardRef.current = selectedBoard;
  }, [selectedBoard]);

  const { data: boards = [], isLoading } = useQuery({
    queryKey: ['boards', projectId],
    queryFn: async () => {
      const res = await fetch(`${import.meta.env.VITE_API_URL || ''}/api/projects/boards?projectId=${projectId}`, {
        credentials: 'include'
      });
      if (!res.ok) throw new Error('Failed to fetch boards');
      const data = await res.json() as BoardType[];
      if (data.length > 0 && !selectedBoard) {
        setSelectedBoard(data[0]);
      } else if (selectedBoard) {
        const updated = data.find((b: BoardType) => b.id === selectedBoard.id);
        if (updated) setSelectedBoard(updated);
      }
      return data;
    },
    enabled: !!projectId,
  });

  // Connect to Yjs for the selected board
  useEffect(() => {
    if (!selectedBoard) return;

    const doc = new Y.Doc();
    const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8787';
    const wsHost = apiUrl.replace(/^https?:\/\//, '');

    const provider = new YPartyKitProvider(
      wsHost,
      `board-${selectedBoard.id}`,
      doc,
      { party: 'boardserver' }
    );

    ydocRef.current = doc;
    providerRef.current = provider;
    
    // Set initial state since provider might already be connected or connecting
    setConnected(provider.wsconnected);

    provider.on('status', (event: { status: string }) => {
      console.log('[Board] Yjs Connection Status:', event.status);
      setConnected(event.status === 'connected');
    });

    provider.awareness.on('change', () => {
      setPeerCount(provider.awareness.getStates().size);
    });

    const yTasks = doc.getArray<Task>('tasks');
    const yCols = doc.getArray<any>('columns');
    
    const syncFromYjs = () => {
      const rawTasks = yTasks.toJSON() as Task[];
      const validTasks = rawTasks.filter(t => t && t.id && typeof t.title === 'string');
      const uniqueTasksMap = new Map();
      validTasks.forEach(t => uniqueTasksMap.set(t.id, t));
      setTasks(Array.from(uniqueTasksMap.values()));
    };
    
    const syncColsFromYjs = () => {
      const rawCols = yCols.toJSON() as any[];
      const validCols = rawCols.filter(c => c && c.id && typeof c.name === 'string');
      
      const uniqueColsMap = new Map();
      validCols.forEach(c => uniqueColsMap.set(c.id, c));
      const uniqueCols = Array.from(uniqueColsMap.values());

      if (uniqueCols.length > 0) {
        setSelectedBoard(prev => prev ? {
          ...prev,
          columns: uniqueCols.sort((a, b) => a.order - b.order)
        } : null);
      }
    };

    yTasks.observe(syncFromYjs);
    yCols.observe(syncColsFromYjs);

    // Initial sync
    syncFromYjs();
    syncColsFromYjs();

    provider.on('sync', (isSynced: boolean) => {
      if (isSynced) {
        const rawCols = yCols.toJSON() as any[];
        const validCols = rawCols.filter(c => c && c.id && typeof c.name === 'string');
        
        const uniqueColsMap = new Map();
        validCols.forEach(c => uniqueColsMap.set(c.id, c));
        const uniqueCols = Array.from(uniqueColsMap.values());

        if (uniqueCols.length > 0) {
          setSelectedBoard(prev => prev ? {
            ...prev,
            columns: uniqueCols.sort((a, b) => a.order - b.order)
          } : null);
        } else if (selectedBoardRef.current && selectedBoardRef.current.columns.length > 0) {
          // If Yjs columns is empty after sync, seed from the board's existing columns
          // Only seed if we are the first to do so to prevent duplication
          if (yCols.length === 0) {
            doc.transact(() => {
              if (yCols.length === 0) {
                yCols.insert(0, selectedBoardRef.current!.columns);
              }
            });
          }
        }
      }
    });

    return () => {
      provider.destroy();
      doc.destroy();
      ydocRef.current = null;
      providerRef.current = null;
    };
  }, [selectedBoard?.id]);

  const onDragEnd = async (result: DropResult) => {
    const { source, destination, draggableId, type } = result;
    if (!destination) return;
    if (source.droppableId === destination.droppableId && source.index === destination.index) return;

    if (type === 'column') {
      if (!selectedBoard) return;
      const currentCols = [...selectedBoard.columns].sort((a, b) => a.order - b.order);
      if (source.index < 0 || source.index >= currentCols.length) return;
      if (destination.index < 0 || destination.index >= currentCols.length) return;

      const [removed] = currentCols.splice(source.index, 1);
      if (!removed) return;
      currentCols.splice(destination.index, 0, removed);

      const updatedCols = currentCols.map((c, i) => ({ ...c, order: i }));

      // Optimistic UI update
      setSelectedBoard(prev => prev ? { ...prev, columns: updatedCols } : null);

      // Yjs update
      if (ydocRef.current) {
        const doc = ydocRef.current;
        const yCols = doc.getArray<any>('columns');
        doc.transact(() => {
          yCols.delete(0, yCols.length);
          yCols.insert(0, updatedCols);
        });
      }

      // Persist to SQLite D1
      try {
        await fetch(`${import.meta.env.VITE_API_URL || ''}/api/projects/boards/${selectedBoard.id}/columns/reorder`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(updatedCols.map(c => ({ id: c.id, order: c.order })))
        });
      } catch (e) {
        console.error("Failed to reorder columns in DB:", e);
      }
      return;
    }

    if (type === 'task') {
      // Reorder tasks in Yjs
      if (!ydocRef.current) return;
      const doc = ydocRef.current;
      const yTasks = doc.getArray<Task>('tasks');
      const taskArray = yTasks.toJSON() as Task[];
      
      const taskIndex = taskArray.findIndex(t => t.id === draggableId);
      if (taskIndex === -1) return;
      
      const task = taskArray[taskIndex];

      doc.transact(() => {
        yTasks.delete(taskIndex, 1);
        const updatedTask = { ...task, columnId: destination.droppableId };
        const destTasks = taskArray.filter((_t, i) => _t.columnId === destination.droppableId && i !== taskIndex);
        const insertIndex = taskArray.filter((_t, i) => i !== taskIndex).findIndex(
          (t) => t.columnId === destination.droppableId && destTasks.indexOf(t) === destination.index
        );
        if (insertIndex >= 0) {
          yTasks.insert(insertIndex, [updatedTask]);
        } else {
          yTasks.push([updatedTask]);
        }
      });
    }
  };

  const createBoardMutation = useMutation({
    mutationFn: async (name: string) => {
      const res = await fetch(`${import.meta.env.VITE_API_URL || ''}/api/projects/boards`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ name, projectId })
      });
      if (!res.ok) throw new Error("Failed to create board");
      return res.json() as Promise<BoardType>;
    },
    onSuccess: (board) => {
      queryClient.setQueryData(['boards', projectId], (old: BoardType[] | undefined) => [...(old || []), board]);
      setSelectedBoard(board);
      setNewBoardName('');
      setIsAddBoardOpen(false);
      toast.success("Board created");
    },
    onError: () => {
      toast.error("Failed to create board");
    }
  });

  const handleCreateBoard = () => {
    if (!newBoardName.trim() || !projectId) return;
    createBoardMutation.mutate(newBoardName);
  };

  const deleteBoardMutation = useMutation({
    mutationFn: async () => {
      if (!selectedBoard) throw new Error("No board selected");
      const res = await fetch(`${import.meta.env.VITE_API_URL || ''}/api/projects/boards/${selectedBoard.id}`, {
        method: 'DELETE',
        credentials: 'include'
      });
      if (!res.ok) throw new Error("Failed to delete board");
      return selectedBoard.id;
    },
    onSuccess: (deletedId) => {
      toast.success("Board deleted");
      const remaining = boards.filter(b => b.id !== deletedId);
      queryClient.setQueryData(['boards', projectId], remaining);
      setSelectedBoard(remaining.length > 0 ? remaining[0] : null);
    },
    onError: () => {
      toast.error("Failed to delete board");
    }
  });

  const handleDeleteBoard = () => {
    if (!selectedBoard) return;
    deleteBoardMutation.mutate();
  };

  const createColumn = async (name: string) => {
    const trimmed = name.trim();
    if (!trimmed || !selectedBoard) return false;

    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL || ''}/api/projects/boards/${selectedBoard.id}/columns`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ name: trimmed })
      });

      if (res.ok) {
        const col: Column = await res.json();
        
        // Optimistically update React state
        setSelectedBoard(prev => {
          if (!prev) return null;
          const exists = prev.columns.some(c => c.id === col.id);
          if (exists) return prev;
          return { ...prev, columns: [...prev.columns, col].sort((a, b) => a.order - b.order) };
        });

        // Sync to Yjs
        if (ydocRef.current) {
          const doc = ydocRef.current;
          const yCols = doc.getArray<any>('columns');
          const colsArray = yCols.toJSON() as any[];
          
          doc.transact(() => {
            if (colsArray.length === 0 && selectedBoard.columns.length > 0) {
              const fullCols = [...selectedBoard.columns, col].map((c, i) => ({ ...c, order: i }));
              yCols.insert(0, fullCols);
            } else {
              const alreadyExists = colsArray.some(c => c && c.id === col.id);
              if (!alreadyExists) {
                yCols.push([col]);
              }
            }
          });
        }
        return true;
      } else {
        toast.error("Failed to create column");
      }
    } catch (e) {
      console.error(e);
      toast.error("Failed to create column");
    }
    return false;
  };

  const handleCreateColumn = async () => {
    const success = await createColumn(newColumnName);
    if (success) {
      setNewColumnName('');
      setIsAddColumnOpen(false);
    }
  };

  const handleInlineCreateColumn = async () => {
    if (!inlineColumnName.trim()) {
      setIsInlineAddingColumn(false);
      setInlineColumnName('');
      return;
    }
    const success = await createColumn(inlineColumnName);
    if (success) {
      setInlineColumnName('');
    }
  };

  const handleDeleteColumn = async (columnId: string) => {
    if (!selectedBoard) return;
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL || ''}/api/projects/boards/columns/${columnId}`, {
        method: 'DELETE',
        credentials: 'include'
      });
      if (res.ok) {
        setSelectedBoard(prev => prev ? {
          ...prev,
          columns: prev.columns.filter(c => c.id !== columnId)
        } : null);

        if (ydocRef.current) {
          const doc = ydocRef.current;
          const yCols = doc.getArray<any>('columns');
          const cols = yCols.toJSON() as any[];
          const idx = cols.findIndex(c => c && c.id === columnId);
          const yTasks = doc.getArray<Task>('tasks');
          const taskArray = yTasks.toJSON() as Task[];

          doc.transact(() => {
            if (idx !== -1) {
              yCols.delete(idx, 1);
            }
            for (let i = taskArray.length - 1; i >= 0; i--) {
              if (taskArray[i].columnId === columnId) {
                yTasks.delete(i, 1);
              }
            }
          });
        }
        toast.success("Column deleted");
      } else {
        toast.error("Failed to delete column");
      }
    } catch (e) {
      toast.error("Failed to delete column");
    }
  };

  const handleRenameColumn = async (columnId: string) => {
    if (!editColumnName.trim() || !selectedBoard) {
      setEditingColumnId(null);
      return;
    }

    const newName = editColumnName.trim();
    const currentColumn = selectedBoard.columns.find(c => c.id === columnId);
    
    if (currentColumn?.name === newName) {
      setEditingColumnId(null);
      return;
    }

    // Optimistic UI update
    setSelectedBoard(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        columns: prev.columns.map(c => c.id === columnId ? { ...c, name: newName } : c)
      };
    });
    
    // Sync to Yjs
    if (ydocRef.current) {
      const doc = ydocRef.current;
      const yCols = doc.getArray<any>('columns');
      const colsArray = yCols.toJSON() as any[];
      const idx = colsArray.findIndex(c => c && c.id === columnId);
      if (idx !== -1) {
        doc.transact(() => {
          const updatedCol = { ...colsArray[idx], name: newName };
          yCols.delete(idx, 1);
          yCols.insert(idx, [updatedCol]);
        });
      }
    }

    setEditingColumnId(null);

    // Save to DB
    try {
      await fetch(`${import.meta.env.VITE_API_URL || ''}/api/projects/boards/columns/${columnId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ name: newName })
      });
    } catch (e) {
      toast.error('Failed to rename column in database');
    }
  };

  const handleDeleteTask = (taskId: string) => {
    if (!ydocRef.current) return;
    const doc = ydocRef.current;
    const yTasks = doc.getArray<Task>('tasks');
    const taskArray = yTasks.toJSON() as Task[];
    const index = taskArray.findIndex(t => t.id === taskId);
    if (index !== -1) {
      doc.transact(() => {
        yTasks.delete(index, 1);
      });
      toast.success("Task deleted");
    }
  };

  const handleAddTask = () => {
    if (!newTitle.trim() || !ydocRef.current || !currentProject) return;

    const doc = ydocRef.current;
    const yTasks = doc.getArray<Task>('tasks');
    
    const newTask: Task = {
      id: crypto.randomUUID(),
      title: newTitle,
      description: newDescription,
      columnId: addToColumn,
      order: yTasks.length,
    };

    doc.transact(() => {
      yTasks.push([newTask]);
    });
    
    setNewTitle('');
    setNewDescription('');
    setIsAddTaskOpen(false);
  };

  const handleInlineAdd = () => {
    if (!inlineTaskTitle.trim() || !inlineAddingColumn || !ydocRef.current) {
      setInlineAddingColumn(null);
      setInlineTaskTitle('');
      return;
    }
    const doc = ydocRef.current;
    const yTasks = doc.getArray<Task>('tasks');
    const newTask: Task = {
      id: crypto.randomUUID(),
      title: inlineTaskTitle.trim(),
      description: '',
      columnId: inlineAddingColumn,
      order: yTasks.length,
    };
    doc.transact(() => {
      yTasks.push([newTask]);
    });
    // Keep open to add rapidly
    setInlineTaskTitle('');
  };

  if (!currentProject) return null;

  return (
    <div className="flex flex-col h-[calc(100vh-64px-48px)]">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between mb-6 gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[24px] font-bold tracking-[-0.02em] text-foreground">Active Sprint</h1>
            {boards.length > 0 && (
              <Select 
                value={selectedBoard?.id || ''} 
                onValueChange={(val) => setSelectedBoard(boards.find(b => b.id === val) || null)}
              >
                <SelectTrigger className="w-[180px] h-8 text-[14px]">
                  <SelectValue placeholder="Select board" />
                </SelectTrigger>
                <SelectContent>
                  {boards.map(b => (
                    <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Button variant="outline" size="sm" onClick={() => setIsAddBoardOpen(true)} className="h-8 text-xs">
              <Plus className="w-3 h-3 mr-1" /> New Board
            </Button>
            {selectedBoard && (
              <>
                <Button variant="outline" size="sm" onClick={() => setIsAddColumnOpen(true)} className="h-8 text-xs">
                  <Plus className="w-3 h-3 mr-1" /> New Column
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="icon" className="h-8 w-8 text-secondary-foreground hover:text-foreground">
                      <Settings className="w-4 h-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    <DropdownMenuItem 
                      className="text-destructive focus:text-destructive cursor-pointer"
                      onClick={() => {
                        if (confirm(`Are you sure you want to delete the board "${selectedBoard.name}"? This action cannot be undone.`)) {
                          handleDeleteBoard();
                        }
                      }}
                    >
                      <Trash2 className="w-4 h-4 mr-2" />
                      Delete Board
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            )}
          </div>
          <p className="text-[14px] text-secondary-foreground mt-1">
            Real-time collaborative board for <span className="font-semibold text-foreground">{currentProject.name}</span>.
          </p>
        </div>
        
        {selectedBoard && (
          <div className="flex flex-wrap items-center gap-3">
            <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full border text-[12px] font-semibold ${
              (connected || peerCount > 1)
                ? 'bg-primary-container border-primary/25 text-primary' 
                : 'bg-surface-highest border-border text-secondary-foreground'
            }`}>
              <span className={`w-2 h-2 rounded-full ${(connected || peerCount > 1) ? 'bg-primary animate-pulse' : 'bg-secondary-foreground'}`} />
              {(connected || peerCount > 1) ? (peerCount > 1 ? `${peerCount} Online` : 'Live') : 'Connecting...'}
            </div>
          </div>
        )}
      </div>

      {/* Kanban Board */}
      {isLoading ? (
        <div className="flex flex-1 overflow-x-hidden pb-4">
          {[1, 2, 3].map(i => (
            <div key={i} className="w-[320px] shrink-0 bg-surface border border-border rounded-xl flex flex-col mr-4 h-[500px]">
              <div className="p-4 border-b border-border flex items-center justify-between">
                <Skeleton className="h-5 w-24" />
                <Skeleton className="h-6 w-6 rounded-md" />
              </div>
              <div className="p-3 flex flex-col gap-3">
                <Skeleton className="h-24 w-full rounded-lg" />
                <Skeleton className="h-24 w-full rounded-lg" />
                <Skeleton className="h-24 w-full rounded-lg" />
              </div>
            </div>
          ))}
        </div>
      ) : selectedBoard ? (
        <DragDropContext onDragEnd={onDragEnd}>
          <Droppable droppableId="all-columns" direction="horizontal" type="column">
            {(provided) => (
              <div 
                {...provided.droppableProps}
                ref={provided.innerRef}
                className="flex flex-1 overflow-x-auto pb-4"
              >
                {selectedBoard.columns.map((column, index) => {
                  const columnTasks = tasks.filter(t => t.columnId === column.id);
                  return (
                    <Draggable key={column.id} draggableId={column.id} index={index}>
                      {(provided, snapshot) => (
                        <div 
                          ref={provided.innerRef}
                          {...provided.draggableProps}
                          className={`flex flex-col w-[320px] shrink-0 bg-surface border rounded-xl overflow-hidden mr-4 ${
                            snapshot.isDragging ? 'shadow-xl border-primary ring-2 ring-primary/20' : 'border-border shadow-sm'
                          }`}
                        >
                          {/* Column Header */}
                          <div 
                            {...provided.dragHandleProps}
                            className="p-4 border-b border-border flex items-center justify-between group cursor-grab active:cursor-grabbing bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset rounded-t-xl"
                          >
                            <div className="flex items-center gap-2 flex-1 min-w-0" onDoubleClick={(e) => {
                              e.stopPropagation();
                              setEditingColumnId(column.id);
                              setEditColumnName(column.name);
                            }}>
                              <GripHorizontal className="w-4 h-4 shrink-0 text-secondary-foreground opacity-50 group-hover:opacity-100 transition-opacity" />
                              
                              {editingColumnId === column.id ? (
                                <Input 
                                  autoFocus
                                  value={editColumnName}
                                  onChange={(e) => setEditColumnName(e.target.value)}
                                  onBlur={() => handleRenameColumn(column.id)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') handleRenameColumn(column.id);
                                    if (e.key === 'Escape') setEditingColumnId(null);
                                  }}
                                  className="h-7 text-[14px] font-semibold bg-surface px-2 w-full max-w-[200px]"
                                />
                              ) : (
                                <h3 className="font-semibold text-[14px] text-foreground truncate cursor-text select-none" title="Double click to rename">{column.name}</h3>
                              )}

                              {(!editingColumnId || editingColumnId !== column.id) && (
                                <span className={`shrink-0 text-[11px] font-bold px-2 py-0.5 rounded-full border ${column.color}`}>
                                  {columnTasks.length}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center">
                              <Button 
                                variant="ghost" 
                                size="icon" 
                                className="h-7 w-7 text-secondary-foreground hover:text-foreground"
                                onClick={() => { setAddToColumn(column.id); setIsAddTaskOpen(true); }}
                              >
                                <Plus className="w-4 h-4" />
                              </Button>
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" size="icon" className="h-7 w-7 text-secondary-foreground hover:text-foreground">
                                    <MoreHorizontal className="w-4 h-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-40">
                                  <DropdownMenuItem 
                                    className="text-destructive focus:text-destructive cursor-pointer"
                                    onClick={() => handleDeleteColumn(column.id)}
                                  >
                                    <Trash2 className="w-4 h-4 mr-2" />
                                    Delete Column
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                          </div>
                          
                          {/* Droppable Area for Tasks */}
                          <Droppable droppableId={column.id} type="task">
                            {(provided, snapshot) => (
                              <div 
                                ref={provided.innerRef}
                                {...provided.droppableProps}
                                className={`flex-1 p-3 flex flex-col min-h-[150px] transition-colors ${
                                  snapshot.isDraggingOver ? 'bg-primary-container/30' : ''
                                }`}
                              >
                                {columnTasks.map((task, taskIndex) => (
                                  <Draggable key={task.id} draggableId={task.id} index={taskIndex}>
                                    {(provided, snapshot) => (
                                      <div
                                        ref={provided.innerRef}
                                        {...provided.draggableProps}
                                        className={`p-3 bg-surface-canvas border border-border rounded-lg group transition-shadow mb-2 ${
                                          snapshot.isDragging ? 'shadow-lg border-primary ring-2 ring-primary/20' : 'hover:shadow-sm hover:border-ring'
                                        }`}
                                      >
                                        <div className="flex items-start gap-2 relative">
                                          <div 
                                            {...provided.dragHandleProps}
                                            className="mt-0.5 text-secondary-foreground opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity cursor-grab active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded p-0.5 -ml-0.5"
                                          >
                                            <GripVertical className="w-4 h-4" />
                                          </div>
                                          <div className="flex-1 min-w-0 pr-6">
                                            <h4 className="font-medium text-[13px] text-foreground mb-0.5 leading-tight">{task.title}</h4>
                                            {task.description && (
                                              <p className="text-[12px] text-secondary-foreground line-clamp-2 leading-relaxed">{task.description}</p>
                                            )}
                                          </div>
                                          
                                          {/* Task Dropdown Menu */}
                                          <div className="absolute top-0 right-0 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity">
                                            <DropdownMenu>
                                              <DropdownMenuTrigger asChild>
                                                <Button variant="ghost" size="icon" className="h-6 w-6 text-secondary-foreground hover:text-foreground hover:bg-surface-highest">
                                                  <MoreVertical className="w-3.5 h-3.5" />
                                                </Button>
                                              </DropdownMenuTrigger>
                                              <DropdownMenuContent align="end" className="w-40">
                                                <DropdownMenuItem 
                                                  className="text-destructive focus:text-destructive cursor-pointer"
                                                  onClick={() => handleDeleteTask(task.id)}
                                                >
                                                  <Trash2 className="w-4 h-4 mr-2" />
                                                  Delete Task
                                                </DropdownMenuItem>
                                              </DropdownMenuContent>
                                            </DropdownMenu>
                                          </div>
                                        </div>
                                      </div>
                                    )}
                                  </Draggable>
                                ))}
                                {provided.placeholder}
                                
                                {/* Inline Quick Add Task Skeleton */}
                                {inlineAddingColumn === column.id ? (
                                  <div className="p-3 bg-surface-canvas border border-primary/50 ring-1 ring-primary/20 rounded-lg group shadow-sm mt-1">
                                    <Input
                                      autoFocus
                                      value={inlineTaskTitle}
                                      onChange={(e) => setInlineTaskTitle(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') handleInlineAdd();
                                        if (e.key === 'Escape') { setInlineAddingColumn(null); setInlineTaskTitle(''); }
                                      }}
                                      onBlur={() => { if(inlineTaskTitle) handleInlineAdd(); else setInlineAddingColumn(null); }}
                                      placeholder="Task title (press Enter)"
                                      className="h-7 text-[13px] border-none px-1 shadow-none focus-visible:ring-0 bg-transparent font-medium"
                                    />
                                  </div>
                                ) : (
                                  <Button 
                                    variant="ghost"
                                    onClick={() => setInlineAddingColumn(column.id)}
                                    className="mt-1 flex items-center justify-start gap-2 text-secondary-foreground hover:text-foreground text-[13px] font-medium p-2 h-auto hover:bg-surface-highest transition-colors w-full rounded-md"
                                  >
                                    <Plus className="w-4 h-4 shrink-0" />
                                    Add a card
                                  </Button>
                                )}
                                
                                {columnTasks.length === 0 && !snapshot.isDraggingOver && (
                                  <div className="flex-1 flex items-center justify-center text-[12px] text-secondary-foreground py-8">
                                    Drop items here
                                  </div>
                                )}
                              </div>
                            )}
                          </Droppable>
                        </div>
                      )}
                    </Draggable>
                  );
                })}
                {provided.placeholder}
                
                {/* Inline Quick Add Column */}
                <div className="w-[320px] shrink-0 h-min mr-4">
                  {isInlineAddingColumn ? (
                    <div className="bg-surface rounded-xl border border-border p-3 shadow-sm">
                      <Input
                        autoFocus
                        value={inlineColumnName}
                        onChange={(e) => setInlineColumnName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleInlineCreateColumn();
                          if (e.key === 'Escape') { setIsInlineAddingColumn(false); setInlineColumnName(''); }
                        }}
                        onBlur={() => { if(inlineColumnName) handleInlineCreateColumn(); else setIsInlineAddingColumn(false); }}
                        placeholder="Column name (press Enter)"
                        className="h-8 text-[14px] border-none px-1 shadow-none focus-visible:ring-0 bg-transparent font-medium"
                      />
                    </div>
                  ) : (
                    <Button 
                      variant="ghost"
                      onClick={() => setIsInlineAddingColumn(true)}
                      className="flex items-center justify-start gap-2 text-secondary-foreground hover:text-foreground hover:bg-surface-highest transition-colors w-full p-4 h-auto rounded-xl border border-dashed border-border text-[14px] font-medium"
                    >
                      <Plus className="w-4 h-4 shrink-0" />
                      Add another list
                    </Button>
                  )}
                </div>
              </div>
            )}
          </Droppable>
        </DragDropContext>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center border-2 border-dashed border-border rounded-xl">
          <KanbanSquare className="w-12 h-12 text-secondary-foreground mb-4 opacity-50" />
          <h2 className="text-lg font-semibold text-foreground">No Boards Found</h2>
          <p className="text-secondary-foreground text-[14px] mt-1 mb-6">Create a board to start planning your sprint.</p>
          <Button onClick={() => setIsAddBoardOpen(true)}>Create Board</Button>
        </div>
      )}

      {/* Dialogs */}
      <Dialog open={isAddTaskOpen} onOpenChange={setIsAddTaskOpen}>
        <DialogContent className="bg-surface border-border">
          <DialogHeader>
            <DialogTitle>Add New Task</DialogTitle>
            <DialogDescription>
              Create a new task. It will be synced to all connected team members in real-time.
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
              <Textarea
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Describe what this task involves..."
                rows={3}
                className="resize-none"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsAddTaskOpen(false)}>Cancel</Button>
            <Button onClick={handleAddTask} disabled={!newTitle.trim()}>Add Task</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isAddBoardOpen} onOpenChange={setIsAddBoardOpen}>
        <DialogContent className="bg-surface border-border">
          <DialogHeader>
            <DialogTitle>Create New Board</DialogTitle>
            <DialogDescription>
              A board can represent a sprint, a team, or a specific project phase.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4 py-2">
            <Input 
              value={newBoardName}
              onChange={(e) => setNewBoardName(e.target.value)}
              placeholder="e.g. Sprint 24 or Frontend Tasks"
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsAddBoardOpen(false)}>Cancel</Button>
            <Button onClick={handleCreateBoard} disabled={!newBoardName.trim()}>Create Board</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isAddColumnOpen} onOpenChange={setIsAddColumnOpen}>
        <DialogContent className="bg-surface border-border">
          <DialogHeader>
            <DialogTitle>Add Column</DialogTitle>
            <DialogDescription>
              Add a new custom column to your board.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4 py-2">
            <Input 
              value={newColumnName}
              onChange={(e) => setNewColumnName(e.target.value)}
              placeholder="e.g. QA Testing or Blocked"
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsAddColumnOpen(false)}>Cancel</Button>
            <Button onClick={handleCreateColumn} disabled={!newColumnName.trim()}>Add Column</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
