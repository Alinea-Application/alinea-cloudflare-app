import { Link } from 'react-router-dom';

export function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-background text-foreground p-space-md">
      <div className="flex flex-col items-center max-w-md w-full bg-surface-container border border-surface-border p-space-xl rounded-xl shadow-sm text-center">
        <div className="mb-space-md">
          <span className="font-label-xs text-label-xs px-2 py-1 rounded-full bg-surface-muted text-text-muted border border-surface-border">
            HTTP 404
          </span>
        </div>
        <h1 className="font-headline-lg text-headline-lg text-text-primary tracking-tight mb-space-sm">
          System Fault
        </h1>
        <p className="font-body-lg text-body-lg text-text-secondary mb-space-xl">
          The requested route endpoint could not be resolved. This module may have been moved, deleted, or you might not have the correct permissions.
        </p>
        
        <div className="w-full flex flex-col gap-space-sm sm:flex-row sm:justify-center">
          <button 
            onClick={() => window.history.back()}
            className="flex items-center justify-center h-10 px-space-md rounded-lg bg-surface border border-surface-border text-text-primary font-title-sm text-title-sm hover:bg-surface-muted transition-colors"
          >
            Go Back
          </button>
          <Link 
            to="/" 
            className="flex items-center justify-center h-10 px-space-md rounded-lg bg-primary text-on-primary font-title-sm text-title-sm hover:bg-primary-container transition-colors shadow-sm"
          >
            Return to Dashboard
          </Link>
        </div>
        
        <div className="mt-space-lg p-space-sm bg-surface-subtle border border-surface-border rounded-lg w-full text-left font-label-xs text-label-xs">
          <div className="flex items-center justify-between text-text-muted mb-1">
            <span>Diagnostic Details</span>
            <span className="text-terminal-rose flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-terminal-rose animate-pulse" />
              Route Not Found
            </span>
          </div>
          <div className="text-text-secondary mt-1">
            Target URL: {window.location.pathname}
          </div>
        </div>
      </div>
    </div>
  );
}
