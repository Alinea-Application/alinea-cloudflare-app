import { useState } from 'react';
import { authClient } from '../lib/auth-client';
import { useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/button';

export function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSignUp) {
      const { error } = await authClient.signUp.email({
        email,
        password,
        name,
      });
      if (!error) navigate('/dashboard');
    } else {
      const { error } = await authClient.signIn.email({
        email,
        password,
      });
      if (!error) navigate('/dashboard');
    }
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
              <label className="block text-[12px] font-medium text-secondary-foreground mb-1 tracking-[0.01em]">Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-surface-highest border border-border rounded-md px-4 py-3 text-foreground focus:outline-none focus:border-ring transition-colors text-[14px]"
                required
              />
            </div>
          )}
          <div>
            <label className="block text-[12px] font-medium text-secondary-foreground mb-1 tracking-[0.01em]">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-surface-highest border border-border rounded-md px-4 py-3 text-foreground focus:outline-none focus:border-ring transition-colors text-[14px]"
              required
            />
          </div>
          <div>
            <label className="block text-[12px] font-medium text-secondary-foreground mb-1 tracking-[0.01em]">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-surface-highest border border-border rounded-md px-4 py-3 text-foreground focus:outline-none focus:border-ring transition-colors text-[14px]"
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
