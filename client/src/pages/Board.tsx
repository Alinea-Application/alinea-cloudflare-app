import { useEffect, useState, useRef, useMemo, useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useProjectStore } from '../store/projectStore';
import { authClient } from '../lib/auth-client';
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
import {
  Plus,
  Archive,
  Sparkles,
  GripVertical,
  GripHorizontal,
  KanbanSquare,
  MoreVertical,
  Trash2,
  Check,
  CheckSquare,
  ExternalLink,
  BookOpen,
  User,
  Tag,
  Zap,
  Flame,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Undo2,
} from 'lucide-react';
import { toast } from 'sonner';
import { TaskTraceabilityTabs } from '../components/board/TaskTraceabilityTabs';

export interface Task {
  id: string;
  title: string;
  description?: string;
  columnId: string;
  order: number;
  status?: string;
  taskType?: string;
  category?: string;
  priority?: 'Critical' | 'High' | 'Medium' | 'Low' | string;
  impact?: number;
  effort?: number;
  userStory?: string;
  acceptanceCriteria?: string;
  assigneeId?: string | null;
  assigneeName?: string;
  requesterId?: string;
  requesterName?: string;
  requesterEmail?: string;
  tags?: string | string[];
  archived?: boolean;
}

interface CriteriaItem {
  id: string;
  text: string;
  completed: boolean;
}

export const STANDARD_DOD_PRESET = [
  '- [ ] Implementation satisfies all specified acceptance criteria',
  '- [ ] Unit, integration, and regression tests pass cleanly',
  '- [ ] Accessible contrast and keyboard navigation verified',
  '- [ ] Data persistence and real-time synchronization validated',
].join('\n');

function parseCriteria(criteriaText?: string): CriteriaItem[] {
  if (!criteriaText || !criteriaText.trim()) {
    return [];
  }

  const lines = criteriaText.split('\n');
  const items: CriteriaItem[] = [];

  lines.forEach((rawLine, idx) => {
    let line = rawLine.trim();
    if (!line) return;

    let completed = false;
    // Strip checkbox if present
    const checkboxMatch = line.match(/^[-*•]?\s*\[([ xX])\]\s*(.*)$/);
    if (checkboxMatch) {
      completed = checkboxMatch[1].toLowerCase() === 'x';
      line = checkboxMatch[2] || '';
    }

    // Strip bullet if present
    line = line.replace(/^(\d+\.|[-*•+])\s*/, '');

    // Strip residual leading symbols (colons, dashes, asterisks, bullets, spaces)
    line = line.replace(/^[-*•:\s]+/, '').trim();

    // Discard empty lines, bare symbols (*, -, •), or strings with length <= 1
    if (!line || line.length <= 1 || line === '*' || line === '-' || line === '•') {
      return;
    }

    items.push({
      id: `crit-${idx}-${line.slice(0, 8).replace(/\W/g, '')}`,
      text: line,
      completed,
    });
  });

  return items;
}

function checkDoneGate(task: Task, targetColumnName: string): { allowed: boolean; message?: string } {
  const isDoneTarget = targetColumnName.toLowerCase().includes('done') || targetColumnName.toLowerCase().includes('released');
  if (!isDoneTarget) return { allowed: true };

  const criteria = parseCriteria(task.acceptanceCriteria);
  if (criteria.length === 0) return { allowed: true };

  const incompleteCount = criteria.filter(c => !c.completed).length;
  if (incompleteCount > 0) {
    return {
      allowed: false,
      message: `Cannot mark as Done: ${incompleteCount} of ${criteria.length} acceptance criteria are incomplete.`,
    };
  }
  return { allowed: true };
}

function mapColumnToStatus(columnName: string, fallback = 'Planned'): string {
  const colName = columnName.toLowerCase();
  if (colName.includes('under review')) return 'Under Review';
  if (colName.includes('in review') || colName.includes('review')) return 'In Review';
  if (colName.includes('done') || colName.includes('released')) return 'Released';
  if (colName.includes('progress')) return 'In Progress';
  if (
    colName.includes('unprocessed') ||
    colName.includes('todo') ||
    colName.includes('to do') ||
    colName.includes('backlog') ||
    colName.includes('planned')
  ) {
    return 'Planned';
  }
  return fallback;
}

function serializeCriteria(items: CriteriaItem[]): string {
  return items.map(item => `- [${item.completed ? 'x' : ' '}] ${item.text}`).join('\n');
}

interface ParsedStory {
  asA: string;
  iWant: string;
  soThat: string;
  isStructured: boolean;
}

function parseUserStory(storyText?: string, titleFallback?: string): ParsedStory {
  if (!storyText || !storyText.trim()) {
    return {
      asA: 'Product User',
      iWant: `utilize ${titleFallback || 'this capability'} seamlessly`,
      soThat: 'requirements and expectations are fully met.',
      isStructured: true,
    };
  }

  const match = storyText.match(/As an?\s+(.*?)[,;\n]+\s*I want\s+(.*?)[,;\n]+\s*so that\s+(.*)/i);
  if (match) {
    return {
      asA: match[1].trim(),
      iWant: match[2].trim(),
      soThat: match[3].trim(),
      isStructured: true,
    };
  }

  const asAMatch = storyText.match(/As an?\s+([^,\n.]+)/i);
  const iWantMatch = storyText.match(/I want\s+([^,\n.]+)/i);
  const soThatMatch = storyText.match(/so that\s+([^,\n.]+)/i);

  if (asAMatch && iWantMatch) {
    return {
      asA: asAMatch[1].trim(),
      iWant: iWantMatch[1].trim(),
      soThat: soThatMatch ? soThatMatch[1].trim() : 'the user requirements are fulfilled.',
      isStructured: true,
    };
  }

  return {
    asA: 'Product User',
    iWant: storyText,
    soThat: 'the system provides the requested workflow seamlessly.',
    isStructured: false,
  };
}

function getPriorityBadgeClass(priority?: string): string {
  switch (priority?.toLowerCase()) {
    case 'critical':
      return 'text-[#991b1b] bg-red-50 border-red-200 dark:text-[#fca5a5] dark:bg-red-950/40 dark:border-red-500/30';
    case 'high':
      return 'text-[#78350f] bg-amber-50 border-amber-200 dark:text-[#fbbf24] dark:bg-amber-950/40 dark:border-amber-500/30';
    case 'medium':
      return 'text-primary bg-primary-container border-primary/30';
    case 'low':
    default:
      return 'text-secondary-foreground bg-surface-highest border-border';
  }
}

