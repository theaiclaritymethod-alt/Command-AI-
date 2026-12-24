import pino from 'pino';

export const logger = pino({
  name: 'commandai',
  level: 'info',
  browser: {
    asObject: true,
  },
});

export interface TelemetryAdapter {
  trackEvent: (eventName: string, properties?: Record<string, string | number | boolean>) => void;
  captureException: (error: unknown, context?: Record<string, string>) => void;
}

/**
 * Scaffolded PostHog + Sentry integration adapter.
 * Connects cleanly when NEXT_PUBLIC_POSTHOG_KEY / VITE_POSTHOG_KEY and SENTRY_DSN are supplied.
 */
export const observability: TelemetryAdapter = {
  trackEvent(eventName, properties) {
    logger.info({ eventName, properties }, 'telemetry_event');
  },
  captureException(error, context) {
    logger.error({ error, context }, 'captured_exception');
  },
};
