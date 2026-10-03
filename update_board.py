import re

board = open('client/src/pages/Board.tsx').read()

# 1. Add Skeleton import
board = board.replace("import { Textarea } from '../components/ui/textarea';", "import { Textarea } from '../components/ui/textarea';\nimport { Skeleton } from '../components/ui/skeleton';")

# 2. Add isLoading state
board = board.replace("const [tasks, setTasks] = useState<Task[]>([]);", "const [isLoading, setIsLoading] = useState(true);\n  const [tasks, setTasks] = useState<Task[]>([]);")

# 3. Update fetchBoards
old_fetch = """  const fetchBoards = useCallback(async () => {
    if (!projectId) return;
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/projects/boards?projectId=${projectId}`, {
        credentials: 'include'
      });
      if (res.ok) {
        const data = await res.json();
        setBoards(data);
        if (data.length > 0 && !selectedBoard) {
          setSelectedBoard(data[0]);
        } else if (selectedBoard) {
          const updated = data.find((b: BoardType) => b.id === selectedBoard.id);
          if (updated) setSelectedBoard(updated);
        }
      }
    } catch (e) {
      console.error(e);
    }
  }, [projectId, selectedBoard]);"""

new_fetch = """  const fetchBoards = useCallback(async () => {
    if (!projectId) return;
    setIsLoading(true);
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/projects/boards?projectId=${projectId}`, {
        credentials: 'include'
      });
      if (res.ok) {
        const data = await res.json();
        setBoards(data);
        if (data.length > 0 && !selectedBoard) {
          setSelectedBoard(data[0]);
        } else if (selectedBoard) {
          const updated = data.find((b: BoardType) => b.id === selectedBoard.id);
          if (updated) setSelectedBoard(updated);
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  }, [projectId, selectedBoard]);"""

board = board.replace(old_fetch, new_fetch)

# 4. Update the Kanban Board rendering to include the skeleton
old_kanban = "{/* Kanban Board */}\n      {selectedBoard ? ("
new_kanban = """{/* Kanban Board */}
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
      ) : selectedBoard ? ("""
board = board.replace(old_kanban, new_kanban)

# 5. Fix the missing mr-4 in the add list button container
board = board.replace('<div className="w-[320px] shrink-0 h-min">', '<div className="w-[320px] shrink-0 h-min mr-4">')

open('client/src/pages/Board.tsx', 'w').write(board)

