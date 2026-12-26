import { Component, useEffect, type ReactNode } from 'react';
import { RouterProvider } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SessionProvider, useChurch } from './auth';
import { router } from './router';
import { PwaPrompts } from '@/components/Pwa';

const client = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: false, refetchOnWindowFocus: false } } });

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed
      ? <div role="alert" className="p-10 text-center">Something went wrong. <button type="button" className="btn btn-primary" onClick={() => location.reload()}>Reload</button></div>
      : this.props.children;
  }
}

function Theme() {
  const church = useChurch();
  useEffect(() => {
    document.title = church.name;
    document.documentElement.style.setProperty('--primary', church.primaryColor);
    document.documentElement.style.setProperty('--accent', church.accentColor);
  }, [church.name, church.primaryColor, church.accentColor]);
  return <><RouterProvider router={router} /><PwaPrompts /></>;
}

export function App() {
  return (
    <Boundary>
      <QueryClientProvider client={client}>
        <SessionProvider><Theme /></SessionProvider>
      </QueryClientProvider>
    </Boundary>
  );
}