function getCriteriaSummary(criteriaText?: string): string {
  const items = parseCriteria(criteriaText);
  const done = items.filter(i => i.completed).length;
  return `${done}/${items.length}`;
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
  const { data: session } = authClient.useSession();
  const currentUser = session?.user;
  
  const [selectedBoard, setSelectedBoard] = useState<BoardType | null>(null);
  
  const [tasks, setTasks] = useState<Task[]>([]);
  const [connected, setConnected] = useState(false);
  const [peerCount, setPeerCount] = useState(0);
  
  // Dialogs
  const [isAddTaskOpen, setIsAddTaskOpen] = useState(false);

  // Task Detail & Traceability Dialog State
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [isTaskDetailOpen, setIsTaskDetailOpen] = useState(false);
  const [newCriterionText, setNewCriterionText] = useState('');
  
  // Forms
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');

  // Inline Quick Add Task State
  const [inlineAddingColumn, setInlineAddingColumn] = useState<string | null>(null);
  const [inlineTaskTitle, setInlineTaskTitle] = useState('');
  const [addToColumn, setAddToColumn] = useState('');

  // Column Renaming State
  const [editingColumnId, setEditingColumnId] = useState<string | null>(null);
  const [editColumnName, setEditColumnName] = useState('');
  
  const ydocRef = useRef<Y.Doc | null>(null);
  const providerRef = useRef<YPartyKitProvider | null>(null);
  const selectedBoardRef = useRef<BoardType | null>(selectedBoard);

  useEffect(() => {
    selectedBoardRef.current = selectedBoard;
  }, [selectedBoard]);

  const { isLoading } = useQuery({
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

  // Query tasks/features from D1 database to ensure full traceability and metadata
  const { data: dbFeatures = [] } = useQuery({
    queryKey: ['features', projectId],
    queryFn: async () => {
      const res = await fetch(`${import.meta.env.VITE_API_URL || ''}/api/features?projectId=${projectId}`, {
        credentials: 'include'
      });
      if (!res.ok) return [];
      return res.json() as Promise<any[]>;
    },
    enabled: !!projectId,
  });

  const dbFeaturesMap = useMemo(() => {
    const map = new Map<string, any>();
    dbFeatures.forEach((f: any) => map.set(f.id, f));
    return map;
  }, [dbFeatures]);

  const [showArchivedDone, setShowArchivedDone] = useState(false);
  const [isGeneratingCriteria, setIsGeneratingCriteria] = useState(false);

  const { data: teamData } = useQuery<{ members: Array<{ userId: string; name: string; email: string; image?: string; role: string }> }>({
    queryKey: ['teamMembers', projectId],
    queryFn: async () => {
      const res = await fetch(`${import.meta.env.VITE_API_URL || ''}/api/team/${projectId}`, {
        credentials: 'include',
      });
      if (!res.ok) return { members: [] };
      return res.json();
    },
    enabled: !!projectId,
  });
  const teamMembers = teamData?.members || [];

  const { data: workspaceSettings } = useQuery<{ dodPreset?: string }>({
    queryKey: ['workspaceSettings', projectId],
    queryFn: async () => {
      const res = await fetch(`${import.meta.env.VITE_API_URL || ''}/api/settings/workspace?projectId=${projectId}`, {
        credentials: 'include',
      });
      if (!res.ok) return {};
      return res.json();
    },
    enabled: !!projectId,
  });
  const effectiveDodPreset = workspaceSettings?.dodPreset?.trim() || STANDARD_DOD_PRESET;

  const enrichTask = useCallback((task: Task): Task => {
    const dbItem = dbFeaturesMap.get(task.id);
    return {
      ...task,
      category: task.category || dbItem?.category || 'UI/UX',
      priority: task.priority || dbItem?.priority || 'Medium',
      impact: task.impact ?? dbItem?.impact ?? 3,
      effort: task.effort ?? dbItem?.effort ?? 3,
      status: task.status || dbItem?.status || 'in_progress',
      userStory: task.userStory || dbItem?.userStory || '',
      acceptanceCriteria: task.acceptanceCriteria !== undefined ? task.acceptanceCriteria : (dbItem?.acceptanceCriteria || ''),
      requesterName: task.requesterName || dbItem?.requesterName || (dbItem?.requesterId ? `User ${dbItem.requesterId.slice(0, 8)}` : (currentUser?.name || 'Workspace Member')),
      requesterEmail: task.requesterEmail || dbItem?.requesterEmail || currentUser?.email,
      assigneeId: task.assigneeId !== undefined ? task.assigneeId : (dbItem?.assigneeId || null),
    };
  }, [dbFeaturesMap, currentUser]);

  // Derive selectedTask reactively from latest tasks state
  const selectedTask = useMemo(() => {
    if (!selectedTaskId) return null;
    const current = tasks.find(t => t.id === selectedTaskId);
    return current ? enrichTask(current) : null;
  }, [tasks, selectedTaskId, enrichTask]);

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
    
    // Set initial state
    setConnected(provider.wsconnected);

    provider.on('status', (event: { status: string }) => {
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
      const uniqueTasksMap = new Map<string, Task>();
      validTasks.forEach(t => {
        uniqueTasksMap.set(t.id, enrichTask(t));
      });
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
          if (yCols.length === 0) {
            doc.transact(() => {
              if (yCols.length === 0) {
                yCols.insert(0, selectedBoardRef.current!.columns);
              }
            });
          }
        }

        // If Yjs tasks is empty after sync but D1 has tasks for this board, seed them
        if (yTasks.length === 0 && dbFeatures.length > 0 && selectedBoardRef.current) {
          const colIds = new Set(selectedBoardRef.current.columns.map(c => c.id));
          const boardTasks = dbFeatures
            .filter((f: any) => f.columnId && colIds.has(f.columnId))
            .map((f: any) => enrichTask(f));

          if (boardTasks.length > 0) {
            doc.transact(() => {
              if (yTasks.length === 0) {
                yTasks.insert(0, boardTasks);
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

      // Calculate lifecycle status based on target column & enforce Done gate
      const targetCol = selectedBoard?.columns.find(c => c.id === destination.droppableId);
      if (targetCol) {
        const fullTask = enrichTask(task);
        const gate = checkDoneGate(fullTask, targetCol.name);
        if (!gate.allowed) {
          toast.error(gate.message);
          return;
        }
      }
      const newStatus = targetCol ? mapColumnToStatus(targetCol.name, task.status) : task.status;

      const updatedTask = { ...task, columnId: destination.droppableId, status: newStatus, archived: false };

      doc.transact(() => {
        yTasks.delete(taskIndex, 1);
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

      // Persist task move to D1
      if (currentProject?.id) {
        fetch(`${import.meta.env.VITE_API_URL || ''}/api/projects/boards/tasks/${draggableId}/move`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            columnId: destination.droppableId,
            order: destination.index,
            projectId: currentProject.id
          })
        })
          .then(() => {
            queryClient.invalidateQueries({ queryKey: ['features', currentProject.id] });
          })
          .catch((err) => console.error("Failed to persist task move to D1:", err));
      }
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
    } catch {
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

  const handleCardClick = (task: Task) => {
    setSelectedTaskId(task.id);
    setIsTaskDetailOpen(true);
  };

  const recordVersionSnapshot = useCallback(async (taskId: string, summary: string) => {
    if (!currentProject?.id) return;
    try {
      await fetch(`${import.meta.env.VITE_API_URL || ''}/api/traceability/${taskId}/versions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          projectId: currentProject.id,
          changeSummary: summary,
        }),
      });
      queryClient.invalidateQueries({ queryKey: ['traceability', currentProject.id, taskId] });
    } catch {
      // Background snapshot error can be silently ignored
    }
  }, [currentProject, queryClient]);

  const handleToggleCriteria = async (criterionId: string) => {
    if (!selectedTask) return;
    const currentItems = parseCriteria(selectedTask.acceptanceCriteria);
    const updatedItems = currentItems.map(item => 
      item.id === criterionId ? { ...item, completed: !item.completed } : item
    );
    const serialized = serializeCriteria(updatedItems);
    
    const updatedTask: Task = {
      ...selectedTask,
      acceptanceCriteria: serialized,
    };

    // 1. Update React state
    setTasks(prev => prev.map(t => t.id === updatedTask.id ? updatedTask : t));

    // 2. Instant Yjs CRDT sync
    if (ydocRef.current) {
      const doc = ydocRef.current;
      const yTasks = doc.getArray<Task>('tasks');
      const taskArray = yTasks.toJSON() as Task[];
      const idx = taskArray.findIndex(t => t.id === updatedTask.id);
      if (idx !== -1) {
        doc.transact(() => {
          yTasks.delete(idx, 1);
          yTasks.insert(idx, [updatedTask]);
        });
      }
    }

    // 3. Direct D1 SQLite API persistence
    try {
      await fetch(`${import.meta.env.VITE_API_URL || ''}/api/features/${updatedTask.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          acceptanceCriteria: serialized,
        })
      });
      void recordVersionSnapshot(updatedTask.id, "Toggled acceptance criterion status");
    } catch {
      // Graceful fallback
    }
  };

  const handleAddCriterion = async () => {
    if (!selectedTask || !newCriterionText.trim()) return;
    const currentItems = parseCriteria(selectedTask.acceptanceCriteria);
    const newItem: CriteriaItem = {
      id: `crit-${Date.now()}`,
      text: newCriterionText.trim(),
      completed: false,
    };
    const updatedItems = [...currentItems, newItem];
    const serialized = serializeCriteria(updatedItems);

    const updatedTask: Task = {
      ...selectedTask,
      acceptanceCriteria: serialized,
    };

    setTasks(prev => prev.map(t => t.id === updatedTask.id ? updatedTask : t));
    setNewCriterionText('');

    if (ydocRef.current) {
      const doc = ydocRef.current;
      const yTasks = doc.getArray<Task>('tasks');
      const taskArray = yTasks.toJSON() as Task[];
      const idx = taskArray.findIndex(t => t.id === updatedTask.id);
      if (idx !== -1) {
        doc.transact(() => {
          yTasks.delete(idx, 1);
          yTasks.insert(idx, [updatedTask]);
        });
      }
    }

    try {
      await fetch(`${import.meta.env.VITE_API_URL || ''}/api/features/${updatedTask.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          acceptanceCriteria: serialized,
        })
      });
      queryClient.invalidateQueries({ queryKey: ['features', projectId] });
      void recordVersionSnapshot(updatedTask.id, "Added acceptance criterion");
    } catch {
      // Graceful fallback
    }
  };

  const handleDeleteCriterion = async (criterionId: string) => {
    if (!selectedTask) return;
    const currentItems = parseCriteria(selectedTask.acceptanceCriteria);
    const updatedItems = currentItems.filter(item => item.id !== criterionId);
    const serialized = serializeCriteria(updatedItems);

    const updatedTask: Task = {
      ...selectedTask,
      acceptanceCriteria: serialized,
    };

    setTasks(prev => prev.map(t => t.id === updatedTask.id ? updatedTask : t));

    if (ydocRef.current) {
      const doc = ydocRef.current;
      const yTasks = doc.getArray<Task>('tasks');
      const taskArray = yTasks.toJSON() as Task[];
      const idx = taskArray.findIndex(t => t.id === updatedTask.id);
      if (idx !== -1) {
        doc.transact(() => {
          yTasks.delete(idx, 1);
          yTasks.insert(idx, [updatedTask]);
        });
      }
    }

    try {
      await fetch(`${import.meta.env.VITE_API_URL || ''}/api/features/${updatedTask.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          acceptanceCriteria: serialized,
        })
      });
      queryClient.invalidateQueries({ queryKey: ['features', projectId] });
      toast.success('Criterion removed');
      void recordVersionSnapshot(updatedTask.id, "Deleted acceptance criterion");
    } catch {
      // Graceful fallback
    }
  };

  const handleApplyPreset = async (preset: string) => {
    if (!selectedTask) return;
    const updatedTask: Task = {
      ...selectedTask,
      acceptanceCriteria: preset,
    };

    setTasks(prev => prev.map(t => t.id === updatedTask.id ? updatedTask : t));

    if (ydocRef.current) {
      const doc = ydocRef.current;
      const yTasks = doc.getArray<Task>('tasks');
      const taskArray = yTasks.toJSON() as Task[];
      const idx = taskArray.findIndex(t => t.id === updatedTask.id);
      if (idx !== -1) {
        doc.transact(() => {
          yTasks.delete(idx, 1);
          yTasks.insert(idx, [updatedTask]);
        });
      }
    }

    try {
      await fetch(`${import.meta.env.VITE_API_URL || ''}/api/features/${updatedTask.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          acceptanceCriteria: preset,
        })
      });
      queryClient.invalidateQueries({ queryKey: ['features', projectId] });
      toast.success('Applied Standard DoD Preset');
      void recordVersionSnapshot(updatedTask.id, "Applied DoD preset");
    } catch {
      // Graceful fallback
    }
  };

  const handleGenerateAiCriteria = async () => {
    if (!selectedTask || !projectId) return;
    setIsGeneratingCriteria(true);
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL || ''}/api/features/${selectedTask.id}/generate-story`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ projectId, force: true }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to generate acceptance criteria');
      }
      const data = await res.json() as { acceptanceCriteria?: string };
      if (data.acceptanceCriteria) {
        await handleApplyPreset(data.acceptanceCriteria);
        toast.success('AI Acceptance Criteria generated!');
      }
    } catch (e: any) {
      toast.error(e.message || 'AI generation failed');
    } finally {
      setIsGeneratingCriteria(false);
    }
  };

  const handleUpdateTaskField = async (field: keyof Task, value: any) => {
    if (!selectedTask) return;
    const updatedTask: Task = {
      ...selectedTask,
      [field]: value,
    };

    // 1. React local state
    setTasks(prev => prev.map(t => t.id === updatedTask.id ? updatedTask : t));

    // 2. Yjs CRDT broadcast
    if (ydocRef.current) {
      const doc = ydocRef.current;
      const yTasks = doc.getArray<Task>('tasks');
      const taskArray = yTasks.toJSON() as Task[];
      const idx = taskArray.findIndex(t => t.id === updatedTask.id);
      if (idx !== -1) {
        doc.transact(() => {
          yTasks.delete(idx, 1);
          yTasks.insert(idx, [updatedTask]);
        });
      }
    }

    // 3. D1 SQLite persistence
    try {
      await fetch(`${import.meta.env.VITE_API_URL || ''}/api/features/${updatedTask.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          [field]: value,
        }),
      });
      queryClient.invalidateQueries({ queryKey: ['features', projectId] });
      toast.success(`Updated ${String(field)}`);
      void recordVersionSnapshot(updatedTask.id, `Updated ${String(field)}`);
    } catch {
      toast.error(`Failed to update ${String(field)}`);
    }
  };

  const handleUpdateTaskStatus = async (newColumnId: string) => {
    if (!selectedTask || !selectedBoard) return;
    const targetCol = selectedBoard.columns.find(c => c.id === newColumnId);
    if (targetCol) {
      const gate = checkDoneGate(selectedTask, targetCol.name);
      if (!gate.allowed) {
        toast.error(gate.message);
        return;
      }
    }
    const status = targetCol ? mapColumnToStatus(targetCol.name, selectedTask.status) : selectedTask.status;
    const updatedTask: Task = {
      ...selectedTask,
      columnId: newColumnId,
      status,
      archived: false,
    };

    setTasks(prev => prev.map(t => t.id === updatedTask.id ? updatedTask : t));

    if (ydocRef.current) {
      const doc = ydocRef.current;
      const yTasks = doc.getArray<Task>('tasks');
      const taskArray = yTasks.toJSON() as Task[];
      const idx = taskArray.findIndex(t => t.id === updatedTask.id);
      if (idx !== -1) {
        doc.transact(() => {
          yTasks.delete(idx, 1);
          yTasks.insert(idx, [updatedTask]);
        });
      }
    }

    if (currentProject?.id) {
      try {
        await fetch(`${import.meta.env.VITE_API_URL || ''}/api/projects/boards/tasks/${updatedTask.id}/move`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            columnId: newColumnId,
            order: updatedTask.order,
            projectId: currentProject.id
          })
        });
      } catch {
        // Graceful fallback
      }
    }
    toast.success(`Task moved to ${targetCol?.name || 'new column'}`);
  };

  const handleAddTask = () => {
    if (!newTitle.trim() || !ydocRef.current || !currentProject) return;

    const doc = ydocRef.current;
    const yTasks = doc.getArray<Task>('tasks');
    const creatorName = currentUser?.name || (currentUser?.email ? currentUser.email.split('@')[0] : 'Workspace Member');
    const targetCol = selectedBoard?.columns.find(c => c.id === addToColumn);
    const computedStatus = targetCol ? mapColumnToStatus(targetCol.name) : 'Planned';
    
    const newTask: Task = {
      id: crypto.randomUUID(),
      title: newTitle.trim(),
      description: newDescription.trim(),
      columnId: addToColumn,
      order: yTasks.length,
      taskType: 'feature',
      category: 'UI/UX',
      priority: 'Medium',
      impact: 3,
      effort: 3,
      status: computedStatus,
      userStory: `As a user, I want to ${newTitle.trim().toLowerCase()}, so that requirements and quality standards are satisfied.`,
      acceptanceCriteria: '',
      requesterName: creatorName,
      requesterEmail: currentUser?.email,
      archived: false,
    };

    doc.transact(() => {
      yTasks.push([newTask]);
    });

    fetch(`${import.meta.env.VITE_API_URL || ''}/api/features`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: newTask.id,
        projectId: currentProject.id,
        columnId: newTask.columnId,
        title: newTask.title,
        description: newTask.description,
        status: newTask.status,
        taskType: 'feature',
        category: newTask.category,
        priority: newTask.priority,
        impact: newTask.impact,
        effort: newTask.effort,
        userStory: newTask.userStory,
        acceptanceCriteria: newTask.acceptanceCriteria,
      }),
    })
      .then(() => {
        queryClient.invalidateQueries({ queryKey: ['features', currentProject.id] });
      })
      .catch((err) => {
        console.error('Failed to persist task to features API:', err);
      });
    
    setNewTitle('');
    setNewDescription('');
    setIsAddTaskOpen(false);
  };

  const handleInlineAdd = () => {
    if (!inlineTaskTitle.trim() || !inlineAddingColumn || !ydocRef.current || !currentProject) {
      setInlineAddingColumn(null);
      setInlineTaskTitle('');
      return;
    }
    const doc = ydocRef.current;
    const yTasks = doc.getArray<Task>('tasks');
    const creatorName = currentUser?.name || (currentUser?.email ? currentUser.email.split('@')[0] : 'Workspace Member');
    const targetCol = selectedBoard?.columns.find(c => c.id === inlineAddingColumn);
    const computedStatus = targetCol ? mapColumnToStatus(targetCol.name) : 'Planned';

    const newTask: Task = {
      id: crypto.randomUUID(),
      title: inlineTaskTitle.trim(),
      description: '',
      columnId: inlineAddingColumn,
      order: yTasks.length,
      taskType: 'feature',
      category: 'UI/UX',
      priority: 'Medium',
      impact: 3,
      effort: 3,
      status: computedStatus,
      userStory: `As a user, I want to ${inlineTaskTitle.trim().toLowerCase()}, so that requirements and quality standards are satisfied.`,
      acceptanceCriteria: '',
      requesterName: creatorName,
      requesterEmail: currentUser?.email,
      archived: false,
    };
    doc.transact(() => {
      yTasks.push([newTask]);
    });

    fetch(`${import.meta.env.VITE_API_URL || ''}/api/features`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: newTask.id,
        projectId: currentProject.id,
        columnId: newTask.columnId,
        title: newTask.title,
        description: newTask.description,
        status: newTask.status,
        taskType: 'feature',
        category: newTask.category,
        priority: newTask.priority,
        impact: newTask.impact,
        effort: newTask.effort,
        userStory: newTask.userStory,
        acceptanceCriteria: newTask.acceptanceCriteria,
      }),
    })
      .then(() => {
        queryClient.invalidateQueries({ queryKey: ['features', currentProject.id] });
      })
      .catch((err) => {
        console.error('Failed to persist task to features API:', err);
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
            <h1 className="text-[24px] font-bold tracking-[-0.02em] text-foreground">Product Board</h1>
          </div>
          <p className="text-[14px] text-secondary-foreground mt-1">
            Real-time collaborative sprint board for <span className="font-semibold text-foreground">{currentProject.name}</span>.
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
                  const isDoneCol = column.name.toLowerCase().includes('done') || column.name.toLowerCase().includes('released');
                  const columnTasks = tasks.filter(t => t.columnId === column.id);
                  const visibleTasks = isDoneCol ? columnTasks.filter(t => !t.archived) : columnTasks;
                  const archivedTasks = isDoneCol ? columnTasks.filter(t => !!t.archived) : [];
                  const archivedCount = archivedTasks.length;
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
                                  {visibleTasks.length}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center">
                              {isDoneCol && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  disabled={visibleTasks.length === 0}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (!ydocRef.current || visibleTasks.length === 0) return;
                                    const doc = ydocRef.current;
                                    const yTasks = doc.getArray<Task>('tasks');
                                    const targetIds = new Set(visibleTasks.map(t => t.id));
                                    doc.transact(() => {
                                      for (let i = 0; i < yTasks.length; i++) {
                                        const current = yTasks.get(i);
                                        if (current && targetIds.has(current.id)) {
                                          yTasks.delete(i, 1);
                                          yTasks.insert(i, [{ ...current, archived: true }]);
                                        }
                                      }
                                    });
                                    toast.success(`Archived ${visibleTasks.length} completed card${visibleTasks.length === 1 ? '' : 's'}`);
                                  }}
                                  className="h-7 px-2 text-xs text-secondary-foreground hover:text-foreground flex items-center gap-1 mr-1"
                                  title="Archive completed tasks from active board view"
                                >
                                  <Archive className="w-3.5 h-3.5" />
                                  <span className="text-[11px] font-medium">Archive completed</span>
                                </Button>
                              )}
                              <Button 
                                variant="ghost" 
                                size="icon" 
                                className="h-7 w-7 text-secondary-foreground hover:text-foreground"
                                onClick={() => { setAddToColumn(column.id); setIsAddTaskOpen(true); }}
                                title="Add task to column"
                              >
                                <Plus className="w-4 h-4" />
                              </Button>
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
                                {visibleTasks.map((task, taskIndex) => {
                                  const enriched = enrichTask(task);
                                  const criteriaSummary = getCriteriaSummary(enriched.acceptanceCriteria);
                                  return (
                                    <Draggable key={task.id} draggableId={task.id} index={taskIndex}>
                                      {(provided, snapshot) => (
                                        <div
                                          ref={provided.innerRef}
                                          {...provided.draggableProps}
                                          onClick={() => handleCardClick(task)}
                                          className={`p-3 bg-surface-canvas border border-border rounded-lg group transition-shadow mb-2 cursor-pointer w-full min-w-0 overflow-hidden break-words ${
                                            snapshot.isDragging ? 'shadow-lg border-primary ring-2 ring-primary/20' : 'hover:shadow-sm hover:border-primary/50'
                                          }`}
                                        >
                                          <div className="flex items-start gap-2 relative">
                                            <div 
                                              {...provided.dragHandleProps}
                                              onClick={(e) => e.stopPropagation()}
                                              className="mt-0.5 text-secondary-foreground opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity cursor-grab active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded p-0.5 -ml-0.5"
                                            >
                                              <GripVertical className="w-4 h-4" />
                                            </div>
                                            <div className="flex-1 min-w-0 pr-6">
                                              <h4 className="font-medium text-[13px] text-foreground mb-1 leading-tight break-words line-clamp-2 min-w-0">{task.title}</h4>
                                              {task.description && (
                                                <p className="text-[12px] text-secondary-foreground line-clamp-2 leading-relaxed mb-2 break-words min-w-0">{task.description}</p>
                                              )}
                                              
                                              {/* Badges on card */}
                                              <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                                                {enriched.priority && (
                                                  <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${getPriorityBadgeClass(enriched.priority)}`}>
                                                    {enriched.priority}
                                                  </span>
                                                )}
                                                {enriched.category && (
                                                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded border text-[#3730a3] bg-indigo-50 border-indigo-200 dark:text-[#a5b4fc] dark:bg-indigo-950/40 dark:border-indigo-500/30">
                                                    {enriched.category}
                                                  </span>
                                                )}
                                                {enriched.acceptanceCriteria && (
                                                  <span className="text-[10px] font-medium text-secondary-foreground flex items-center gap-1 bg-surface-highest px-1.5 py-0.5 rounded border border-border">
                                                    <CheckSquare className="w-3 h-3 text-primary" />
                                                    {criteriaSummary}
                                                  </span>
                                                )}
                                                {enriched.assigneeId ? (
                                                  <div
                                                    className="flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-primary/10 text-primary border border-primary/20 ml-auto"
                                                    title={`Assigned to ${teamMembers.find(m => m.userId === enriched.assigneeId)?.name || 'Team Member'}`}
                                                  >
                                                    <User className="w-2.5 h-2.5" />
                                                    <span>{(teamMembers.find(m => m.userId === enriched.assigneeId)?.name || 'Assigned').split(' ')[0]}</span>
                                                  </div>
                                                ) : enriched.requesterName ? (
                                                  <span className="text-[10px] text-muted-foreground flex items-center gap-0.5 ml-auto" title="Unassigned">
                                                    <User className="w-2.5 h-2.5" />
                                                    {enriched.requesterName.split(' ')[0]}
                                                  </span>
                                                ) : null}
                                              </div>
                                            </div>
                                            
                                            {/* Task Dropdown Menu */}
                                            <div 
                                              className="absolute top-0 right-0 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity"
                                              onClick={(e) => e.stopPropagation()}
                                            >
                                              <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                  <Button variant="ghost" size="icon" className="h-6 w-6 text-secondary-foreground hover:text-foreground hover:bg-surface-highest">
                                                    <MoreVertical className="w-3.5 h-3.5" />
                                                  </Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="end" className="w-40">
                                                  <DropdownMenuItem 
                                                    className="text-destructive focus:text-destructive cursor-pointer"
                                                    onClick={(e) => {
                                                      e.stopPropagation();
                                                      handleDeleteTask(task.id);
                                                    }}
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
                                  );
                                })}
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
                                
                                {/* Expandable Archived Footer for Done column */}
                                {isDoneCol && archivedCount > 0 && (
                                  <div className="mt-3 pt-2 border-t border-border/60">
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => setShowArchivedDone(prev => !prev)}
                                      className="w-full flex items-center justify-between text-xs text-muted-foreground hover:text-foreground h-7 px-2 hover:bg-surface-highest rounded"
                                    >
                                      <span className="flex items-center gap-1.5 font-medium">
                                        <Archive className="w-3.5 h-3.5" />
                                        Archived ({archivedCount})
                                      </span>
                                      {showArchivedDone ? (
                                        <ChevronUp className="w-3.5 h-3.5" />
                                      ) : (
                                        <ChevronDown className="w-3.5 h-3.5" />
                                      )}
                                    </Button>
                                    {showArchivedDone && (
                                      <div className="space-y-1.5 mt-2">
                                        {archivedTasks.map((task) => (
                                          <div
                                            key={task.id}
                                            onClick={() => handleCardClick(task)}
                                            className="p-2.5 bg-surface/50 border border-border/70 rounded-md cursor-pointer hover:border-border transition-colors text-left group/archived flex items-center justify-between gap-2"
                                          >
                                            <h5 className="font-medium text-xs text-muted-foreground line-clamp-2 break-words flex-1 min-w-0">
                                              {task.title}
                                            </h5>
                                            <Button
                                              variant="ghost"
                                              size="icon"
                                              className="h-6 w-6 text-muted-foreground hover:text-foreground shrink-0 opacity-70 group-hover/archived:opacity-100 transition-opacity"
                                              title="Restore card to visible board"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                if (!ydocRef.current) return;
                                                const doc = ydocRef.current;
                                                const yTasks = doc.getArray<Task>('tasks');
                                                doc.transact(() => {
                                                  for (let i = 0; i < yTasks.length; i++) {
                                                    const current = yTasks.get(i);
                                                    if (current && current.id === task.id) {
                                                      yTasks.delete(i, 1);
                                                      yTasks.insert(i, [{ ...current, archived: false }]);
                                                      break;
                                                    }
                                                  }
                                                });
                                                toast.success("Card restored to active board");
                                              }}
                                            >
                                              <Undo2 className="w-3 h-3" />
                                            </Button>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                )}

                                {visibleTasks.length === 0 && (!isDoneCol || !showArchivedDone || archivedCount === 0) && !snapshot.isDraggingOver && (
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
              </div>
            )}
          </Droppable>
        </DragDropContext>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center border-2 border-dashed border-border rounded-xl">
          <KanbanSquare className="w-12 h-12 text-secondary-foreground mb-4 opacity-50" />
          <h2 className="text-lg font-semibold text-foreground">Loading Product Board...</h2>
          <p className="text-secondary-foreground text-[14px] mt-1 mb-6">Initializing canonical sprint workflow.</p>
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

      {/* Task Detail & Traceability Dialog */}
      <Dialog open={isTaskDetailOpen} onOpenChange={setIsTaskDetailOpen}>
        <DialogContent className="max-w-2xl bg-surface border-border text-foreground max-h-[90vh] overflow-y-auto overflow-x-hidden p-6">
          {selectedTask && (() => {
            const story = parseUserStory(selectedTask.userStory, selectedTask.title);
            const criteria = parseCriteria(selectedTask.acceptanceCriteria);
            const completedCriteriaCount = criteria.filter(c => c.completed).length;
            const currentColumn = selectedBoard?.columns.find(c => c.id === selectedTask.columnId);
            const statusLabel = currentColumn?.name || selectedTask.status || 'In Progress';
            const requester = selectedTask.requesterName || (selectedTask.requesterEmail ? selectedTask.requesterEmail.split('@')[0] : (currentUser?.name || 'Workspace Member'));

            return (
              <div className="flex flex-col gap-5">
                {/* Header */}
                <DialogHeader className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-mono uppercase px-2 py-0.5 rounded bg-surface-highest text-secondary-foreground border border-border">
                        {`TASK-${selectedTask.id.slice(0, 6).toUpperCase()}`}
                      </span>
                      <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${currentColumn?.color || 'text-primary bg-primary/10 border-primary/20'}`}>
                        {statusLabel}
                      </span>
                    </div>
                    {/* Status/Column Switcher */}
                    {selectedBoard && selectedBoard.columns.length > 0 && (
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">Move to:</span>
                        <Select
                          value={selectedTask.columnId}
                          onValueChange={(colId) => handleUpdateTaskStatus(colId)}
                        >
                          <SelectTrigger className="h-7 text-xs w-[130px] bg-surface-canvas">
                            <SelectValue placeholder="Column" />
                          </SelectTrigger>
                          <SelectContent>
                            {selectedBoard.columns.map(col => (
                              <SelectItem key={col.id} value={col.id} className="text-xs">
                                {col.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                  </div>
                  <DialogTitle className="text-xl font-bold tracking-tight text-foreground text-left">
                    {selectedTask.title}
                  </DialogTitle>
                  {selectedTask.description && (
                    <DialogDescription className="text-sm text-secondary-foreground text-left leading-relaxed">
                      {selectedTask.description}
                    </DialogDescription>
                  )}
                </DialogHeader>

                {/* Editable Metadata Strip */}
                <div className="flex flex-wrap items-center gap-3 py-2 px-3 bg-surface-canvas rounded-lg border border-border">
                  {/* Priority Selector */}
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-muted-foreground font-medium">Priority:</span>
                    <Select
                      value={selectedTask.priority || 'Medium'}
                      onValueChange={(val) => handleUpdateTaskField('priority', val)}
                    >
                      <SelectTrigger className="h-7 text-xs w-[110px] bg-surface border-border font-semibold">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Critical" className="text-xs text-[#991b1b] dark:text-[#fca5a5] font-semibold">Critical</SelectItem>
                        <SelectItem value="High" className="text-xs text-[#78350f] dark:text-[#fbbf24] font-semibold">High</SelectItem>
                        <SelectItem value="Medium" className="text-xs text-primary font-semibold">Medium</SelectItem>
                        <SelectItem value="Low" className="text-xs text-secondary-foreground font-semibold">Low</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Category Selector */}
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-muted-foreground font-medium flex items-center gap-1">
                      <Tag className="w-3.5 h-3.5 text-[#3730a3] dark:text-[#a5b4fc]" />
                      Category:
                    </span>
                    <Select
                      value={selectedTask.category || 'UI/UX'}
                      onValueChange={(val) => handleUpdateTaskField('category', val)}
                    >
                      <SelectTrigger className="h-7 text-xs w-[125px] bg-surface border-border font-semibold text-[#3730a3] dark:text-[#a5b4fc]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="UI/UX" className="text-xs">UI/UX</SelectItem>
                        <SelectItem value="Integration" className="text-xs">Integration</SelectItem>
                        <SelectItem value="Reporting" className="text-xs">Reporting</SelectItem>
                        <SelectItem value="Security" className="text-xs">Security</SelectItem>
                        <SelectItem value="Performance" className="text-xs">Performance</SelectItem>
                        <SelectItem value="Mobile" className="text-xs">Mobile</SelectItem>
                        <SelectItem value="Backend" className="text-xs">Backend</SelectItem>
                        <SelectItem value="Infrastructure" className="text-xs">Infrastructure</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Impact Selector */}
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-muted-foreground font-medium flex items-center gap-1">
                      <Flame className="w-3.5 h-3.5 text-[#78350f] dark:text-[#fbbf24]" />
                      Impact:
                    </span>
                    <Select
                      value={String(selectedTask.impact ?? 3)}
                      onValueChange={(val) => handleUpdateTaskField('impact', Number(val))}
                    >
                      <SelectTrigger className="h-7 text-xs w-[115px] bg-surface border-border font-medium">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="1" className="text-xs">1 - Minimal</SelectItem>
                        <SelectItem value="2" className="text-xs">2 - Low</SelectItem>
                        <SelectItem value="3" className="text-xs">3 - Moderate</SelectItem>
                        <SelectItem value="4" className="text-xs">4 - High</SelectItem>
                        <SelectItem value="5" className="text-xs">5 - Critical</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Effort Selector */}
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-muted-foreground font-medium flex items-center gap-1">
                      <Zap className="w-3.5 h-3.5 text-primary" />
                      Effort:
                    </span>
                    <Select
                      value={String(selectedTask.effort ?? 3)}
                      onValueChange={(val) => handleUpdateTaskField('effort', Number(val))}
                    >
                      <SelectTrigger className="h-7 text-xs w-[115px] bg-surface border-border font-medium">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="1" className="text-xs">1 pt (Quick)</SelectItem>
                        <SelectItem value="2" className="text-xs">2 pts (Small)</SelectItem>
                        <SelectItem value="3" className="text-xs">3 pts (Medium)</SelectItem>
                        <SelectItem value="4" className="text-xs">4 pts (Large)</SelectItem>
                        <SelectItem value="5" className="text-xs">5 pts (Epic)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Assignee Selector */}
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-muted-foreground font-medium flex items-center gap-1">
                      <User className="w-3.5 h-3.5 text-primary" />
                      Assignee:
                    </span>
                    <Select
                      value={selectedTask.assigneeId || 'unassigned'}
                      onValueChange={(val) => {
                        const newId = val === 'unassigned' ? null : val;
                        handleUpdateTaskField('assigneeId', newId);
                      }}
                    >
                      <SelectTrigger className="h-7 text-xs w-[135px] bg-surface border-border font-medium">
                        <SelectValue placeholder="Unassigned" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="unassigned" className="text-xs italic text-muted-foreground">
                          Unassigned
                        </SelectItem>
                        {teamMembers.map((m) => (
                          <SelectItem key={m.userId} value={m.userId} className="text-xs">
                            {m.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Origin Traceability Section */}
                <div className="bg-surface-canvas border border-border rounded-lg p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-primary font-bold text-xs shrink-0">
                      <User className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
                        Origin Traceability
                      </div>
                      <div className="text-sm font-medium text-foreground">
                        Created by <span className="font-semibold text-primary">{requester}</span>
                        {selectedTask.requesterEmail && (
                          <span className="text-xs text-muted-foreground ml-1.5">({selectedTask.requesterEmail})</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <Button variant="outline" size="sm" asChild className="h-8 text-xs text-secondary-foreground hover:text-foreground shrink-0">
                    <Link to={`/${currentProject?.slug || ''}/features`}>
                      <ExternalLink className="w-3.5 h-3.5 mr-1.5 text-primary" />
                      Origin Feedback Request
                    </Link>
                  </Button>
                </div>

                {/* Formatted User Story Section */}
                <div className="bg-surface-canvas border border-border rounded-lg p-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    <BookOpen className="w-4 h-4 text-primary" />
                    <span>Formatted User Story</span>
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 text-sm bg-surface p-3 rounded-md border border-border/60">
                    <div className="flex items-start gap-2 min-w-0">
                      <span className="font-bold text-primary shrink-0 min-w-[70px]">As a:</span>
                      <span className="text-foreground leading-relaxed break-words min-w-0">{story.asA}</span>
                    </div>
                    <div className="flex items-start gap-2 min-w-0">
                      <span className="font-bold text-primary shrink-0 min-w-[70px]">I want:</span>
                      <span className="text-foreground leading-relaxed break-words min-w-0">{story.iWant}</span>
                    </div>
                    <div className="flex items-start gap-2 min-w-0">
                      <span className="font-bold text-primary shrink-0 min-w-[70px]">So that:</span>
                      <span className="text-foreground leading-relaxed break-words min-w-0">{story.soThat}</span>
                    </div>
                  </div>
                </div>

                {/* Interactive Acceptance Criteria Checklist */}
                <div className="bg-surface-canvas border border-border rounded-lg p-4 space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      <CheckCircle2 className="w-4 h-4 text-primary" />
                      <span>Acceptance Criteria</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {criteria.length > 0 && (
                        <span className="text-xs font-semibold text-secondary-foreground mr-1">
                          {completedCriteriaCount} of {criteria.length} completed
                        </span>
                      )}
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleGenerateAiCriteria}
                        disabled={isGeneratingCriteria}
                        className="h-6 text-[11px] px-2 text-primary border-primary/30 hover:bg-primary/10 flex items-center gap-1 font-medium"
                        title="Generate acceptance criteria using AI"
                      >
                        <Sparkles className="w-3 h-3" />
                        {isGeneratingCriteria ? "Generating..." : "Generate with AI"}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleApplyPreset(effectiveDodPreset)}
                        className="h-6 text-[11px] px-2 text-secondary-foreground border-border hover:bg-surface-highest flex items-center gap-1"
                        title="Load custom workspace Definition of Done checklist"
                      >
                        <Zap className="w-3 h-3 text-primary" />
                        Apply DoD Preset
                      </Button>
                    </div>
                  </div>

                  {isGeneratingCriteria ? (
                    <div className="space-y-3 py-2">
                      <div className="flex items-center gap-2 text-xs font-medium text-primary animate-pulse">
                        <Sparkles className="w-3.5 h-3.5 animate-spin" />
                        <span>Sofia AI is drafting testable acceptance criteria...</span>
                      </div>
                      <div className="space-y-2">
                        <Skeleton className="h-9 w-full rounded-md bg-surface-highest/60" />
                        <Skeleton className="h-9 w-full rounded-md bg-surface-highest/60" />
                        <Skeleton className="h-9 w-full rounded-md bg-surface-highest/60" />
                        <Skeleton className="h-9 w-full rounded-md bg-surface-highest/60" />
                      </div>
                    </div>
                  ) : criteria.length > 0 ? (
                    <>
                      {/* Progress bar */}
                      <div className="w-full bg-surface-highest h-1.5 rounded-full overflow-hidden">
                        <div 
                          className="bg-primary h-full transition-all duration-300 rounded-full"
                          style={{ width: `${(completedCriteriaCount / criteria.length) * 100}%` }}
                        />
                      </div>

                      {/* Checklist items */}
                      <div className="space-y-1.5 pt-1">
                        {criteria.map((item) => (
                          <div key={item.id} className="flex items-center gap-1 group/crit min-w-0">
                            <Button
                              variant="ghost"
                              role="checkbox"
                              aria-checked={item.completed}
                              onClick={() => handleToggleCriteria(item.id)}
                              className={`flex-1 justify-start h-auto p-2.5 rounded-md text-left transition-colors flex items-start gap-3 hover:bg-surface-highest min-w-0 break-words ${
                                item.completed ? 'bg-surface/40' : 'bg-surface border border-border/50'
                              }`}
                            >
                              <div className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                                item.completed 
                                  ? 'bg-primary border-primary text-primary-foreground' 
                                  : 'border-border bg-surface-canvas hover:border-primary'
                              }`}>
                                {item.completed && <Check className="w-3 h-3 stroke-[3]" />}
                              </div>
                              <span className={`text-xs leading-normal select-none flex-1 text-left min-w-0 break-words ${
                                item.completed ? 'line-through text-muted-foreground' : 'text-foreground font-medium'
                              }`}>
                                {item.text}
                              </span>
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleDeleteCriterion(item.id)}
                              title="Delete criterion"
                              className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10 shrink-0 opacity-70 group-hover/crit:opacity-100 transition-opacity"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    </>
                  ) : (
                    <div className="flex flex-col items-center justify-center p-6 text-center border border-dashed border-border rounded-lg bg-surface/50 gap-2.5">
                      <CheckCircle2 className="w-8 h-8 text-muted-foreground/60" />
                      <div className="space-y-0.5">
                        <p className="text-xs font-semibold text-foreground">No acceptance criteria defined</p>
                        <p className="text-[11px] text-muted-foreground">Start fresh with your own criteria or apply the standard team Definition of Done.</p>
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2 mt-1">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={handleGenerateAiCriteria}
                          disabled={isGeneratingCriteria}
                          className="text-xs h-7 text-primary border-primary/30 hover:bg-primary/10 flex items-center gap-1.5 font-medium"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          {isGeneratingCriteria ? "Generating..." : "Generate with AI"}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleApplyPreset(effectiveDodPreset)}
                          className="text-xs h-7 text-secondary-foreground border-border hover:bg-surface-highest flex items-center gap-1.5"
                        >
                          <Zap className="w-3.5 h-3.5 text-primary" />
                          Apply DoD Preset
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* Add Criterion Input */}
                  <div className="flex items-center gap-2 pt-2">
                    <Input
                      value={newCriterionText}
                      onChange={(e) => setNewCriterionText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCriterion();
                        }
                      }}
                      placeholder="Add acceptance criteria item..."
                      className="h-8 text-xs bg-surface"
                    />
                    <Button 
                      size="sm" 
                      onClick={handleAddCriterion} 
                      disabled={!newCriterionText.trim()}
                      className="h-8 text-xs shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5 mr-1" /> Add
                    </Button>
                  </div>
                </div>

                {/* End-to-End Traceability, Version History & Threaded Comments */}
                {currentProject?.id && (
                  <TaskTraceabilityTabs
                    projectId={currentProject.id}
                    taskId={selectedTask.id}
                    onTaskRestored={(restoredTask) => {
                      setTasks((prev) =>
                        prev.map((t) => (t.id === restoredTask.id ? { ...t, ...restoredTask } : t))
                      );
                      if (ydocRef.current) {
                        const doc = ydocRef.current;
                        const yTasks = doc.getArray<Task>("tasks");
                        const taskArray = yTasks.toJSON() as Task[];
                        const idx = taskArray.findIndex((t) => t.id === restoredTask.id);
                        if (idx !== -1) {
                          doc.transact(() => {
                            yTasks.delete(idx, 1);
                            yTasks.insert(idx, [{ ...taskArray[idx], ...restoredTask }]);
                          });
                        }
                      }
                    }}
                  />
                )}

                {/* Footer */}
                <DialogFooter className="pt-2">
                  <Button variant="outline" onClick={() => setIsTaskDetailOpen(false)}>
                    Close
                  </Button>
                </DialogFooter>
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>
    </div>
  );
}
