import { APPLICATION_FIELDS, cleanApplication } from './application';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useSession } from '@/app/auth';
import { backend } from '@/services/backend';
import { orgWhere, useList } from '@/services/data';
import { env } from '@/config/env';
import { Form, type Field } from '@/components/Form';
import { Button, Card, ErrorNote, Loading, Success } from '@/components/ui';

const Box = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="mx-auto max-w-md px-4 py-10"><Card><h1 className="mb-4 text-2xl font-bold">{title}</h1>{children}</Card></div>
);

const NotConfigured = () => <p role="alert">Sign-in is not available yet: Firebase has not been configured for this site. See docs/SETUP_GUIDE.md.</p>;

function GoogleButton() {
  const [error, setError] = useState<unknown>(null);
  return (
    <div className="mt-4">
      <p className="mb-2 text-center text-xs text-slate-600">or</p>
      <Button variant="secondary" className="w-full" onClick={() => { setError(null); backend.signInWithGoogle().catch((e) => { if (e?.code !== 'auth/popup-closed-by-user') setError(e); }); }}>
        Continue with Google
      </Button>
      <ErrorNote error={error} />
    </div>
  );
}

export function Login() {
  const { user } = useSession();
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/portal';
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<unknown>(null);
  if (user) return <Navigate to={from} replace />;
  if (!backend.configured) return <Box title="Sign in"><NotConfigured /></Box>;
  return (
    <Box title="Sign in">
      <Form submitLabel="Sign in" fields={[
        { name: 'email', label: 'Email', type: 'email', required: true },
        { name: 'password', label: 'Password', type: 'password', required: true },
      ]} onSubmit={(v) => backend.signIn(v.email, v.password)} />
      <GoogleButton />
      <details className="mt-4 text-sm">
        <summary>Forgot your password?</summary>
        <label htmlFor="reset" className="mt-2 block">Email</label>
        <input id="reset" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Button variant="secondary" className="mt-2" onClick={() => { setError(null); backend.resetPassword(email).then(() => setSent(true), setError); }}>Send reset link</Button>
        {sent && <Success>If an account exists, a reset link has been sent.</Success>}
        <ErrorNote error={error} />
      </details>
      <p className="mt-4 text-sm">New here? <Link className="text-(--primary)" to="/register">Create a member account</Link></p>
    </Box>
  );
}

export function Register() {
  const { user, profile, loading, refresh } = useSession();
  const client = useQueryClient();
  const branches = useList('branches', { where: [...orgWhere, ['public', '==', true]] });
  if (!backend.configured) return <Box title="Create account"><NotConfigured /></Box>;
  if (loading) return <Loading />;
  if (profile) return <Navigate to="/portal" replace />;
  const options = branches.rows.length ? branches.rows.map((b) => [b.id, b.name] as [string, string]) : [[env.branchId, 'Main Branch'] as [string, string]];
  const fields: Field[] = [
    { name: 'displayName', label: 'Full name', required: true, max: 100 },
    { name: 'phone', label: 'Phone', type: 'tel', max: 30 },
    { name: 'branchId', label: 'Branch', type: 'select', required: true, options, default: env.branchId },
    ...(user ? [] : [
      { name: 'email', label: 'Email', type: 'email', required: true },
      { name: 'password', label: 'Password', type: 'password', required: true, help: 'At least 8 characters.' },
    ] as Field[]),
    ...APPLICATION_FIELDS,
    { name: 'consent', label: 'I agree that the church may hold my details to manage my membership.', type: 'checkbox', required: true },
  ];
  return (
    <Box title="Member account">
      <p className="mb-4 text-sm text-slate-600">Add as much as you are comfortable sharing. An administrator reviews every application, and sees these details, before access is given. You can still change them while you wait.</p>
      {!user && <><GoogleButton /><p className="my-3 text-center text-xs text-slate-600">or fill in the form</p></>}
      <Form key={branches.rows.length} fields={fields} submitLabel="Apply" onSubmit={async (v) => {
        const account = user ?? await backend.signUp(v.email, v.password);
        const doc = {
          organizationId: env.orgId, email: account.email, displayName: v.displayName, phone: v.phone,
          branchId: v.branchId, status: 'pending', role: 'visitor', createdAt: backend.now(),
          ...(Object.keys(cleanApplication(v)).length ? { application: cleanApplication(v) } : {}),
        };
        await backend.set('users', account.uid, doc);
        // Signing up already started a profile lookup that found nothing; replace it so the waiting screen shows at once.
        await client.cancelQueries({ queryKey: ['profile', account.uid] });
        client.setQueryData(['profile', account.uid], { ...doc, id: account.uid });
        refresh();
      }} />
    </Box>
  );
}
