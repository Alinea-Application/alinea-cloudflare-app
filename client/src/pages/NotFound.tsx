import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/button';
import { AlertTriangle } from 'lucide-react';

export function NotFound() {
  const navigate = useNavigate();
  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-surface-canvas text-foreground p-6">
      <div className="flex flex-col items-center max-w-md w-full bg-surface border border-border p-8 rounded-xl shadow-[0_4px_20px_-2px_rgba(0,0,0,0.5)] text-center">
        <div className="mb-4">
          <div className="w-14 h-14 rounded-full bg-primary-container flex items-center justify-center mx-auto mb-4">
            <AlertTriangle className="w-7 h-7 text-primary" />
          </div>
          <span className="font-mono text-[11px] font-semibold tracking-[0.03em] uppercase px-2.5 py-1 rounded-full bg-surface-highest text-secondary-foreground border border-border">
            ERROR 404
          </span>
        </div>
        <h1 className="text-[24px] font-bold text-foreground tracking-[-0.02em] leading-[1.25] mb-2">
          Page Not Found
        </h1>
        <p className="text-[14px] text-secondary-foreground leading-relaxed mb-6">
          The requested route could not be resolved. This page may have been moved, deleted, or you might not have the correct permissions.
        </p>
        
        <div className="w-full flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Button 
            variant="outline"
            onClick={() => navigate(-1)}
            className="w-full sm:w-auto"
          >
            Go Back
          </Button>
          <Button 
            asChild
            className="w-full sm:w-auto"
          >
            <Link to="/">
              Return Home
            </Link>
          </Button>
        </div>
        
        <div className="mt-6 p-3 bg-surface-highest border border-border rounded-lg w-full text-left">
          <div className="flex items-center justify-between text-[11px] font-medium text-secondary-foreground mb-1.5 font-mono tracking-[0.01em]">
            <span>Diagnostic</span>
            <span className="text-destructive flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-destructive animate-pulse" />
              Route Not Found
            </span>
          </div>
          <div className="text-[12px] text-secondary-foreground font-mono">
            Target: {window.location.pathname}
          </div>
        </div>
      </div>
    </div>
  );
}
