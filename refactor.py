import re

# 1. Update App.tsx
app = open('client/src/App.tsx').read()
app = app.replace("import Settings from './pages/Settings';", "import Settings from './pages/Settings';\nimport Profile from './pages/Profile';")
app = app.replace("<Route path=\"settings\" element={<Settings />} />", "<Route path=\"settings\" element={<Settings />} />\n        <Route path=\"settings/profile\" element={<Profile />} />")
open('client/src/App.tsx', 'w').write(app)

# 2. Update Settings.tsx
settings = open('client/src/pages/Settings.tsx').read()
settings = re.sub(r'<div className="flex flex-col gap-4 bg-surface border border-border p-6 rounded-xl shadow-sm">\s*<div>\s*<h2 className="text-\[16px\] font-semibold text-foreground mb-1">Appearance</h2>.*?</div>\s*</div>\s*<div className="flex flex-col gap-4 bg-surface border border-border p-6 rounded-xl shadow-sm">\s*<div>\s*<h2 className="text-\[16px\] font-semibold text-foreground mb-1">Connected Accounts</h2>.*?</div>\s*</div>', '', settings, flags=re.DOTALL)
settings = re.sub(r'\{!hasPassword && \(.*?\)\}', '', settings, flags=re.DOTALL)
settings = settings.replace('<h1 className="text-2xl font-bold text-foreground">Settings</h1>', '<h1 className="text-2xl font-bold text-foreground">Project Settings</h1>\n        <p className="text-[14px] text-secondary-foreground -mt-6">Manage settings for {currentProject?.name}.</p>')
settings = settings.replace('''<Button 
                variant="outline" 
                className="text-destructive hover:bg-destructive/10 border-destructive/20"
                onClick={handleDeleteProject}
              >
                Delete Workspace
              </Button>''', '''<Button 
                variant="destructive" 
                onClick={handleDeleteProject}
                disabled={isDeleting}
              >
                {isDeleting ? 'Deleting...' : 'Delete Workspace'}
              </Button>''')
open('client/src/pages/Settings.tsx', 'w').write(settings)

# 3. Update Profile.tsx
profile = open('client/src/pages/Profile.tsx').read()
profile = profile.replace('export default function Settings() {', 'export default function Profile() {')
profile = profile.replace('<h1 className="text-2xl font-bold text-foreground">Settings</h1>', '<h1 className="text-2xl font-bold text-foreground">Profile Settings</h1>\n        <p className="text-[14px] text-secondary-foreground -mt-6">Manage your account and preferences.</p>')
profile = re.sub(r'<div className="mt-6 pt-6 border-t border-border flex flex-col items-start gap-4">.*?</div>\s*</div>', '</div>', profile, flags=re.DOTALL)
open('client/src/pages/Profile.tsx', 'w').write(profile)

