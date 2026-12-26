// Ambient Deno runtime declarations for IDE TypeScript checking inside `supabase/functions`.
declare namespace Deno {
  export const env: {
    get(key: string): string | undefined;
  };

  export function serve(
    handler: (req: Request) => Response | Promise<Response>,
  ): void;
}
