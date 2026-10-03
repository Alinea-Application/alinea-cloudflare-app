import re

board = open('client/src/pages/Board.tsx').read()

# 1. We need to observe yCols!
ycol_sync = """
    const yTasks = doc.getArray<Task>('tasks');
    const yCols = doc.getArray<any>('columns');
    
    const syncFromYjs = () => {
      setTasks(yTasks.toJSON() as Task[]);
    };
    
    const syncColsFromYjs = () => {
      const cols = yCols.toJSON() as any[];
      if (cols.length > 0) {
        setSelectedBoard(prev => prev ? { ...prev, columns: cols.sort((a, b) => a.order - b.order) } : null);
      }
    };

    yTasks.observe(syncFromYjs);
    yCols.observe(syncColsFromYjs);

    // Initial sync
    syncFromYjs();
    syncColsFromYjs();
"""
board = re.sub(r'    const yTasks = doc\.getArray<Task>\(\'tasks\'\);\s+const syncFromYjs = \(\) => \{\s+setTasks\(yTasks\.toJSON\(\) as Task\[\]\);\s+\};\s+yTasks\.observe\(syncFromYjs\);\s+// Initial sync\s+syncFromYjs\(\);', ycol_sync, board)

# 2. Update onDragEnd for column
old_col_drag = """    if (type === 'column') {
      // Reorder columns
      if (!selectedBoard) return;
      const newCols = Array.from(selectedBoard.columns);
      const [removed] = newCols.splice(source.index, 1);
      newCols.splice(destination.index, 0, removed);
      
      // Update local state instantly
      const updatedCols = newCols.map((c, i) => ({ ...c, order: i }));
      setSelectedBoard({ ...selectedBoard, columns: updatedCols });
      
      // Sync to backend
      try {
        await fetch(`${import.meta.env.VITE_API_URL}/api/projects/boards/${selectedBoard.id}/columns/reorder`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(updatedCols.map(c => ({ id: c.id, order: c.order }))),
        });
      } catch (e) {
        toast.error("Failed to save column order");
      }
      return;
    }"""

new_col_drag = """    if (type === 'column') {
      // Reorder columns via Yjs
      if (!selectedBoard || !ydocRef.current) return;
      const doc = ydocRef.current;
      const yCols = doc.getArray<any>('columns');
      const colsArray = yCols.toJSON() as any[];
      colsArray.sort((a, b) => a.order - b.order);
      
      const [removed] = colsArray.splice(source.index, 1);
      colsArray.splice(destination.index, 0, removed);
      
      doc.transact(() => {
        yCols.delete(0, yCols.length);
        const updatedCols = colsArray.map((c, i) => ({ ...c, order: i }));
        yCols.insert(0, updatedCols);
      });
      return;
    }"""
board = board.replace(old_col_drag, new_col_drag)

# 3. Update handleCreateColumn
old_create_col = """  const handleCreateColumn = async () => {
    if (!newColumnName.trim() || !selectedBoard) return;
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/projects/boards/${selectedBoard.id}/columns`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ name: newColumnName })
      });
      if (res.ok) {
        const col = await res.json();
        setSelectedBoard({ ...selectedBoard, columns: [...selectedBoard.columns, col] });
        setNewColumnName('');
        setIsAddColumnOpen(false);
      }
    } catch (e) {
      toast.error("Failed to create column");
    }
  };"""

new_create_col = """  const handleCreateColumn = async () => {
    if (!newColumnName.trim() || !selectedBoard || !ydocRef.current) return;
    const doc = ydocRef.current;
    const yCols = doc.getArray<any>('columns');
    const colsArray = yCols.toJSON() as any[];
    
    const newOrder = colsArray.length > 0 ? Math.max(...colsArray.map(c => c.order)) + 1 : 0;
    
    yCols.push([{
      id: crypto.randomUUID(),
      boardId: selectedBoard.id,
      name: newColumnName,
      order: newOrder,
      color: 'text-foreground bg-surface border-border'
    }]);
    
    setNewColumnName('');
    setIsAddColumnOpen(false);
  };"""
board = board.replace(old_create_col, new_create_col)

# 4. Update handleInlineCreateColumn
old_inline_col = """  const handleInlineCreateColumn = async () => {
    if (!inlineColumnName.trim() || !selectedBoard) {
      setIsInlineAddingColumn(false);
      return;
    }
    
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/projects/boards/${selectedBoard.id}/columns`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ name: inlineColumnName })
      });
      if (res.ok) {
        const col = await res.json();
        setSelectedBoard({ ...selectedBoard, columns: [...selectedBoard.columns, col] });
        setInlineColumnName('');
        setIsInlineAddingColumn(false);
      }
    } catch (e) {
      toast.error("Failed to create column");
    }
  };"""

new_inline_col = """  const handleInlineCreateColumn = async () => {
    if (!inlineColumnName.trim() || !selectedBoard || !ydocRef.current) {
      setIsInlineAddingColumn(false);
      return;
    }
    
    const doc = ydocRef.current;
    const yCols = doc.getArray<any>('columns');
    const colsArray = yCols.toJSON() as any[];
    
    const newOrder = colsArray.length > 0 ? Math.max(...colsArray.map(c => c.order)) + 1 : 0;
    
    yCols.push([{
      id: crypto.randomUUID(),
      boardId: selectedBoard.id,
      name: inlineColumnName,
      order: newOrder,
      color: 'text-foreground bg-surface border-border'
    }]);
    
    setInlineColumnName('');
    setIsInlineAddingColumn(false);
  };"""
board = board.replace(old_inline_col, new_inline_col)

# 5. Update handleDeleteColumn
old_delete_col = """  const handleDeleteColumn = async (columnId: string) => {
    if (!selectedBoard) return;
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/projects/boards/columns/${columnId}`, {
        method: 'DELETE',
        credentials: 'include'
      });
      if (res.ok) {
        setSelectedBoard({
          ...selectedBoard,
          columns: selectedBoard.columns.filter(c => c.id !== columnId)
        });
      }
    } catch (e) {
      toast.error("Failed to delete column");
    }
  };"""

new_delete_col = """  const handleDeleteColumn = async (columnId: string) => {
    if (!selectedBoard || !ydocRef.current) return;
    const doc = ydocRef.current;
    const yCols = doc.getArray<any>('columns');
    const colsArray = yCols.toJSON() as any[];
    const index = colsArray.findIndex(c => c.id === columnId);
    
    if (index !== -1) {
      yCols.delete(index, 1);
    }
  };"""
board = board.replace(old_delete_col, new_delete_col)

open('client/src/pages/Board.tsx', 'w').write(board)
