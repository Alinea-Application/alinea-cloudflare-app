import { useState, useEffect } from 'react';
import { authClient } from '../lib/auth-client';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';

export function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [providers, setProviders] = useState<{ github?: boolean; google?: boolean }>({});
  const navigate = useNavigate();
  const { data: session, isPending } = authClient.useSession();

  const searchParams = new URLSearchParams(window.location.search);
  const redirectParam = searchParams.get('redirect') || searchParams.get('callbackURL');

  useEffect(() => {
    if (!isPending && session) {
      navigate(redirectParam || '/dashboard');
    }
  }, [session, isPending, navigate, redirectParam]);

  useEffect(() => {
    fetch(`${import.meta.env.VITE_API_URL || ''}/api/auth-providers`, {
      credentials: 'include',
    })
      .then((res) => res.json())
      .then((data) => setProviders(data))
      .catch(console.error);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSignUp) {
      const { error } = await authClient.signUp.email({
        email,
        password,
        name,
      });
      if (!error) {
        toast.success('Account created! Welcome.');
        navigate(redirectParam || '/dashboard');
      } else {
        toast.error(error.message || 'Failed to sign up');
      }
    } else {
      const { error } = await authClient.signIn.email({
        email,
        password,
      });
      if (!error) {
        toast.success('Welcome back!');
        navigate(redirectParam || '/dashboard');
      } else {
        toast.error(error.message || 'Failed to sign in');
      }
    }
  };

  const handleOAuthLogin = (provider: 'google' | 'github') => {
    sessionStorage.setItem('oauth_intent_provider', provider);
    const callbackURL = redirectParam
      ? (redirectParam.startsWith('http')
          ? redirectParam
          : `${window.location.origin}${redirectParam.startsWith('/') ? '' : '/'}${redirectParam}`)
      : window.location.href;

    authClient.signIn.social({
      provider,
      callbackURL,
    });
  };

  return (
    <div className="min-h-screen bg-surface-canvas flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-surface border border-border rounded-lg p-8 shadow-[0_4px_20px_-2px_rgba(0,0,0,0.5)]">
        <h2 className="text-[24px] leading-[1.25] font-bold text-foreground mb-6 text-center tracking-[-0.02em]">
          {isSignUp ? 'Create Account' : 'Welcome Back'}
        </h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          {isSignUp && (
            <div>
              <label htmlFor="name" className="block text-[12px] font-medium text-secondary-foreground mb-1 tracking-[0.01em]">
                Name
              </label>
              <Input
                id="name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
          )}
          <div>
            <label htmlFor="email" className="block text-[12px] font-medium text-secondary-foreground mb-1 tracking-[0.01em]">
              Email
            </label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div>
            <label htmlFor="password" className="block text-[12px] font-medium text-secondary-foreground mb-1 tracking-[0.01em]">
              Password
            </label>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <Button
            type="submit"
            className="w-full mt-6"
          >
            {isSignUp ? 'Sign Up' : 'Sign In'}
          </Button>
        </form>

        <div className="mt-6 flex items-center justify-between">
          <span className="w-1/5 border-b border-border"></span>
          <span className="text-xs text-secondary-foreground uppercase tracking-widest">or continue with</span>
          <span className="w-1/5 border-b border-border"></span>
        </div>

        <div className="mt-6 flex flex-col gap-3">
          {providers.google && (
            <Button
              variant="outline"
              className="w-full flex items-center justify-center gap-2"
              onClick={() => handleOAuthLogin('google')}
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
              </svg>
              Google
            </Button>
          )}
          {providers.github && (
            <Button
              variant="outline"
              className="w-full flex items-center justify-center gap-2"
              onClick={() => handleOAuthLogin('github')}
            >
              <svg className="w-5 h-5 text-foreground" fill="currentColor" viewBox="0 0 24 24">
                <path fillRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" clipRule="evenodd" />
              </svg>
              GitHub
            </Button>
          )}
        </div>

        <p className="mt-6 text-center text-[14px] text-secondary-foreground flex items-center justify-center gap-1">
          {isSignUp ? 'Already have an account?' : "Don't have an account?"}
          <Button
            variant="link"
            className="p-0 h-auto"
            onClick={() => setIsSignUp(!isSignUp)}
          >
            {isSignUp ? 'Sign In' : 'Sign Up'}
          </Button>
        </p>
      </div>
    </div>
  );
}
