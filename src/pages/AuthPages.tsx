import * as React from 'react';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../packages/ui/components.tsx';
import { useAuth } from '../packages/auth/AuthContext.tsx';
import { Link, useRouter } from '../packages/shared/router.tsx';

function AuthShell({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col justify-between bg-slate-950 px-6 py-8 text-slate-100">
      <div className="mx-auto flex w-full max-w-md items-center justify-between">
        <Link
          to="/"
          className="font-display text-lg font-bold tracking-tight text-white hover:text-slate-200"
        >
          CommandAI
        </Link>
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to home
        </Link>
      </div>

      <div className="mx-auto my-10 w-full max-w-md">
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">{title}</CardTitle>
            <CardDescription>{description}</CardDescription>
          </CardHeader>
          <CardContent>{children}</CardContent>
        </Card>
      </div>

      <div className="mx-auto w-full max-w-md text-center text-xs text-slate-500">
        Private Workspace Authentication · Google OAuth
      </div>
    </div>
  );
}

function GoogleButton({
  label,
  onClick,
  disabled,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <Button
      type="button"
      variant="primary"
      className="w-full"
      onClick={onClick}
      disabled={disabled}
    >
      <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="#FFFFFF"
          fillOpacity="0.95"
          d="M12 5c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 1.09 14.97 0 12 0 7.39 0 3.41 2.69 1.49 6.6l3.66 2.84C6.01 6.86 8.76 5 12 5z"
        />
        <path
          fill="#FFFFFF"
          fillOpacity="0.82"
          d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58l3.7 2.87c2.16-2 3.72-4.94 3.72-8.69z"
        />
        <path
          fill="#FFFFFF"
          fillOpacity="0.7"
          d="M5.15 14.56A7.18 7.18 0 0 1 4.77 12c0-.89.15-1.75.38-2.56L1.49 6.6A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.49 5.4l3.66-2.84z"
        />
        <path
          fill="#FFFFFF"
          fillOpacity="0.9"
          d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.7-2.87c-1.08.72-2.45 1.16-4.23 1.16-3.24 0-5.99-1.86-6.85-4.44L1.49 17.4C3.41 21.31 7.39 24 12 24z"
        />
      </svg>
      <span>{label}</span>
    </Button>
  );
}

function OwnerGoogleAuthCard({ title, description }: { title: string; description: string }) {
  const { signInWithGoogle, authError, clearAuthError } = useAuth();
  const { navigate } = useRouter();
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    clearAuthError();
  }, [clearAuthError]);

  const handleGoogle = async () => {
    setSubmitting(true);
    const ok = await signInWithGoogle();
    setSubmitting(false);
    if (ok) navigate('/dashboard');
  };

  return (
    <AuthShell title={title} description={description}>
      <div className="space-y-5">
        <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3.5 text-xs leading-relaxed text-slate-300">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <div>
              <p className="font-medium text-white">Single-owner protected sign-in</p>
              <p className="mt-1 text-slate-400">
                Access is restricted to the authorized owner Google account. Email/password login
                is disabled so your Google 2-Step Verification protects every sign-in at no extra
                cost.
              </p>
            </div>
          </div>
        </div>

        {authError ? (
          <div className="rounded-lg border border-red-900/60 bg-red-950/40 px-3.5 py-2.5 text-xs text-red-300">
            {authError}
          </div>
        ) : null}

        <GoogleButton
          label={submitting ? 'Opening Google Sign-In...' : 'Continue with Google'}
          onClick={handleGoogle}
          disabled={submitting}
        />

        <p className="text-center text-xs text-slate-500">
          Manage your password and 2-Step Verification in your{' '}
          <a
            href="https://myaccount.google.com/security"
            target="_blank"
            rel="noopener noreferrer"
            className="text-slate-300 underline decoration-slate-600 hover:text-white"
          >
            Google Account security settings
          </a>
          .
        </p>
      </div>
    </AuthShell>
  );
}

export function LoginPage() {
  return (
    <OwnerGoogleAuthCard
      title="Sign in to CommandAI"
      description="Private Executive Director workspace protected by Google OAuth."
    />
  );
}

export function RegisterPage() {
  return (
    <OwnerGoogleAuthCard
      title="Private Workspace"
      description="New account registration is disabled. Sign in with the authorized owner Google account."
    />
  );
}

export function ForgotPasswordPage() {
  return (
    <OwnerGoogleAuthCard
      title="Password & 2-Step Verification"
      description="CommandAI uses your Google Account for sign-in and 2FA."
    />
  );
}

export function ResetPasswordPage() {
  return (
    <OwnerGoogleAuthCard
      title="Password & 2-Step Verification"
      description="Reset your password or update 2FA directly inside Google Account Security."
    />
  );
}
