import { LaravelApiError, type LaravelApiErrorCategory, type LaravelValidationErrors } from "@/lib/laravelContentRepository";

export type HomepageSectionFailure = {
  section: string;
  category: LaravelApiErrorCategory | "unexpected";
  path?: string;
  status?: number | null;
  requestId?: string;
  message?: string;
  validationErrors?: LaravelValidationErrors;
};

export type HomepageSectionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: HomepageSectionFailure };

/**
 * Homepage modules are editorially independent. A failed optional request is
 * represented explicitly and logged for Vercel, rather than escaping through
 * the Server Component and replacing the whole home route with an error page.
 */
export async function loadHomepageSection<T>(section: string, load: () => Promise<T>): Promise<HomepageSectionResult<T>> {
  try {
    return { ok: true, data: await load() };
  } catch (error) {
    const failure: HomepageSectionFailure = error instanceof LaravelApiError
      ? { section, category: error.category, path: error.path, status: error.status, requestId: error.requestId, message: error.safeMessage, validationErrors: error.validationErrors }
      : { section, category: "unexpected", message: error instanceof Error ? error.message : "Unknown error" };

    // This is server-side when used by the home route, so Vercel records the
    // precise failed resource without putting implementation detail in visitor UI.
    console.error("Homepage section failure", failure);
    return { ok: false, error: failure };
  }
}
