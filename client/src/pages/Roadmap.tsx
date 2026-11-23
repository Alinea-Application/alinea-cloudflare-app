import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Map,
  Calendar,
  Package,
  Layers,
  GitBranch,
  Plus,
  ArrowRight,
  Trash2,
  FolderPlus,
  Milestone as MilestoneIcon,
} from 'lucide-react';
import { useProjectStore } from '../store/projectStore';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { toast } from 'sonner';

interface Feature {
  id: string;
  projectId: string;
  title: string;
  description?: string | null;
  status: string;
  taskType: string;
  category?: string | null;
  priority?: string | null;
  productId?: string | null;
  releaseId?: string | null;
  milestoneId?: string | null;
  sprintId?: string | null;
  votes: number;
}

interface ProductRelease {
  id: string;
  projectId: string;
  productId: string;
  version: string;
  name: string;
  status: 'planned' | 'in_progress' | 'released';
  releaseDate?: string | number | null;
  notes?: string | null;
  features: Feature[];
  progress: {
    total: number;
    completed: number;
    percentage: number;
  };
}

interface Milestone {
  id: string;
  projectId: string;
  productId?: string | null;
  title: string;
  description?: string | null;
  targetDate: string | number;
  status: 'upcoming' | 'achieved' | 'at_risk';
  features: Feature[];
  progress: {
    total: number;
    completed: number;
    percentage: number;
  };
}

interface Sprint {
  id: string;
  projectId: string;
  name: string;
  startDate?: string | number | null;
  endDate?: string | number | null;
  features: Feature[];
  progress: {
    total: number;
    completed: number;
    percentage: number;
  };
}

interface Product {
  id: string;
  projectId: string;
  name: string;
  key: string;
  description?: string | null;
  releases: ProductRelease[];
  features: Feature[];
  progress: {
    total: number;
    completed: number;
    percentage: number;
  };
}

interface TaskDependency {
  id: string;
  projectId: string;
  taskId: string;
  dependsOnTaskId: string;
  dependencyType: 'blocks' | 'relates_to';
  task?: Feature | null;
  dependsOnTask?: Feature | null;
}

interface RoadmapResponse {
  products: Product[];
  productReleases: ProductRelease[];
  milestones: Milestone[];
  sprints: Sprint[];
  dependencies: TaskDependency[];
  features: Feature[];
  progress: {
    total: number;
    completed: number;
    percentage: number;
  };
}

