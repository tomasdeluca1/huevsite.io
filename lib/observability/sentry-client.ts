import { captureException } from "@sentry/nextjs";

/** Error que atrapó un error boundary: React no lo relanza, así que el SDK no lo ve solo. */
export function captureBoundaryError(error: Error & { digest?: string }, boundary: "error" | "global-error") {
  captureException(error, {
    tags: { boundary, ...(error.digest ? { "next.digest": error.digest } : {}) },
  });
}
