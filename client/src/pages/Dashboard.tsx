import { authClient } from '../lib/auth-client';
import { useNavigate } from 'react-router-dom';

export function Dashboard() {
  const { data: session, isPending } = authClient.useSession();
  const navigate = useNavigate();

  if (isPending) {
    return <div className="min-h-screen bg-neutral-950 flex items-center justify-center text-white">Loading...</div>;
  }

  if (!session) {
    navigate('/login');
    return null;
  }

  return (
    <div className="min-h-screen bg-neutral-950 text-white flex flex-col">
      <header className="border-b border-neutral-800 p-4 flex justify-between items-center bg-neutral-900/50 backdrop-blur-md sticky top-0 z-50">
        <h1 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 to-blue-400">
          Alinea App
        </h1>
        <div className="flex items-center gap-4">
          <span className="text-neutral-400 text-sm">
            Signed in as <strong className="text-white">{session.user.name}</strong>
          </span>
          <button
            onClick={async () => {
              await authClient.signOut();
              navigate('/login');
            }}
            className="px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 transition-colors text-sm font-medium"
          >
            Sign Out
          </button>
        </div>
      </header>
      
      <main className="flex-1 p-6 flex items-center justify-center">
        <div className="text-center space-y-4">
          <h2 className="text-3xl font-semibold">Welcome to your Dashboard</h2>
          <p className="text-neutral-400 max-w-lg mx-auto">
            You are successfully authenticated via Better Auth on Cloudflare Workers. 
            The Real-time Kanban board will be placed here soon.
          </p>
        </div>
      </main>
    </div>
  );
}
