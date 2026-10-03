import re

# 1. Rewrite Settings.tsx cleanly
settings_content = """import { useState } from 'react';
import { useProjectStore } from '../store/projectStore';
import { Button } from '../components/ui/button';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

export default function Settings() {
  const navigate = useNavigate();
  const { currentProject, setCurrentProject } = useProjectStore();
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDeleteProject = async () => {
    if (!currentProject) return;
    
    // Quick confirmation dialog
    if (!window.confirm(`Are you absolutely sure you want to delete ${currentProject.name}? This cannot be undone.`)) {
      return;
    }

    setIsDeleting(true);
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/projects/${currentProject.id}`, {
        method: 'DELETE',
        credentials: 'include'
      });
      
      if (res.ok) {
        // Clear project and kick them to onboarding so they can select/create another
        setCurrentProject(null);
        navigate('/onboarding');
        toast.success("Workspace deleted successfully.");
      } else {
        const error = await res.json();
        toast.error(error.error || 'Failed to delete project');
      }
    } catch (e) {
      console.error(e);
      toast.error('An error occurred');
    } finally {
      setIsDeleting(false);
    }
  };

  if (!currentProject) return null;

  return (
    <div className="max-w-2xl mx-auto flex flex-col gap-8 pb-12">
      <h1 className="text-2xl font-bold text-foreground">Project Settings</h1>
      <p className="text-[14px] text-secondary-foreground -mt-6">Manage settings for {currentProject.name}.</p>

      {/* Danger Zone */}
      {currentProject.role === 'owner' && (
        <div className="flex flex-col gap-4 bg-surface border border-destructive/20 p-6 rounded-xl shadow-sm mt-4">
          <div>
            <h2 className="text-[16px] font-semibold text-destructive mb-1">Danger Zone</h2>
            <p className="text-[14px] text-secondary-foreground mb-4">Irreversible and destructive actions.</p>
          </div>
          
          <div className="flex items-center justify-between p-4 border border-destructive/10 rounded-lg bg-destructive/5">
            <div className="flex flex-col gap-1.5 pr-4">
              <span className="font-semibold text-foreground text-[14px] leading-none">Delete Workspace</span>
              <span className="text-secondary-foreground text-xs leading-relaxed">Permanently delete this workspace and all of its data. This cannot be undone.</span>
            </div>
            <Button 
              variant="destructive"
              onClick={handleDeleteProject}
              disabled={isDeleting}
            >
              {isDeleting ? 'Deleting...' : 'Delete Workspace'}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
"""
open('client/src/pages/Settings.tsx', 'w').write(settings_content)

# 2. Fix Profile.tsx
profile = open('client/src/pages/Profile.tsx').read()
profile = re.sub(r'  const \{ currentProject, setCurrentProject \} = useProjectStore\(\);\n', '', profile)
profile = profile.replace("import { useProjectStore } from '../store/projectStore';\n", "")
profile = profile.replace("import { useNavigate } from 'react-router-dom';\n", "")
profile = profile.replace("  const navigate = useNavigate();\n", "")
profile = re.sub(r'  const \[isDeleting, setIsDeleting\] = useState\(false\);\n', '', profile)
profile = re.sub(r'  const handleDeleteProject = async \(\) => \{.*?  \};\n', '', profile, flags=re.DOTALL)
open('client/src/pages/Profile.tsx', 'w').write(profile)