function formatDate(val?: string | number | null): string {
  if (!val) return 'TBD';
  const d =
    typeof val === 'number'
      ? new Date(val > 10000000000 ? val : val * 1000)
      : new Date(val);
  if (isNaN(d.getTime())) return 'TBD';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export default function Roadmap() {
  const { currentProject } = useProjectStore();
  const projectId = currentProject?.id;
  const apiUrl = import.meta.env.VITE_API_URL || '';
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState('timeline');

  // Dialog open states
  const [isSprintModalOpen, setIsSprintModalOpen] = useState(false);
  const [isMilestoneModalOpen, setIsMilestoneModalOpen] = useState(false);
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [isReleaseModalOpen, setIsReleaseModalOpen] = useState(false);
  const [isDepModalOpen, setIsDepModalOpen] = useState(false);
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);

  // Form states
  const [sprintForm, setSprintForm] = useState({
    name: '',
    startDate: '',
    endDate: '',
  });

  const [milestoneForm, setMilestoneForm] = useState({
    title: '',
    description: '',
    targetDate: '',
    productId: 'none',
    status: 'upcoming' as const,
  });

  const [productForm, setProductForm] = useState({
    name: '',
    key: '',
    description: '',
  });

  const [releaseForm, setReleaseForm] = useState({
    productId: '',
    version: '',
    name: '',
    status: 'planned' as const,
    releaseDate: '',
    notes: '',
  });

  const [depForm, setDepForm] = useState({
    taskId: '',
    dependsOnTaskId: '',
    dependencyType: 'blocks' as const,
  });

  const [assignForm, setAssignForm] = useState({
    taskId: '',
    sprintId: 'none',
    productId: 'none',
    releaseId: 'none',
    milestoneId: 'none',
  });

  // Sprint backlog tab filter state
  const [selectedSprintId, setSelectedSprintId] = useState<string>('all');
  const [backlogSearch, setBacklogSearch] = useState('');

  // Fetch unified roadmap data (RF16, RF21, RF23, RF24, RF25, RF26)
  const { data: roadmapData, isLoading } = useQuery<RoadmapResponse>({
    queryKey: ['roadmap', projectId],
    queryFn: async () => {
      const res = await fetch(`${apiUrl}/api/roadmap?projectId=${projectId}`, {
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Failed to load roadmap data');
      return res.json();
    },
    enabled: !!projectId,
  });

  // Invalidate roadmap query helper
  const invalidateRoadmap = () => {
    queryClient.invalidateQueries({ queryKey: ['roadmap', projectId] });
    queryClient.invalidateQueries({ queryKey: ['sprints', projectId] });
    queryClient.invalidateQueries({ queryKey: ['features', projectId] });
  };

  // Mutations
  const createSprintMutation = useMutation({
    mutationFn: async (payload: { name: string; startDate?: string; endDate?: string; projectId: string }) => {
      const res = await fetch(`${apiUrl}/api/sprints`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to create sprint');
      }
      return res.json();
    },
    onSuccess: () => {
      toast.success('Sprint created successfully');
      setIsSprintModalOpen(false);
      setSprintForm({ name: '', startDate: '', endDate: '' });
      invalidateRoadmap();
    },
    onError: (err: any) => {
      toast.error(err.message || 'Error creating sprint');
    },
  });

  const createMilestoneMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res = await fetch(`${apiUrl}/api/roadmap/milestones`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to create milestone');
      }
      return res.json();
    },
    onSuccess: () => {
      toast.success('Milestone created successfully');
      setIsMilestoneModalOpen(false);
      setMilestoneForm({
        title: '',
        description: '',
        targetDate: '',
        productId: 'none',
        status: 'upcoming',
      });
      invalidateRoadmap();
    },
    onError: (err: any) => {
      toast.error(err.message || 'Error creating milestone');
    },
  });

  const updateMilestoneMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const res = await fetch(`${apiUrl}/api/roadmap/milestones/${id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId, status }),
      });
      if (!res.ok) throw new Error('Failed to update milestone status');
      return res.json();
    },
    onSuccess: () => {
      toast.success('Milestone updated');
      invalidateRoadmap();
    },
    onError: (err: any) => {
      toast.error(err.message || 'Error updating milestone');
    },
  });

  const createProductMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res = await fetch(`${apiUrl}/api/roadmap/products`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to create product');
      }
      return res.json();
    },
    onSuccess: () => {
      toast.success('Product created successfully');
      setIsProductModalOpen(false);
      setProductForm({ name: '', key: '', description: '' });
      invalidateRoadmap();
    },
    onError: (err: any) => {
      toast.error(err.message || 'Error creating product');
    },
  });

  const createReleaseMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res = await fetch(`${apiUrl}/api/roadmap/releases`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to create release');
      }
      return res.json();
    },
    onSuccess: () => {
      toast.success('Release created successfully');
      setIsReleaseModalOpen(false);
      setReleaseForm({
        productId: '',
        version: '',
        name: '',
        status: 'planned',
        releaseDate: '',
        notes: '',
      });
      invalidateRoadmap();
    },
    onError: (err: any) => {
      toast.error(err.message || 'Error creating release');
    },
  });

  const updateReleaseMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const res = await fetch(`${apiUrl}/api/roadmap/releases/${id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId, status }),
      });
      if (!res.ok) throw new Error('Failed to update release status');
      return res.json();
    },
    onSuccess: () => {
      toast.success('Release updated');
      invalidateRoadmap();
    },
    onError: (err: any) => {
      toast.error(err.message || 'Error updating release');
    },
  });

  const createDependencyMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res = await fetch(`${apiUrl}/api/roadmap/dependencies`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to link dependency');
      }
      return res.json();
    },
    onSuccess: () => {
      toast.success('Dependency linked successfully');
      setIsDepModalOpen(false);
      setDepForm({ taskId: '', dependsOnTaskId: '', dependencyType: 'blocks' });
      invalidateRoadmap();
    },
    onError: (err: any) => {
      toast.error(err.message || 'Circular dependency or error detected');
    },
  });

  const deleteDependencyMutation = useMutation({
    mutationFn: async (depId: string) => {
      const res = await fetch(
        `${apiUrl}/api/roadmap/dependencies/${depId}?projectId=${projectId}`,
        {
          method: 'DELETE',
          credentials: 'include',
        }
      );
      if (!res.ok) throw new Error('Failed to remove dependency');
      return res.json();
    },
    onSuccess: () => {
      toast.success('Dependency removed');
      invalidateRoadmap();
    },
    onError: (err: any) => {
      toast.error(err.message || 'Error removing dependency');
    },
  });

  const assignSprintBacklogMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res = await fetch(`${apiUrl}/api/roadmap/sprint-backlog`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to update feature assignment');
      }
      return res.json();
    },
    onSuccess: () => {
      toast.success('Assignment updated');
      setIsAssignModalOpen(false);
      invalidateRoadmap();
    },
    onError: (err: any) => {
      toast.error(err.message || 'Error updating assignment');
    },
  });

  // Handlers
  const handleCreateSprint = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sprintForm.name.trim() || !projectId) {
      toast.error('Sprint name is required');
      return;
    }
    createSprintMutation.mutate({
      projectId,
      name: sprintForm.name.trim(),
      startDate: sprintForm.startDate || undefined,
      endDate: sprintForm.endDate || undefined,
    });
  };

  const handleCreateMilestone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!milestoneForm.title.trim() || !milestoneForm.targetDate || !projectId) {
      toast.error('Milestone title and target date are required');
      return;
    }
    createMilestoneMutation.mutate({
      projectId,
      title: milestoneForm.title.trim(),
      description: milestoneForm.description.trim() || undefined,
      targetDate: milestoneForm.targetDate,
      productId: milestoneForm.productId === 'none' ? null : milestoneForm.productId,
      status: milestoneForm.status,
    });
  };

  const handleCreateProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!productForm.name.trim() || !productForm.key.trim() || !projectId) {
      toast.error('Product name and key are required');
      return;
    }
    createProductMutation.mutate({
      projectId,
      name: productForm.name.trim(),
      key: productForm.key.trim(),
      description: productForm.description.trim() || undefined,
    });
  };

  const handleCreateRelease = (e: React.FormEvent) => {
    e.preventDefault();
    if (!releaseForm.productId || !releaseForm.version.trim() || !releaseForm.name.trim() || !projectId) {
      toast.error('Product, version, and release name are required');
      return;
    }
    createReleaseMutation.mutate({
      projectId,
      productId: releaseForm.productId,
      version: releaseForm.version.trim(),
      name: releaseForm.name.trim(),
      status: releaseForm.status,
      releaseDate: releaseForm.releaseDate || undefined,
      notes: releaseForm.notes.trim() || undefined,
    });
  };

  const handleCreateDependency = (e: React.FormEvent) => {
    e.preventDefault();
    if (!depForm.taskId || !depForm.dependsOnTaskId || !projectId) {
      toast.error('Both features must be selected');
      return;
    }
    if (depForm.taskId === depForm.dependsOnTaskId) {
      toast.error('A feature cannot depend on itself');
      return;
    }
    createDependencyMutation.mutate({
      projectId,
      taskId: depForm.taskId,
      dependsOnTaskId: depForm.dependsOnTaskId,
      dependencyType: depForm.dependencyType,
    });
  };

  const handleAssignSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignForm.taskId || !projectId) return;

    assignSprintBacklogMutation.mutate({
      projectId,
      taskId: assignForm.taskId,
      sprintId: assignForm.sprintId === 'none' ? null : assignForm.sprintId,
      productId: assignForm.productId === 'none' ? null : assignForm.productId,
      releaseId: assignForm.releaseId === 'none' ? null : assignForm.releaseId,
      milestoneId: assignForm.milestoneId === 'none' ? null : assignForm.milestoneId,
    });
  };

  const openAssignModal = (feature: Feature) => {
    setAssignForm({
      taskId: feature.id,
      sprintId: feature.sprintId || 'none',
      productId: feature.productId || 'none',
      releaseId: feature.releaseId || 'none',
      milestoneId: feature.milestoneId || 'none',
    });
    setIsAssignModalOpen(true);
  };

  // Derived state
  const products = roadmapData?.products || [];
  const productReleases = roadmapData?.productReleases || [];
  const milestones = roadmapData?.milestones || [];
  const sprints = roadmapData?.sprints || [];
  const dependencies = roadmapData?.dependencies || [];
  const allFeatures = roadmapData?.features || [];
  const progress = roadmapData?.progress || { total: 0, completed: 0, percentage: 0 };

  // Backlog features (unassigned to any sprint)
  const productBacklogFeatures = useMemo(() => {
    return allFeatures
      .filter((f) => !f.sprintId)
      .filter((f) => {
        if (!backlogSearch) return true;
        const q = backlogSearch.toLowerCase();
        return (
          f.title.toLowerCase().includes(q) ||
          f.id.toLowerCase().includes(q) ||
          (f.category && f.category.toLowerCase().includes(q))
        );
      });
  }, [allFeatures, backlogSearch]);

  // Selected sprint features
  const selectedSprint = useMemo(() => {
    if (selectedSprintId === 'all') return null;
    return sprints.find((s) => s.id === selectedSprintId) || null;
  }, [sprints, selectedSprintId]);

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6 w-full animate-pulse">
        <div className="h-10 w-64 bg-surface rounded-lg" />
        <div className="h-32 w-full bg-surface rounded-xl border border-border" />
        <div className="h-64 w-full bg-surface rounded-xl border border-border" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 w-full">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
              <Map className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                Product Roadmap & Milestones
              </h1>
              <p className="text-sm text-secondary-foreground mt-0.5">
                Align releases, schedule milestones, resolve dependencies, and track delivery progress for{' '}
                <span className="font-medium text-foreground">{currentProject?.name || 'Workspace'}</span>.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsSprintModalOpen(true)}
            className="text-xs"
          >
            <Plus className="w-3.5 h-3.5 mr-1" />
            New Sprint
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsMilestoneModalOpen(true)}
            className="text-xs"
          >
            <MilestoneIcon className="w-3.5 h-3.5 mr-1" />
            New Milestone
          </Button>
          <Button
            size="sm"
            onClick={() => setIsReleaseModalOpen(true)}
            className="text-xs"
          >
            <Package className="w-3.5 h-3.5 mr-1" />
            New Release
          </Button>
        </div>
      </div>

      {/* Top Workspace Delivery Progress & Metrics (RF26) */}
      <div className="rounded-xl border border-border bg-surface p-5 shadow-xs flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-foreground">Overall Workspace Delivery</h2>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-primary/10 text-primary border border-primary/20">
                {progress.percentage}% Complete
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Live tracking across all features, sprints, and versioned releases.
            </p>
          </div>
          <div className="text-xs text-secondary-foreground font-mono">
            {progress.completed} of {progress.total} features released / done
          </div>
        </div>

        {/* Live Progress Bar */}
        <div className="w-full h-3 rounded-full bg-surface-highest overflow-hidden border border-border">
          <div
            className="h-full bg-primary transition-all duration-500 rounded-full"
            style={{ width: `${Math.min(100, Math.max(0, progress.percentage))}%` }}
          />
        </div>

        {/* Metric Cards Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div className="p-3 rounded-lg bg-surface-canvas border border-border flex flex-col">
            <span className="text-xs text-muted-foreground">Total Work Items</span>
            <span className="text-xl font-bold text-foreground mt-1">{progress.total}</span>
          </div>
          <div className="p-3 rounded-lg bg-surface-canvas border border-border flex flex-col">
            <span className="text-xs text-muted-foreground">Active Releases</span>
            <span className="text-xl font-bold text-foreground mt-1">
              {productReleases.filter((r) => r.status !== 'released').length}
            </span>
          </div>
          <div className="p-3 rounded-lg bg-surface-canvas border border-border flex flex-col">
            <span className="text-xs text-muted-foreground">Upcoming Milestones</span>
            <span className="text-xl font-bold text-foreground mt-1">
              {milestones.filter((m) => m.status === 'upcoming').length}
            </span>
          </div>
          <div className="p-3 rounded-lg bg-surface-canvas border border-border flex flex-col">
            <span className="text-xs text-muted-foreground">Sprints Active</span>
            <span className="text-xl font-bold text-foreground mt-1">{sprints.length}</span>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="bg-surface border border-border p-1">
          <TabsTrigger value="timeline" className="flex items-center gap-2 text-xs">
            <Calendar className="w-3.5 h-3.5" />
            Timeline & Progress
          </TabsTrigger>
          <TabsTrigger value="products" className="flex items-center gap-2 text-xs">
            <Package className="w-3.5 h-3.5" />
            Products & Releases
          </TabsTrigger>
          <TabsTrigger value="sprints" className="flex items-center gap-2 text-xs">
            <Layers className="w-3.5 h-3.5" />
            Sprint Backlog Planning
          </TabsTrigger>
          <TabsTrigger value="dependencies" className="flex items-center gap-2 text-xs">
            <GitBranch className="w-3.5 h-3.5" />
            Feature Dependencies
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: Timeline & Progress (RF21, RF24, RF26) */}
        <TabsContent value="timeline" className="mt-4 flex flex-col gap-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-foreground">Chronological Delivery Timeline</h3>
              <p className="text-xs text-secondary-foreground">
                Sprints, versioned releases, and milestone targets organized chronologically with live progress tracking.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsMilestoneModalOpen(true)}
                className="text-xs"
              >
                <Plus className="w-3.5 h-3.5 mr-1" />
                Add Milestone
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsReleaseModalOpen(true)}
                className="text-xs"
              >
                <Plus className="w-3.5 h-3.5 mr-1" />
                Add Release
              </Button>
            </div>
          </div>

          {/* Chronological List */}
          <div className="flex flex-col gap-4">
            {/* Section 1: Milestones */}
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <MilestoneIcon className="w-4 h-4 text-primary" />
                Strategic Milestones
              </div>

              {milestones.length === 0 ? (
                <div className="p-6 rounded-lg bg-surface border border-border text-center">
                  <p className="text-sm text-secondary-foreground">No milestones created yet.</p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIsMilestoneModalOpen(true)}
                    className="mt-3 text-xs"
                  >
                    <Plus className="w-3.5 h-3.5 mr-1" />
                    Create First Milestone
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {milestones.map((milestone) => (
                    <div
                      key={milestone.id}
                      className="rounded-xl border border-border bg-surface p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="flex flex-col gap-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="text-xs font-mono text-muted-foreground flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              Target: {formatDate(milestone.targetDate)}
                            </span>
                            <h4 className="text-base font-semibold text-foreground mt-0.5">
                              {milestone.title}
                            </h4>
                          </div>
                          <Select
                            value={milestone.status}
                            onValueChange={(val) =>
                              updateMilestoneMutation.mutate({ id: milestone.id, status: val })
                            }
                          >
                            <SelectTrigger className="h-7 text-xs w-[110px] bg-surface-canvas border-border">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="upcoming">Upcoming</SelectItem>
                              <SelectItem value="achieved">Achieved</SelectItem>
                              <SelectItem value="at_risk">At Risk</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        {milestone.description && (
                          <p className="text-xs text-secondary-foreground">{milestone.description}</p>
                        )}
                      </div>

                      {/* Milestone Progress Bar */}
                      <div className="flex flex-col gap-1.5 pt-2 border-t border-border">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-muted-foreground">Milestone Progress</span>
                          <span className="font-mono text-foreground font-medium">
                            {milestone.progress.percentage}% ({milestone.progress.completed}/{milestone.progress.total})
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-surface-highest overflow-hidden">
                          <div
                            className="h-full bg-primary transition-all duration-300 rounded-full"
                            style={{ width: `${milestone.progress.percentage}%` }}
                          />
                        </div>
                      </div>

                      {/* Features preview */}
                      {milestone.features.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {milestone.features.slice(0, 4).map((f) => (
                            <span
                              key={f.id}
                              className="text-[11px] px-2 py-0.5 rounded-md bg-surface-canvas border border-border text-secondary-foreground font-mono"
                            >
                              {f.id}
                            </span>
                          ))}
                          {milestone.features.length > 4 && (
                            <span className="text-[11px] px-1.5 py-0.5 text-muted-foreground">
                              +{milestone.features.length - 4} more
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Section 2: Releases */}
            <div className="flex flex-col gap-3 mt-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Package className="w-4 h-4 text-primary" />
                Product Releases
              </div>

              {productReleases.length === 0 ? (
                <div className="p-6 rounded-lg bg-surface border border-border text-center">
                  <p className="text-sm text-secondary-foreground">No product releases created yet.</p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIsReleaseModalOpen(true)}
                    className="mt-3 text-xs"
                  >
                    <Plus className="w-3.5 h-3.5 mr-1" />
                    Create First Release
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {productReleases.map((release) => (
                    <div
                      key={release.id}
                      className="rounded-xl border border-border bg-surface p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="flex flex-col gap-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="px-2 py-0.5 rounded-md text-xs font-mono font-bold bg-primary/10 text-primary border border-primary/20">
                                {release.version}
                              </span>
                              <h4 className="text-base font-semibold text-foreground">
                                {release.name}
                              </h4>
                            </div>
                            <span className="text-xs font-mono text-muted-foreground mt-1 flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              Release Date: {formatDate(release.releaseDate)}
                            </span>
                          </div>
                          <Select
                            value={release.status}
                            onValueChange={(val) =>
                              updateReleaseMutation.mutate({ id: release.id, status: val })
                            }
                          >
                            <SelectTrigger className="h-7 text-xs w-[115px] bg-surface-canvas border-border">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="planned">Planned</SelectItem>
                              <SelectItem value="in_progress">In Progress</SelectItem>
                              <SelectItem value="released">Released</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        {release.notes && (
                          <p className="text-xs text-secondary-foreground line-clamp-2">{release.notes}</p>
                        )}
                      </div>

                      {/* Release Progress Bar */}
                      <div className="flex flex-col gap-1.5 pt-2 border-t border-border">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-muted-foreground">Release Completion</span>
                          <span className="font-mono text-foreground font-medium">
                            {release.progress.percentage}% ({release.progress.completed}/{release.progress.total})
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-surface-highest overflow-hidden">
                          <div
                            className="h-full bg-primary transition-all duration-300 rounded-full"
                            style={{ width: `${release.progress.percentage}%` }}
                          />
                        </div>
                      </div>

                      {/* Features preview */}
                      {release.features.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {release.features.slice(0, 4).map((f) => (
                            <span
                              key={f.id}
                              className="text-[11px] px-2 py-0.5 rounded-md bg-surface-canvas border border-border text-secondary-foreground font-mono"
                            >
                              {f.id}
                            </span>
                          ))}
                          {release.features.length > 4 && (
                            <span className="text-[11px] px-1.5 py-0.5 text-muted-foreground">
                              +{release.features.length - 4} more
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Section 3: Sprints */}
            <div className="flex flex-col gap-3 mt-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Layers className="w-4 h-4 text-primary" />
                Active Sprints
              </div>

              {sprints.length === 0 ? (
                <div className="p-6 rounded-lg bg-surface border border-border text-center">
                  <p className="text-sm text-secondary-foreground">No sprints created yet.</p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIsSprintModalOpen(true)}
                    className="mt-3 text-xs"
                  >
                    <Plus className="w-3.5 h-3.5 mr-1" />
                    Create First Sprint
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {sprints.map((sprint) => (
                    <div
                      key={sprint.id}
                      className="rounded-xl border border-border bg-surface p-4 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <h4 className="text-base font-semibold text-foreground">{sprint.name}</h4>
                          <span className="text-xs font-mono text-muted-foreground">
                            {formatDate(sprint.startDate)} - {formatDate(sprint.endDate)}
                          </span>
                        </div>
                        <p className="text-xs text-secondary-foreground mt-1">
                          {sprint.features.length} tasks scheduled in this sprint
                        </p>
                      </div>

                      {/* Sprint Progress Bar */}
                      <div className="flex flex-col gap-1.5 pt-2 border-t border-border">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-muted-foreground">Sprint Velocity</span>
                          <span className="font-mono text-foreground font-medium">
                            {sprint.progress.percentage}% ({sprint.progress.completed}/{sprint.progress.total})
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-surface-highest overflow-hidden">
                          <div
                            className="h-full bg-primary transition-all duration-300 rounded-full"
                            style={{ width: `${sprint.progress.percentage}%` }}
                          />
                        </div>
                      </div>

                      {/* Features preview */}
                      {sprint.features.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {sprint.features.slice(0, 4).map((f) => (
                            <span
                              key={f.id}
                              className="text-[11px] px-2 py-0.5 rounded-md bg-surface-canvas border border-border text-secondary-foreground font-mono"
                            >
                              {f.id}
                            </span>
                          ))}
                          {sprint.features.length > 4 && (
                            <span className="text-[11px] px-1.5 py-0.5 text-muted-foreground">
                              +{sprint.features.length - 4} more
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </TabsContent>

        {/* TAB 2: Products & Releases (RF23) */}
        <TabsContent value="products" className="mt-4 flex flex-col gap-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-foreground">Products & Versioned Releases</h3>
              <p className="text-xs text-secondary-foreground">
                Manage multiple product portfolios, version tracks (e.g., v1.0.0), and feature releases.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsProductModalOpen(true)}
                className="text-xs"
              >
                <FolderPlus className="w-3.5 h-3.5 mr-1" />
                Add Product
              </Button>
              <Button
                size="sm"
                onClick={() => setIsReleaseModalOpen(true)}
                className="text-xs"
              >
                <Plus className="w-3.5 h-3.5 mr-1" />
                New Release
              </Button>
            </div>
          </div>

          {products.length === 0 ? (
            <div className="p-8 rounded-xl bg-surface border border-border text-center flex flex-col items-center">
              <Package className="w-10 h-10 text-muted-foreground mb-3" />
              <h4 className="text-base font-semibold text-foreground">No Products Defined Yet</h4>
              <p className="text-xs text-secondary-foreground mt-1 mb-4">
                Create products to group features, define roadmap version tracks, and organize releases.
              </p>
              <Button size="sm" onClick={() => setIsProductModalOpen(true)} className="text-xs">
                <FolderPlus className="w-3.5 h-3.5 mr-1" />
                Create First Product
              </Button>
            </div>
          ) : (
            <div className="flex flex-col gap-6">
              {products.map((product) => (
                <div
                  key={product.id}
                  className="rounded-xl border border-border bg-surface p-5 flex flex-col gap-4"
                >
                  {/* Product Header */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-border">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md text-xs font-mono font-bold bg-primary/10 text-primary border border-primary/20">
                          {product.key}
                        </span>
                        <h4 className="text-lg font-bold text-foreground">{product.name}</h4>
                      </div>
                      {product.description && (
                        <p className="text-xs text-secondary-foreground mt-1">{product.description}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-xs text-secondary-foreground font-mono">
                        {product.releases.length} releases · {product.features.length} features
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setReleaseForm((prev) => ({ ...prev, productId: product.id }));
                          setIsReleaseModalOpen(true);
                        }}
                        className="text-xs"
                      >
                        <Plus className="w-3.5 h-3.5 mr-1" />
                        Add Release
                      </Button>
                    </div>
                  </div>

                  {/* Releases under this product */}
                  {product.releases.length === 0 ? (
                    <div className="p-4 rounded-lg bg-surface-canvas border border-dashed border-border text-center">
                      <p className="text-xs text-muted-foreground">
                        No releases created for this product yet.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {product.releases.map((rel) => (
                        <div
                          key={rel.id}
                          className="rounded-lg bg-surface-canvas border border-border p-4 flex flex-col justify-between gap-3"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="font-mono text-xs font-bold text-foreground bg-surface px-2 py-0.5 rounded border border-border">
                                    {rel.version}
                                  </span>
                                  <span className="font-semibold text-sm text-foreground">
                                    {rel.name}
                                  </span>
                                </div>
                                <span className="text-xs font-mono text-muted-foreground mt-1 flex items-center gap-1">
                                  <Calendar className="w-3 h-3" />
                                  Target: {formatDate(rel.releaseDate)}
                                </span>
                              </div>
                              <Select
                                value={rel.status}
                                onValueChange={(val) =>
                                  updateReleaseMutation.mutate({ id: rel.id, status: val })
                                }
                              >
                                <SelectTrigger className="h-7 text-xs w-[110px] bg-surface border-border">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="planned">Planned</SelectItem>
                                  <SelectItem value="in_progress">In Progress</SelectItem>
                                  <SelectItem value="released">Released</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                            {rel.notes && (
                              <p className="text-xs text-secondary-foreground mt-2 line-clamp-2">
                                {rel.notes}
                              </p>
                            )}
                          </div>

                          <div className="flex flex-col gap-1.5 pt-2 border-t border-border">
                            <div className="flex items-center justify-between text-xs">
                              <span className="text-muted-foreground">Progress</span>
                              <span className="font-mono text-foreground">
                                {rel.progress.percentage}% ({rel.progress.completed}/{rel.progress.total})
                              </span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-surface-highest overflow-hidden">
                              <div
                                className="h-full bg-primary transition-all duration-300 rounded-full"
                                style={{ width: `${rel.progress.percentage}%` }}
                              />
                            </div>
                          </div>

                          {rel.features.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {rel.features.map((f) => (
                                <span
                                  key={f.id}
                                  className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface border border-border text-foreground"
                                >
                                  {f.id}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        {/* TAB 3: Sprint Backlog Planning (RF16) */}
        <TabsContent value="sprints" className="mt-4 flex flex-col gap-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-foreground">Sprint Backlog Planning</h3>
              <p className="text-xs text-secondary-foreground">
                Move features seamlessly between the Product Backlog and Sprint Backlogs.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsSprintModalOpen(true)}
                className="text-xs"
              >
                <Plus className="w-3.5 h-3.5 mr-1" />
                New Sprint
              </Button>
            </div>
          </div>

          {/* Two-Column Backlog Planning Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {/* Left Column: Product Backlog */}
            <div className="rounded-xl border border-border bg-surface p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between pb-2 border-b border-border">
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-semibold text-foreground">Product Backlog</h4>
                  <span className="px-2 py-0.5 rounded-full text-xs font-mono bg-surface-highest text-secondary-foreground">
                    {productBacklogFeatures.length} unassigned
                  </span>
                </div>
              </div>

              {/* Search filter */}
              <div className="relative">
                <Input
                  type="text"
                  placeholder="Filter backlog features..."
                  value={backlogSearch}
                  onChange={(e) => setBacklogSearch(e.target.value)}
                  className="h-8 text-xs bg-surface-canvas border-border"
                />
              </div>

              {/* Backlog Items List */}
              <div className="flex flex-col gap-2 max-h-[550px] overflow-y-auto pr-1">
                {productBacklogFeatures.length === 0 ? (
                  <div className="p-8 text-center border border-dashed border-border rounded-lg">
                    <p className="text-xs text-muted-foreground">
                      No unassigned backlog items found. All features are currently assigned to active sprints!
                    </p>
                  </div>
                ) : (
                  productBacklogFeatures.map((feature) => (
                    <div
                      key={feature.id}
                      className="p-3 rounded-lg bg-surface-canvas border border-border flex flex-col gap-2 hover:border-primary/40 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-xs font-bold text-primary">
                              {feature.id}
                            </span>
                            <span className="text-xs px-1.5 py-0.5 rounded bg-surface border border-border text-muted-foreground">
                              {feature.status}
                            </span>
                          </div>
                          <h5 className="text-sm font-medium text-foreground mt-1">
                            {feature.title}
                          </h5>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openAssignModal(feature)}
                          className="text-xs h-7 shrink-0"
                        >
                          Assign
                          <ArrowRight className="w-3 h-3 ml-1" />
                        </Button>
                      </div>

                      <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                        {feature.category && <span>Category: {feature.category}</span>}
                        {feature.priority && <span>· Priority: {feature.priority}</span>}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Right Column: Sprint Backlog View */}
            <div className="rounded-xl border border-border bg-surface p-4 flex flex-col gap-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-border">
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-semibold text-foreground">Sprint Allocation</h4>
                </div>
                <div className="w-[180px]">
                  <Select
                    value={selectedSprintId}
                    onValueChange={setSelectedSprintId}
                  >
                    <SelectTrigger className="h-8 text-xs bg-surface-canvas border-border">
                      <SelectValue placeholder="Select a sprint" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Active Sprints</SelectItem>
                      {sprints.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Sprint Items Content */}
              <div className="flex flex-col gap-3 max-h-[550px] overflow-y-auto pr-1">
                {sprints.length === 0 ? (
                  <div className="p-8 text-center border border-dashed border-border rounded-lg">
                    <p className="text-xs text-muted-foreground">
                      No sprints created yet. Create a sprint to allocate features from the backlog.
                    </p>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setIsSprintModalOpen(true)}
                      className="mt-3 text-xs"
                    >
                      <Plus className="w-3.5 h-3.5 mr-1" />
                      Create First Sprint
                    </Button>
                  </div>
                ) : selectedSprint ? (
                  <div className="flex flex-col gap-3">
                    <div className="p-3 rounded-lg bg-surface-canvas border border-border flex flex-col gap-2">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-sm text-foreground">
                          {selectedSprint.name}
                        </span>
                        <span className="text-xs font-mono text-muted-foreground">
                          {formatDate(selectedSprint.startDate)} - {formatDate(selectedSprint.endDate)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">Sprint Completion</span>
                        <span className="font-mono text-foreground">
                          {selectedSprint.progress.percentage}% ({selectedSprint.progress.completed}/{selectedSprint.progress.total})
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-surface-highest overflow-hidden">
                        <div
                          className="h-full bg-primary transition-all duration-300 rounded-full"
                          style={{ width: `${selectedSprint.progress.percentage}%` }}
                        />
                      </div>
                    </div>

                    {selectedSprint.features.length === 0 ? (
                      <div className="p-6 text-center border border-dashed border-border rounded-lg">
                        <p className="text-xs text-muted-foreground">
                          This sprint currently has no features assigned.
                        </p>
                      </div>
                    ) : (
                      selectedSprint.features.map((feature) => (
                        <div
                          key={feature.id}
                          className="p-3 rounded-lg bg-surface-canvas border border-border flex flex-col gap-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-xs font-bold text-primary">
                                  {feature.id}
                                </span>
                                <span className="text-xs px-1.5 py-0.5 rounded bg-surface border border-border text-muted-foreground">
                                  {feature.status}
                                </span>
                              </div>
                              <h5 className="text-sm font-medium text-foreground mt-1">
                                {feature.title}
                              </h5>
                            </div>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                assignSprintBacklogMutation.mutate({
                                  projectId,
                                  taskId: feature.id,
                                  sprintId: null,
                                })
                              }
                              className="text-xs h-7 text-muted-foreground hover:text-foreground"
                            >
                              Move to Backlog
                            </Button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                ) : (
                  // All Sprints Overview
                  sprints.map((sprint) => (
                    <div
                      key={sprint.id}
                      className="p-3 rounded-lg bg-surface-canvas border border-border flex flex-col gap-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-sm text-foreground">{sprint.name}</span>
                        <span className="text-xs font-mono text-muted-foreground">
                          {sprint.features.length} tasks · {sprint.progress.percentage}% done
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-surface-highest overflow-hidden">
                        <div
                          className="h-full bg-primary rounded-full"
                          style={{ width: `${sprint.progress.percentage}%` }}
                        />
                      </div>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {sprint.features.slice(0, 5).map((f) => (
                          <span
                            key={f.id}
                            className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface border border-border text-foreground"
                          >
                            {f.id}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </TabsContent>

        {/* TAB 4: Feature Dependencies (RF25) */}
        <TabsContent value="dependencies" className="mt-4 flex flex-col gap-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-foreground">Feature Dependencies (DAG)</h3>
              <p className="text-xs text-secondary-foreground">
                Track blocking relationships between features with real-time circular dependency prevention.
              </p>
            </div>
            <Button
              size="sm"
              onClick={() => setIsDepModalOpen(true)}
              className="text-xs"
            >
              <Plus className="w-3.5 h-3.5 mr-1" />
              Link Dependency
            </Button>
          </div>

          {dependencies.length === 0 ? (
            <div className="p-8 rounded-xl bg-surface border border-border text-center flex flex-col items-center">
              <GitBranch className="w-10 h-10 text-muted-foreground mb-3" />
              <h4 className="text-base font-semibold text-foreground">No Dependencies Established</h4>
              <p className="text-xs text-secondary-foreground mt-1 mb-4">
                Establish dependency relationships between features to prevent blockers and sequence releases safely.
              </p>
              <Button size="sm" onClick={() => setIsDepModalOpen(true)} className="text-xs">
                <Plus className="w-3.5 h-3.5 mr-1" />
                Establish First Dependency
              </Button>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {dependencies.map((dep) => (
                <div
                  key={dep.id}
                  className="rounded-xl border border-border bg-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    {/* Blocker Card */}
                    <div className="p-3 rounded-lg bg-surface-canvas border border-border flex flex-col min-w-[200px]">
                      <span className="text-[10px] uppercase font-mono tracking-wider text-muted-foreground">
                        Prerequisite / Blocker
                      </span>
                      <span className="font-mono text-xs font-bold text-primary mt-1">
                        {dep.dependsOnTaskId}
                      </span>
                      <span className="text-xs font-medium text-foreground line-clamp-1 mt-0.5">
                        {dep.dependsOnTask?.title || 'Unknown feature'}
                      </span>
                      <span className="text-[10px] text-muted-foreground mt-1">
                        Status: {dep.dependsOnTask?.status || 'triage'}
                      </span>
                    </div>

                    {/* Dependency Type Badge with Arrow */}
                    <div className="flex items-center justify-center gap-1.5 px-3 py-1 rounded-full bg-surface-highest border border-border text-xs text-foreground font-mono self-center">
                      <span className="capitalize">{dep.dependencyType.replace('_', ' ')}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-primary" />
                    </div>

                    {/* Dependent Card */}
                    <div className="p-3 rounded-lg bg-surface-canvas border border-border flex flex-col min-w-[200px]">
                      <span className="text-[10px] uppercase font-mono tracking-wider text-muted-foreground">
                        Dependent Feature
                      </span>
                      <span className="font-mono text-xs font-bold text-primary mt-1">
                        {dep.taskId}
                      </span>
                      <span className="text-xs font-medium text-foreground line-clamp-1 mt-0.5">
                        {dep.task?.title || 'Unknown feature'}
                      </span>
                      <span className="text-[10px] text-muted-foreground mt-1">
                        Status: {dep.task?.status || 'triage'}
                      </span>
                    </div>
                  </div>

                  {/* Actions */}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => deleteDependencyMutation.mutate(dep.id)}
                    className="text-xs text-muted-foreground hover:text-destructive h-8 px-2"
                  >
                    <Trash2 className="w-4 h-4 mr-1" />
                    Remove
                  </Button>
                </div>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* MODAL 1: Create Sprint */}
      <Dialog open={isSprintModalOpen} onOpenChange={setIsSprintModalOpen}>
        <DialogContent className="sm:rounded-xl bg-surface border-border">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-foreground">Create New Sprint</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Define sprint cadence for your engineering iterations.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateSprint} className="flex flex-col gap-4 mt-2">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-foreground">Sprint Name *</label>
              <Input
                placeholder="e.g. Sprint 24 (Cyber Edge)"
                value={sprintForm.name}
                onChange={(e) => setSprintForm({ ...sprintForm, name: e.target.value })}
                className="bg-surface-canvas border-border text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-foreground">Start Date</label>
                <Input
                  type="date"
                  value={sprintForm.startDate}
                  onChange={(e) => setSprintForm({ ...sprintForm, startDate: e.target.value })}
                  className="bg-surface-canvas border-border text-sm"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-foreground">End Date</label>
                <Input
                  type="date"
                  value={sprintForm.endDate}
                  onChange={(e) => setSprintForm({ ...sprintForm, endDate: e.target.value })}
                  className="bg-surface-canvas border-border text-sm"
                />
              </div>
            </div>
            <DialogFooter className="mt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsSprintModalOpen(false)}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" className="text-xs">
                Create Sprint
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL 2: Create Milestone */}
      <Dialog open={isMilestoneModalOpen} onOpenChange={setIsMilestoneModalOpen}>
        <DialogContent className="sm:rounded-xl bg-surface border-border">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-foreground">Create Milestone</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Set high-level delivery milestones and alignment target dates.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateMilestone} className="flex flex-col gap-4 mt-2">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-foreground">Milestone Title *</label>
              <Input
                placeholder="e.g. Q4 Multi-Region Edge Rollout"
                value={milestoneForm.title}
                onChange={(e) => setMilestoneForm({ ...milestoneForm, title: e.target.value })}
                className="bg-surface-canvas border-border text-sm"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-foreground">Target Date *</label>
              <Input
                type="date"
                value={milestoneForm.targetDate}
                onChange={(e) => setMilestoneForm({ ...milestoneForm, targetDate: e.target.value })}
                className="bg-surface-canvas border-border text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-foreground">Product Scope</label>
                <Select
                  value={milestoneForm.productId}
                  onValueChange={(val) => setMilestoneForm({ ...milestoneForm, productId: val })}
                >
                  <SelectTrigger className="bg-surface-canvas border-border text-sm">
                    <SelectValue placeholder="Workspace-wide" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Workspace-wide</SelectItem>
                    {products.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name} ({p.key})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-foreground">Initial Status</label>
                <Select
                  value={milestoneForm.status}
                  onValueChange={(val: any) => setMilestoneForm({ ...milestoneForm, status: val })}
                >
                  <SelectTrigger className="bg-surface-canvas border-border text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="upcoming">Upcoming</SelectItem>
                    <SelectItem value="achieved">Achieved</SelectItem>
                    <SelectItem value="at_risk">At Risk</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-foreground">Description / Scope Notes</label>
              <Textarea
                placeholder="Key outcomes expected for this milestone..."
                value={milestoneForm.description}
                onChange={(e) => setMilestoneForm({ ...milestoneForm, description: e.target.value })}
                className="bg-surface-canvas border-border text-sm min-h-[70px]"
              />
            </div>
            <DialogFooter className="mt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsMilestoneModalOpen(false)}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" className="text-xs">
                Save Milestone
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL 3: Create Product */}
      <Dialog open={isProductModalOpen} onOpenChange={setIsProductModalOpen}>
        <DialogContent className="sm:rounded-xl bg-surface border-border">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-foreground">Create Product Portfolio</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Define a product line within this workspace for multi-product release tracking.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateProduct} className="flex flex-col gap-4 mt-2">
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2 flex flex-col gap-1.5">
                <label className="text-xs font-medium text-foreground">Product Name *</label>
                <Input
                  placeholder="e.g. Alinea Mobile App"
                  value={productForm.name}
                  onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                  className="bg-surface-canvas border-border text-sm"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-foreground">Key Prefix *</label>
                <Input
                  placeholder="MOB"
                  value={productForm.key}
                  onChange={(e) => setProductForm({ ...productForm, key: e.target.value.toUpperCase() })}
                  className="bg-surface-canvas border-border text-sm uppercase"
                />
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-foreground">Description</label>
              <Textarea
                placeholder="Product description and target audience..."
                value={productForm.description}
                onChange={(e) => setProductForm({ ...productForm, description: e.target.value })}
                className="bg-surface-canvas border-border text-sm min-h-[70px]"
              />
            </div>
            <DialogFooter className="mt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsProductModalOpen(false)}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" className="text-xs">
                Create Product
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL 4: Create Release */}
      <Dialog open={isReleaseModalOpen} onOpenChange={setIsReleaseModalOpen}>
        <DialogContent className="sm:rounded-xl bg-surface border-border">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-foreground">Create Product Release</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Schedule a versioned release under a product portfolio.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateRelease} className="flex flex-col gap-4 mt-2">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-foreground">Product *</label>
              <Select
                value={releaseForm.productId}
                onValueChange={(val) => setReleaseForm({ ...releaseForm, productId: val })}
              >
                <SelectTrigger className="bg-surface-canvas border-border text-sm">
                  <SelectValue placeholder="Select target product" />
                </SelectTrigger>
                <SelectContent>
                  {products.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name} ({p.key})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-foreground">Version Tag *</label>
                <Input
                  placeholder="v1.2.0"
                  value={releaseForm.version}
                  onChange={(e) => setReleaseForm({ ...releaseForm, version: e.target.value })}
                  className="bg-surface-canvas border-border text-sm"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-foreground">Release Name *</label>
                <Input
                  placeholder="Spring Core Update"
                  value={releaseForm.name}
                  onChange={(e) => setReleaseForm({ ...releaseForm, name: e.target.value })}
                  className="bg-surface-canvas border-border text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-foreground">Target Release Date</label>
                <Input
                  type="date"
                  value={releaseForm.releaseDate}
                  onChange={(e) => setReleaseForm({ ...releaseForm, releaseDate: e.target.value })}
                  className="bg-surface-canvas border-border text-sm"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-foreground">Status</label>
                <Select
                  value={releaseForm.status}
                  onValueChange={(val: any) => setReleaseForm({ ...releaseForm, status: val })}
                >
                  <SelectTrigger className="bg-surface-canvas border-border text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="planned">Planned</SelectItem>
                    <SelectItem value="in_progress">In Progress</SelectItem>
                    <SelectItem value="released">Released</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-foreground">Release Notes</label>
              <Textarea
                placeholder="Highlights of features included in this release..."
                value={releaseForm.notes}
                onChange={(e) => setReleaseForm({ ...releaseForm, notes: e.target.value })}
                className="bg-surface-canvas border-border text-sm min-h-[70px]"
              />
            </div>
            <DialogFooter className="mt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsReleaseModalOpen(false)}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" className="text-xs">
                Create Release
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL 5: Link Dependency */}
      <Dialog open={isDepModalOpen} onOpenChange={setIsDepModalOpen}>
        <DialogContent className="sm:rounded-xl bg-surface border-border">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-foreground">Link Feature Dependency</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Configure blocker and blocked-by relationships between features with cycle validation.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateDependency} className="flex flex-col gap-4 mt-2">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-foreground">Prerequisite Feature (Blocker) *</label>
              <Select
                value={depForm.dependsOnTaskId}
                onValueChange={(val) => setDepForm({ ...depForm, dependsOnTaskId: val })}
              >
                <SelectTrigger className="bg-surface-canvas border-border text-sm">
                  <SelectValue placeholder="Select prerequisite feature" />
                </SelectTrigger>
                <SelectContent>
                  {allFeatures.map((f) => (
                    <SelectItem key={f.id} value={f.id}>
                      [{f.id}] {f.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-foreground">Relationship Type</label>
              <Select
                value={depForm.dependencyType}
                onValueChange={(val: any) => setDepForm({ ...depForm, dependencyType: val })}
              >
                <SelectTrigger className="bg-surface-canvas border-border text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="blocks">Blocks (Prerequisite must finish first)</SelectItem>
                  <SelectItem value="relates_to">Relates to (Informational)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-foreground">Dependent Feature (Blocked) *</label>
              <Select
                value={depForm.taskId}
                onValueChange={(val) => setDepForm({ ...depForm, taskId: val })}
              >
                <SelectTrigger className="bg-surface-canvas border-border text-sm">
                  <SelectValue placeholder="Select dependent feature" />
                </SelectTrigger>
                <SelectContent>
                  {allFeatures
                    .filter((f) => f.id !== depForm.dependsOnTaskId)
                    .map((f) => (
                      <SelectItem key={f.id} value={f.id}>
                        [{f.id}] {f.title}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <DialogFooter className="mt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsDepModalOpen(false)}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" className="text-xs">
                Establish Link
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL 6: Assign Feature to Sprint / Release / Milestone */}
      <Dialog open={isAssignModalOpen} onOpenChange={setIsAssignModalOpen}>
        <DialogContent className="sm:rounded-xl bg-surface border-border">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-foreground">Assign Work Item</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Allocate this feature to a Sprint, Product line, Release, or Milestone.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAssignSubmit} className="flex flex-col gap-4 mt-2">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-foreground">Sprint</label>
              <Select
                value={assignForm.sprintId}
                onValueChange={(val) => setAssignForm({ ...assignForm, sprintId: val })}
              >
                <SelectTrigger className="bg-surface-canvas border-border text-sm">
                  <SelectValue placeholder="Unassigned (Product Backlog)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Product Backlog (Unassigned)</SelectItem>
                  {sprints.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-foreground">Product</label>
                <Select
                  value={assignForm.productId}
                  onValueChange={(val) => setAssignForm({ ...assignForm, productId: val })}
                >
                  <SelectTrigger className="bg-surface-canvas border-border text-sm">
                    <SelectValue placeholder="None" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    {products.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name} ({p.key})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-foreground">Release</label>
                <Select
                  value={assignForm.releaseId}
                  onValueChange={(val) => setAssignForm({ ...assignForm, releaseId: val })}
                >
                  <SelectTrigger className="bg-surface-canvas border-border text-sm">
                    <SelectValue placeholder="None" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    {productReleases.map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {r.version} - {r.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-foreground">Milestone</label>
              <Select
                value={assignForm.milestoneId}
                onValueChange={(val) => setAssignForm({ ...assignForm, milestoneId: val })}
              >
                <SelectTrigger className="bg-surface-canvas border-border text-sm">
                  <SelectValue placeholder="None" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {milestones.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <DialogFooter className="mt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsAssignModalOpen(false)}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" className="text-xs">
                Save Assignment
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

